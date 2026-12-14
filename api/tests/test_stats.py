"""Counting the library with `library_stats`."""

from sqlalchemy import Engine, select, update

from recipes.models import InterestCount, VerdictCount
from recipes.storage import (
    find_recipes,
    library_stats,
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


def rate_some(engine: Engine) -> None:
    """Rate a few fixture recipes, one of each kind the counts tell apart."""
    oats = recipe_id(engine, "Overnight oats")
    set_interest(engine, oats, "want_to_cook")
    set_verdict(engine, oats, "regularly")
    set_starred(engine, oats, True)
    set_interest(engine, recipe_id(engine, "Raspberry oat bars"), "curious")
    set_interest(engine, recipe_id(engine, "Tofu enchiladas"), "want_to_cook")
    # Cooked, then hidden: it counts only under its interest.
    stew = recipe_id(engine, "Peanut sweet potato stew")
    set_verdict(engine, stew, "not_again")
    set_interest(engine, stew, "not_for_me")
    set_starred(engine, stew, True)


def test_an_unrated_library_has_every_level_at_zero(filled: Engine) -> None:
    stats = library_stats(filled)

    assert (stats.videos, stats.recipes) == (5, 14)
    assert stats.video_seconds > 0
    assert (stats.cooked, stats.starred) == (0, 0)
    assert stats.unrated == stats.counted == 14
    assert stats.interests == [
        InterestCount("want_to_cook", 0),
        InterestCount("curious", 0),
        InterestCount("not_for_me", 0),
    ]
    assert [count.verdict for count in stats.verdicts] == [
        "regularly",
        "once_in_a_while",
        "special_occasion",
        "with_changes",
        "not_again",
    ]
    assert {count.count for count in stats.verdicts} == {0}


def test_each_count_matches_the_list_its_link_opens(filled: Engine) -> None:
    rate_some(filled)
    stats = library_stats(filled)

    def found(**filters: object) -> int:
        return len(find_recipes(filled, **filters))  # type: ignore[arg-type]

    for interest in stats.interests:
        assert interest.count == found(interest=[interest.interest]), interest
    for verdict in stats.verdicts:
        assert verdict.count == found(verdict=[verdict.verdict]), verdict
    assert stats.cooked == found(cooked=True) == 1
    assert stats.starred == found(starred=True) == 1
    assert stats.unrated == found(rated=False) == 10


def test_not_for_me_counts_only_under_its_interest(filled: Engine) -> None:
    rate_some(filled)
    stats = library_stats(filled)

    assert InterestCount("not_for_me", 1) in stats.interests
    assert VerdictCount("not_again", 0) in stats.verdicts
    assert stats.recipes == 14


def test_the_recipes_i_mean_to_cook_follow_the_choices(filled: Engine) -> None:
    rate_some(filled)

    # Cooked oats, enchiladas I want to cook, and the 10 unrated.
    assert library_stats(filled).counted == 12
    assert library_stats(filled, include_curious=True).counted == 13
    assert library_stats(filled, include_unrated=False).counted == 2
    curious_only = library_stats(filled, include_curious=True, include_unrated=False)
    assert curious_only.counted == 3


def test_videos_that_left_the_playlist_are_left_out(filled: Engine) -> None:
    rate_some(filled)
    before = library_stats(filled)
    with filled.begin() as connection:
        video_id = connection.scalar(
            select(recipes.c.video_id).where(recipes.c.name == "Overnight oats")
        )
        connection.execute(
            update(videos)
            .where(videos.c.id == video_id)
            .values(removed_at=videos.c.first_seen_at)
        )

    after = library_stats(filled)

    assert after.videos == before.videos - 1
    assert after.recipes < before.recipes
    assert after.video_seconds < before.video_seconds
    assert (after.cooked, after.starred) == (0, 0)
