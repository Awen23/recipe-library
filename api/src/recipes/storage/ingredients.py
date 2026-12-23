"""What each recipe's ingredient lines were read as: the ingredients, with their
amounts and units."""

import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import asdict, replace
from typing import Any

from sqlalchemy import Connection, Engine, delete, insert, select, update

from recipes.models import IngredientReading, Line, RecipeToRead
from recipes.storage.tables import (
    TO_SHOP_FOR,
    NoSuchRecipeError,
    ingredient_merges,
    ingredients,
    plan_recipes,
    recipe_ingredients,
    recipes,
    shopping_ticks,
    videos,
)


class HasIngredientsError(ValueError):
    """The recipe has an ingredient list that I didn't write."""


def recipes_to_read(engine: Engine) -> list[RecipeToRead]:
    """The recipes with ingredient lines that haven't been read yet, oldest first.
    Those whose video has left the playlist are skipped."""
    query = (
        select(recipes.c.id, recipes.c.name, recipes.c.ingredients)
        .join(videos)
        .where(
            recipes.c.ingredients.is_not(None),
            recipes.c.ingredients_read_by.is_(None),
            videos.c.removed_at.is_(None),
        )
        .order_by(recipes.c.id)
    )
    with engine.connect() as connection:
        rows = connection.execute(query).all()
    return [
        RecipeToRead(row.id, row.name, [Line(**line) for line in row.ingredients])
        for row in rows
    ]


def save_reading(
    engine: Engine, recipe_id: int, readings: Sequence[IngredientReading]
) -> None:
    """Store what a recipe's lines were read as, by AI, and mark it read. Names are
    stored as given, so they should already be tidied. Any earlier reading is
    replaced."""
    with engine.begin() as connection:
        _save_reading(connection, recipe_id, readings, "ai")


def write_ingredients(
    engine: Engine,
    recipe_id: int,
    lines: Sequence[Line],
    readings: Sequence[IngredientReading],
) -> None:
    """Store the ingredient list I wrote for a recipe, with what its lines were read
    as, and untick what's new or changed in it. No lines clears it. Raises
    `HasIngredientsError` if the recipe came with its own."""
    with engine.begin() as connection:
        row = connection.execute(
            select(recipes.c.ingredients, recipes.c.ingredients_read_by).where(
                recipes.c.id == recipe_id
            )
        ).one_or_none()
        if row is None:
            raise NoSuchRecipeError(recipe_id)
        if row.ingredients and row.ingredients_read_by != "hand":
            raise HasIngredientsError(recipe_id)
        before = _needs(connection, recipe_id)
        _save_reading(
            connection,
            recipe_id,
            [_as_known(connection, reading) for reading in readings],
            "hand" if lines else None,
        )
        changed = _needs(connection, recipe_id) - before
        if connection.scalar(
            select(plan_recipes.c.id).where(
                plan_recipes.c.recipe_id == recipe_id, TO_SHOP_FOR
            )
        ):
            _untick(connection, {row[0] for row in changed})
        connection.execute(
            update(recipes)
            .where(recipes.c.id == recipe_id)
            .values(ingredients=[asdict(line) for line in lines] or None)
        )


def _needs(connection: Connection, recipe_id: int) -> Counter[tuple[Any, ...]]:
    """Each ingredient a recipe needs, with how much, and on how many lines."""
    columns = recipe_ingredients.c
    query = select(
        columns.ingredient_id,
        columns.amount,
        columns.max_amount,
        columns.unit,
        columns.size,
        columns.size_unit,
    ).where(columns.recipe_id == recipe_id)
    return Counter(tuple(row) for row in connection.execute(query))


def _untick(connection: Connection, ingredient_ids: set[int]) -> None:
    """Untick ingredients more may be needed of, as the list shows them."""
    merged = select(ingredient_merges.c.into_id).where(
        ingredient_merges.c.ingredient_id.in_(ingredient_ids)
    )
    connection.execute(
        delete(shopping_ticks).where(
            shopping_ticks.c.ingredient_id.in_(ingredient_ids)
            | shopping_ticks.c.ingredient_id.in_(merged)
        )
    )


def _as_known(connection: Connection, reading: IngredientReading) -> IngredientReading:
    """`reading` under the name already stored, where it differs only by being
    singular or plural: "Leek" as "Leeks"."""
    name = reading.name
    others = [f"{name}s", f"{name}es", re.sub("s$", "", name), re.sub("es$", "", name)]
    known = set(
        connection.scalars(
            select(ingredients.c.name).where(ingredients.c.name.in_([name, *others]))
        )
    )
    if name in known:
        return reading
    return replace(reading, name=next((o for o in others if o in known), name))


def _save_reading(
    connection: Connection,
    recipe_id: int,
    readings: Sequence[IngredientReading],
    read_by: str | None,
) -> None:
    ids = _ingredient_ids(connection, {reading.name for reading in readings})
    connection.execute(
        delete(recipe_ingredients).where(recipe_ingredients.c.recipe_id == recipe_id)
    )
    rows = [
        {
            **{key: value for key, value in asdict(r).items() if key != "name"},
            "recipe_id": recipe_id,
            "ingredient_id": ids[r.name],
            "set_by": read_by,
        }
        for r in readings
    ]
    if rows:  # SQLAlchemy needs at least one row to insert
        connection.execute(insert(recipe_ingredients), rows)
    connection.execute(
        update(recipes)
        .where(recipes.c.id == recipe_id)
        .values(ingredients_read_by=read_by)
    )


def _ingredient_ids(connection: Connection, names: set[str]) -> dict[str, int]:
    """The ID of each ingredient named, adding those that are new."""
    query = select(ingredients.c.name, ingredients.c.id).where(
        ingredients.c.name.in_(names)
    )
    known = {name: id_ for name, id_ in connection.execute(query)}
    for name in sorted(names - known.keys()):
        known[name] = connection.execute(
            insert(ingredients).values(name=name).returning(ingredients.c.id)
        ).scalar_one()
    return known
