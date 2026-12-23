"""Finding recipes, and reading one."""

from collections.abc import Sequence
from typing import Any, assert_never

from sqlalchemy import (
    ColumnElement,
    Engine,
    Row,
    Select,
    case,
    false,
    func,
    literal,
    not_,
    or_,
    select,
)

from recipes.models import Interest, Line, RecipeDetails, RecipeSummary, Sort, Verdict
from recipes.storage.tables import (
    INTERESTS,
    VERDICTS,
    NoSuchRecipeError,
    channels,
    recipe_ratings,
    recipes,
    videos,
)

# Rules the library's lists and the stats page count by, so they agree.
LIVE = videos.c.removed_at.is_(None)  # still in the playlist
# Not `!=`, which is never true for NULL: unrated recipes would go too.
SHOWN = recipe_ratings.c.interest.is_distinct_from("not_for_me")
COOKED = recipe_ratings.c.verdict.is_not(None)
# False for recipes with no ratings row.
STARRED = func.coalesce(recipe_ratings.c.starred, false())
_HAS_LINES = func.coalesce(func.json_array_length(recipes.c.ingredients), 0) > 0


def find_recipes(
    engine: Engine,
    *,
    search: str | None = None,
    interest: Sequence[Interest] = (),
    verdict: Sequence[Verdict] = (),
    cooked: bool | None = None,
    rated: bool | None = None,
    starred: bool | None = None,
    has_ingredients: bool | None = None,
    include_not_for_me: bool = False,
    sort: Sort = "added",
    descending: bool = False,
) -> list[RecipeSummary]:
    """The playlist's recipes that match every filter given, sorted by `sort`
    (see `_order`).

    "not_for_me" recipes are left out unless `include_not_for_me` is set or
    `interest` names them. Every word of `search` must be in the name or a line.
    `cooked` means having a verdict, and `rated` having an interest or a verdict.
    """
    conditions: list[ColumnElement[bool]] = [LIVE]
    # Each word may be anywhere: "leek pasta" finds pasta with a leek line.
    conditions.extend(_mentions(word) for word in (search or "").split())
    if interest:
        conditions.append(recipe_ratings.c.interest.in_(interest))
    elif not include_not_for_me:
        conditions.append(SHOWN)
    if verdict:
        conditions.append(recipe_ratings.c.verdict.in_(verdict))
    if cooked is not None:
        conditions.append(COOKED if cooked else not_(COOKED))
    if rated is not None:
        has_rating = or_(
            recipe_ratings.c.interest.is_not(None),
            COOKED,
        )
        conditions.append(has_rating if rated else not_(has_rating))
    if starred is not None:
        conditions.append(STARRED if starred else not_(STARRED))
    if has_ingredients is not None:
        conditions.append(_HAS_LINES if has_ingredients else not_(_HAS_LINES))

    query = summaries().where(*conditions).order_by(*_order(sort, descending))
    with engine.connect() as connection:
        rows = connection.execute(query).all()
    return [to_summary(row) for row in rows]


def get_recipe(engine: Engine, recipe_id: int) -> RecipeDetails:
    """A recipe with its written recipe. Raises `NoSuchRecipeError` if there's no
    recipe with this ID."""
    query = (
        summaries()
        .add_columns(
            recipes.c.ingredients,
            recipes.c.method,
            recipes.c.source,
            recipes.c.source_url,
            recipes.c.ingredients_read_by,
        )
        .where(recipes.c.id == recipe_id)
    )
    with engine.connect() as connection:
        row = connection.execute(query).one_or_none()
    if row is None:
        raise NoSuchRecipeError(recipe_id)
    return RecipeDetails(
        summary=to_summary(row),
        ingredients=_from_lines(row.ingredients),
        method=_from_lines(row.method),
        source=row.source,
        source_url=row.source_url,
        ingredients_by_me=row.ingredients_read_by == "hand",
    )


def summaries() -> Select[Any]:
    """The columns a `RecipeSummary` is made from, for every recipe."""
    same_video = recipes.alias("same_video")
    recipes_in_video = (
        select(func.count())
        .where(same_video.c.video_id == recipes.c.video_id)
        .scalar_subquery()
    )
    columns = select(
        recipes.c.id,
        recipes.c.name,
        recipes.c.video_id,
        videos.c.title.label("video_title"),
        channels.c.title.label("channel"),
        videos.c.thumbnail_url,
        videos.c.embeddable,
        recipes.c.start_seconds,
        recipes_in_video.label("recipes_in_video"),
        recipe_ratings.c.interest,
        recipe_ratings.c.verdict,
        STARRED.label("starred"),
        recipe_ratings.c.notes,
        _HAS_LINES.label("has_ingredients"),
    )
    # Outer, to keep the recipes I haven't rated.
    return columns.select_from(
        recipes.join(videos).join(channels).outerjoin(recipe_ratings)
    )


def to_summary(row: Row[Any]) -> RecipeSummary:
    return RecipeSummary(
        id=row.id,
        name=row.name,
        video_id=row.video_id,
        video_title=row.video_title,
        channel=row.channel,
        thumbnail_url=row.thumbnail_url,
        embeddable=row.embeddable,
        start_seconds=row.start_seconds,
        recipes_in_video=row.recipes_in_video,
        interest=row.interest,
        verdict=row.verdict,
        starred=bool(row.starred),  # SQLite gives 1 or 0
        notes=row.notes,
        has_ingredients=bool(row.has_ingredients),  # SQLite gives 1 or 0
    )


def _order(sort: Sort, descending: bool) -> list[ColumnElement[Any]]:
    """What to order by. "added" lists the videos added to the playlist last first,
    keeping each video's recipes together in video order. Ratings sort by level, as
    listed in their types, with unrated recipes last either way. Other ties go by
    name A to Z, then ID."""
    # So "this with steak…" isn't after "Z…". Only A-Z are lowered on SQLite.
    name = func.lower(recipes.c.name)
    match sort:
        case "name":
            return [name.desc() if descending else name, recipes.c.id]
        case "added":
            added = videos.c.added_at if descending else videos.c.added_at.desc()
            return [added.nulls_last(), videos.c.id, recipes.c.position]
        case "interest":
            column, levels = recipe_ratings.c.interest, INTERESTS
        case "verdict":
            column, levels = recipe_ratings.c.verdict, VERDICTS
        case _:
            assert_never(sort)
    rank = case({level: i for i, level in enumerate(levels)}, value=column)
    by_rank = rank.desc() if descending else rank.asc()
    return [by_rank.nulls_last(), name, recipes.c.id]


def _mentions(term: str) -> ColumnElement[bool]:
    """Whether a recipe's name or one of its ingredient lines contains `term`,
    ignoring case (only A-Z on SQLite). `autoescape` makes a typed % or _ match
    itself.

    `json_each` searches each line's text rather than the stored JSON, whose keys
    would match "note". Postgres would use `jsonb_array_elements`.
    """
    line = func.json_each(recipes.c.ingredients).table_valued("value")
    in_a_line = (
        select(literal(1))
        .select_from(line)
        .where(
            func.json_extract(line.c.value, "$.text").icontains(term, autoescape=True)
        )
        .exists()
    )
    return or_(recipes.c.name.icontains(term, autoescape=True), in_a_line)


def _from_lines(stored: list[dict[str, Any]] | None) -> list[Line] | None:
    return None if stored is None else [Line(**line) for line in stored]
