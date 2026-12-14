"""Counts over the library, for the stats page."""

from collections import Counter
from datetime import date
from itertools import groupby
from typing import NamedTuple

from sqlalchemy import ColumnElement, Connection, Engine, func, or_, select

from recipes.models import (
    ChannelStats,
    CookedVideo,
    CountedRecipe,
    InterestCount,
    KindStats,
    LibraryStats,
    MonthCount,
    VerdictCount,
    WaitingRecipe,
)
from recipes.storage.finding import COOKED, LIVE, SHOWN, STARRED
from recipes.storage.tables import (
    INTERESTS,
    VERDICTS,
    channels,
    recipe_ratings,
    recipes,
    videos,
)

# The API doesn't mark Shorts, so 3 minutes or less counts as one.
SHORT_SECONDS = 180
WAITING = 5  # how many recipes waiting longest to list

# Cooked, and I'd make it again.
_AGAIN = recipe_ratings.c.verdict.in_([v for v in VERDICTS if v != "not_again"])
_EVERY_RECIPE = recipes.join(videos).outerjoin(recipe_ratings)


def library_stats(
    engine: Engine, *, include_curious: bool = False, include_unrated: bool = True
) -> LibraryStats:
    """The library's counts. A recipe I mean to cook is one I've cooked or want to
    cook, and curious and unrated ones as asked."""
    interest = recipe_ratings.c.interest
    meant: list[ColumnElement[bool]] = [COOKED, interest == "want_to_cook"]
    if include_curious:
        meant.append(interest == "curious")
    if include_unrated:
        meant.append(interest.is_(None))
    to_cook = SHOWN & or_(*meant)

    with engine.connect() as connection:
        totals = _totals(connection, to_cook)
        return LibraryStats(
            videos=totals.videos,
            recipes=totals.recipes,
            video_seconds=totals.video_seconds,
            starred=totals.starred,
            cooked=totals.cooked,
            counted=totals.counted,
            unrated=totals.unrated,
            interests=_by_interest(connection),
            verdicts=_by_verdict(connection),
            channels=_channels(connection),
            saved_by_month=_saved_by_month(connection),
            kinds=_kinds(connection, to_cook),
            waiting=_waiting(connection),
            cooked_videos=_cooked_videos(connection, to_cook),
        )


class _Totals(NamedTuple):
    videos: int
    recipes: int
    video_seconds: int
    starred: int
    cooked: int
    counted: int
    unrated: int


def _totals(connection: Connection, to_cook: ColumnElement[bool]) -> _Totals:
    unrated = recipe_ratings.c.interest.is_(None) & recipe_ratings.c.verdict.is_(None)
    recipe_count, starred, cooked, counted, unrated_count = connection.execute(
        select(
            func.count(),
            func.count().filter(SHOWN, STARRED),
            func.count().filter(SHOWN, COOKED),
            func.count().filter(to_cook),
            func.count().filter(unrated),
        )
        .select_from(_EVERY_RECIPE)
        .where(LIVE)
    ).one()
    video_count, seconds = connection.execute(
        select(func.count(), func.coalesce(func.sum(videos.c.duration_seconds), 0))
        .select_from(videos)
        .where(LIVE)
    ).one()
    return _Totals(
        videos=video_count,
        recipes=recipe_count,
        video_seconds=seconds,
        starred=starred,
        cooked=cooked,
        counted=counted,
        unrated=unrated_count,
    )


def _by_interest(connection: Connection) -> list[InterestCount]:
    interest = recipe_ratings.c.interest
    counts: dict[str, int] = {
        level: count
        for level, count in connection.execute(
            select(interest, func.count())
            .select_from(_EVERY_RECIPE)
            .where(LIVE, interest.is_not(None))
            .group_by(interest)
        )
    }
    return [InterestCount(level, counts.get(level, 0)) for level in INTERESTS]


def _by_verdict(connection: Connection) -> list[VerdictCount]:
    verdict = recipe_ratings.c.verdict
    counts: dict[str, int] = {
        level: count
        for level, count in connection.execute(
            select(verdict, func.count())
            .select_from(_EVERY_RECIPE)
            .where(LIVE, SHOWN, COOKED)
            .group_by(verdict)
        )
    }
    return [VerdictCount(level, counts.get(level, 0)) for level in VERDICTS]


def _channels(connection: Connection) -> list[ChannelStats]:
    """Every channel with a video in the playlist, by name."""
    rows = connection.execute(
        select(
            channels.c.title,
            func.count(videos.c.id.distinct()),
            func.count().filter(SHOWN, COOKED),
            func.count().filter(SHOWN, _AGAIN),
        )
        .select_from(channels.join(videos).outerjoin(recipes).outerjoin(recipe_ratings))
        .where(LIVE)
        .group_by(channels.c.id)
        .order_by(func.lower(channels.c.title), channels.c.id)
    )
    return [ChannelStats(*row) for row in rows]


def _saved_by_month(connection: Connection) -> list[MonthCount]:
    """Videos added to the playlist each month, from the first to the last, months
    with none included. Counted here, as SQLite and Postgres format dates
    differently."""
    added = Counter(
        f"{when:%Y-%m}"
        for when in connection.scalars(
            select(videos.c.added_at).where(LIVE, videos.c.added_at.is_not(None))
        )
    )
    if not added:
        return []
    month = date.fromisoformat(f"{min(added)}-01")
    last = date.fromisoformat(f"{max(added)}-01")
    months = []
    while month <= last:
        key = f"{month:%Y-%m}"
        months.append(MonthCount(key, added[key]))
        month = date(month.year + month.month // 12, month.month % 12 + 1, 1)
    return months


def _kinds(connection: Connection, to_cook: ColumnElement[bool]) -> list[KindStats]:
    """Shorts, then long videos: the recipes I mean to cook in each, and how many of
    them I've cooked."""
    is_short = (videos.c.duration_seconds <= SHORT_SECONDS).label("is_short")
    counts = {
        bool(short): (counted, cooked)
        for short, counted, cooked in connection.execute(
            select(
                is_short,
                func.count().filter(to_cook),
                func.count().filter(SHOWN, COOKED),
            )
            .select_from(_EVERY_RECIPE)
            .where(LIVE)
            .group_by(is_short)
        )
    }
    return [
        KindStats(kind, *counts.get(kind == "short", (0, 0)))
        for kind in ("short", "long")
    ]


def _waiting(connection: Connection) -> list[WaitingRecipe]:
    """The recipes I want to cook and haven't, saved longest ago first."""
    rows = connection.execute(
        select(
            recipes.c.id,
            recipes.c.name,
            videos.c.title,
            videos.c.thumbnail_url,
            videos.c.added_at,
        )
        .select_from(_EVERY_RECIPE)
        .where(
            LIVE,
            recipe_ratings.c.interest == "want_to_cook",
            recipe_ratings.c.verdict.is_(None),
        )
        .order_by(videos.c.added_at.nulls_last(), videos.c.id, recipes.c.position)
        .limit(WAITING)
    )
    return [WaitingRecipe(*row) for row in rows]


def _cooked_videos(
    connection: Connection, to_cook: ColumnElement[bool]
) -> list[CookedVideo]:
    """The videos I've cooked from, each with the recipes in it I mean to cook, in
    order. Most cooked first, then the largest share cooked."""
    cooked_from = (
        select(recipes.c.video_id)
        .select_from(recipes.join(recipe_ratings))
        .where(SHOWN, COOKED)
    )
    rows = connection.execute(
        select(
            videos.c.id,
            videos.c.title,
            channels.c.title.label("channel"),
            videos.c.thumbnail_url,
            recipes.c.id.label("recipe_id"),
            recipes.c.name,
            recipe_ratings.c.verdict,
        )
        .select_from(_EVERY_RECIPE.join(channels))
        .where(LIVE, to_cook, videos.c.id.in_(cooked_from))
        .order_by(videos.c.id, recipes.c.position)
    ).all()
    found = []
    for _, grouped in groupby(rows, key=lambda row: row.id):
        group = list(grouped)
        video = group[0]
        found.append(
            CookedVideo(
                id=video.id,
                title=video.title,
                channel=video.channel,
                thumbnail_url=video.thumbnail_url,
                recipes=[CountedRecipe(r.recipe_id, r.name, r.verdict) for r in group],
            )
        )

    def most_cooked(video: CookedVideo) -> tuple[int, float, str]:
        cooked = sum(recipe.verdict is not None for recipe in video.recipes)
        return -cooked, -cooked / len(video.recipes), video.title.lower()

    return sorted(found, key=most_cooked)
