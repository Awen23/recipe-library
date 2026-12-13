"""Finding recipes with `find_recipes`, and reading one with `get_recipe`."""

from itertools import groupby
from typing import Any

import pytest
from sqlalchemy import Engine, select, update

from recipes.models import Line
from recipes.storage import (
    NoSuchRecipeError,
    find_recipes,
    get_recipe,
    recipes,
    set_interest,
    set_starred,
    set_verdict,
    videos,
)


def recipe_id(engine: Engine, name: str) -> int:
    with engine.connect() as connection:
        found = connection.scalar(select(recipes.c.id).where(recipes.c.name == name))
    assert found is not None, name
    return found


def names(engine: Engine, **filters: Any) -> list[str]:
    return [recipe.name for recipe in find_recipes(engine, **filters)]


# Newest first: when each was added to the playlist.
VIDEOS_BY_ADDED = [
    "eG0tXlljTtI",
    "H0tkAEL6CS8",
    "whr7iOKRXTA",
    "gOxwhuntyMY",
    "nHr9LqK3PKc",
]


def video_ids(engine: Engine, **filters: Any) -> list[str]:
    """Each recipe's video, with runs of the same video kept as one."""
    found = [recipe.video_id for recipe in find_recipes(engine, **filters)]
    return [id_ for id_, _ in groupby(found)]


def test_with_no_filters_every_recipe_is_found_newest_video_first(
    filled: Engine,
) -> None:
    assert len(names(filled)) == 14
    assert video_ids(filled) == VIDEOS_BY_ADDED


def test_recipes_can_be_sorted_by_name(filled: Engine) -> None:
    found = names(filled, sort="name")

    assert found == sorted(found, key=str.lower)


def test_a_search_finds_recipes_by_an_ingredient(filled: Engine) -> None:
    # "1 leek" is a line of the enchiladas' sauce; no recipe's name has it.
    assert names(filled, search="leek") == ["Tofu enchiladas"]


def test_a_search_finds_recipes_by_name_or_ingredient(filled: Engine) -> None:
    # Garlic is in the name of the tofu, and in the ingredients of all of these.
    assert names(filled, search="garlic", sort="name") == [
        "Hearty vegan lasagne",
        "Peanut sweet potato stew",
        "Sticky lemon & garlic tofu",
        "Tofu burger patties",
        "Tofu enchiladas",
    ]


def test_a_search_finds_recipes_by_name_alone(filled: Engine) -> None:
    # The sausage has no ingredients written down, so only its name can match.
    assert names(filled, search="sausage") == ["Spicy seitan sausage"]


def test_each_word_of_a_search_can_be_anywhere(filled: Engine) -> None:
    # "leek" is a line of the enchiladas, and "tofu" is in its name.
    assert names(filled, search="leek tofu") == ["Tofu enchiladas"]
    assert names(filled, search="tofu leek") == ["Tofu enchiladas"]


@pytest.mark.parametrize("search", ["  LEEK ", "tofu enchiladas"])
def test_a_search_ignores_case_and_spaces_around_it(
    filled: Engine, search: str
) -> None:
    assert names(filled, search=search) == ["Tofu enchiladas"]


@pytest.mark.parametrize("word", ["note", "false"])
def test_a_search_doesnt_match_how_the_lines_are_stored(
    filled: Engine, word: str
) -> None:
    """Lines are stored as `{"text": ..., "note": false}`; only the text is
    searched. ("text" isn't tested: a lasagne line says "texture".)"""
    assert names(filled, search=word) == []


def test_a_search_for_a_wildcard_matches_only_that_character(filled: Engine) -> None:
    """Not from the data: LIKE's wildcards. No recipe has a % or an _ anywhere."""
    assert names(filled, search="%") == []
    assert names(filled, search="_") == []


@pytest.mark.parametrize("search", [None, "", "   "])
def test_an_empty_search_finds_everything(filled: Engine, search: str | None) -> None:
    assert len(names(filled, search=search)) == 14


def test_not_for_me_is_left_out_unless_asked_for(filled: Engine) -> None:
    set_interest(filled, recipe_id(filled, "Tofu enchiladas"), "not_for_me")

    assert "Tofu enchiladas" not in names(filled)
    assert "Tofu enchiladas" in names(filled, include_not_for_me=True)
    assert names(filled, interest=["not_for_me"]) == ["Tofu enchiladas"]


def test_not_for_me_stays_left_out_when_other_filters_match_it(
    filled: Engine,
) -> None:
    enchiladas = recipe_id(filled, "Tofu enchiladas")
    set_verdict(filled, enchiladas, "not_again")
    set_interest(filled, enchiladas, "not_for_me")

    assert names(filled, verdict=["not_again"]) == []
    assert names(filled, cooked=True) == []
    assert names(filled, search="leek") == []
    assert names(filled, search="leek", include_not_for_me=True) == ["Tofu enchiladas"]


def test_recipes_can_be_found_by_interest(filled: Engine) -> None:
    set_interest(filled, recipe_id(filled, "Overnight oats"), "want_to_cook")
    set_interest(filled, recipe_id(filled, "Raspberry oat bars"), "curious")
    set_interest(filled, recipe_id(filled, "Tofu enchiladas"), "not_for_me")

    assert names(filled, interest=["want_to_cook"]) == ["Overnight oats"]
    assert names(filled, interest=["want_to_cook", "curious"]) == [
        "Overnight oats",
        "Raspberry oat bars",
    ]


def test_recipes_can_be_found_by_verdict(filled: Engine) -> None:
    set_verdict(filled, recipe_id(filled, "Overnight oats"), "regularly")
    set_verdict(filled, recipe_id(filled, "Tofu enchiladas"), "not_again")

    assert names(filled, verdict=["regularly"]) == ["Overnight oats"]
    assert names(filled, verdict=["regularly", "not_again"]) == [
        "Overnight oats",
        "Tofu enchiladas",
    ]


def test_recipes_can_be_found_by_whether_ive_cooked_them(filled: Engine) -> None:
    set_verdict(filled, recipe_id(filled, "Overnight oats"), "regularly")
    # Rated before cooking only, so not cooked.
    set_interest(filled, recipe_id(filled, "Raspberry oat bars"), "want_to_cook")

    assert names(filled, cooked=True) == ["Overnight oats"]
    not_cooked = names(filled, cooked=False)
    assert len(not_cooked) == 13
    assert "Overnight oats" not in not_cooked


def test_recipes_can_be_found_by_whether_ive_rated_them(filled: Engine) -> None:
    set_interest(filled, recipe_id(filled, "Overnight oats"), "curious")
    set_verdict(filled, recipe_id(filled, "Raspberry oat bars"), "regularly")
    # Rated, then cleared: not rated any more.
    set_interest(filled, recipe_id(filled, "Tofu enchiladas"), "want_to_cook")
    set_interest(filled, recipe_id(filled, "Tofu enchiladas"), None)

    assert names(filled, rated=True) == ["Overnight oats", "Raspberry oat bars"]
    not_rated = names(filled, rated=False)
    assert len(not_rated) == 12
    assert "Tofu enchiladas" in not_rated


def test_a_recipe_whose_ratings_are_all_cleared_is_unrated(filled: Engine) -> None:
    oats = recipe_id(filled, "Overnight oats")
    set_verdict(filled, oats, "regularly")
    set_verdict(filled, oats, None)

    assert "Overnight oats" in names(filled, rated=False)


def test_rated_recipes_still_hide_those_not_for_me(filled: Engine) -> None:
    set_interest(filled, recipe_id(filled, "Overnight oats"), "not_for_me")

    assert names(filled, rated=True) == []
    assert names(filled, rated=True, include_not_for_me=True) == ["Overnight oats"]
    assert "Overnight oats" not in names(filled, rated=False)


def test_recipes_can_be_found_by_whether_theyre_starred(filled: Engine) -> None:
    set_starred(filled, recipe_id(filled, "Overnight oats"), True)
    # Starred, then the star taken off.
    set_starred(filled, recipe_id(filled, "Tofu enchiladas"), True)
    set_starred(filled, recipe_id(filled, "Tofu enchiladas"), False)

    assert names(filled, starred=True) == ["Overnight oats"]
    not_starred = names(filled, starred=False)
    assert len(not_starred) == 13
    assert "Tofu enchiladas" in not_starred


def test_a_starred_recipe_with_no_ratings_is_unrated(filled: Engine) -> None:
    set_starred(filled, recipe_id(filled, "Overnight oats"), True)

    assert "Overnight oats" in names(filled, rated=False)


def test_recipes_can_be_found_by_whether_they_have_ingredients(
    filled: Engine,
) -> None:
    # The sausage's description is trimmed in the fixtures, so nothing was found.
    assert names(filled, has_ingredients=False) == ["Spicy seitan sausage"]
    assert len(names(filled, has_ingredients=True)) == 13


def test_filters_are_combined(filled: Engine) -> None:
    set_interest(filled, recipe_id(filled, "Overnight oats"), "want_to_cook")
    set_interest(filled, recipe_id(filled, "Raspberry oat bars"), "want_to_cook")
    set_verdict(filled, recipe_id(filled, "Raspberry oat bars"), "regularly")

    assert names(filled, search="oat", interest=["want_to_cook"], cooked=False) == [
        "Overnight oats"
    ]


def test_a_summary_has_what_a_list_shows(filled: Engine) -> None:
    oats = recipe_id(filled, "Overnight oats")
    set_interest(filled, oats, "curious")

    [summary] = find_recipes(filled, search="Overnight oats")

    assert summary.id == oats
    assert (summary.interest, summary.verdict) == ("curious", None)
    assert summary.starred is False
    assert summary.has_ingredients is True
    assert summary.start_seconds is not None  # it starts at its chapter
    assert summary.recipes_in_video == 5  # with four others, all in chapters


def test_recipes_whose_video_left_the_playlist_arent_found(filled: Engine) -> None:
    """Not from the data: the video is marked removed by hand."""
    [enchiladas] = find_recipes(filled, search="Tofu enchiladas")
    with filled.begin() as connection:
        connection.execute(
            update(videos)
            .where(videos.c.id == enchiladas.video_id)
            .values(removed_at=videos.c.first_seen_at)
        )

    assert names(filled, search="Tofu enchiladas") == []


def test_recipes_can_be_sorted_by_name_backwards(filled: Engine) -> None:
    forwards = names(filled, sort="name")

    assert names(filled, sort="name", descending=True) == forwards[::-1]


def test_sorting_by_name_ignores_case(filled: Engine) -> None:
    """Not from the data: a recipe renamed to start lowercase, as some recipes named
    after their video's title do."""
    with filled.begin() as connection:
        connection.execute(
            update(recipes)
            .where(recipes.c.name == "Overnight oats")
            .values(name="overnight oats")
        )

    found = names(filled, sort="name")

    assert found.index("overnight oats") == found.index("Overnight focaccia") + 1


@pytest.mark.parametrize("descending", [True, False])
def test_recipes_can_be_sorted_by_when_their_video_was_added(
    filled: Engine, descending: bool
) -> None:
    order = VIDEOS_BY_ADDED[::-1] if descending else VIDEOS_BY_ADDED

    assert video_ids(filled, sort="added", descending=descending) == order


def test_sorting_by_added_keeps_each_videos_recipes_in_video_order(
    filled: Engine,
) -> None:
    meal_prep = "nHr9LqK3PKc"
    with filled.connect() as connection:
        in_video_order = list(
            connection.scalars(
                select(recipes.c.name)
                .where(recipes.c.video_id == meal_prep)
                .order_by(recipes.c.position)
            )
        )

    for descending in (True, False):
        found = find_recipes(filled, sort="added", descending=descending)
        in_meal_prep = [r.name for r in found if r.video_id == meal_prep]
        assert in_meal_prep == in_video_order


@pytest.mark.parametrize("descending", [True, False])
def test_videos_with_no_added_date_sort_last(filled: Engine, descending: bool) -> None:
    """Not from the data: a video stored before dates were kept."""
    with filled.begin() as connection:
        connection.execute(
            update(videos).where(videos.c.id == "eG0tXlljTtI").values(added_at=None)
        )

    assert video_ids(filled, sort="added", descending=descending)[-1] == "eG0tXlljTtI"


def rate_interests(engine: Engine) -> None:
    set_interest(engine, recipe_id(engine, "Tofu enchiladas"), "not_for_me")
    set_interest(engine, recipe_id(engine, "Raspberry oat bars"), "curious")
    set_interest(engine, recipe_id(engine, "Overnight oats"), "want_to_cook")
    set_interest(engine, recipe_id(engine, "Hearty vegan lasagne"), "curious")


def test_recipes_can_be_sorted_by_interest(filled: Engine) -> None:
    rate_interests(filled)

    found = names(filled, sort="interest", include_not_for_me=True)

    # By level, ties by name, then the unrated ones by name.
    assert found[:4] == [
        "Overnight oats",
        "Hearty vegan lasagne",
        "Raspberry oat bars",
        "Tofu enchiladas",
    ]
    assert found[4:] == sorted(found[4:], key=str.lower)
    assert len(found) == 14


def test_sorting_by_interest_backwards_keeps_unrated_last(filled: Engine) -> None:
    rate_interests(filled)

    found = names(filled, sort="interest", descending=True, include_not_for_me=True)

    assert found[:4] == [
        "Tofu enchiladas",
        "Hearty vegan lasagne",
        "Raspberry oat bars",
        "Overnight oats",
    ]
    assert found[4:] == sorted(found[4:], key=str.lower)


def test_recipes_can_be_sorted_by_verdict(filled: Engine) -> None:
    set_verdict(filled, recipe_id(filled, "Tofu enchiladas"), "not_again")
    set_verdict(filled, recipe_id(filled, "Peanut sweet potato stew"), "with_changes")
    set_verdict(filled, recipe_id(filled, "Hearty vegan lasagne"), "special_occasion")
    set_verdict(filled, recipe_id(filled, "Raspberry oat bars"), "once_in_a_while")
    set_verdict(filled, recipe_id(filled, "Overnight oats"), "regularly")
    # Rated, but not cooked: it has no verdict, so it sorts with the unrated.
    set_interest(filled, recipe_id(filled, "Tofu burger patties"), "curious")
    by_level = [
        "Overnight oats",
        "Raspberry oat bars",
        "Hearty vegan lasagne",
        "Peanut sweet potato stew",
        "Tofu enchiladas",
    ]

    for descending, first in [(False, by_level), (True, by_level[::-1])]:
        found = names(filled, sort="verdict", descending=descending)
        assert found[:5] == first
        assert "Tofu burger patties" in found[5:]
        assert found[5:] == sorted(found[5:], key=str.lower)


def test_a_recipes_details_have_its_written_recipe(filled: Engine) -> None:
    enchiladas = recipe_id(filled, "Tofu enchiladas")

    details = get_recipe(filled, enchiladas)

    assert details.summary.name == "Tofu enchiladas"
    assert details.ingredients is not None
    assert Line("1 leek") in details.ingredients
    assert details.source == "description"


def test_a_recipe_without_a_written_recipe_has_no_lines(filled: Engine) -> None:
    details = get_recipe(filled, recipe_id(filled, "Spicy seitan sausage"))

    assert (details.ingredients, details.method) == (None, None)


def test_details_of_a_recipe_that_isnt_stored_raise(filled: Engine) -> None:
    """Not from the data: an ID no recipe has."""
    with pytest.raises(NoSuchRecipeError):
        get_recipe(filled, 9999)
