"""Reads the ingredient lists I write myself, by simple rules, so they're on the
shopping list at once. Lists found with a video are read by Claude (`ai`)."""

import re
from collections.abc import Sequence

from recipes.amounts import first_number
from recipes.ingredient_names import tidy_name
from recipes.models import IngredientReading, Line
from recipes.units import COUNTED, SizeUnit, Unit

_UNITS: dict[str, Unit] = {
    "g": "g", "gram": "g", "grams": "g", "kg": "kg", "kilo": "kg", "kilos": "kg",
    "ml": "ml", "dl": "dl", "l": "l", "litre": "l", "litres": "l",
    "tsp": "tsp", "teaspoon": "tsp", "teaspoons": "tsp",
    "tbsp": "tbsp", "tablespoon": "tbsp", "tablespoons": "tbsp",
    "cup": "cup", "cups": "cup", "fl oz": "fl oz",
    "oz": "oz", "ounce": "oz", "ounces": "oz",
    "lb": "lb", "lbs": "lb", "pound": "lb", "pounds": "lb",
    "clove": "clove", "cloves": "clove", "head": "head", "heads": "head",
    "bunch": "bunch", "bunches": "bunch", "sprig": "sprig", "sprigs": "sprig",
    "stick": "stick", "sticks": "stick", "slice": "slice", "slices": "slice",
    "tin": "tin", "tins": "tin", "can": "tin", "cans": "tin",
    "jar": "jar", "jars": "jar", "pack": "pack", "packs": "pack",
    "packet": "pack", "packets": "pack", "pinch": "pinch", "pinches": "pinch",
    "handful": "handful", "handfuls": "handful",
}  # fmt: skip
_SIZE_UNITS: dict[str, SizeUnit] = {
    "g": "g", "kg": "kg", "ml": "ml", "l": "l", "oz": "oz", "lb": "lb",
}  # fmt: skip

# Longest first, so "g" isn't read from "grams".
_UNIT = re.compile(
    rf"({'|'.join(sorted(_UNITS, key=len, reverse=True))})\b\.?(?:\s+of\b)?\s*",
    re.IGNORECASE,
)
# "400g" in "2 x 400g tins of tomatoes".
_PACKED = re.compile(
    r"(?:x\s*)?(\d+(?:\.\d+)?)\s*(g|kg|ml|l|oz|lb)\s+(?=(?:tin|can|jar|pack)(?:et)?s?\b)",
    re.IGNORECASE,
)
_RANGE = re.compile(r"(?:-|–|to\s)\s*(?=[\d¼-¾])", re.IGNORECASE)
_VAGUE = re.compile(
    r"(?:some|(?:a )?(?:few|little|bit of|splash of|drizzle of))\s+", re.IGNORECASE
)
_OPTIONAL = re.compile(r"\(?\boptional\b\)?|,?\s*\bto serve\b", re.IGNORECASE)
_SIZE_WORDS = re.compile(r"(?:large|medium|small|big)\s+", re.IGNORECASE)


def read_lines(lines: Sequence[Line]) -> list[IngredientReading]:
    """What each line says to buy. A heading ("For the sauce:") says nothing."""
    return [
        read_line(line.text, n)
        for n, line in enumerate(lines)
        if not line.text.endswith(":")
    ]


def read_line(text: str, line: int = 0) -> IngredientReading:
    """A line as an amount, a unit and a name: "2 tbsp soy sauce". One it can't make
    sense of is all name, so nothing I write is lost."""
    optional = _OPTIONAL.search(text) is not None
    plain = _OPTIONAL.sub("", text).strip(" ,-•*")
    rest = _VAGUE.sub("", plain, count=1) if _VAGUE.match(plain) else plain
    amount = max_amount = size = None
    unit: Unit | None = None
    size_unit: SizeUnit | None = None

    # "400g tin of tomatoes" is one tin; the number is its size.
    packed = _PACKED.match(rest)
    number = None if packed else first_number(rest)
    if packed:
        amount = 1.0
    elif number:
        amount, rest = number
        top = _RANGE.match(rest)
        upper = first_number(rest[top.end() :]) if top else None
        if upper:
            max_amount = upper[0] if upper[0] > amount else None
            rest = upper[1]
        packed = _PACKED.match(rest)
    if packed:
        size, size_unit = float(packed[1]), _SIZE_UNITS[packed[2].lower()]
        rest = rest[packed.end() :]

    found = _UNIT.match(rest)
    if found and (amount is not None or _UNITS[found[1].lower()] in COUNTED):
        unit = _UNITS[found[1].lower()]
        amount = amount or 1.0  # "pinch of salt"
        rest = rest[found.end() :]
    elif amount is not None and re.search(r"\bcloves?$", rest, re.IGNORECASE):
        unit = "clove"  # "3 garlic cloves"
        rest = re.sub(r"\s*\bcloves?$", "", rest, flags=re.IGNORECASE)

    # How it's prepared ("onions, diced", "carrots (peeled)") isn't bought.
    name = tidy_name(_SIZE_WORDS.sub("", re.split(r"[,(]", rest)[0], count=1))
    if not name:
        return IngredientReading(line, tidy_name(plain) or text, optional=optional)
    return IngredientReading(
        line, name, amount, max_amount, unit, size, size_unit, optional
    )
