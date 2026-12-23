"""Reading each recipe's ingredient lines at build, from Claude's real answers."""

import httpx2
import pytest
from sqlalchemy import Engine, func, select

from recipes.ai import AIKeyError, Claude
from recipes.building import ReadSummary, read_ingredients
from recipes.storage import ingredients, recipe_ingredients, recipes_to_read

from fakes import FakeClaudeApi, read_fixture


@pytest.fixture
def fake_claude() -> FakeClaudeApi:
    return FakeClaudeApi()


def read(engine: Engine, fake: FakeClaudeApi) -> ReadSummary:
    with Claude("test-key", transport=fake.transport) as claude:
        return read_ingredients(engine, claude)


def amounts(engine: Engine, name: str) -> list[tuple[float | None, str | None]]:
    """Each reading of the ingredient called `name`, as (amount, unit)."""
    query = (
        select(recipe_ingredients.c.amount, recipe_ingredients.c.unit)
        .join(ingredients)
        .where(ingredients.c.name == name)
        .order_by(recipe_ingredients.c.id)
    )
    with engine.connect() as connection:
        return [tuple(row) for row in connection.execute(query)]  # type: ignore[misc]


def test_every_recipe_with_ingredients_is_read(
    filled: Engine, fake_claude: FakeClaudeApi
) -> None:
    summary = read(filled, fake_claude)

    assert (summary.recipes, summary.failed) == (13, {})
    assert summary.input_tokens > 0 and summary.output_tokens > 0
    assert recipes_to_read(filled) == []
    # Three cloves in the lasagne, six in the stew, and so on, as one ingredient.
    assert (3, "clove") in amounts(filled, "Garlic")
    assert (6, "clove") in amounts(filled, "Garlic")


def test_reading_again_asks_nothing(filled: Engine, fake_claude: FakeClaudeApi) -> None:
    read(filled, fake_claude)
    asked = len(fake_claude.requests)

    summary = read(filled, fake_claude)

    assert summary.recipes == 0
    assert len(fake_claude.requests) == asked


def test_a_recipe_claude_couldnt_answer_about_is_left_for_the_next_build(
    filled: Engine, fake_claude: FakeClaudeApi
) -> None:
    """Not from the data: the error follows the shape in Anthropic's error docs."""
    first = recipes_to_read(filled)[0]
    error = {
        "type": "error",
        "error": {"type": "invalid_request_error", "message": "x"},
    }
    fake_claude.queue.append(httpx2.Response(400, json=error))

    summary = read(filled, fake_claude)

    assert list(summary.failed) == [f"recipe {first.id} ({first.name})"]
    assert [recipe.id for recipe in recipes_to_read(filled)] == [first.id]


def test_a_recipe_claude_declined_is_marked_read_with_nothing_to_buy(
    filled: Engine, fake_claude: FakeClaudeApi
) -> None:
    """Not from the data: no recipe has been refused, so this reply is made up."""
    first = recipes_to_read(filled)[0]
    refusal = {**read_fixture("claude_ingredients_replies.json")[first.name]}
    refusal |= {"content": [], "stop_reason": "refusal"}
    fake_claude.queue.append(httpx2.Response(200, json=refusal))

    summary = read(filled, fake_claude)

    assert (summary.declined, summary.failed) == ([first], {})
    assert first.id not in [recipe.id for recipe in recipes_to_read(filled)]
    with filled.connect() as connection:
        stored = connection.scalar(
            select(func.count())
            .select_from(recipe_ingredients)
            .where(recipe_ingredients.c.recipe_id == first.id)
        )
    assert stored == 0


def test_a_rejected_api_key_stops_reading(
    filled: Engine, fake_claude: FakeClaudeApi
) -> None:
    error = {
        "type": "error",
        "error": {"type": "authentication_error", "message": "invalid x-api-key"},
    }
    fake_claude.queue.append(httpx2.Response(401, json=error))

    with pytest.raises(AIKeyError):
        read(filled, fake_claude)


def test_the_rate_limit_stops_reading(
    filled: Engine, fake_claude: FakeClaudeApi
) -> None:
    """Not from the data: the error follows the shape in Anthropic's error docs. The
    SDK tries three times before giving up."""
    error = {"type": "error", "error": {"type": "rate_limit_error", "message": "x"}}
    limited = httpx2.Response(429, json=error, headers={"retry-after": "0"})
    fake_claude.queue.extend([limited, limited, limited])

    summary = read(filled, fake_claude)

    assert summary.recipes == 0 and len(summary.failed) == 1
    assert len(recipes_to_read(filled)) == 13
