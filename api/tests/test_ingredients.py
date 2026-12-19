"""What recipes' ingredient lines were read as, in `ingredients` and
`recipe_ingredients`."""

from datetime import datetime
from typing import Any

import pytest
from sqlalchemy import Engine, insert, select, update
from sqlalchemy.exc import IntegrityError

from recipes.models import IngredientReading, Line
from recipes.storage import (
    ingredients,
    recipe_ingredients,
    recipes,
    recipes_to_read,
    save_reading,
    videos,
)

GARLIC = IngredientReading(line=0, name="Garlic", amount=3, unit="clove")
FRIDAY = datetime(2026, 12, 18, 18, 0)


def rows(engine: Engine) -> list[dict[str, Any]]:
    """Every reading, with its ingredient's name, in the order stored."""
    query = (
        select(recipe_ingredients, ingredients.c.name)
        .join(ingredients)
        .order_by(recipe_ingredients.c.id)
    )
    with engine.connect() as connection:
        return [dict(row) for row in connection.execute(query).mappings()]


def test_recipes_with_ingredients_are_to_read(filled: Engine) -> None:
    to_read = recipes_to_read(filled)

    assert len(to_read) == 13
    first = to_read[0]
    assert first.lines and all(isinstance(line, Line) for line in first.lines)


def test_a_recipe_read_is_not_read_again(filled: Engine) -> None:
    first, second, *_ = recipes_to_read(filled)

    save_reading(filled, first.id, [GARLIC])
    save_reading(filled, second.id, [])  # lines that hold no ingredients

    left = [recipe.id for recipe in recipes_to_read(filled)]
    assert first.id not in left and second.id not in left
    assert len(left) == 11


def test_a_reading_is_stored_with_its_ingredient(filled: Engine) -> None:
    recipe = recipes_to_read(filled)[0]
    tin = IngredientReading(
        line=1, name="Chickpeas", amount=1, unit="tin", size=400, size_unit="g"
    )
    parsley = IngredientReading(line=2, name="Parsley", optional=True)

    save_reading(filled, recipe.id, [GARLIC, tin, parsley])

    stored = rows(filled)
    assert [(r["name"], r["line"], r["amount"], r["unit"]) for r in stored] == [
        ("Garlic", 0, 3, "clove"),
        ("Chickpeas", 1, 1, "tin"),
        ("Parsley", 2, None, None),
    ]
    assert (stored[1]["size"], stored[1]["size_unit"]) == (400, "g")
    assert [r["optional"] for r in stored] == [False, False, True]
    assert {r["set_by"] for r in stored} == {"ai"}


def test_recipes_share_an_ingredient_by_its_name(filled: Engine) -> None:
    first, second, *_ = recipes_to_read(filled)

    save_reading(filled, first.id, [GARLIC])
    save_reading(filled, second.id, [GARLIC])

    stored = rows(filled)
    assert stored[0]["ingredient_id"] == stored[1]["ingredient_id"]


def test_reading_again_keeps_rows_set_by_hand(filled: Engine) -> None:
    recipe = recipes_to_read(filled)[0]
    save_reading(filled, recipe.id, [GARLIC])
    with filled.begin() as connection:
        hand = {**rows(filled)[0], "id": None, "line": 5, "set_by": "hand"}
        del hand["name"]
        connection.execute(insert(recipe_ingredients).values(**hand))

    save_reading(
        filled,
        recipe.id,
        [IngredientReading(line=0, name="Onions"), IngredientReading(5, "Leeks")],
    )

    # Line 5 was set by hand, so its reading isn't added beside it.
    assert [(r["name"], r["line"], r["set_by"]) for r in rows(filled)] == [
        ("Garlic", 5, "hand"),
        ("Onions", 0, "ai"),
    ]


def test_a_unit_must_be_one_of_the_list(filled: Engine) -> None:
    recipe = recipes_to_read(filled)[0]

    with pytest.raises(IntegrityError):
        save_reading(
            filled,
            recipe.id,
            [IngredientReading(line=0, name="Oil", amount=1, unit="glug")],  # type: ignore[arg-type]
        )


def test_a_recipe_whose_video_has_left_the_playlist_isnt_read(filled: Engine) -> None:
    first = recipes_to_read(filled)[0]
    with filled.begin() as connection:
        video_id = connection.scalar(
            select(recipes.c.video_id).where(recipes.c.id == first.id)
        )
        connection.execute(
            update(videos).where(videos.c.id == video_id).values(removed_at=FRIDAY)
        )

    assert first.id not in [recipe.id for recipe in recipes_to_read(filled)]
