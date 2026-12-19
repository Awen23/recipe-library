"""What each recipe's ingredient lines were read as: the ingredients, with their
amounts and units."""

from collections.abc import Sequence
from dataclasses import asdict

from sqlalchemy import Connection, Engine, delete, insert, select, update

from recipes.models import IngredientReading, Line, RecipeToRead
from recipes.storage.tables import ingredients, recipe_ingredients, recipes, videos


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
    stored as given, so they should already be tidied. Rows set by hand are kept,
    and a line with one gets no reading from AI: only the AI's earlier rows are
    replaced."""
    with engine.begin() as connection:
        by_hand = set(
            connection.scalars(
                select(recipe_ingredients.c.line).where(
                    recipe_ingredients.c.recipe_id == recipe_id,
                    recipe_ingredients.c.set_by == "hand",
                )
            )
        )
        readings = [r for r in readings if r.line not in by_hand]
        ids = _ingredient_ids(connection, {reading.name for reading in readings})
        connection.execute(
            delete(recipe_ingredients).where(
                recipe_ingredients.c.recipe_id == recipe_id,
                recipe_ingredients.c.set_by == "ai",
            )
        )
        rows = [
            {
                **{key: value for key, value in asdict(r).items() if key != "name"},
                "recipe_id": recipe_id,
                "ingredient_id": ids[r.name],
                "set_by": "ai",
            }
            for r in readings
        ]
        if rows:  # SQLAlchemy needs at least one row to insert
            connection.execute(insert(recipe_ingredients), rows)
        connection.execute(
            update(recipes)
            .where(recipes.c.id == recipe_id)
            .values(ingredients_read_by="ai")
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
