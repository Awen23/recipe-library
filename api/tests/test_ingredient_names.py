"""Tidying the ingredient names Claude gives."""

import pytest

from recipes.ingredient_names import tidy_name


@pytest.mark.parametrize(
    ("name", "tidied"),
    [
        ("Zucchini", "Courgettes"),
        ("green  onions", "Spring onions"),
        ("onion", "Onions"),
        ("Smoked Paprika", "Smoked paprika"),  # a different thing to buy: kept
        ("Cherry tomatoes", "Cherry tomatoes"),
        ("BBQ Sauce", "BBQ sauce"),
        ("Brown onions", "Onions"),
        ("pepper", "Black pepper"),
        ("Coconut yogurt", "Coconut yoghurt"),
        ("Extra-firm tofu", "Extra firm tofu"),
        ("Unsweetened soy milk", "Unsweetened soya milk"),
        ("Soy sauce", "Soy sauce"),
        ("Red pepper", "Red peppers"),
        ("  ", ""),
    ],
)
def test_names_are_tidied(name: str, tidied: str) -> None:
    assert tidy_name(name) == tidied
