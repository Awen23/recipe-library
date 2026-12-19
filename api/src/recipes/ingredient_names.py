"""Tidying the ingredient names Claude gives, so lines that mean the same thing to buy
share one name. Only common synonyms are merged: whether two things are the same to
buy (cherry tomatoes and tomatoes) is up to whoever's shopping."""

import re

# US names, other spellings and common variants, and the UK name used for them.
# Keys are lower case.
SYNONYMS = {
    "pepper": "Black pepper",
    "yellow onions": "Onions",
    "brown onions": "Onions",
    "white onions": "Onions",
    "red pepper flakes": "Chilli flakes",
    "dried chilli flakes": "Chilli flakes",
    "crushed red pepper flakes": "Chilli flakes",
    "tinned chickpeas": "Chickpeas",
    "canned chickpeas": "Chickpeas",
    "cashew nuts": "Cashews",
    "yukon gold potatoes": "Potatoes",
    "broccolini": "Tenderstem broccoli",
    "lacinato kale": "Cavolo nero",
    "tuscan kale": "Cavolo nero",
    "ground paprika": "Paprika",
    # US and UK names for the same thing
    "all-purpose flour": "Plain flour",
    "all purpose flour": "Plain flour",
    "arugula": "Rocket",
    "baking soda": "Bicarbonate of soda",
    "bell pepper": "Peppers",
    "bell peppers": "Peppers",
    "bicarb": "Bicarbonate of soda",
    "bread flour": "Strong white bread flour",
    "broth": "Stock",
    "chili flakes": "Chilli flakes",
    "chili": "Chillies",
    "chilies": "Chillies",
    "chiles": "Chillies",
    "cilantro": "Coriander",
    "fresh coriander": "Coriander",
    "coriander leaves": "Coriander",
    "confectioners sugar": "Icing sugar",
    "confectioners' sugar": "Icing sugar",
    "powdered sugar": "Icing sugar",
    "cornstarch": "Cornflour",
    "corn starch": "Cornflour",
    "eggplant": "Aubergines",
    "eggplants": "Aubergines",
    "aubergine": "Aubergines",
    "garbanzo beans": "Chickpeas",
    "garbanzos": "Chickpeas",
    "chickpea": "Chickpeas",
    "green onion": "Spring onions",
    "green onions": "Spring onions",
    "scallion": "Spring onions",
    "scallions": "Spring onions",
    "spring onion": "Spring onions",
    "heavy cream": "Double cream",
    "heavy whipping cream": "Double cream",
    "light cream": "Single cream",
    "molasses": "Black treacle",
    "napa cabbage": "Chinese leaf",
    "chinese cabbage": "Chinese leaf",
    "rutabaga": "Swede",
    "shrimp": "Prawns",
    "snow peas": "Mangetout",
    "superfine sugar": "Caster sugar",
    "golden raisins": "Sultanas",
    "zucchini": "Courgettes",
    "zucchinis": "Courgettes",
    "courgette": "Courgettes",
    "tomato paste": "Tomato purée",
    "tomato puree": "Tomato purée",
    "canned tomatoes": "Tinned tomatoes",
    "beet": "Beetroot",
    "beets": "Beetroot",
    "fava beans": "Broad beans",
    "lima beans": "Butter beans",
    "navy beans": "Haricot beans",
    "kosher salt": "Salt",
    "table salt": "Salt",
    "fine salt": "Salt",
    "ground black pepper": "Black pepper",
    "ground pepper": "Black pepper",
    "soya sauce": "Soy sauce",
    "shoyu": "Soy sauce",
    # Plurals the shop sells by count, said in the singular
    "onion": "Onions",
    "red onion": "Red onions",
    "tomato": "Tomatoes",
    "carrot": "Carrots",
    "potato": "Potatoes",
    "sweet potato": "Sweet potatoes",
    "lemon": "Lemons",
    "lime": "Limes",
    "egg": "Eggs",
    "shallot": "Shallots",
    "avocado": "Avocados",
    "cucumber": "Cucumbers",
    "mushroom": "Mushrooms",
    "chilli": "Chillies",
    "red chilli": "Red chillies",
    "green chilli": "Green chillies",
    "cherry tomato": "Cherry tomatoes",
    "date": "Dates",
    "banana": "Bananas",
    "apple": "Apples",
    # Water isn't bought, but a recipe's lines list it; one name keeps it together
    "warm water": "Water",
    "cold water": "Water",
    "hot water": "Water",
    "boiling water": "Water",
}


def tidy_name(name: str) -> str:
    """`name` with its spaces tidied, the UK name for it if it's a common synonym,
    in sentence case and UK spelling. A word in capitals ("BBQ") is kept as it is."""
    plain = re.sub(r"\s+", " ", name).strip()
    known = SYNONYMS.get(plain.lower())
    if known:
        return known
    words = [w if len(w) > 1 and w.isupper() else w.lower() for w in plain.split()]
    words = ["yoghurt" if w == "yogurt" else w for w in words]
    tidied = " ".join(words)
    return tidied[:1].upper() + tidied[1:]
