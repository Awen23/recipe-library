"""The shopping list: what the planned recipes need, its ticks, and the names I've
merged. The list itself is worked out in `recipes.shopping`."""

from datetime import datetime

from sqlalchemy import Connection, Engine, delete, exists, func, select, update
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import aliased

from recipes.ingredient_names import tidy_name
from recipes.models import RecipeName, ShoppingLine, ShoppingTick, Tick
from recipes.storage.tables import (
    ON_PLAN,
    TO_SHOP_FOR,
    ingredient_merges,
    ingredients,
    plan_recipes,
    recipe_ingredients,
    recipes,
    shopping_ticks,
    utc_now,
)


class NoSuchIngredientError(LookupError):
    """There's no ingredient with that ID."""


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


def get_ticks(engine: Engine) -> dict[int, ShoppingTick]:
    """The list's ticks, by ingredient."""
    with engine.connect() as connection:
        rows = connection.execute(select(shopping_ticks)).all()
    return {row.ingredient_id: ShoppingTick(row.state, row.ticked_at) for row in rows}


def set_tick(
    engine: Engine, ingredient_id: int, state: Tick, *, now: datetime | None = None
) -> None:
    """Tick an ingredient as one I have or have bought, replacing any tick it has."""
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        values = {"state": state, "ticked_at": now or utc_now()}
        connection.execute(
            sqlite_insert(shopping_ticks)
            .values(ingredient_id=ingredient_id, **values)
            .on_conflict_do_update(index_elements=["ingredient_id"], set_=values)
        )


def remove_tick(engine: Engine, ingredient_id: int) -> None:
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        connection.execute(
            delete(shopping_ticks).where(
                shopping_ticks.c.ingredient_id == ingredient_id
            )
        )


def done_shopping(engine: Engine, *, now: datetime | None = None) -> None:
    """Mark the planned recipes as shopped for, cooked ones too so they don't come
    back if they're marked not cooked, and start the next list with no ticks."""
    with engine.begin() as connection:
        connection.execute(
            update(plan_recipes)
            .where(ON_PLAN, plan_recipes.c.shopped_at.is_(None))
            .values(shopped_at=now or utc_now())
        )
        connection.execute(delete(shopping_ticks))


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
            _move_tick(connection, ingredient_id, into_id)
        # Those merged into what's now merged into itself are no longer merged.
        connection.execute(
            delete(ingredient_merges).where(
                ingredient_merges.c.ingredient_id == ingredient_merges.c.into_id
            )
        )
        return into_id


def unmerge_ingredients(engine: Engine, ingredient_id: int) -> None:
    """Undo every merge into the ingredient the list shows as `ingredient_id`, and
    its own, so each shows under the name it was read as."""
    with engine.begin() as connection:
        _check_stored(connection, ingredient_id)
        connection.execute(
            delete(ingredient_merges).where(
                (ingredient_merges.c.into_id == ingredient_id)
                | (ingredient_merges.c.ingredient_id == ingredient_id)
            )
        )


def _move_tick(connection: Connection, from_id: int, into_id: int) -> None:
    """Move a merged ingredient's tick to the one it's merged into, keeping the later
    of the two."""
    tick = connection.execute(
        select(shopping_ticks).where(shopping_ticks.c.ingredient_id == from_id)
    ).first()
    connection.execute(
        delete(shopping_ticks).where(shopping_ticks.c.ingredient_id == from_id)
    )
    if tick is not None:
        connection.execute(
            sqlite_insert(shopping_ticks)
            .values(ingredient_id=into_id, state=tick.state, ticked_at=tick.ticked_at)
            .on_conflict_do_update(
                index_elements=["ingredient_id"],
                set_={"state": tick.state, "ticked_at": tick.ticked_at},
                where=shopping_ticks.c.ticked_at < tick.ticked_at,
            )
        )


def _check_stored(connection: Connection, ingredient_id: int) -> None:
    found = connection.scalar(
        select(ingredients.c.id).where(ingredients.c.id == ingredient_id)
    )
    if found is None:
        raise NoSuchIngredientError(ingredient_id)
