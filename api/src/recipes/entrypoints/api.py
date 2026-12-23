"""The HTTP API, which the UI calls. Run it locally with `fastapi dev`.

Routes are plain `def`, not `async def`, because the database engine is synchronous:
FastAPI runs `def` routes in a thread pool, so a slow query doesn't hold up others.
See https://fastapi.tiangolo.com/async/
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated, Any, TypedDict

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import Engine

from recipes import hand_written, shopping, storage
from recipes.models import (
    Interest,
    Line,
    PlannedRecipe,
    Ratings,
    RecipeDetails,
    RecipeSummary,
    Sort,
    Source,
    Verdict,
    VideoKind,
)


class State(TypedDict):
    """What the app keeps while it runs, handed to each request."""

    engine: Engine


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[State]:
    """What the app does when it starts and when it stops, as one function.

    The code before `yield` runs once at startup: it opens the database, and stops
    the app from starting if the database needs migrating. The app then serves
    requests while this function is paused at `yield`, and the code after it (the
    `finally`) runs once at shutdown, closing the database.

    What it yields is copied into each request's `state`, which is how `get_engine`
    finds the engine. `@asynccontextmanager` turns the function into the
    "with"-style object FastAPI expects. See
    https://fastapi.tiangolo.com/advanced/events/
    """
    load_dotenv()  # DATABASE_URL, if api/.env sets one
    engine = storage.create_engine()
    try:
        if storage.needs_migrating(engine):
            raise RuntimeError(
                "The database isn't up to date. Run `alembic upgrade head`."
            )
        yield {"engine": engine}
    finally:
        engine.dispose()


# Operation IDs are the route functions' names, so the UI's generated client
# has `listRecipes` rather than `listRecipesRecipesGet`.
app = FastAPI(
    title="Recipe Library",
    lifespan=lifespan,
    generate_unique_id_function=lambda route: route.name,
)

# Every route is under /api, so the UI's own pages can be served beside them.
api = APIRouter(prefix="/api")


def get_engine(request: Request) -> Engine:
    engine: Engine = request.state.engine
    return engine


# A route asks for the engine by taking a parameter of this type, and FastAPI calls
# `get_engine` to fill it in.
DatabaseEngine = Annotated[Engine, Depends(get_engine)]


# What the API sends and receives. These are kept apart from the app's own types
# in `models`, so the API's shape only changes on purpose.


class InterestBody(BaseModel):
    interest: Interest | None  # null clears it


class VerdictBody(BaseModel):
    verdict: Verdict | None  # null clears it


class NotesBody(BaseModel):
    # Counted without the spaces around them, which aren't kept. Null or blank
    # clears them.
    notes: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None
    )


class StarredBody(BaseModel):
    starred: bool


class RatingsResponse(BaseModel):
    interest: Interest | None
    verdict: Verdict | None
    notes: str | None
    starred: bool  # to make next
    updated_at: datetime  # UTC

    @classmethod
    def of(cls, ratings: Ratings) -> RatingsResponse:
        return cls(
            interest=ratings.interest,
            verdict=ratings.verdict,
            notes=ratings.notes,
            starred=ratings.starred,
            updated_at=ratings.updated_at,
        )


class RecipeFilters(BaseModel):
    """`GET /recipes`'s query string. A list repeats its parameter:
    `?interest=curious&interest=want_to_cook`."""

    # So a misspelt filter is refused, not ignored.
    model_config = ConfigDict(extra="forbid")

    search: str | None = None
    interest: list[Interest] = []
    verdict: list[Verdict] = []
    cooked: bool | None = None
    rated: bool | None = None
    starred: bool | None = None
    has_ingredients: bool | None = None
    include_not_for_me: bool = False
    sort: Sort = "added"
    descending: bool = False


class RecipeSummaryResponse(BaseModel):
    id: int
    name: str
    video_id: str
    video_title: str
    channel: str
    thumbnail_url: str
    embeddable: bool  # whether the creator lets other sites play it
    start_seconds: int | None  # null when it isn't known
    recipes_in_video: int  # this one included
    interest: Interest | None
    verdict: Verdict | None
    starred: bool  # to make next
    notes: str | None  # my own notes on it
    has_ingredients: bool

    @classmethod
    def of(cls, recipe: RecipeSummary) -> RecipeSummaryResponse:
        return cls(
            id=recipe.id,
            name=recipe.name,
            video_id=recipe.video_id,
            video_title=recipe.video_title,
            channel=recipe.channel,
            thumbnail_url=recipe.thumbnail_url,
            embeddable=recipe.embeddable,
            start_seconds=recipe.start_seconds,
            recipes_in_video=recipe.recipes_in_video,
            interest=recipe.interest,
            verdict=recipe.verdict,
            starred=recipe.starred,
            notes=recipe.notes,
            has_ingredients=recipe.has_ingredients,
        )


class PlannedRecipeResponse(RecipeSummaryResponse):
    added_at: datetime  # UTC
    cooked_at: datetime | None  # UTC; null until cooked since it was added
    shopped_at: datetime | None  # UTC; null while it's to shop for

    @classmethod
    def all_of(cls, plan: list[PlannedRecipe]) -> list[PlannedRecipeResponse]:
        return [
            cls(
                **RecipeSummaryResponse.of(planned.summary).model_dump(),
                added_at=planned.added_at,
                cooked_at=planned.cooked_at,
                shopped_at=planned.shopped_at,
            )
            for planned in plan
        ]


class CookedBody(BaseModel):
    cooked: bool


class ReadFromModel(BaseModel):
    """A response read from a dataclass of `models`, its fields named alike."""

    model_config = ConfigDict(from_attributes=True)


class NameBody(BaseModel):
    name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
    ]


class TickedBody(BaseModel):
    ticked: bool


class DoneShoppingBody(BaseModel):
    keep: bool  # whether what isn't ticked stays on the list for next time


class DoneShoppingResponse(BaseModel):
    done_at: datetime  # UTC
    plan: list[PlannedRecipeResponse]


class IngredientsBody(BaseModel):
    # One ingredient each. Blank lines are dropped.
    lines: Annotated[
        list[Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]],
        Field(max_length=100),
    ]


class RecipeUseResponse(ReadFromModel):
    recipe_id: int
    name: str
    amount: str  # as the list writes it, "3 cloves"; blank when none is given


class ShoppingItemResponse(ReadFromModel):
    ingredient_id: int  # the one the list shows, merged or not
    name: str
    amount: str  # "7 cloves", "1 tin (400 g) + 200 g"; blank when none is given
    optional: bool  # every recipe that uses it says it's optional
    ticked: bool  # I don't need to buy it
    recipes: list[RecipeUseResponse]
    merged: list[str]  # the names merged into it, as they were read


class RecipeNameResponse(ReadFromModel):
    id: int
    name: str


class OwnItemResponse(ReadFromModel):
    id: int
    name: str
    amount: str  # what a kept ingredient's was; blank for what I typed
    ticked: bool
    kept: bool  # left from the last shop


class ShoppingListResponse(ReadFromModel):
    items: list[ShoppingItemResponse]  # by name
    own_items: list[OwnItemResponse]  # not from a recipe on the list, by name
    recipes: list[RecipeNameResponse]  # the planned recipes it's for
    without_ingredients: list[RecipeNameResponse]  # those with none read


class LineResponse(BaseModel):
    text: str
    note: bool  # a note the creator wrote among the lines, like "*soaked overnight"

    @classmethod
    def all_of(cls, lines: list[Line] | None) -> list[LineResponse] | None:
        if lines is None:
            return None
        return [cls(text=line.text, note=line.note) for line in lines]


class RecipeDetailsResponse(RecipeSummaryResponse):
    ingredients: list[LineResponse] | None  # null when none were found
    method: list[LineResponse] | None
    source: Source | None
    source_url: str | None  # the page they came from, or the page to look at
    ingredients_by_me: bool  # whether I wrote the ingredients

    @classmethod
    def from_details(cls, details: RecipeDetails) -> RecipeDetailsResponse:
        return cls(
            **RecipeSummaryResponse.of(details.summary).model_dump(),
            ingredients=LineResponse.all_of(details.ingredients),
            method=LineResponse.all_of(details.method),
            source=details.source,
            source_url=details.source_url,
            ingredients_by_me=details.ingredients_by_me,
        )


class StatsFilters(BaseModel):
    """`GET /stats`'s query string: which recipes count as ones I mean to cook,
    besides those I've cooked or want to cook."""

    model_config = ConfigDict(extra="forbid")

    include_curious: bool = False
    include_unrated: bool = True


class InterestCountResponse(ReadFromModel):
    interest: Interest
    count: int


class VerdictCountResponse(ReadFromModel):
    verdict: Verdict
    count: int


class ChannelStatsResponse(ReadFromModel):
    channel: str
    videos: int  # in the playlist
    cooked: int  # recipes cooked


class MonthCountResponse(ReadFromModel):
    month: str  # "2026-03"
    videos: int  # added to the playlist


class KindStatsResponse(ReadFromModel):
    kind: VideoKind  # a Short is 3 minutes or less
    counted: int  # recipes I mean to cook
    cooked: int


class CountedRecipeResponse(ReadFromModel):
    id: int
    name: str
    verdict: Verdict | None


class TopVideoResponse(ReadFromModel):
    id: str
    title: str
    channel: str
    thumbnail_url: str
    recipes: list[CountedRecipeResponse]  # the ones I mean to cook, in video order


class StatsResponse(ReadFromModel):
    """Counts over the library. Apart from `recipes`, "not for me" recipes count only
    under their interest, so each count matches the library's list for it."""

    videos: int
    recipes: int  # every one, "not for me" too
    video_seconds: int  # how long all the videos are, together
    starred: int
    cooked: int  # recipes with a verdict
    counted: int  # the recipes I mean to cook, of which `cooked` are cooked
    interests: list[InterestCountResponse]  # every level, in order
    unrated: int  # with neither an interest nor a verdict
    verdicts: list[VerdictCountResponse]  # every level, in order, cooked only
    channels: list[ChannelStatsResponse]  # every channel in the playlist, by name
    saved_by_month: list[MonthCountResponse]  # oldest first, empty months included
    kinds: list[KindStatsResponse]  # Shorts, then long videos
    top_videos: list[TopVideoResponse]  # those with the most I mean to cook, most first


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"description": "No recipe has this ID."}
}


@api.get("/recipes")
def list_recipes(
    filters: Annotated[RecipeFilters, Query()], engine: DatabaseEngine
) -> list[RecipeSummaryResponse]:
    """The recipes that match every filter given. "not_for_me" recipes are left out
    unless `include_not_for_me` is set or `interest` names them."""
    found = storage.find_recipes(
        engine,
        search=filters.search,
        interest=filters.interest,
        verdict=filters.verdict,
        cooked=filters.cooked,
        rated=filters.rated,
        starred=filters.starred,
        has_ingredients=filters.has_ingredients,
        include_not_for_me=filters.include_not_for_me,
        sort=filters.sort,
        descending=filters.descending,
    )
    return [RecipeSummaryResponse.of(recipe) for recipe in found]


@api.get("/recipes/{recipe_id}", responses=NOT_FOUND)
def get_recipe(recipe_id: int, engine: DatabaseEngine) -> RecipeDetailsResponse:
    """A recipe with its ingredients and method, and where they came from."""
    return RecipeDetailsResponse.from_details(storage.get_recipe(engine, recipe_id))


@api.put(
    "/recipes/{recipe_id}/ingredients",
    responses=NOT_FOUND
    | {409: {"description": "The recipe came with its own ingredient list."}},
)
def write_ingredients(
    recipe_id: int, body: IngredientsBody, engine: DatabaseEngine
) -> RecipeDetailsResponse:
    """Write the ingredient list of a recipe that came without one, or change it. No
    lines clears it. Answers with the recipe."""
    lines = [Line(line) for line in body.lines if line]
    storage.write_ingredients(engine, recipe_id, lines, hand_written.read_lines(lines))
    return get_recipe(recipe_id, engine)


@api.get("/stats")
def get_stats(
    filters: Annotated[StatsFilters, Query()], engine: DatabaseEngine
) -> StatsResponse:
    """Counts over the library, for the stats page."""
    stats = storage.library_stats(
        engine,
        include_curious=filters.include_curious,
        include_unrated=filters.include_unrated,
    )
    return StatsResponse.model_validate(stats)


@api.put("/recipes/{recipe_id}/interest", responses=NOT_FOUND)
def set_interest(
    recipe_id: int, body: InterestBody, engine: DatabaseEngine
) -> RatingsResponse:
    """Set how interested I am in a recipe before cooking it, or clear it with
    null. "not_for_me" hides it from the library."""
    return RatingsResponse.of(storage.set_interest(engine, recipe_id, body.interest))


@api.put("/recipes/{recipe_id}/verdict", responses=NOT_FOUND)
def set_verdict(
    recipe_id: int, body: VerdictBody, engine: DatabaseEngine
) -> RatingsResponse:
    """Set how often I'd cook a recipe again after cooking it, or clear it with
    null."""
    return RatingsResponse.of(storage.set_verdict(engine, recipe_id, body.verdict))


@api.put("/recipes/{recipe_id}/notes", responses=NOT_FOUND)
def set_notes(
    recipe_id: int, body: NotesBody, engine: DatabaseEngine
) -> RatingsResponse:
    """Set my notes on a recipe, such as what wasn't great or what to change, or
    clear them with null or blank notes."""
    return RatingsResponse.of(storage.set_notes(engine, recipe_id, body.notes))


@api.put("/recipes/{recipe_id}/starred", responses=NOT_FOUND)
def set_starred(
    recipe_id: int, body: StarredBody, engine: DatabaseEngine
) -> RatingsResponse:
    """Star a recipe to make next, or take its star off."""
    return RatingsResponse.of(storage.set_starred(engine, recipe_id, body.starred))


@api.get("/plan")
def get_plan(engine: DatabaseEngine) -> list[PlannedRecipeResponse]:
    """The recipes on the cooking plan, in the order they were added."""
    return PlannedRecipeResponse.all_of(storage.get_plan(engine))


@api.put("/plan/recipes/{recipe_id}", responses=NOT_FOUND)
def add_to_plan(recipe_id: int, engine: DatabaseEngine) -> list[PlannedRecipeResponse]:
    """Put a recipe on the plan, if it isn't on it already, or plan a cooked one
    again. Answers with the plan."""
    storage.add_to_plan(engine, recipe_id)
    return get_plan(engine)


@api.delete("/plan/recipes/{recipe_id}", responses=NOT_FOUND)
def remove_from_plan(
    recipe_id: int, engine: DatabaseEngine
) -> list[PlannedRecipeResponse]:
    """Take a recipe off the plan, if it's on it. Answers with the plan."""
    storage.remove_from_plan(engine, recipe_id)
    return get_plan(engine)


NOT_PLANNED: dict[int | str, dict[str, Any]] = {
    404: {"description": "No recipe has this ID, or it isn't planned."}
}


@api.post("/plan/recipes/{recipe_id}/restore", responses=NOT_PLANNED)
def restore_to_plan(
    recipe_id: int, engine: DatabaseEngine
) -> list[PlannedRecipeResponse]:
    """Undo taking a recipe off the plan. Answers with the plan."""
    storage.restore_to_plan(engine, recipe_id)
    return get_plan(engine)


@api.patch(
    "/plan/recipes/{recipe_id}",
    responses=NOT_PLANNED,
)
def set_cooked(
    recipe_id: int, body: CookedBody, engine: DatabaseEngine
) -> list[PlannedRecipeResponse]:
    """Mark a recipe on the plan cooked, or not after all, which puts back the
    verdict it had before. Answers with the plan."""
    storage.set_cooked(engine, recipe_id, body.cooked)
    return get_plan(engine)


@api.delete("/plan/cooked")
def clear_cooked(engine: DatabaseEngine) -> list[PlannedRecipeResponse]:
    """Take the cooked recipes off the plan. Answers with the plan."""
    storage.clear_cooked(engine)
    return get_plan(engine)


@api.get("/shopping")
def get_shopping(engine: DatabaseEngine) -> ShoppingListResponse:
    """What to buy for the planned recipes not shopped for or cooked yet."""
    return ShoppingListResponse.model_validate(shopping.current_list(engine))


NO_INGREDIENT: dict[int | str, dict[str, Any]] = {
    404: {"description": "No ingredient has this ID."}
}


@api.put("/shopping/ticks/{ingredient_id}", responses=NO_INGREDIENT)
def set_tick(ingredient_id: int, engine: DatabaseEngine) -> ShoppingListResponse:
    """Tick an ingredient as one I don't need to buy. Answers with the list."""
    storage.set_tick(engine, ingredient_id)
    return get_shopping(engine)


@api.delete("/shopping/ticks/{ingredient_id}", responses=NO_INGREDIENT)
def remove_tick(ingredient_id: int, engine: DatabaseEngine) -> ShoppingListResponse:
    """Untick an ingredient. Answers with the list."""
    storage.remove_tick(engine, ingredient_id)
    return get_shopping(engine)


NO_ITEM: dict[int | str, dict[str, Any]] = {
    404: {"description": "Nothing I added to the list has this ID."}
}


@api.post("/shopping/items")
def add_own_item(body: NameBody, engine: DatabaseEngine) -> ShoppingListResponse:
    """Put something that isn't from a recipe on the list. Answers with the list."""
    storage.add_own_item(engine, body.name)
    return get_shopping(engine)


@api.patch("/shopping/items/{item_id}", responses=NO_ITEM)
def tick_own_item(
    item_id: int, body: TickedBody, engine: DatabaseEngine
) -> ShoppingListResponse:
    """Tick something I added, or untick it. Answers with the list."""
    storage.tick_own_item(engine, item_id, body.ticked)
    return get_shopping(engine)


@api.delete("/shopping/items/{item_id}")
def remove_own_item(item_id: int, engine: DatabaseEngine) -> ShoppingListResponse:
    """Take something I added off the list. Answers with the list."""
    storage.remove_own_item(engine, item_id)
    return get_shopping(engine)


@api.post("/shopping/done")
def done_shopping(
    body: DoneShoppingBody, engine: DatabaseEngine
) -> DoneShoppingResponse:
    """Finish the shop: mark its recipes as shopped for, and start the next list with
    what isn't ticked, or empty. Answers with the plan, and when, to undo it by."""
    done_at = shopping.done_shopping(engine, keep=body.keep)
    return DoneShoppingResponse(done_at=done_at, plan=get_plan(engine))


@api.delete("/shopping/done/{done_at}")
def undo_done_shopping(
    done_at: datetime, engine: DatabaseEngine
) -> list[PlannedRecipeResponse]:
    """Undo the "Done shopping" made then, bringing back its list and ticks. Answers
    with the plan."""
    storage.undo_done_shopping(engine, done_at)
    return get_plan(engine)


@api.put("/ingredients/{ingredient_id}/merge", responses=NO_INGREDIENT)
def merge_ingredient(
    ingredient_id: int, body: NameBody, engine: DatabaseEngine
) -> ShoppingListResponse:
    """Show an ingredient on the list under another name: merged into the one with
    that name, made if there isn't one. Answers with the list."""
    storage.merge_ingredient(engine, ingredient_id, body.name)
    return get_shopping(engine)


@api.delete("/ingredients/{ingredient_id}/merge", responses=NO_INGREDIENT)
def unmerge_ingredients(
    ingredient_id: int, engine: DatabaseEngine
) -> ShoppingListResponse:
    """Undo the merges into an ingredient on the list, so each shows under the name
    it was read as. Answers with the list."""
    storage.unmerge_ingredients(engine, ingredient_id)
    return get_shopping(engine)


@app.exception_handler(storage.NoSuchRecipeError)
def no_such_recipe(_request: Request, error: storage.NoSuchRecipeError) -> JSONResponse:
    # The same shape as FastAPI's own errors.
    return JSONResponse({"detail": f"No recipe has the ID {error}."}, status_code=404)


@app.exception_handler(storage.NotOnPlanError)
def not_on_plan(_request: Request, error: storage.NotOnPlanError) -> JSONResponse:
    return JSONResponse(
        {"detail": f"The recipe with the ID {error} isn't on the plan."},
        status_code=404,
    )


@app.exception_handler(storage.NoSuchIngredientError)
def no_such_ingredient(
    _request: Request, error: storage.NoSuchIngredientError
) -> JSONResponse:
    return JSONResponse(
        {"detail": f"No ingredient has the ID {error}."}, status_code=404
    )


@app.exception_handler(storage.NoSuchItemError)
def no_such_item(_request: Request, error: storage.NoSuchItemError) -> JSONResponse:
    return JSONResponse(
        {"detail": f"Nothing on the list has the ID {error}."}, status_code=404
    )


@app.exception_handler(storage.HasIngredientsError)
def has_ingredients(
    _request: Request, error: storage.HasIngredientsError
) -> JSONResponse:
    return JSONResponse(
        {"detail": f"The recipe with the ID {error} came with its ingredients."},
        status_code=409,
    )


app.include_router(api)
