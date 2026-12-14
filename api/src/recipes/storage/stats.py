"""Counts over the library, for the stats page."""

from sqlalchemy import ColumnElement, Engine, func, or_, select

from recipes.models import InterestCount, LibraryStats, VerdictCount
from recipes.storage.finding import COOKED, LIVE, SHOWN, STARRED
from recipes.storage.tables import (
    INTERESTS,
    VERDICTS,
    recipe_ratings,
    recipes,
    videos,
)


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
    unrated = interest.is_(None) & recipe_ratings.c.verdict.is_(None)

    every_recipe = recipes.join(videos).outerjoin(recipe_ratings)
    with engine.connect() as connection:
        totals = connection.execute(
            select(
                func.count(),
                func.count().filter(SHOWN, STARRED),
                func.count().filter(SHOWN, COOKED),
                func.count().filter(SHOWN, or_(*meant)),
                func.count().filter(unrated),
            )
            .select_from(every_recipe)
            .where(LIVE)
        ).one()
        by_interest: dict[str, int] = {
            level: count
            for level, count in connection.execute(
                select(interest, func.count())
                .select_from(every_recipe)
                .where(LIVE, interest.is_not(None))
                .group_by(interest)
            )
        }
        by_verdict: dict[str, int] = {
            level: count
            for level, count in connection.execute(
                select(recipe_ratings.c.verdict, func.count())
                .select_from(every_recipe)
                .where(LIVE, SHOWN, COOKED)
                .group_by(recipe_ratings.c.verdict)
            )
        }
        live_videos = connection.execute(
            select(
                func.count(), func.coalesce(func.sum(videos.c.duration_seconds), 0)
            ).where(videos.c.removed_at.is_(None))
        ).one()

    recipe_count, starred, cooked, counted, unrated_count = totals
    return LibraryStats(
        videos=live_videos[0],
        recipes=recipe_count,
        video_seconds=live_videos[1],
        starred=starred,
        cooked=cooked,
        counted=counted,
        interests=[InterestCount(i, by_interest.get(i, 0)) for i in INTERESTS],
        unrated=unrated_count,
        verdicts=[VerdictCount(v, by_verdict.get(v, 0)) for v in VERDICTS],
    )
