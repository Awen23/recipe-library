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
from fastapi import Depends, FastAPI, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy import Engine

from recipes import storage
from recipes.models import Interest, Ratings, RecipeSummary, Sort, Verdict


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


class RatingsResponse(BaseModel):
    interest: Interest | None
    verdict: Verdict | None
    updated_at: datetime  # UTC

    @classmethod
    def of(cls, ratings: Ratings) -> RatingsResponse:
        return cls(
            interest=ratings.interest,
            verdict=ratings.verdict,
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
    has_ingredients: bool | None = None
    include_not_for_me: bool = False
    sort: Sort = "name"
    descending: bool = False


class RecipeSummaryResponse(BaseModel):
    id: int
    name: str
    video_id: str
    video_title: str
    channel: str
    thumbnail_url: str
    start_seconds: int | None  # null when it isn't known
    interest: Interest | None
    verdict: Verdict | None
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
            start_seconds=recipe.start_seconds,
            interest=recipe.interest,
            verdict=recipe.verdict,
            has_ingredients=recipe.has_ingredients,
        )


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"description": "No recipe has this ID."}
}


@app.get("/recipes")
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
        has_ingredients=filters.has_ingredients,
        include_not_for_me=filters.include_not_for_me,
        sort=filters.sort,
        descending=filters.descending,
    )
    return [RecipeSummaryResponse.of(recipe) for recipe in found]


@app.put("/recipes/{recipe_id}/interest", responses=NOT_FOUND)
def set_interest(
    recipe_id: int, body: InterestBody, engine: DatabaseEngine
) -> RatingsResponse:
    """Set how interested I am in a recipe before cooking it, or clear it with
    null. "not_for_me" hides it from the library."""
    return RatingsResponse.of(storage.set_interest(engine, recipe_id, body.interest))


@app.put("/recipes/{recipe_id}/verdict", responses=NOT_FOUND)
def set_verdict(
    recipe_id: int, body: VerdictBody, engine: DatabaseEngine
) -> RatingsResponse:
    """Set how often I'd cook a recipe again after cooking it, or clear it with
    null."""
    return RatingsResponse.of(storage.set_verdict(engine, recipe_id, body.verdict))


@app.exception_handler(storage.NoSuchRecipeError)
def no_such_recipe(_request: Request, error: storage.NoSuchRecipeError) -> JSONResponse:
    # The same shape as FastAPI's own errors.
    return JSONResponse({"detail": f"No recipe has the ID {error}."}, status_code=404)
