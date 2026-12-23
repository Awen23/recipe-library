"""The HTTP API, called the way the UI will call it."""

import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select

from recipes.ai import Claude
from recipes.building import read_ingredients
from recipes.entrypoints.api import app
from recipes.storage import recipes

from fakes import FakeClaudeApi


@pytest.fixture
def client(split: Engine) -> Iterator[TestClient]:
    """The app, on the database `split` set up: `DATABASE_URL` points at it. The
    `with` runs the app's startup and shutdown."""
    with TestClient(app) as client:
        yield client


def recipe_id(engine: Engine, name: str) -> int:
    with engine.connect() as connection:
        found = connection.scalar(select(recipes.c.id).where(recipes.c.name == name))
    assert found is not None, name
    return found


def test_listing_answers_with_each_recipes_summary(
    client: TestClient, split: Engine
) -> None:
    """Its description has no timestamps, so where it starts isn't known."""
    response = client.get("/api/recipes", params={"search": "sausage"})

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": recipe_id(split, "Spicy seitan sausage"),
            "name": "Spicy seitan sausage",
            "video_id": "eG0tXlljTtI",
            "video_title": (
                "One bowl, No knead, Spicy Seitan Sausage Recipe. Easy! Pepperoni. "
                "Chorizo. Vegan. ヴィーガン・ソーセージ 麵筋香腸"
            ),
            "channel": "A Japanese Vegan's Kitchen CH",
            "thumbnail_url": "https://i.ytimg.com/vi/eG0tXlljTtI/mqdefault.jpg",
            "embeddable": False,  # its creator turned embedding off
            "start_seconds": None,
            "recipes_in_video": 1,
            "interest": None,
            "verdict": None,
            "starred": False,
            "notes": None,
            "has_ingredients": False,
        }
    ]


def test_a_list_filter_is_given_by_repeating_it(
    client: TestClient, split: Engine
) -> None:
    for name, interest in [
        ("Overnight oats", "want_to_cook"),
        ("Raspberry oat bars", "curious"),
        ("Tofu enchiladas", "not_for_me"),
    ]:
        client.put(
            f"/api/recipes/{recipe_id(split, name)}/interest",
            json={"interest": interest},
        )

    response = client.get(
        "/api/recipes", params=[("interest", "want_to_cook"), ("interest", "curious")]
    )

    assert response.status_code == 200
    assert [recipe["name"] for recipe in response.json()] == [
        "Overnight oats",
        "Raspberry oat bars",
    ]


def test_not_for_me_recipes_are_left_out_unless_asked_for(
    client: TestClient, split: Engine
) -> None:
    enchiladas = recipe_id(split, "Tofu enchiladas")
    client.put(f"/api/recipes/{enchiladas}/interest", json={"interest": "not_for_me"})

    left_out = client.get("/api/recipes").json()
    included = client.get("/api/recipes", params={"include_not_for_me": "true"}).json()

    assert enchiladas not in [recipe["id"] for recipe in left_out]
    assert enchiladas in [recipe["id"] for recipe in included]


def test_the_rating_filters_reach_find_recipes(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/recipes/{oats}/verdict", json={"verdict": "regularly"})

    for params in [{"verdict": "regularly"}, {"cooked": "true"}, {"rated": "true"}]:
        response = client.get("/api/recipes", params=params)
        assert response.status_code == 200
        assert [recipe["id"] for recipe in response.json()] == [oats], params


def test_the_rated_filter_reaches_find_recipes(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/recipes/{oats}/interest", json={"interest": "curious"})

    response = client.get("/api/recipes", params={"rated": "false"})

    assert response.status_code == 200
    assert oats not in [recipe["id"] for recipe in response.json()]
    assert len(response.json()) == 13


def test_the_starred_filter_reaches_find_recipes(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    response = client.put(f"/api/recipes/{oats}/starred", json={"starred": True})
    assert response.json()["starred"] is True

    starred = client.get("/api/recipes", params={"starred": "true"})

    assert [recipe["id"] for recipe in starred.json()] == [oats]
    assert starred.json()[0]["starred"] is True


def test_a_star_can_be_taken_off(client: TestClient, split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/recipes/{oats}/starred", json={"starred": True})

    response = client.put(f"/api/recipes/{oats}/starred", json={"starred": False})

    assert response.json()["starred"] is False
    assert client.get(f"/api/recipes/{oats}").json()["starred"] is False


def test_the_ingredients_filter_reaches_find_recipes(client: TestClient) -> None:
    """These recipes are split but not filled in, so none has ingredients yet."""
    without = client.get("/api/recipes", params={"has_ingredients": "false"})
    with_them = client.get("/api/recipes", params={"has_ingredients": "true"})

    assert (without.status_code, with_them.status_code) == (200, 200)
    assert (len(without.json()), with_them.json()) == (14, [])


def test_recipes_can_be_sorted_backwards(client: TestClient) -> None:
    forwards = client.get("/api/recipes", params={"sort": "name"}).json()
    backwards = client.get(
        "/api/recipes", params={"sort": "name", "descending": "true"}
    ).json()

    assert len(forwards) == 14
    assert backwards == forwards[::-1]


@pytest.mark.parametrize(
    "params",
    [{"serach": "tofu"}, {"sort": "rating"}, {"interest": "5 stars"}],
    ids=str,
)
def test_a_filter_that_isnt_known_is_refused(
    client: TestClient, params: dict[str, str]
) -> None:
    """Not from the data: a misspelt filter, a made-up sort and a made-up level."""
    response = client.get("/api/recipes", params=params)

    assert response.status_code == 422


def test_setting_interest_answers_with_the_ratings(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")

    response = client.put(f"/api/recipes/{oats}/interest", json={"interest": "curious"})

    assert response.status_code == 200
    body = response.json()
    assert (body["interest"], body["verdict"]) == ("curious", None)


def test_interest_can_be_cleared_with_null(client: TestClient, split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/recipes/{oats}/interest", json={"interest": "not_for_me"})

    response = client.put(f"/api/recipes/{oats}/interest", json={"interest": None})

    assert response.json()["interest"] is None


def test_a_verdict_keeps_the_interest(client: TestClient, split: Engine) -> None:
    bars = recipe_id(split, "Raspberry oat bars")
    client.put(f"/api/recipes/{bars}/interest", json={"interest": "want_to_cook"})

    response = client.put(f"/api/recipes/{bars}/verdict", json={"verdict": "regularly"})

    body = response.json()
    assert (body["interest"], body["verdict"]) == ("want_to_cook", "regularly")


def test_a_verdict_can_be_cleared_with_null(client: TestClient, split: Engine) -> None:
    bars = recipe_id(split, "Raspberry oat bars")
    client.put(f"/api/recipes/{bars}/verdict", json={"verdict": "not_again"})

    response = client.put(f"/api/recipes/{bars}/verdict", json={"verdict": None})

    assert response.json()["verdict"] is None


def test_notes_show_in_a_recipes_details(client: TestClient, split: Engine) -> None:
    """Not from the data: made-up notes."""
    bars = recipe_id(split, "Raspberry oat bars")

    response = client.put(f"/api/recipes/{bars}/notes", json={"notes": "Too sweet"})

    assert response.json()["notes"] == "Too sweet"
    assert client.get(f"/api/recipes/{bars}").json()["notes"] == "Too sweet"
    [listed] = client.get(
        "/api/recipes", params={"search": "Raspberry oat bars"}
    ).json()
    assert listed["notes"] == "Too sweet"


def test_notes_can_be_cleared_with_null(client: TestClient, split: Engine) -> None:
    """Not from the data: made-up notes."""
    bars = recipe_id(split, "Raspberry oat bars")
    client.put(f"/api/recipes/{bars}/notes", json={"notes": "Too sweet"})

    response = client.put(f"/api/recipes/{bars}/notes", json={"notes": None})

    assert response.json()["notes"] is None


def test_notes_longer_than_2000_characters_are_refused(
    client: TestClient, split: Engine
) -> None:
    """Not from the data: made-up notes, one character too long."""
    bars = recipe_id(split, "Raspberry oat bars")

    response = client.put(f"/api/recipes/{bars}/notes", json={"notes": "a" * 2001})

    assert response.status_code == 422
    assert client.get(f"/api/recipes/{bars}").json()["notes"] is None


def test_spaces_around_notes_dont_count_towards_their_length(
    client: TestClient, split: Engine
) -> None:
    """Not from the data: made-up notes, as long as they can be, then a new line."""
    bars = recipe_id(split, "Raspberry oat bars")

    response = client.put(
        f"/api/recipes/{bars}/notes", json={"notes": "a" * 2000 + "\n"}
    )

    assert response.json()["notes"] == "a" * 2000


@pytest.mark.parametrize(
    ("rating", "body"),
    [("interest", {"interest": "5 stars"}), ("verdict", {"verdict": "loved it"})],
    ids=str,
)
def test_a_rating_that_isnt_one_of_its_levels_is_refused(
    client: TestClient, split: Engine, rating: str, body: dict[str, str]
) -> None:
    """Not from the data: made-up levels."""
    oats = recipe_id(split, "Overnight oats")

    response = client.put(f"/api/recipes/{oats}/{rating}", json=body)

    assert response.status_code == 422


def test_a_rating_must_be_given_even_to_clear_it(
    client: TestClient, split: Engine
) -> None:
    """Not from the data: a body without its field, so a typo can't clear a
    rating."""
    oats = recipe_id(split, "Overnight oats")

    response = client.put(f"/api/recipes/{oats}/interest", json={"intrest": "curious"})

    assert response.status_code == 422


def test_rating_a_recipe_that_isnt_stored_is_not_found(client: TestClient) -> None:
    """Not from the data: an ID no recipe has."""
    response = client.put("/api/recipes/9999/verdict", json={"verdict": "regularly"})

    assert response.status_code == 404
    assert response.json() == {"detail": "No recipe has the ID 9999."}


def test_the_app_wont_start_on_an_old_database(
    engine: Engine, alembic_config: Config
) -> None:
    """Not from the data: the database is a migration behind."""
    command.downgrade(alembic_config, "-1")

    with pytest.raises(RuntimeError, match="alembic upgrade head"), TestClient(app):
        pass


def test_a_recipes_details_have_its_lines(client: TestClient, split: Engine) -> None:
    """Split but not filled in, so no lines were looked for yet."""
    sausage = recipe_id(split, "Spicy seitan sausage")

    response = client.get(f"/api/recipes/{sausage}")

    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Spicy seitan sausage"
    assert (body["ingredients"], body["method"], body["source"]) == (None, None, None)


def test_details_of_a_recipe_that_isnt_stored_are_not_found(client: TestClient) -> None:
    """Not from the data: an ID no recipe has."""
    response = client.get("/api/recipes/9999")

    assert response.status_code == 404


def test_the_plan_starts_empty(client: TestClient) -> None:
    assert client.get("/api/plan").json() == []


def test_adding_to_the_plan_answers_with_the_plan(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")

    response = client.put(f"/api/plan/recipes/{oats}")

    assert response.status_code == 200
    [planned] = response.json()
    assert (planned["id"], planned["name"], planned["cooked_at"]) == (
        oats,
        "Overnight oats",
        None,
    )
    assert client.get("/api/plan").json() == response.json()


def test_adding_twice_leaves_the_recipe_on_once(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/plan/recipes/{oats}")

    assert len(client.put(f"/api/plan/recipes/{oats}").json()) == 1


def test_a_recipe_can_be_removed_from_the_plan(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/plan/recipes/{oats}")

    assert client.delete(f"/api/plan/recipes/{oats}").json() == []
    assert client.delete(f"/api/plan/recipes/{oats}").status_code == 200


def test_a_planned_recipe_can_be_marked_cooked_and_back(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/plan/recipes/{oats}")

    [planned] = client.patch(f"/api/plan/recipes/{oats}", json={"cooked": True}).json()

    assert planned["cooked_at"] is not None
    [planned] = client.patch(f"/api/plan/recipes/{oats}", json={"cooked": False}).json()
    assert planned["cooked_at"] is None


def test_a_verdict_marks_a_planned_recipe_cooked(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/plan/recipes/{oats}")

    client.put(f"/api/recipes/{oats}/verdict", json={"verdict": "regularly"})

    [planned] = client.get("/api/plan").json()
    assert (planned["verdict"], planned["cooked_at"] is not None) == (
        "regularly",
        True,
    )


def test_marking_a_recipe_not_on_the_plan_is_not_found(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")

    response = client.patch(f"/api/plan/recipes/{oats}", json={"cooked": True})

    assert response.status_code == 404
    assert response.json() == {
        "detail": f"The recipe with the ID {oats} isn't on the plan."
    }


def test_planning_a_recipe_that_isnt_stored_is_not_found(client: TestClient) -> None:
    """Not from the data: an ID no recipe has."""
    assert client.put("/api/plan/recipes/9999").status_code == 404
    assert client.delete("/api/plan/recipes/9999").status_code == 404


def test_clearing_cooked_leaves_the_rest(client: TestClient, split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    bars = recipe_id(split, "Raspberry oat bars")
    client.put(f"/api/plan/recipes/{oats}")
    client.put(f"/api/plan/recipes/{bars}")
    client.patch(f"/api/plan/recipes/{oats}", json={"cooked": True})

    left = client.delete("/api/plan/cooked").json()

    assert [planned["name"] for planned in left] == ["Raspberry oat bars"]


# The UI's tests answer as the API does, with what it sends for the fixtures.
UI_TEST_DIR = Path(__file__).parents[2] / "web" / "src" / "test"


def test_stats_count_the_library(client: TestClient, split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    client.put(f"/api/recipes/{oats}/verdict", json={"verdict": "regularly"})
    bars = recipe_id(split, "Raspberry oat bars")
    client.put(f"/api/recipes/{bars}/interest", json={"interest": "curious"})

    stats = client.get("/api/stats").json()
    with_curious = client.get("/api/stats", params={"include_curious": True}).json()

    assert stats["cooked"] == 1
    assert stats["recipes"] == 14
    assert stats["counted"] == 13  # all but the curious bars
    assert with_curious["counted"] == 14
    assert {"interest": "curious", "count": 1} in stats["interests"]
    assert stats["verdicts"][0] == {"verdict": "regularly", "count": 1}


def test_a_stats_choice_that_isnt_known_is_refused(client: TestClient) -> None:
    response = client.get("/api/stats", params={"include_starred": True})

    assert response.status_code == 422


def test_the_uis_list_is_what_the_api_sends(filled: Engine) -> None:
    with TestClient(app) as client:
        _check_ui_test_data("recipes.json", client.get("/api/recipes").json())


def test_the_uis_details_are_what_the_api_sends(filled: Engine) -> None:
    with TestClient(app) as client:
        listed = client.get("/api/recipes").json()
        sent = [client.get(f"/api/recipes/{r['id']}").json() for r in listed]
    _check_ui_test_data("recipe-details.json", sent)


def test_the_uis_stats_are_what_the_api_sends(filled: Engine) -> None:
    """With a few recipes rated, so no count is all zeros."""
    with TestClient(app) as client:
        for name, kind, value in [
            ("Overnight oats", "verdict", "regularly"),
            ("Overnight oats", "starred", True),
            ("Tofu enchiladas", "verdict", "with_changes"),
            ("Raspberry oat bars", "interest", "curious"),
            ("Overnight focaccia", "interest", "want_to_cook"),
            ("Spicy seitan sausage", "interest", "not_for_me"),
        ]:
            id_ = recipe_id(filled, name)
            client.put(f"/api/recipes/{id_}/{kind}", json={kind: value})
        _check_ui_test_data("stats.json", client.get("/api/stats").json())


def test_the_uis_plan_is_what_the_api_sends(filled: Engine) -> None:
    """Oats were cooked before planning, so they're still to cook; the enchiladas
    were cooked since."""
    with TestClient(app) as client:
        oats = recipe_id(filled, "Overnight oats")
        client.put(f"/api/recipes/{oats}/verdict", json={"verdict": "regularly"})
        for name in ["Overnight oats", "Tofu enchiladas", "Raspberry oat bars"]:
            client.put(f"/api/plan/recipes/{recipe_id(filled, name)}")
        enchiladas = recipe_id(filled, "Tofu enchiladas")
        client.put(f"/api/recipes/{enchiladas}/verdict", json={"verdict": "regularly"})
        sent = client.get("/api/plan").json()
    # Times change each run, so the UI's copy has fixed ones.
    for planned, added in zip(
        sent,
        ["2026-12-11T18:00:00", "2026-12-11T18:01:00", "2026-12-11T18:02:00"],
        strict=True,
    ):
        planned["added_at"] = added
        if planned["cooked_at"]:
            planned["cooked_at"] = "2026-12-12T19:30:00"
    _check_ui_test_data("plan.json", sent)


@pytest.fixture
def read(filled: Engine) -> Engine:
    """The fixture recipes, with Claude's real readings of their ingredients."""
    with Claude("test-key", transport=FakeClaudeApi().transport) as claude:
        read_ingredients(filled, claude)
    return filled


def item(shopping: dict[str, Any], name: str) -> dict[str, Any]:
    [found] = [i for i in shopping["items"] if i["name"] == name]
    return found


def test_the_shopping_list_starts_empty(read: Engine) -> None:
    with TestClient(app) as client:
        assert client.get("/api/shopping").json() == {
            "items": [],
            "own_items": [],
            "recipes": [],
            "without_ingredients": [],
        }


def test_the_shopping_list_adds_up_the_planned_recipes(read: Engine) -> None:
    with TestClient(app) as client:
        for name in ["Peanut sweet potato stew", "Hearty vegan lasagne"]:
            client.put(f"/api/plan/recipes/{recipe_id(read, name)}")

        shopping = client.get("/api/shopping").json()

    assert item(shopping, "Garlic")["amount"] == "9 cloves"
    assert [use["amount"] for use in item(shopping, "Garlic")["recipes"]] == [
        "6 cloves",
        "3 cloves",
    ]


def test_ticks_answer_with_the_list(read: Engine) -> None:
    with TestClient(app) as client:
        client.put(f"/api/plan/recipes/{recipe_id(read, 'Overnight oats')}")
        oats = client.get("/api/shopping").json()["items"][0]
        path = f"/api/shopping/ticks/{oats['ingredient_id']}"

        ticked = client.put(path)
        unticked = client.delete(path)

    assert item(ticked.json(), oats["name"])["ticked"] is True
    assert item(unticked.json(), oats["name"])["ticked"] is False


def test_ticking_an_ingredient_that_isnt_stored_is_not_found(read: Engine) -> None:
    with TestClient(app) as client:
        response = client.put("/api/shopping/ticks/9999")

    assert response.status_code == 404
    assert response.json() == {"detail": "No ingredient has the ID 9999."}


def test_what_i_add_to_the_list_can_be_ticked_and_removed(
    client: TestClient, split: Engine
) -> None:
    [milk] = client.post("/api/shopping/items", json={"name": " milk "}).json()[
        "own_items"
    ]
    path = f"/api/shopping/items/{milk['id']}"

    ticked = client.patch(path, json={"ticked": True}).json()
    removed = client.delete(path).json()

    assert milk["name"] == "milk"
    assert ticked["own_items"][0]["ticked"] is True
    assert removed["own_items"] == []
    assert client.patch(path, json={"ticked": True}).status_code == 404


def test_done_shopping_answers_with_the_plan_and_can_be_undone(read: Engine) -> None:
    with TestClient(app) as client:
        client.put(f"/api/plan/recipes/{recipe_id(read, 'Overnight oats')}")
        before = client.get("/api/shopping").json()

        done = client.post("/api/shopping/done", json={"keep": True}).json()
        after = client.get("/api/shopping").json()
        undone = client.delete(f"/api/shopping/done/{done['done_at']}").json()

        assert done["plan"][0]["shopped_at"] is not None
        assert after["items"] == []
        assert all(kept["kept"] for kept in after["own_items"])
        assert undone[0]["shopped_at"] is None
        assert client.get("/api/shopping").json() == before


def test_taking_a_recipe_off_the_plan_can_be_undone(
    client: TestClient, split: Engine
) -> None:
    oats = recipe_id(split, "Overnight oats")
    [planned] = client.put(f"/api/plan/recipes/{oats}").json()
    client.delete(f"/api/plan/recipes/{oats}")

    assert client.post(f"/api/plan/recipes/{oats}/restore").json() == [planned]
    bars = recipe_id(split, "Raspberry oat bars")
    assert client.post(f"/api/plan/recipes/{bars}/restore").status_code == 404


def test_a_recipe_without_ingredients_can_be_given_some(read: Engine) -> None:
    """Blank lines are dropped, and no lines clears them."""
    sausage = recipe_id(read, "Spicy seitan sausage")
    path = f"/api/recipes/{sausage}/ingredients"
    with TestClient(app) as client:
        client.put(f"/api/plan/recipes/{sausage}")

        written = client.put(path, json={"lines": ["2 garlic cloves", " ", "salt"]})
        shopping = client.get("/api/shopping").json()
        cleared = client.put(path, json={"lines": []}).json()
        after = client.get("/api/shopping").json()

    assert [line["text"] for line in written.json()["ingredients"]] == [
        "2 garlic cloves",
        "salt",
    ]
    assert written.json()["ingredients_by_me"] is True
    assert item(shopping, "Garlic")["amount"] == "2 cloves"
    assert shopping["without_ingredients"] == []
    assert (cleared["ingredients"], cleared["ingredients_by_me"]) == (None, False)
    assert [r["id"] for r in after["without_ingredients"]] == [sausage]


def test_a_recipe_that_came_with_ingredients_keeps_them(read: Engine) -> None:
    oats = recipe_id(read, "Overnight oats")
    with TestClient(app) as client:
        response = client.put(
            f"/api/recipes/{oats}/ingredients", json={"lines": ["1 egg"]}
        )

    assert response.status_code == 409


def test_renaming_an_ingredient_merges_it(read: Engine) -> None:
    with TestClient(app) as client:
        client.put(f"/api/plan/recipes/{recipe_id(read, 'Overnight oats')}")
        oats = client.get("/api/shopping").json()["items"][0]
        path = f"/api/ingredients/{oats['ingredient_id']}/merge"

        renamed = client.put(path, json={"name": "  Porridge oats "}).json()
        shown = item(renamed, "Porridge oats")["ingredient_id"]
        undone = client.delete(f"/api/ingredients/{shown}/merge").json()

    assert oats["name"] not in [i["name"] for i in renamed["items"]]
    assert oats["name"] in [i["name"] for i in undone["items"]]


def test_a_blank_name_is_refused(read: Engine) -> None:
    with TestClient(app) as client:
        response = client.put("/api/ingredients/1/merge", json={"name": "  "})

    assert response.status_code == 422


def test_the_uis_shopping_list_is_what_the_api_sends(read: Engine) -> None:
    """Two recipes that share garlic, one with optional toppings, one with no
    ingredient lines, two ticks, and something added and something kept."""
    with TestClient(app) as client:
        client.post("/api/shopping/items", json={"name": "Milk"})
        client.post("/api/shopping/done", json={"keep": True})
        for name in [
            "Peanut sweet potato stew",
            "Hearty vegan lasagne",
            "Spicy seitan sausage",
        ]:
            client.put(f"/api/plan/recipes/{recipe_id(read, name)}")
        shopping = client.get("/api/shopping").json()
        for name in ["Garlic", "Chickpeas"]:
            ingredient = item(shopping, name)["ingredient_id"]
            client.put(f"/api/shopping/ticks/{ingredient}")
        client.post("/api/shopping/items", json={"name": "bin bags"})
        _check_ui_test_data("shopping.json", client.get("/api/shopping").json())


def _check_ui_test_data(name: str, sent: object) -> None:
    """Rewrite it after changing the API with `UPDATE_UI_TEST_DATA=1 pytest`."""
    path = UI_TEST_DIR / name
    if os.environ.get("UPDATE_UI_TEST_DATA"):
        text = json.dumps(sent, indent=2, ensure_ascii=False) + "\n"
        path.write_text(text, encoding="utf-8")
    assert json.loads(path.read_text(encoding="utf-8")) == sent
