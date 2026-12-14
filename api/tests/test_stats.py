"""Counting the library with `library_stats`."""

from datetime import datetime

from sqlalchemy import Engine, select, update

from recipes.models import InterestCount, KindStats, MonthCount, VerdictCount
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
    # Cooked without saying how interested I was first.
    set_verdict(engine, recipe_id(engine, "Blueberry baked oatmeal"), "once_in_a_while")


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
    assert stats.cooked == found(cooked=True) == 2
    assert stats.starred == found(starred=True) == 1
    assert stats.unrated == found(rated=False) == 9
    assert stats.recipes == found(include_not_for_me=True) == 14


def test_not_for_me_counts_only_under_its_interest(filled: Engine) -> None:
    rate_some(filled)
    stats = library_stats(filled)

    assert InterestCount("not_for_me", 1) in stats.interests
    assert VerdictCount("not_again", 0) in stats.verdicts
    assert stats.recipes == 14


def test_the_recipes_i_mean_to_cook_follow_the_choices(filled: Engine) -> None:
    rate_some(filled)

    # The cooked oats and oatmeal, enchiladas I want to cook, and the 9 unrated.
    assert library_stats(filled).counted == 12
    assert library_stats(filled, include_curious=True).counted == 13
    assert library_stats(filled, include_unrated=False).counted == 3
    curious_only = library_stats(filled, include_curious=True, include_unrated=False)
    assert curious_only.counted == 4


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
    assert (after.cooked, after.starred) == (1, 0)  # the oatmeal
    assert sum(channel.videos for channel in after.channels) == after.videos
    assert sum(month.videos for month in after.saved_by_month) == after.videos
    assert sum(kind.cooked for kind in after.kinds) == 1
    assert video_id not in [video.id for video in after.cooked_videos]
    assert "Overnight oats" not in [recipe.name for recipe in after.waiting]


def test_channels_count_their_videos_and_what_i_cooked_again(filled: Engine) -> None:
    rate_some(filled)
    set_verdict(filled, recipe_id(filled, "Mexican inspired salad"), "not_again")
    # Liked, then hidden: it's left out of what I'd cook again too.
    lasagne = recipe_id(filled, "Hearty vegan lasagne")
    set_verdict(filled, lasagne, "regularly")
    set_interest(filled, lasagne, "not_for_me")
    stats = library_stats(filled)

    assert sum(channel.videos for channel in stats.channels) == stats.videos
    assert sum(channel.cooked for channel in stats.channels) == stats.cooked == 3
    # The oats and oatmeal, not the salad (or the stew, which is not for me).
    assert sum(channel.again for channel in stats.channels) == 2
    names = [channel.channel.lower() for channel in stats.channels]
    assert names == sorted(names)


def set_added(engine: Engine, added: dict[str, datetime | None]) -> None:
    with engine.begin() as connection:
        for video_id, when in added.items():
            connection.execute(
                update(videos).where(videos.c.id == video_id).values(added_at=when)
            )


def test_months_run_from_the_first_save_to_the_last(filled: Engine) -> None:
    set_added(
        filled,
        {
            "eG0tXlljTtI": datetime(2026, 2, 10),
            "H0tkAEL6CS8": datetime(2025, 11, 3),
            "whr7iOKRXTA": datetime(2025, 11, 30),
            "gOxwhuntyMY": None,  # not known yet: left out
            "nHr9LqK3PKc": None,
        },
    )

    assert library_stats(filled).saved_by_month == [
        MonthCount("2025-11", 2),
        MonthCount("2025-12", 0),
        MonthCount("2026-01", 0),
        MonthCount("2026-02", 1),
    ]


def test_shorts_and_long_videos_are_counted_apart(filled: Engine) -> None:
    rate_some(filled)
    with filled.begin() as connection:
        connection.execute(update(videos).values(duration_seconds=600))
        connection.execute(
            update(videos)
            .where(videos.c.id == "whr7iOKRXTA")
            .values(duration_seconds=180)
        )
    stats = library_stats(filled)

    # The oats video's 5 recipes, less the curious bars; the oats are cooked.
    assert stats.kinds == [KindStats("short", 4, 1), KindStats("long", 8, 1)]
    curious = library_stats(filled, include_curious=True, include_unrated=False)
    assert curious.kinds == [KindStats("short", 2, 1), KindStats("long", 2, 1)]


def test_recipes_i_want_to_cook_wait_oldest_first(filled: Engine) -> None:
    rate_some(filled)  # the oats are wanted, but cooked
    set_interest(filled, recipe_id(filled, "Spicy seitan sausage"), "want_to_cook")

    waiting = library_stats(filled).waiting

    # Enchiladas' video was added to the playlist first.
    assert [recipe.name for recipe in waiting] == [
        "Tofu enchiladas",
        "Spicy seitan sausage",
    ]
    assert waiting[0].video_title
    assert waiting[0].added_at is not None


def test_cooked_videos_list_the_recipes_i_mean_to_cook(filled: Engine) -> None:
    rate_some(filled)

    found = library_stats(filled).cooked_videos

    assert [video.id for video in found] == ["gOxwhuntyMY", "whr7iOKRXTA"]
    oatmeal, oats = found
    # All of one, cooked, before one of four.
    assert [(r.name, r.verdict) for r in oatmeal.recipes] == [
        ("Blueberry baked oatmeal", "once_in_a_while")
    ]
    # In video order, without the curious bars.
    assert [r.name for r in oats.recipes] == [
        "Overnight oats",
        "Mexican inspired salad",
        "Sticky lemon & garlic tofu",
        "Hearty vegan lasagne",
    ]


def test_only_the_five_recipes_waiting_longest_are_listed(filled: Engine) -> None:
    for name in [
        "Spicy seitan sausage",
        "Overnight oats",
        "Hearty vegan lasagne",  # after the oats in their video
        "Peanut sweet potato stew",
        "Overnight focaccia",
        "Blueberry baked oatmeal",
    ]:
        set_interest(filled, recipe_id(filled, name), "want_to_cook")
    # Not known when it was added, so it waits last.
    set_added(filled, {"nHr9LqK3PKc": None})

    assert [recipe.name for recipe in library_stats(filled).waiting] == [
        "Blueberry baked oatmeal",
        "Overnight oats",
        "Hearty vegan lasagne",
        "Spicy seitan sausage",
        "Peanut sweet potato stew",
    ]
