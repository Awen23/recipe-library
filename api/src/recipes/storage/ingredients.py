"""What each recipe's ingredient lines were read as: the ingredients, with their
amounts and units."""

from collections.abc import Sequence
from dataclasses import asdict

from sqlalchemy import Connection, Engine, delete, insert, select, update

from recipes.models import IngredientReading, Line, RecipeToRead
from recipes.storage.tables import (
    NoSuchRecipeError,
    ingredients,
    recipe_ingredients,
    recipes,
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
    """Store the ingredient list I wrote for a recipe that has none, or changed, with
    what its lines were read as. No lines clears it. Raises `HasIngredientsError` if
    the recipe came with its own."""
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
        _save_reading(connection, recipe_id, readings, "hand" if lines else None)
        connection.execute(
            update(recipes)
            .where(recipes.c.id == recipe_id)
            .values(ingredients=[asdict(line) for line in lines] or None)
        )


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
