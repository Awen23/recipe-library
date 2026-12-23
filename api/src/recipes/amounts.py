"""Reads the numbers in an ingredient line, however a recipe writes them."""

import re
import unicodedata

# Numbers a line can give in words.
NUMBER_WORDS = {
    "a": 1, "an": 1, "one": 1, "half": 0.5, "two": 2, "three": 3, "four": 4,
    "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "twelve": 12,
    "dozen": 12, "quarter": 0.25, "couple": 2,
}  # fmt: skip
# A whole number and a fraction ("1 1/2", "1-1/2", with "/" or the fraction slash),
# a fraction sign with an optional whole number ("1½", "½"), or a number: with
# thousands ("1,000"), or with an optional decimal part ("1.5", "1,5", ".5").
_NUMBER = re.compile(
    r"(?:(\d+)(?:\s+|-))?(\d+\s*[/\u2044]\s*\d+)"
    r"|(\d+)?\s*([\u00bc-\u00be\u2150-\u215e])"
    r"|(\d{1,3}(?:,\d{3})+(?![\d,])|\d*[.,]\d+|\d+)"
)


def numbers_in(text: str) -> set[float]:
    """Every number written in `text`: whole numbers, decimals ("1.5" or "1,5"),
    fractions ("1/2", "½"), whole numbers with a fraction ("1 1/2", "1½"), and
    words ("a", "two"). A whole number with a fraction counts as each part too."""
    found: set[float] = set()
    for match in _NUMBER.finditer(text):
        whole_a, slash, whole_b, sign, plain = match.groups()
        if plain:
            thousands = re.fullmatch(r"\d{1,3}(?:,\d{3})+", plain)
            found.add(float(plain.replace(",", "" if thousands else ".")))
            continue
        whole = whole_a or whole_b
        part = _fraction(slash or sign)
        found.add(part)
        if whole:
            found |= {int(whole), int(whole) + part}
    for word in re.findall(r"[a-z]+", text.lower()):
        if word in NUMBER_WORDS:
            found.add(NUMBER_WORDS[word])
    return found


def first_number(text: str) -> tuple[float, str] | None:
    """The number `text` starts with, and the rest of it: "1 1/2 cups oats" is 1.5
    and "cups oats". None if it doesn't start with one."""
    match = _NUMBER.match(text)
    if match:
        rest = text[match.end() :].strip()
        # The last alternative is a plain number; the others may be mixed with a whole.
        return max(numbers_in(match.group())), rest
    word = re.match(r"([a-z]+)\s+", text, re.IGNORECASE)
    if word and word[1].lower() in NUMBER_WORDS:
        return NUMBER_WORDS[word[1].lower()], text[word.end() :]
    return None


def _fraction(text: str) -> float:
    if "/" in text or "\u2044" in text:
        top, bottom = re.split(r"[/\u2044]", text)
        return int(top) / int(bottom) if int(bottom) else 0.0
    return unicodedata.numeric(text)
