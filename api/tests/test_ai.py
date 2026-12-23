import json

import httpx2
import pytest

from recipes.ai import (
    INGREDIENTS_PROMPT,
    MODEL,
    SYSTEM_PROMPT,
    AIError,
    AIKeyError,
    AILine,
    Claude,
    VideoText,
)
from recipes.amounts import numbers_in
from recipes.chapters import parse_chapters

from fakes import FakeClaudeApi, read_fixture

MEAL_PREP_ID = "whr7iOKRXTA"  # a meal prep video with five recipes
MEAL_PREP_TITLE = read_fixture("videos.json")["items"][0]["snippet"]["title"]


def meal_prep_video(*, with_chapters: bool = True) -> VideoText:
    """The meal prep video, with its full description."""
    description = read_fixture("descriptions.json")[MEAL_PREP_ID]
    return VideoText(
        title=MEAL_PREP_TITLE,
        description=description,
        chapters=parse_chapters(description) if with_chapters else [],
        creator_comments=[],
    )


@pytest.fixture
def fake_claude() -> FakeClaudeApi:
    return FakeClaudeApi()


def find_recipes(fake: FakeClaudeApi, video: VideoText):  # type: ignore[no-untyped-def]
    with Claude("test-key", transport=fake.transport) as claude:
        return claude.find_recipes(video)


def test_finds_the_recipes_in_a_video(fake_claude: FakeClaudeApi) -> None:
    reply = find_recipes(fake_claude, meal_prep_video())

    assert reply.answer is not None
    assert [(r.name, r.chapter) for r in reply.answer.recipes] == [
        ("Overnight oats", 1),
        ("Mexican inspired salad", 2),
        ("Sticky lemon & garlic tofu", 3),
        ("Hearty vegan lasagne", 4),
        ("Raspberry oat bars", 5),
    ]
    assert (reply.stop_reason, reply.input_tokens, reply.output_tokens) == (
        "end_turn",
        3310,
        206,
    )


def test_sends_the_video_in_tags_with_numbered_chapters(
    fake_claude: FakeClaudeApi,
) -> None:
    find_recipes(fake_claude, meal_prep_video())

    body = json.loads(fake_claude.requests[0].content)
    assert body["model"] == MODEL
    assert body["system"] == SYSTEM_PROMPT
    message = body["messages"][0]["content"]
    assert message.startswith(
        f"<title>{MEAL_PREP_TITLE}</title>\n<chapters>\n0. [0:00] "
    )
    assert "<creator_comments>\n(none)\n</creator_comments>" in message
    assert fake_claude.requests[0].headers["Authorization"] == "Bearer test-key"


def test_chapters_the_video_doesnt_have_are_dropped(
    fake_claude: FakeClaudeApi,
) -> None:
    # The real reply names chapters 1-5, but this copy of the video has none.
    reply = find_recipes(fake_claude, meal_prep_video(with_chapters=False))

    assert reply.answer is not None
    assert [r.chapter for r in reply.answer.recipes] == [None] * 5


def test_a_refusal_leaves_no_answer(fake_claude: FakeClaudeApi) -> None:
    """Not from the data: no video has been refused, so this reply is made up."""
    refusal = {**read_fixture("claude_replies.json")[MEAL_PREP_ID]}
    refusal |= {
        "content": [{"type": "text", "text": "I can't help with that."}],
        "stop_reason": "refusal",
    }
    fake_claude.queue.append(httpx2.Response(200, json=refusal))

    reply = find_recipes(fake_claude, meal_prep_video())

    assert (reply.answer, reply.stop_reason) == (None, "refusal")


def test_a_cut_off_answer_raises_an_ai_error(fake_claude: FakeClaudeApi) -> None:
    """Not from the data: no answer has been cut off, so this reply is made up."""
    cut_off = {**read_fixture("claude_replies.json")[MEAL_PREP_ID]}
    cut_off |= {"content": [{"type": "text", "text": '{"reci'}]}
    cut_off |= {"stop_reason": "max_tokens"}
    fake_claude.queue.append(httpx2.Response(200, json=cut_off))

    with pytest.raises(AIError):
        find_recipes(fake_claude, meal_prep_video())


def test_an_api_error_raises_an_ai_error(fake_claude: FakeClaudeApi) -> None:
    """Not from the data: the error follows the shape in Anthropic's error docs."""
    error = {
        "type": "error",
        "error": {"type": "invalid_request_error", "message": "Bad request"},
    }
    fake_claude.queue.append(httpx2.Response(400, json=error))

    with pytest.raises(AIError):
        find_recipes(fake_claude, meal_prep_video())


def test_a_rejected_api_key_raises_an_ai_key_error(fake_claude: FakeClaudeApi) -> None:
    """Not from the data: the error follows the shape in Anthropic's error docs."""
    error = {
        "type": "error",
        "error": {"type": "authentication_error", "message": "invalid x-api-key"},
    }
    fake_claude.queue.append(httpx2.Response(401, json=error))

    with pytest.raises(AIKeyError):
        find_recipes(fake_claude, meal_prep_video())


def ingredients_reply(*ingredients: dict[str, object]) -> httpx2.Response:
    """A made-up reply to a request to read ingredient lines, in the shape of a real
    one."""
    reply = {**read_fixture("claude_replies.json")[MEAL_PREP_ID]}
    blank = {
        "amount": None,
        "max_amount": None,
        "unit": None,
        "size": None,
        "size_unit": None,
        "optional": False,
    }
    answer = {"ingredients": [blank | i for i in ingredients], "note": ""}
    reply["content"] = [{"type": "text", "text": json.dumps(answer)}]
    return httpx2.Response(200, json=reply)


LINES = [
    AILine(text="For the sauce", note=False),
    AILine(text="3 cloves garlic, minced", note=False),
    AILine(text="1 x 400 g tin chickpeas", note=False),
    AILine(text="*soaked overnight", note=True),
]


def read(fake: FakeClaudeApi, lines: list[AILine] = LINES):  # type: ignore[no-untyped-def]
    with Claude("test-key", transport=fake.transport) as claude:
        return claude.read_ingredients("Hummus", lines)


def test_sends_the_recipes_lines_numbered(fake_claude: FakeClaudeApi) -> None:
    fake_claude.queue.append(ingredients_reply())

    read(fake_claude)

    body = json.loads(fake_claude.requests[0].content)
    assert body["system"] == INGREDIENTS_PROMPT
    assert body["messages"][0]["content"] == (
        "<recipe>Hummus</recipe>\n<lines>\n0. For the sauce\n"
        "1. 3 cloves garlic, minced\n2. 1 x 400 g tin chickpeas\n"
        "3. *soaked overnight (note)\n</lines>"
    )


def test_reads_each_ingredient(fake_claude: FakeClaudeApi) -> None:
    fake_claude.queue.append(
        ingredients_reply(
            {"line": 1, "name": "Garlic", "amount": 3, "unit": "clove"},
            {"line": 2, "name": "Chickpeas", "amount": 1, "unit": "tin"}
            | {"size": 400, "size_unit": "g"},
        )
    )

    answer = read(fake_claude).answer

    assert answer is not None
    garlic, chickpeas = answer.ingredients
    assert (garlic.name, garlic.amount, garlic.unit) == ("Garlic", 3, "clove")
    assert (chickpeas.size, chickpeas.size_unit) == (400, "g")


def test_names_are_tidied_into_uk_names(fake_claude: FakeClaudeApi) -> None:
    fake_claude.queue.append(
        ingredients_reply(
            {"line": 1, "name": " cilantro "}, {"line": 2, "name": "garbanzo  BEANS"}
        )
    )

    answer = read(fake_claude).answer

    assert answer is not None
    assert [i.name for i in answer.ingredients] == ["Coriander", "Chickpeas"]


def test_what_the_schema_cant_rule_out_is_dropped(
    fake_claude: FakeClaudeApi,
) -> None:
    fake_claude.queue.append(
        ingredients_reply(
            {"line": 9, "name": "Salt"},  # a line the recipe doesn't have
            {"line": 1, "name": " "},
            # 4 isn't in the line, so neither is its unit; the size of 200 isn't either
            {"line": 2, "name": "Chickpeas", "amount": 4, "unit": "tin"}
            | {"size": 200, "size_unit": "g"},
        )
    )

    answer = read(fake_claude).answer

    assert answer is not None
    (chickpeas,) = answer.ingredients
    assert (chickpeas.amount, chickpeas.unit, chickpeas.size) == (None, None, None)


@pytest.mark.parametrize(
    ("text", "numbers"),
    [
        ("1/2 teaspoon salt", {0.5}),
        ("1 1/2 cups oats", {1, 0.5, 1.5}),
        ("1½ tbsp oyster sauce", {1, 0.5, 1.5}),
        ("⅓ tsp salt", {1 / 3}),
        ("1,5 dl mjölk", {1.5}),
        ("100g glass noodles (3.5oz)", {100, 3.5}),
        ("2-3 tbsp olive oil", {2, 3}),
        ("a bunch of coriander", {1}),
        ("1-1/2 cups flour", {1, 0.5, 1.5}),
        ("1\u20442 cup milk", {0.5}),
        ("1,000g flour", {1000}),
        (".5 tsp salt", {0.5}),
        ("1 (15.5 oz) can butter beans", {1, 15.5}),
        ("½ 19oz can chickpeas", {0.5, 19}),
        ("salt to taste", set()),
    ],
)
def test_finds_the_numbers_a_line_gives(text: str, numbers: set[float]) -> None:
    assert numbers_in(text) == numbers


def test_a_range_top_not_above_its_amount_is_dropped(
    fake_claude: FakeClaudeApi,
) -> None:
    lines = [AILine(text="2-3 tbsp olive oil", note=False)]
    fake_claude.queue.append(
        ingredients_reply(
            {"line": 0, "name": "Olive oil", "amount": 3, "max_amount": 2}
            | {"unit": "tbsp"}
        )
    )

    answer = read(fake_claude, lines).answer

    assert answer is not None
    assert answer.ingredients[0].max_amount is None


def test_one_of_a_counted_unit_is_kept_without_a_number(
    fake_claude: FakeClaudeApi,
) -> None:
    lines = [
        AILine(text="Pinch of salt", note=False),
        AILine(text="Splash of soy sauce", note=False),
    ]
    fake_claude.queue.append(
        ingredients_reply(
            {"line": 0, "name": "Salt", "amount": 1, "unit": "pinch"},
            {"line": 1, "name": "Soy sauce", "amount": 1, "unit": "tbsp"},
        )
    )

    answer = read(fake_claude, lines).answer

    assert answer is not None
    salt, soy = answer.ingredients
    assert (salt.amount, salt.unit) == (1, "pinch")
    assert (soy.amount, soy.unit) == (None, None)
