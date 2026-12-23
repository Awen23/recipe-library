"""Reads the ingredient lists I write myself, by simple rules, so they're on the
shopping list at once. Lists found with a video are read by Claude (`ai`)."""

import re
from collections.abc import Sequence

from recipes.amounts import first_number
from recipes.ingredient_names import tidy_name
from recipes.models import IngredientReading, Line
from recipes.units import SizeUnit, Unit

_UNITS: dict[str, Unit] = {
    "g": "g", "gram": "g", "grams": "g", "kg": "kg", "kilo": "kg", "kilos": "kg",
    "ml": "ml", "dl": "dl", "l": "l", "litre": "l", "litres": "l",
    "tsp": "tsp", "teaspoon": "tsp", "teaspoons": "tsp", "tsps": "tsp",
    "tbsp": "tbsp", "tablespoon": "tbsp", "tablespoons": "tbsp",
    "tbs": "tbsp", "tbsps": "tbsp",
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

# Those a line can start with alone, like "pinch of salt". "Tin foil" isn't a tin.
_ALONE = {"pinch", "handful", "bunch", "sprig"}

# Longest first, so "g" isn't read from "grams".
_UNIT = re.compile(
    rf"({'|'.join(sorted(_UNITS, key=len, reverse=True))})\b\.?(\s+of\b)?\s*",
    re.IGNORECASE,
)
# "400g" in "2 x 400g tins of tomatoes".
_PACKED = re.compile(
    r"(\d+(?:\.\d+)?)\s*(g|kg|ml|l|oz|lb)\s+(?=(?:tin|can|jar|pack)(?:et)?s?\b)",
    re.IGNORECASE,
)
_RANGE = re.compile(r"\s*(?:-|–|to\s|or\s)\s*(?=[\d¼-¾])", re.IGNORECASE)
# What can follow a number and says nothing: "2 x onions", "½ a lemon".
_FILLER = re.compile(r"(?:[x×]\s*(?=\d)|(?:[x×]|an?|of)\s+)+", re.IGNORECASE)
# "about 100g tofu", "a dozen eggs".
_ROUGHLY = re.compile(
    r"(?:(?:about|around|roughly|approx\.?)\s+"
    r"|an?\s+(?=(?:couple|dozen|half|quarter)\b))+",
    re.IGNORECASE,
)
# An amount written last: "spring onions x3", "rice (200g)", "onions, 2 large".
_LAST = (
    r"[\d¼-¾][\d¼-¾.,/ –-]*"
    rf"(?:(?:{'|'.join(sorted(_UNITS, key=len, reverse=True))}|large|medium|small)\b)?"
)
_AFTER = re.compile(
    rf"(.*[^\s,])(?:\s+[x×]\s?(\d+)|\s*\(({_LAST})\)|\s*,\s*({_LAST}))", re.IGNORECASE
)
_TO_TASTE = re.compile(r",?\s*\bto taste\b", re.IGNORECASE)
_SALT_AND_PEPPER = re.compile(
    r"salt\s*(?:and|&|\+)\s*(?:black\s+)?pepper", re.IGNORECASE
)
_SIZES = re.compile(
    r"(?:(?:large|medium|small|big|heaped|level|generous)\s+)+", re.IGNORECASE
)
# The same amount again, in other units: "(200g)", "/9oz".
_OTHER_AMOUNT = re.compile(r"(?:\([^)]*\)|/\s*[\d.]+\s*[a-z]+)\s*", re.IGNORECASE)
_VAGUE = re.compile(
    r"(?:some|(?:a )?(?:few|little|bit of|splash of|drizzle of|knob of|thumb of)"
    r"|[\d.]+\s*cm(?: (?:piece|knob|stick))?(?: of)?)\s+",
    re.IGNORECASE,
)
_OPTIONAL = re.compile(r"\(?\boptional\b\)?|,?\s*\bto serve\b", re.IGNORECASE)
# Numbers that are part of a name.
_NAMED = re.compile(r"(?:five[- ]spice|00 |half[- ](?:fat|and))", re.IGNORECASE)
_DESCRIBES = {
    "skinless", "boneless", "ripe", "fresh", "dried", "frozen", "raw", "cooked",
    "peeled", "firm", "soft", "thick", "thin", "large", "small", "medium",
}  # fmt: skip
_HEADING = re.compile(r".*:|for the [^:]*", re.IGNORECASE)
_NOT_BOUGHT = {"Water", "Ice", "Ice cubes"}


def read_lines(lines: Sequence[Line]) -> list[IngredientReading]:
    """What each line says to buy. A heading ("For the sauce:") says nothing, and
    water isn't bought."""
    readings = [
        read_line(text, n)
        for n, line in enumerate(lines)
        if not _HEADING.fullmatch(line.text)
        for text in (
            ("salt", "black pepper")
            if _SALT_AND_PEPPER.match(line.text)
            else (line.text,)
        )
    ]
    return [reading for reading in readings if reading.name not in _NOT_BOUGHT]


def read_line(text: str, line: int = 0) -> IngredientReading:
    """A line as an amount, a unit and a name: "2 tbsp soy sauce". One it can't make
    sense of is all name."""
    optional = _OPTIONAL.search(text) is not None
    plain = _TO_TASTE.sub("", _OPTIONAL.sub("", text)).strip(" ,:-•*")
    rest = _without_start(_VAGUE, _without_start(_ROUGHLY, plain))
    after = _AFTER.fullmatch(rest)
    if after and first_number(rest) is None:
        rest = f"{after[2] or after[3] or after[4]} {after[1]}"
    amount = max_amount = size = None
    unit: Unit | None = None
    size_unit: SizeUnit | None = None

    # "400g tin of tomatoes" is one tin; the number is its size.
    packed = _PACKED.match(rest)
    number = None if packed or _NAMED.match(rest) else first_number(rest)
    if packed:
        amount = 1.0
    elif number:
        amount, rest = number
        max_amount, rest = _top_of_range(amount, rest)
        rest = _without_start(_SIZES, _without_start(_FILLER, rest))
        packed = _PACKED.match(rest)
    if packed:
        size, size_unit = float(packed[1]), _SIZE_UNITS[packed[2].lower()]
        rest = rest[packed.end() :]

    found = _UNIT.match(rest)
    if found and (amount is not None or found[2] or _UNITS[found[1].lower()] in _ALONE):
        unit = _UNITS[found[1].lower()]
        amount = amount or 1.0  # "pinch of salt"
        rest = rest[found.end() :]
        if max_amount is None:  # "200g-250g"
            max_amount, beyond = _top_of_range(amount, rest)
            rest = _without_start(_UNIT, beyond) if beyond != rest else rest
        rest = _without_start(_OTHER_AMOUNT, rest)

    name = _without_preparation(_without_start(_SIZES, rest))
    if amount is not None and unit is None:
        garlic = re.fullmatch(r"(.*garlic) cloves?", name, re.IGNORECASE)
        if garlic:
            unit, name = "clove", garlic[1]
        elif name.lower() == "pepper":
            name = "peppers"  # counted, so not the spice
    if not name or re.match(r"pints?\b|\+", name, re.IGNORECASE):
        return IngredientReading(line, tidy_name(plain) or text, optional=optional)
    return IngredientReading(
        line, tidy_name(name), amount, max_amount, unit, size, size_unit, optional
    )


def _without_start(pattern: re.Pattern[str], text: str) -> str:
    """`text` without what it starts with, if that's what `pattern` matches."""
    match = pattern.match(text)
    return text[match.end() :] if match else text


def _top_of_range(amount: float, rest: str) -> tuple[float | None, str]:
    """The "3" in "2-3 tbsp", given what follows the "2", and the rest of it."""
    dash = _RANGE.match(rest)
    top = first_number(rest[dash.end() :]) if dash else None
    if top is None:
        return None, rest
    return (top[0] if top[0] > amount else None), top[1]


def _without_preparation(name: str) -> str:
    """`name` without how it's prepared: "onions, diced", "carrots (peeled)". What's
    before a comma may only describe it: "skinless, boneless chicken"."""
    name = name.split("(")[0].strip()
    before = name.split(",")[0]
    if set(before.lower().split()) <= _DESCRIBES:
        return name
    return before.strip()
