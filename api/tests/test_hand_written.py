"""Reading the ingredient lines I write myself, as I'd type them."""

from typing import Any

import pytest

from recipes.hand_written import read_line, read_lines
from recipes.models import IngredientReading, Line


@pytest.mark.parametrize(
    ("text", "read"),
    [
        ("2 tbsp soy sauce", {"name": "Soy sauce", "amount": 2, "unit": "tbsp"}),
        ("500g flour", {"name": "Flour", "amount": 500, "unit": "g"}),
        ("1 1/2 cups of oats", {"name": "Oats", "amount": 1.5, "unit": "cup"}),
        ("½ cucumber", {"name": "Cucumbers", "amount": 0.5}),
        ("2 large onions, diced", {"name": "Onions", "amount": 2}),
        ("3 garlic cloves", {"name": "Garlic", "amount": 3, "unit": "clove"}),
        ("3 cloves garlic", {"name": "Garlic", "amount": 3, "unit": "clove"}),
        (
            "2-3 tbsp maple syrup",
            {"name": "Maple syrup", "amount": 2, "max_amount": 3, "unit": "tbsp"},
        ),
        (
            "400g tin of chickpeas",
            {
                "name": "Chickpeas",
                "amount": 1,
                "unit": "tin",
                "size": 400,
                "size_unit": "g",
            },
        ),
        (
            "2 x 400g tins black beans",
            {
                "name": "Black beans",
                "amount": 2,
                "unit": "tin",
                "size": 400,
                "size_unit": "g",
            },
        ),
        ("2 cans of black beans", {"name": "Black beans", "amount": 2, "unit": "tin"}),
        ("pinch of salt", {"name": "Salt", "amount": 1, "unit": "pinch"}),
        ("a handful of basil", {"name": "Basil", "amount": 1, "unit": "handful"}),
        ("salt", {"name": "Salt"}),
        ("some fresh basil", {"name": "Fresh basil"}),
        ("a few sprigs of thyme", {"name": "Thyme", "amount": 1, "unit": "sprig"}),
        ("- 1 egg", {"name": "Eggs", "amount": 1}),
        ("1 lime (optional)", {"name": "Limes", "amount": 1, "optional": True}),
        ("coriander, to serve", {"name": "Coriander", "optional": True}),
        ("ground almonds", {"name": "Ground almonds"}),
        ("200g", {"name": "200g"}),  # no name to read, so it's kept as typed
        ("2 garlic cloves, crushed", {"name": "Garlic", "amount": 2, "unit": "clove"}),
        ("6 whole cloves", {"name": "Whole cloves", "amount": 6}),
        ("1 large tin of tomatoes", {"name": "Tomatoes", "amount": 1, "unit": "tin"}),
        (
            "a small bunch of coriander",
            {"name": "Coriander", "amount": 1, "unit": "bunch"},
        ),
        (
            "2 skinless, boneless chicken breasts",
            {"name": "Skinless, boneless chicken breasts", "amount": 2},
        ),
        ("2 x onions", {"name": "Onions", "amount": 2}),
        # Words that only end like one that's left out: "can", "feta", "pasta".
        ("1 can chickpeas", {"name": "Chickpeas", "amount": 1, "unit": "tin"}),
        ("1 can (400g) lentils", {"name": "Lentils", "amount": 1, "unit": "tin"}),
        ("200g feta cheese", {"name": "Feta cheese", "amount": 200, "unit": "g"}),
        ("500g pasta sauce", {"name": "Pasta sauce", "amount": 500, "unit": "g"}),
        ("2 pita breads", {"name": "Pita breads", "amount": 2}),
        ("spring onions x3", {"name": "Spring onions", "amount": 3}),
        ("rice (200g)", {"name": "Rice", "amount": 200, "unit": "g"}),
        ("about 100 grams tofu", {"name": "Tofu", "amount": 100, "unit": "g"}),
        ("sesame oil to taste", {"name": "Sesame oil"}),
        (
            "1 tsp vanilla extract",
            {"name": "Vanilla extract", "amount": 1, "unit": "tsp"},
        ),
        (
            "2x400g tins chickpeas",
            {
                "name": "Chickpeas",
                "amount": 2,
                "unit": "tin",
                "size": 400,
                "size_unit": "g",
            },
        ),
        ("1/4 of a cucumber", {"name": "Cucumbers", "amount": 0.25}),
        ("a couple of onions", {"name": "Onions", "amount": 2}),
        ("a dozen eggs", {"name": "Eggs", "amount": 12}),
        ("1 large pepper", {"name": "Peppers", "amount": 1}),
        ("pepper", {"name": "Black pepper"}),
        ("pasta, 200g", {"name": "Pasta", "amount": 200, "unit": "g"}),
        ("chicken thighs (6)", {"name": "Chicken thighs", "amount": 6}),
        ("onions, 2 large", {"name": "Onions", "amount": 2}),
        ("chicken (1 inch pieces)", {"name": "Chicken"}),
        ("2cm ginger", {"name": "Ginger"}),
        ("1 tbsp + 1 tsp soy sauce", {"name": "1 tbsp + 1 tsp soy sauce"}),
        ("½ a lemon", {"name": "Lemons", "amount": 0.5}),
        ("2 or 3 carrots", {"name": "Carrots", "amount": 2, "max_amount": 3}),
        (
            "200g-250g pasta",
            {"name": "Pasta", "amount": 200, "max_amount": 250, "unit": "g"},
        ),
        ("1 heaped tsp cumin", {"name": "Cumin", "amount": 1, "unit": "tsp"}),
        ("1 pack (200g) tofu", {"name": "Tofu", "amount": 1, "unit": "pack"}),
        ("250g/9oz plain flour", {"name": "Plain flour", "amount": 250, "unit": "g"}),
        ("five spice", {"name": "Five spice"}),
        ("tin foil", {"name": "Tin foil"}),
        ("2cm piece of ginger", {"name": "Ginger"}),
        ("2 pints milk", {"name": "2 pints milk"}),  # not a unit the list adds up
        ("to serve: lime wedges", {"name": "Lime wedges", "optional": True}),
        ("glass noodles", {"name": "Glass noodles"}),  # not "g" or "l"
    ],
)
def test_a_line_is_read(text: str, read: dict[str, Any]) -> None:
    assert read_line(text) == IngredientReading(**{"line": 0, **read})


def test_water_isnt_bought() -> None:
    assert read_lines([Line("200ml cold water")]) == []


def test_salt_and_pepper_are_two_things() -> None:
    readings = read_lines([Line("Salt & pepper to taste")])

    assert [(r.line, r.name) for r in readings] == [(0, "Salt"), (0, "Black pepper")]


def test_headings_are_skipped_and_lines_keep_their_place() -> None:
    lines = [Line("For the sauce:"), Line("2 tbsp soy sauce")]

    assert [(r.line, r.name) for r in read_lines(lines)] == [(1, "Soy sauce")]
