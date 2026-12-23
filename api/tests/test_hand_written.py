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
        ("glass noodles", {"name": "Glass noodles"}),  # not "g" or "l"
    ],
)
def test_a_line_is_read(text: str, read: dict[str, Any]) -> None:
    assert read_line(text) == IngredientReading(**{"line": 0, **read})


def test_headings_are_skipped_and_lines_keep_their_place() -> None:
    lines = [Line("For the sauce:"), Line("2 tbsp soy sauce")]

    assert [(r.line, r.name) for r in read_lines(lines)] == [(1, "Soy sauce")]
