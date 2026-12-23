"""The shopping list: what the planned recipes need, what I've added, its ticks, and
the names I've merged. The list itself is worked out in `recipes.shopping`."""

from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import (
    Connection,
    Engine,
    delete,
    exists,
    func,
    or_,
    select,
    update,
)
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import aliased

from recipes.ingredient_names import tidy_name
from recipes.models import OwnItem, RecipeName, ShoppingLine
from recipes.storage.tables import (
    ON_PLAN,
    TO_SHOP_FOR,
    ingredient_merges,
    ingredients,
    plan_recipes,
    recipe_ingredients,
    recipes,
    shopping_items,
    shopping_ticks,
    utc_now,
)


class NoSuchIngredientError(LookupError):
    """There's no ingredient with that ID."""


class NoSuchItemError(LookupError):
    """Nothing I added to the shopping list has that ID, or it's no longer there."""


_ON_LIST = shopping_items.c.done_at.is_(None)


def shopping_lines(engine: Engine) -> list[ShoppingLine]:
    """Every ingredient of the recipes to shop for, as the ingredient the list shows:
    the one it's merged into, if it is."""
    shown = aliased(ingredients)
    shown_id = func.coalesce(ingredient_merges.c.into_id, ingredients.c.id)
    query = (
        select(
            recipes.c.id.label("recipe_id"),
            recipes.c.name.label("recipe_name"),
            plan_recipes.c.added_at,
            shown_id.label("ingredient_id"),
            shown.c.name,
            ingredients.c.name.label("read_as"),
            recipe_ingredients.c.amount,
            recipe_ingredients.c.max_amount,
            recipe_ingredients.c.unit,
            recipe_ingredients.c.size,
            recipe_ingredients.c.size_unit,
            recipe_ingredients.c.optional,
        )
        .select_from(plan_recipes)
        .join(recipes)
        .join(recipe_ingredients)
        .join(ingredients, recipe_ingredients.c.ingredient_id == ingredients.c.id)
        .outerjoin(
            ingredient_merges,
            ingredient_merges.c.ingredient_id == ingredients.c.id,
        )
        .join(shown, shown.c.id == shown_id)
        .where(TO_SHOP_FOR)
        .order_by(plan_recipes.c.added_at, recipe_ingredients.c.id)
    )
    with engine.connect() as connection:
        return [ShoppingLine(**row._mapping) for row in connection.execute(query)]


def recipes_to_shop_for(engine: Engine) -> tuple[list[RecipeName], list[RecipeName]]:
    """The recipes to shop for, in the order they were planned, and those of them
    with no ingredients read, whose shopping is up to me."""
    has_any = exists().where(recipe_ingredients.c.recipe_id == recipes.c.id)
    query = (
        select(recipes.c.id, recipes.c.name, has_any.label("has_any"))
        .join(plan_recipes)
        .where(TO_SHOP_FOR)
        .order_by(plan_recipes.c.added_at, plan_recipes.c.id)
    )
    with engine.connect() as connection:
        rows = connection.execute(query).all()
    every = [RecipeName(row.id, row.name) for row in rows]
    return every, [RecipeName(row.id, row.name) for row in rows if not row.has_any]


def get_ticks(engine: Engine) -> dict[int, datetime]:
    """When each ingredient was ticked, since the last "Done shopping"."""
    last_done = select(func.max(plan_recipes.c.shopped_at)).scalar_subquery()
    query = select(shopping_ticks).where(
        or_(last_done.is_(None), shopping_ticks.c.ticked_at > last_done)
    )
    with engine.connect() as connection:
        rows = connection.execute(query).all()
    return {row.ingredient_id: row.ticked_at for row in rows}


def set_tick(
    engine: Engine, ingredient_id: int, *, now: datetime | None = None
) -> None:
    """Tick an ingredient as one I don't need to buy."""
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        ticked_at = now or utc_now()
        connection.execute(
            sqlite_insert(shopping_ticks)
            .values(ingredient_id=ingredient_id, ticked_at=ticked_at)
            .on_conflict_do_update(
                index_elements=["ingredient_id"], set_={"ticked_at": ticked_at}
            )
        )


def remove_tick(engine: Engine, ingredient_id: int) -> None:
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        connection.execute(
            delete(shopping_ticks).where(
                shopping_ticks.c.ingredient_id == ingredient_id
            )
        )


def get_own_items(engine: Engine) -> list[OwnItem]:
    """What's on the list besides its recipes' ingredients."""
    with engine.connect() as connection:
        rows = connection.execute(select(shopping_items).where(_ON_LIST)).all()
    return [
        OwnItem(
            row.id,
            row.name,
            row.amount,
            ticked=row.ticked_at is not None,
            kept=row.kept_at is not None,
        )
        for row in rows
    ]


def add_own_item(engine: Engine, name: str, *, now: datetime | None = None) -> None:
    """Put something on the list, named as I typed it."""
    with engine.begin() as connection:
        connection.execute(
            shopping_items.insert().values(
                name=name, amount="", added_at=now or utc_now()
            )
        )


def tick_own_item(
    engine: Engine, item_id: int, ticked: bool, *, now: datetime | None = None
) -> None:
    """Tick something I added, or untick it. Raises `NoSuchItemError` if it isn't on
    the list."""
    with engine.begin() as connection:
        changed = connection.execute(
            update(shopping_items)
            .where(shopping_items.c.id == item_id, _ON_LIST)
            .values(ticked_at=(now or utc_now()) if ticked else None)
        ).rowcount
    if not changed:
        raise NoSuchItemError(item_id)


def remove_own_item(engine: Engine, item_id: int) -> None:
    """Take something I added off the list. One already off it is left alone."""
    with engine.begin() as connection:
        connection.execute(
            delete(shopping_items).where(shopping_items.c.id == item_id, _ON_LIST)
        )


def done_shopping(
    engine: Engine,
    left: Sequence[tuple[str, str]] | None,
    *,
    now: datetime | None = None,
) -> datetime:
    """Mark what I added as done, and the planned recipes as shopped for. `left`, by
    name and amount, is kept for next time with what I added and didn't tick; None
    drops it all. Returns when, to undo it by."""
    now = now or utc_now()
    has_any = exists().where(recipe_ingredients.c.recipe_id == plan_recipes.c.recipe_id)
    with engine.begin() as connection:
        connection.execute(
            update(plan_recipes)
            .where(
                ON_PLAN,
                plan_recipes.c.shopped_at.is_(None),
                # Cooked ones too, so they don't come back if they weren't after all.
                # One without ingredients had nothing on the list, so it stays.
                or_(plan_recipes.c.cooked_at.is_not(None), has_any),
            )
            .values(shopped_at=now)
        )
        finished = [_ON_LIST]
        if left is not None:
            finished.append(shopping_items.c.ticked_at.is_not(None))
            connection.execute(
                update(shopping_items)
                .where(_ON_LIST, shopping_items.c.ticked_at.is_(None))
                .values(kept_at=func.coalesce(shopping_items.c.kept_at, now))
            )
        connection.execute(update(shopping_items).where(*finished).values(done_at=now))
        if left:
            connection.execute(
                shopping_items.insert(),
                [
                    {"name": name, "amount": amount, "added_at": now, "kept_at": now}
                    for name, amount in left
                ],
            )
    return now


def undo_done_shopping(engine: Engine, done_at: datetime) -> None:
    """Bring back the list that "Done shopping" finished at `done_at`, if it hasn't
    been already. Its ticks come back with it, since `get_ticks` counts those since
    the one before."""
    with engine.begin() as connection:
        connection.execute(
            delete(shopping_items).where(
                shopping_items.c.added_at == done_at,
                shopping_items.c.kept_at == done_at,
            )
        )
        for column in (
            plan_recipes.c.shopped_at,
            shopping_items.c.done_at,
            shopping_items.c.kept_at,
        ):
            connection.execute(
                update(column.table).where(column == done_at).values({column: None})
            )


def merge_ingredient(engine: Engine, ingredient_id: int, name: str) -> int:
    """Show an ingredient on the list under `name`: merged into the ingredient with
    that name, which is made if there isn't one. Those merged into it follow it.
    Returns the ID the list shows it as."""
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        tidied = tidy_name(name)
        if not tidied:
            raise ValueError("an ingredient needs a name")
        into_id = connection.scalar(
            select(ingredients.c.id).where(ingredients.c.name == tidied)
        )
        if into_id is None:
            into_id = connection.scalar(
                ingredients.insert().values(name=tidied).returning(ingredients.c.id)
            )
        # Where the target is itself merged, follow it, so merges stay one step;
        # unless it's merged into this one, which then shows under its name.
        followed = connection.scalar(
            select(ingredient_merges.c.into_id).where(
                ingredient_merges.c.ingredient_id == into_id
            )
        )
        if followed is not None and followed != ingredient_id:
            into_id = followed
        both_needed = _is_needed(connection, into_id)
        connection.execute(
            update(ingredient_merges)
            .where(ingredient_merges.c.into_id == ingredient_id)
            .values(into_id=into_id)
        )
        connection.execute(
            delete(ingredient_merges).where(
                ingredient_merges.c.ingredient_id.in_([ingredient_id, into_id])
            )
        )
        if into_id != ingredient_id:
            connection.execute(
                ingredient_merges.insert().values(
                    ingredient_id=ingredient_id, into_id=into_id
                )
            )
            _merge_ticks(connection, ingredient_id, into_id, both_needed=both_needed)
        # Those merged into what's now merged into itself are no longer merged.
        connection.execute(
            delete(ingredient_merges).where(
                ingredient_merges.c.ingredient_id == ingredient_merges.c.into_id
            )
        )
        return into_id


def unmerge_ingredients(engine: Engine, ingredient_id: int) -> None:
    """Undo every merge into the ingredient the list shows as `ingredient_id`, and
    its own, so each shows under the name it was read as, ticked if it was."""
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        parts = select(ingredient_merges.c.ingredient_id).where(
            ingredient_merges.c.into_id == ingredient_id
        )
        connection.execute(
            delete(shopping_ticks).where(shopping_ticks.c.ingredient_id.in_(parts))
        )
        connection.execute(
            shopping_ticks.insert().from_select(
                ["ingredient_id", "ticked_at"],
                select(ingredient_merges.c.ingredient_id, shopping_ticks.c.ticked_at)
                .join(
                    shopping_ticks,
                    shopping_ticks.c.ingredient_id == ingredient_merges.c.into_id,
                )
                .where(ingredient_merges.c.into_id == ingredient_id),
            )
        )
        connection.execute(
            delete(ingredient_merges).where(
                (ingredient_merges.c.into_id == ingredient_id)
                | (ingredient_merges.c.ingredient_id == ingredient_id)
            )
        )


def _is_needed(connection: Connection, ingredient_id: int) -> bool:
    """Whether the list has an ingredient, under its own name."""
    query = (
        select(plan_recipes.c.id)
        .join(
            recipe_ingredients,
            recipe_ingredients.c.recipe_id == plan_recipes.c.recipe_id,
        )
        .outerjoin(
            ingredient_merges,
            ingredient_merges.c.ingredient_id == recipe_ingredients.c.ingredient_id,
        )
        .where(
            TO_SHOP_FOR,
            func.coalesce(
                ingredient_merges.c.into_id, recipe_ingredients.c.ingredient_id
            )
            == ingredient_id,
        )
    )
    return connection.scalar(query.limit(1)) is not None


def _merge_ticks(
    connection: Connection, from_id: int, into_id: int, *, both_needed: bool
) -> None:
    """Give a merged ingredient its tick. If the list has both, only if both are
    ticked, as of the earlier: one of them may still need buying."""
    mine = shopping_ticks.c.ingredient_id.in_([from_id, into_id])
    ticks = {
        row.ingredient_id: row.ticked_at
        for row in connection.execute(select(shopping_ticks).where(mine))
    }
    connection.execute(delete(shopping_ticks).where(mine))
    ticked_at = ticks.get(from_id)
    if both_needed and ticked_at:
        other = ticks.get(into_id)
        ticked_at = min(ticked_at, other) if other else None
    if ticked_at:
        connection.execute(
            shopping_ticks.insert().values(ingredient_id=into_id, ticked_at=ticked_at)
        )


def _check_stored(connection: Connection, ingredient_id: int) -> None:
    found = connection.scalar(
        select(ingredients.c.id).where(ingredients.c.id == ingredient_id)
    )
    if found is None:
        raise NoSuchIngredientError(ingredient_id)
