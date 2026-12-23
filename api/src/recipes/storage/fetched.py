"""What was fetched from the playlist, and the recipes worked out from it: saving
them, and reading what building them needs."""

from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from typing import Any

import sqlalchemy
from sqlalchemy import Engine, Table, bindparam, insert, select, update

from recipes.ai import VideoText
from recipes.chapters import Chapter, parse_chapters
from recipes.links import Link, find_links
from recipes.models import Details, Line, RecipeName, StoredPage, VideoToFill
from recipes.pages import Page
from recipes.playlist import Playlist
from recipes.recipe_data import PageRecipe
from recipes.splitting import Recipe
from recipes.storage.tables import (
    channels,
    chapters,
    creator_comments,
    recipe_links,
    recipes,
    utc_now,
    videos,
)
from recipes.youtube import Comment, Video


@dataclass(frozen=True)
class SaveSummary:
    """What changed in the database when a playlist was saved."""

    added: int  # videos stored for the first time
    removed: int  # videos marked as removed, because the playlist no longer has them


def save_playlist(
    playlist: Playlist, engine: Engine, *, now: datetime | None = None
) -> SaveSummary:
    """Store the videos that are new to the database, with their channels, chapters
    and creator comments, and mark the stored videos that have left the playlist.

    Stored videos only get their added date refreshed. It all happens in one
    transaction.
    `now` is when this fetch happened.
    """
    now = now or utc_now()
    in_playlist = [video.id for video in playlist.videos]
    with engine.begin() as connection:
        stored_videos = set(connection.scalars(select(videos.c.id)))
        stored_channels = set(connection.scalars(select(channels.c.id)))
        new = [video for video in playlist.videos if video.id not in stored_videos]

        # A dict, so a channel with several new videos is only added once.
        new_channels = {
            video.channel_id: video.channel_title
            for video in new
            if video.channel_id not in stored_channels
        }
        _insert(
            connection,
            channels,
            [{"id": id_, "title": title} for id_, title in new_channels.items()],
        )
        _insert(
            connection,
            videos,
            [_video_row(video, playlist.added_at[video.id], now) for video in new],
        )
        _insert(connection, chapters, [r for v in new for r in _chapter_rows(v)])
        _insert(
            connection,
            creator_comments,
            [
                _comment_row(comment, video.id)
                for video in new
                for comment in playlist.creator_comments.get(video.id, ())
            ],
        )

        # Every stored video, so older rows get a date and re-added ones a new one.
        stored = [video.id for video in playlist.videos if video.id in stored_videos]
        if stored:
            connection.execute(
                update(videos)
                # Not the column names, which SQLAlchemy keeps for itself.
                .where(videos.c.id == bindparam("id_"))
                .values(added_at=bindparam("added")),
                [{"id_": id_, "added": _utc(playlist.added_at[id_])} for id_ in stored],
            )

        removed = connection.execute(
            update(videos)
            .where(videos.c.id.not_in(in_playlist), videos.c.removed_at.is_(None))
            .values(removed_at=now)
        ).rowcount
        # A video that was removed and is back in the playlist isn't removed any more.
        connection.execute(
            update(videos)
            .where(videos.c.id.in_(in_playlist), videos.c.removed_at.is_not(None))
            .values(removed_at=None)
        )

    return SaveSummary(added=len(new), removed=removed)


def videos_to_build(engine: Engine) -> list[tuple[str, VideoText]]:
    """The videos fetched since the last build, by ID, with what Claude is shown
    about each. They're the ones with no recipes, since building gives every video
    at least one."""
    with engine.connect() as connection:
        video_ids = list(
            connection.scalars(
                select(videos.c.id)
                .where(
                    videos.c.removed_at.is_(None),
                    videos.c.id.not_in(select(recipes.c.video_id)),
                )
                .order_by(videos.c.first_seen_at, videos.c.id)
            )
        )
        texts = _video_texts(connection, video_ids)
    return [(video_id, texts[video_id]) for video_id in video_ids]


def _video_texts(
    connection: sqlalchemy.Connection, video_ids: Sequence[str]
) -> dict[str, VideoText]:
    """What Claude is shown about each video, by ID."""
    chapters_by_video: dict[str, list[Chapter]] = {}
    for chapter in connection.execute(
        select(chapters)
        .where(chapters.c.video_id.in_(video_ids))
        .order_by(chapters.c.video_id, chapters.c.position)
    ):
        chapters_by_video.setdefault(chapter.video_id, []).append(
            Chapter(chapter.start_seconds, chapter.title)
        )
    comments_by_video: dict[str, list[str]] = {}
    for comment in connection.execute(
        select(creator_comments)
        .where(creator_comments.c.video_id.in_(video_ids))
        .order_by(creator_comments.c.published_at)
    ):
        comments_by_video.setdefault(comment.video_id, []).append(comment.text)
    return {
        row.id: VideoText(
            title=row.title,
            description=row.description,
            chapters=chapters_by_video.get(row.id, []),
            creator_comments=comments_by_video.get(row.id, []),
        )
        for row in connection.execute(
            select(videos.c.id, videos.c.title, videos.c.description).where(
                videos.c.id.in_(video_ids)
            )
        )
    }


def save_recipes(engine: Engine, video_id: str, found: Sequence[Recipe]) -> None:
    """Store a video's recipes, in one transaction."""
    with engine.begin() as connection:
        _insert(
            connection,
            recipes,
            [
                {
                    "video_id": video_id,
                    "position": recipe.position,
                    "chapter_position": recipe.chapter_position,
                    "name": recipe.name,
                    "name_by": recipe.name_by,
                    "name_confidence": recipe.name_confidence,
                    "start_seconds": recipe.start_seconds,
                    "start_by": recipe.start_by,
                }
                for recipe in found
            ],
        )


def videos_to_fetch_pages(engine: Engine) -> list[tuple[str, list[Link]]]:
    """The live videos whose links haven't been fetched yet, by ID, with their links.
    Videos with no links are left out."""
    with engine.connect() as connection:
        rows = connection.execute(
            select(videos.c.id, videos.c.description)
            .where(
                videos.c.removed_at.is_(None),
                videos.c.id.not_in(select(recipe_links.c.video_id)),
            )
            .order_by(videos.c.first_seen_at, videos.c.id)
        ).all()
        comments_by_video: dict[str, list[str]] = {}
        for comment in connection.execute(
            select(creator_comments).order_by(creator_comments.c.published_at)
        ):
            comments_by_video.setdefault(comment.video_id, []).append(comment.text)
    found = [
        (row.id, find_links(row.description, comments_by_video.get(row.id, [])))
        for row in rows
    ]
    return [(video_id, links) for video_id, links in found if links]


def save_pages(
    engine: Engine,
    video_id: str,
    fetched: Sequence[tuple[Link, Page]],
    *,
    now: datetime | None = None,
) -> None:
    """Store what fetching each of a video's links found, in one transaction."""
    now = now or utc_now()
    with engine.begin() as connection:
        _insert(
            connection,
            recipe_links,
            [
                {
                    "video_id": video_id,
                    "url": link.url,
                    "position": position,
                    "link_text": link.text,
                    "final_url": page.final_url,
                    "fetched_at": now,
                    "outcome": page.outcome,
                    "recipe": asdict(page.recipe) if page.recipe else None,
                    "page_text": page.text,
                }
                for position, (link, page) in enumerate(fetched)
            ],
        )


def videos_to_fill(engine: Engine) -> list[VideoToFill]:
    """The live videos with a recipe whose details haven't been looked for."""
    with engine.connect() as connection:
        video_ids = list(
            connection.scalars(
                select(recipes.c.video_id)
                .distinct()
                .join(videos, videos.c.id == recipes.c.video_id)
                .where(recipes.c.details_by.is_(None), videos.c.removed_at.is_(None))
                .order_by(recipes.c.video_id)
            )
        )
        texts = _video_texts(connection, video_ids)
        result = []
        for video_id in video_ids:
            rows = connection.execute(
                select(recipes.c.id, recipes.c.name, recipes.c.details_by)
                .where(recipes.c.video_id == video_id)
                .order_by(recipes.c.position)
            ).all()
            pages = connection.execute(
                select(recipe_links)
                .where(recipe_links.c.video_id == video_id)
                .order_by(recipe_links.c.position)
            ).all()
            result.append(
                VideoToFill(
                    id=video_id,
                    text=texts[video_id],
                    recipes=[RecipeName(row.id, row.name) for row in rows],
                    to_fill={row.id for row in rows if row.details_by is None},
                    pages=[
                        StoredPage(
                            url=page.final_url or page.url,
                            link_text=page.link_text,
                            outcome=page.outcome,
                            recipe=PageRecipe(**page.recipe) if page.recipe else None,
                            text=page.page_text,
                        )
                        for page in pages
                    ],
                )
            )
    return result


def save_details(engine: Engine, found: dict[int, Details]) -> None:
    """Store what was found for each recipe, by ID, in one transaction. A recipe
    whose details have already been looked for is left as it is, and so are
    ingredients I wrote."""
    with engine.begin() as connection:
        written = set(
            connection.scalars(
                select(recipes.c.id).where(recipes.c.ingredients_read_by == "hand")
            )
        )
        for recipe_id, details in found.items():
            ingredients = {"ingredients": _lines(details.ingredients)}
            connection.execute(
                update(recipes)
                .where(recipes.c.id == recipe_id, recipes.c.details_by.is_(None))
                .values(
                    **({} if recipe_id in written else ingredients),
                    method=_lines(details.method),
                    source=details.source,
                    source_url=details.source_url,
                    details_by=details.by,
                    details_confidence=details.confidence,
                )
            )


def _lines(lines: Sequence[Line] | None) -> list[dict[str, Any]] | None:
    return None if lines is None else [asdict(line) for line in lines]


def _insert(
    connection: sqlalchemy.Connection, table: Table, rows: Sequence[dict[str, Any]]
) -> None:
    if rows:  # SQLAlchemy needs at least one row to insert
        connection.execute(insert(table), rows)


def _video_row(video: Video, added_at: str, now: datetime) -> dict[str, Any]:
    return {
        "id": video.id,
        "channel_id": video.channel_id,
        "title": video.title,
        "description": video.description,
        "duration_seconds": video.duration_seconds,
        "published_at": _utc(video.published_at),
        "thumbnail_url": video.thumbnail_url,
        "embeddable": video.embeddable,
        "first_seen_at": now,
        "added_at": _utc(added_at),
        "removed_at": None,
    }


def _chapter_rows(video: Video) -> list[dict[str, Any]]:
    return [
        {
            "video_id": video.id,
            "position": position,
            "start_seconds": chapter.start_seconds,
            "title": chapter.title,
        }
        for position, chapter in enumerate(parse_chapters(video.description))
    ]


def _comment_row(comment: Comment, video_id: str) -> dict[str, Any]:
    return {
        "id": comment.id,
        "video_id": video_id,
        "text": comment.text,
        "published_at": _utc(comment.published_at),
    }


def _utc(timestamp: str) -> datetime:
    """Turn a YouTube time such as `2022-08-27T14:00:17Z` into a UTC datetime.

    The datetime has no time zone attached, because SQLite can't store one. Every
    time in the database is UTC.
    """
    return datetime.fromisoformat(timestamp).astimezone(UTC).replace(tzinfo=None)
