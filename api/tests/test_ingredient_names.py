"""Tidying the ingredient names Claude gives."""

import pytest

from recipes.ingredient_names import tidy_name


@pytest.mark.parametrize(
    ("name", "tidied"),
    [
        ("Zucchini", "Courgettes"),
        ("green  onions", "Spring onions"),
        ("onion", "Onions"),
        ("SMOKED paprika", "Smoked paprika"),  # a different thing to buy: kept
        ("Cherry tomatoes", "Cherry tomatoes"),
        ("  ", ""),
    ],
)
def test_names_are_tidied(name: str, tidied: str) -> None:
    assert tidy_name(name) == tidied
