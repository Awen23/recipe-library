# Recipe Library: Spec

*What we're building, the phases it's built in, and the next phase in detail. How we work is in [CLAUDE.md](../CLAUDE.md).*

## 1. Overview
I save cooking videos to a YouTube playlist, and it's become a poor source of recipes: **it's too unruly to look through** when I want something to cook. Three main things make it unruly:
1. **Volume.** There are 436 videos, and YouTube loads them a page at a time with no search across what's inside them.
2. **Multi-recipe videos.** In a "4 recipes" video I may only care about one or two, and finding them again means scrubbing through.
3. **Mixed interest.** Some saved recipes I'd cook again, and some I'm only mildly curious about, all in one undifferentiated list.

**Goal:** a fast, searchable library, ideally with **one entry per recipe rather than per video**, where each entry deep-links to the moment the recipe starts (`https://youtu.be/<id>?t=<seconds>`).

I don't yet know what the data looks like, so the plan starts by finding out. Only the next phase is planned in detail. Later phases are shaped by what the earlier ones find.

## 2. Phases
1. **Understand the playlist.** Fetch it, and measure what's actually there: how recipes are split across videos, how Shorts differ, and where recipe details live. *(Done: findings in Section 4.)*
2. **Useful info for every recipe.** Split each video into its recipes, each with a name, a start time where there is one, and its ingredients and method wherever they can be found. Plain code does what it can, and AI does the parts Phase 1 showed plain code can't. *(Done: Section 5.)*
3. **Rating, sorting and search.** Everything the UI needs from the data. Rate my interest in each recipe before cooking it ("not for me" hides it, such as the recipes in a multi-recipe video I don't care about), and what I thought after cooking it, so the library can be filtered down to what I'd actually cook. Search over names and ingredients, in one function. Tidy what the library shows, such as videos that aren't recipes. *(Done: Section 6.)*
4. **The UI, run locally.** A React + TypeScript frontend for searching, filtering and rating the library, built on the API, so I can use it and see how the features feel. API routes the UI needs, such as a recipe's details, are added with it. The library is still refreshed with `recipes fetch` and `recipes build`. *(Planned in Section 7.)*
5. **Verdicts with changes, notes, and stars.** A verdict for "cook again, with changes", split from "special occasion", a notes field on each recipe for what wasn't great or what to change, and stars for what to make next. *(Planned in Section 8.)*
6. **Stats.** A page showing how much of the library I've cooked (overall and per video), and how many recipes have each interest and verdict. *(Planned in Section 9.)*
7. **A cooking plan, made by hand.** A rolling list of what I'm going to cook, by shop rather than by day or week, showing what's left to make. What I haven't shopped for yet is merged into one shopping list, to tick off what I have and what I've bought. *(Planned in Section 10.)*
8. **Access control, deployed.** Access control, so only I can change ratings or start a refresh, and routes to refresh the playlist in the background. Then the whole app is deployed to Fly.io, with backups of the database. It comes before the AI features, so they only run behind a login, and so the plan works from my phone.
9. **Chapters from a screenshot.** For a video that should be split but has no chapters in its description, upload a screenshot of YouTube's automatic chapters, and Claude reads the times and titles. After I check them, the video is split again, keeping the IDs and ratings of recipes that match. First, re-check whether an API returns automatic chapters, which would make the screenshot unnecessary.
10. **Tags.** Facts about each recipe to filter and sort by, estimated by Claude from its ingredients and method while building, and changeable by hand:
    - **Time:** minutes in all, and hands-on. Shown as "Under 30 min", and so on.
    - **Effort:** easy, medium or involved, from the number of steps, the techniques, and the pans and machines used.
    - **Protein:** grams per serving, with "High protein" above a threshold.
    - **Fruit and veg:** portions per serving, counted as 80 g each like the UK's 5 A Day.
    - **Servings,** which the per-serving numbers need.
    - Maybe also meal type, equipment (oven, blender, air fryer), one pot, and freezes well.

    A time the creator wrote ("ready in 20 minutes") wins over an estimate. A recipe without ingredients gets no tags. Each tag says who set it (`_by` is `ai` or `hand`, as for recipes), so building again never overwrites one I changed. Cards show the tags, filters narrow by them, and a recipe's details let me change them. Estimates are rough, so they're shown as such. When planning, research whether protein and portions should come from a food database (such as the UK's CoFID) with Claude only matching ingredients to it, rather than from Claude's own estimate. Also decide whether time and protein are columns, or rows in a tags table.
11. **AI suggestions for the plan.** Describe what I want to cook, and Claude fills the plan from the library, preferring recipes I've rated well and using the tags ("quick, high-protein dinners").

## 3. Later
Ideas deferred while we focus on the current phase. Added to as we discuss and defer things.
- **Spotting videos that aren't recipes** (a talk, a haul) in code or with AI. For now I rate them "not for me" by hand, which hides them.
- **Better names for recipes named after their video,** when the video is one dish Claude couldn't name.
- **Paging `GET /recipes`**, if the library gets too big to send in one response.
- **Refreshing the library from the app** (e.g. a "refresh playlist" button), instead of running a fetch command.
- **robots.txt:** check each site's before fetching its pages. Every link is one a creator chose, so for now they're fetched like a person following them would.
- **Links that failed** (a timeout, a busy site) are fetched once and not tried again.
- **Searchable ingredient names**, such as "chickpea" from "15 oz canned chickpeas (drained and rinsed)". Phase 3 searches the lines as written, so "pea" also finds chickpeas and peanuts, and "egg" finds "veggie". On SQLite it only ignores the case of A to Z, so "LÖK" doesn't find "lök", and accents must match, so "rosti" doesn't find "rösti". If that gets in the way, search could match the ingredient names Phase 7 reads out of the lines instead.
- **Ranked or typo-tolerant search:** SQLite's FTS5, or `pg_trgm` after a move to Postgres.
- **A dish made to go inside another** (meatballs for a meatball sub) is sometimes listed as two recipes. Splitting could merge them.
- **Recipe pages laid out as tables** (javligtgott.se, 2 pages): the name and amount are in separate cells, so most lines are lost when the page's text is read. Keeping each table row on one line would fix it.
- **Links to other videos** (YouTube, TikTok, Instagram): some creators link the video a recipe was shown in. That video's description could be read for the ingredients.
- **Addresses behind hostnames:** links to this computer or to private IP addresses are refused, but a hostname that resolves to one isn't checked yet. Add it before the app is hosted.
- **A verdict after "want to cook":** cooking doesn't clear the interest, so a recipe judged "not again" still shows under "want to cook". The verdict could win in filters, or set the interest.
- **A cook mode** for a recipe's details: keep the screen on (Screen Wake Lock) and tick off ingredients and steps.
- **A video, channel and Shorts filter in the library,** so the stats page's videos, channels and kinds could link to their recipes there.
- **Ingredient stats** ("your library loves garlic"), once Phase 7 reads the names out of ingredient lines.
- **How many meals the plan covers:** each recipe's portions against the meals I need, with meals from the freezer, and maybe a freezer stock that cooking adds portions to. Needs servings for each recipe (Phase 10).
- **Cooking off the plan:** a log of cooking (like Tandoor's `CookLog`) would also record recipes cooked without being on the plan, or twice while on it, for the stats page to show cooking over time.
- **Deferred from Phase 7,** to come back to after the shopping list:
  - **Translations:** the 16 recipes in Swedish (14) and German (2), translated at build by Claude: their ingredients, method and name. The originals are kept, and a translated line is kept only if its numbers match the original's.
  - **Pantry items:** marked by hand from the shopping list, and shown under "You likely have these" to skim, with the mark kept for every shop. Nothing starts as a pantry item, so a spice I don't have yet stays on the main list. Moving one back to the main list is for that shop only. Until then, a tick covers them.
  - **Swaps for one time only:** an ingredient swapped for another in one planned recipe (coconut milk for soy cream), keeping the amount unless I change it, with the shopping list using the new one. The next time I plan the recipe, the original is back.
  - **Leftovers:** what's left over from a shop ("200 ml of a 400 ml tin of coconut milk left"), and recipes in the library that use it up. Each ingredient would get one pack size, the one I usually buy ("400 ml", "1 whole"), and whether it keeps or goes off: Claude suggests both, shown as a guess until I change or confirm them. What's left is the packs bought, less what that shop's recipes use, with Claude estimating amounts code can't convert ("2 handfuls" of a 200 g bag). Sizes aren't fetched from a supermarket: when this was planned, none offered an API, and their sites' terms allow personal use only.
  - **Things that keep a while,** such as carrots: remembering that I bought some for a shop or two, as pantry items are remembered for good.
  - **Several pack sizes for an ingredient** (tofu in 280 g or 396 g), with the leftovers worked out from the mix that leaves least over.
- **Fixing one line of an ingredient list that was found** ("2 onions, not 1"), since reading it again would likely give the same answer. Its row would be `set_by` `hand`, and saving a new reading would have to keep it.
- **Making half or double:** a "½, 1 or 2 times" choice on a planned recipe, which the shopping list multiplies by. It needs no servings.
- **Fewer buttons on library cards:** one menu for both the interest and the verdict, since only 7 recipes have both. The recipe's page has it already.
- **Each person's own merges and settings,** once the app has accounts: `ingredient_merges`, the plan and the shopping list's ticks get a user, and which ingredients count as the same becomes a setting.
- **Fixing ingredient names outside the shopping list,** such as a page listing every ingredient, if fixing them from the shopping list isn't enough.
- **Other people's playlists:** sign in with Google (`youtube.readonly` scope, which needs Google's app verification for a public launch). Before anyone else uses the app, move from SQLite to Postgres.

Out of scope: transcripts and audio (official captions only work for your own videos, and scrapers break YouTube's terms), and dietary filters such as gluten-free (nutrition tags are Phase 10).

## 4. Phase 1: understand the playlist

### Goal
Know what the 436 videos actually contain, well enough to decide what Phase 2 builds. Claude labels every video, and then I check two groups by hand: 1. any it's less than 90% sure of, and 2. a random 5% of the rest.

### Questions this phase answers
1. How many videos are multi-recipe, and **how many of those have chapters?**
2. In multi-recipe videos with chapters, is each chapter one recipe, or are chapters often steps or padding ("Intro", "Make the sauce")?
3. Do Shorts and long-form videos need to be handled differently?
4. Where do ingredients and methods commonly live: the description, a link to a blog, the creator's comments, or nowhere?
5. Can the creator's comments be read (the playlist is unlisted, and we only have an API key), and are they useful?
6. Given all that, where does plain code fall short, and is AI useful for any of it?

### PRs
Only code worth keeping is merged. Exploration isn't a PR.

**PR 1: Skeleton** *(done)*
- *Before starting:* Python 3.14 is installed.
- Python project set up with `pip` and a virtual environment; `pytest` for tests and `ruff` for lint and format.
- `.gitignore` (`.env`, cached data, caches) and `.env.example` (`YOUTUBE_API_KEY`).
- A PR template with the three sections from `CLAUDE.md`.
- *Done when:* a placeholder test and the linter both pass, each with one command.

**PR 2: Fetch and chapters** *(done, the only code kept from this phase)*
- *Before starting:* the playlist is set to unlisted, and a YouTube Data API key exists.
- A `recipes fetch <playlist-id>` command (the ID isn't a secret): pages through `playlistItems.list`, then fetches details with `videos.list` in batches of 50 (title, description, duration, publish date, channel). Deleted or private videos are skipped and counted.
- The results are saved as a git-ignored JSON file. No database yet.
- A chapter parser: description text in, list of chapters (start time in seconds, title) out, handling the formats the real descriptions use.
- Tests never call the live API. They use small fixtures in `tests/fixtures/`: trimmed copies of real API responses (a few videos, with the playlist ID replaced) and real description lines.
  - **Fetch:** follows `nextPageToken` across pages; batches IDs into groups of 50; skips and counts deleted or private videos; converts YouTube's durations (`PT19M17S` → 1157 seconds); gives a clear error for a missing key or exhausted quota.
  - **Chapter parser:** one table of description text → expected chapters. The cases are chosen once we've seen what the real descriptions look like.
- *Done when:* every available video is in the JSON file with its chapters, and the tests pass.

**Then: exploration** *(done, not a PR)*
Claude labelled every video, using throwaway scripts outside the repo: first from the title, description and chapters, then again with the top 20 comments for the uncertain ones. Instead of checking every uncertain video, I spot-checked the 10 least certain. They matched the labels, so the labels are trusted as a general picture. They're kept in the git-ignored `api/data/exploration/`.

### Findings
Counts are from the 434 available videos. "Shorts" means 3 minutes or less, because the API doesn't mark them.

1. **Multi-recipe videos:** 81 videos hold about 400 recipes, so the playlist has about 740 recipes in all.
   - 76 of the 81 are long-form, so 64% of long videos are multi-recipe. Only 5 are Shorts.
   - 56 of the 81 have chapters in their description.
2. **Chapters:**
   - In 38 of those 56, each chapter is one recipe, apart from intros and outros. "Intro" alone appears 55 times.
   - In the other 18, recipe chapters are mixed with steps or padding ("make the toppings", "errands interlude").
   - 49 long videos have no timestamps in their description, and 20 of them are multi-recipe. Some of these show YouTube's automatic chapters on the video.
3. **Shorts are different:** 304 of 315 are a single recipe, none have chapters, and 114 have an empty description. For a Short, the work is finding the recipe, not splitting the video.
4. **Where recipes live** (the first source found for each video):

   | Source | Shorts (315) | Long (119) |
   |---|---|---|
   | Description (ingredient list) | 71 | 53 |
   | Creator's comment | 60 | 1 |
   | Link to a recipe page | 84 | 54 |
   | App or paid | 12 | 3 |
   | Not found | 88 | 8 |

5. **Comments:** an API key can read them (1 quota unit per video). The creator's own comment is identifiable, because its author is the video's channel. It's the only source of the recipe for 60 Shorts.
6. **Where plain code falls short:**
   - **Plain code can:** fetch creator comments, skip intro and outro chapters, find ingredient lists, and pull out recipe links.
   - **Plain code can't:** tell recipe chapters from step chapters (18 videos), name the dish when the title is clickbait ("EVERYONE can like tofu!"), or find start times for videos with no timestamps in their description (20 videos). The comments often name the dish, and Claude's labels did this well.
7. **Linked recipe pages often have structured data:** 212 videos link to a page that isn't social media or a shop, checking up to 3 links each. For 119 of them, the page has schema.org `Recipe` data with an ingredient list, and for 100 of those the description has no ingredient list of its own. 74 pages had no recipe data (Substack posts, Google Docs, ebook shops, some blogs), and 19 were blocked or failed.
8. **Some videos are assemblies, not recipes** (for example a lunch box put together from ready foods). A recipe named after the video is enough for these.

## 5. Phase 2: useful info for every recipe

### Goal
Every video becomes one or more **recipes**, ready for rating and the API (Phase 3) and the UI (Phase 4). Each recipe has:
- a name
- its video
- a start time, or none if the description has no timestamp for it
- its **details** where they can be found: an **ingredients** list and a **method**
- where the details came from: the description, the creator's comment, or a link. When they couldn't be read (an app, a paywall, or a page without recipe data), the link is where to find them.

Each video also keeps its **thumbnail**, its **channel**, and whether it can be **embedded** in a page. Whether it's a **Short** is worked out from its length.

### How the data is kept
- **Fetched data and recipes are kept apart.** Videos, comments and fetched recipe pages are stored as they arrived. Recipes are worked out from them, so working them out never needs another fetch.
- **Fetching and building again only add new videos and their recipes.** Stored videos and recipes are left as they are, since they're already in use. A video that leaves the playlist is marked as removed, not deleted, and its recipes go with it.
- **Each recipe gets an ID when it's created, and keeps it,** so Phase 3's ratings stay attached.
- **Each field records who set it:** plain code, AI (with how sure it was), or a correction I made by hand. Building never overwrites a stored field: it only fills in details that are still empty, so hand corrections are kept.
- **The tables are designed up front, and each PR creates the ones it fills,** with an Alembic migration. All database access goes through `storage`.

### Tables
Fetched, created in PR 1:
- **`channels`:** YouTube's channel ID and the channel's title.
- **`videos`:** the title, description, length, publish date, thumbnail, whether it can be embedded, its channel, when it was first seen, when it was added to the playlist (refreshed on every fetch), and when it was removed from the playlist, if it was.
- **`chapters`:** each video's chapters in order, parsed from its description.
- **`creator_comments`:** the comments posted by the video's own channel.

Worked out, created in later PRs:
- **`recipes`** (PR 2) holds what a recipe card shows:
  - `id` (never reused), `video_id` and `position` within the video (unique together), and `chapter_position`, the chapter it starts in
  - `name`, with `name_by` and `name_confidence`
  - `start_seconds`, with `start_by`
  - Each `_by` is `code`, `ai` or `hand`. Code and AI skip any group whose `_by` is `hand`.
  - PR 3 adds the details: `ingredients` and `method`, `source` and `source_url`, with one `details_by` and `details_confidence` for all four. `ingredients` and `method` are JSON lists of lines, `{"text": "1 cup oats", "note": false}`, in the order written. A note the creator wrote among them ("*soaked overnight") stays where it was written, with `note` true, so the UI can show it there in its own style.
- **`recipe_links`** (PR 3): each linked page as fetched: its URL, the words beside the link, where it redirected to, when it was fetched, what was found (such as `recipe`, `no recipe data` or `HTTP 403`), and the name, ingredients and steps of its first schema.org `Recipe`. A page with no `Recipe` data keeps its text instead (not its markup), for AI to read the recipe from.

### PRs
An outline only. Each PR is planned in detail before it starts, and its architecture decisions are made then, such as which AI model to use. Each PR uses AI where plain code can't do the job, so no PR leaves recipes half-right. The first PR to use AI sets it up.

**1. Fetched data in SQLite** *(done)*
- SQLite through SQLAlchemy Core, with tables created and changed by Alembic migrations.
- `recipes fetch <playlist-id>` stores new videos with their channels, chapters and creator comments, and ratings videos that have left the playlist as removed.
- *Plain code only.*

**2. Recipes** *(done)*
- `recipes build` splits each video fetched since the last build into recipes (every video gets at least one), asking Claude once per video. Recipes already stored are never changed.
- **AI** (Claude Haiku 5.5, one structured answer per video): lists the recipes the video teaches, in order, with each one's name and the chapter it starts in. This covers telling recipe chapters from step chapters or padding (such as "make the toppings" or "errands interlude"), chapters that hold several recipes, multi-recipe videos with no timestamps, and naming dishes from clickbait titles using the description and the creator's comments.
- **Plain code:** a recipe starts where its chapter starts. When a chapter holds several recipes, only the first gets the start. A video where Claude finds no recipe is one recipe named after the video, so every video can be found. Without an answer (Claude declined), each chapter is a recipe named after the chapter.
- *Model:* Haiku 5.5, Sonnet 5.5 and Opus 5.5 were compared on 30 labelled videos, picked by type. Haiku matched as many recipe counts as Opus, so the cheapest model is used.

**3. Details** *(done)*
Each recipe's ingredients and method, from a linked page, the description or a creator comment. Linked pages come first: they're the most common source, and their recipe data needs no AI to read.
- `recipes fetch` also fetches the links in new videos' descriptions and creator comments, skipping social media, shops and sponsors, and keeps what each led to in `recipe_links`. A video's links are fetched once, and a page that asks for a browser check is left alone.
- **Plain code:** recipe-scrapers reads each page's schema.org `Recipe` data, in JSON-LD or Microdata. A video with one recipe and a link to a page with recipe data takes that page. A video with no readable link and nothing recipe-like in its text (an "Ingredients" heading, amounts such as "2 tbsp" or "400g", or chapters that may be steps) is marked as looked at, without asking AI.
- **AI** (Claude Haiku 5.5, one structured answer per remaining video): for each recipe, picks the link whose page holds it, or copies its ingredient lines and method from the text of a linked page with no recipe data, the description or a creator comment. Step chapters can be the method, and a method is kept even when no ingredients are written. This covers names in another language from the links ("kåldolmar" for cabbage dumplings), one link for all of a video's recipes, matching lines to the right recipe when one description covers several, and leaving out lines that aren't ingredients ("Save 10% on…"). A page's ingredients are read from the page, not copied by AI, and a line AI copies is kept only if it's really in the text.
- Each recipe's details are looked for once: `details_by` says who looked, even when nothing was found.

*Done when:* the numbers roughly match what Phase 1 found, so anything the code misses shows up.
- **Recipes:** about 740, and every available video has at least one.
- **Ingredients:** found for about as many videos as Phase 1 found, from each source: about 120 from descriptions, 60 from creator comments and 120 from linked pages.
- **Agreement:** on 30 videos picked by type (12 with chapters, 5 multi-recipe without timestamps, 13 others) and checked by hand, the number of recipes matches for at least 27.
- **Fetching and building again:** add only new videos' recipes, and leave stored recipes untouched.
- **AI-made fields** are marked as AI-made, and the tests pass.

## 6. Phase 3: rating, sorting and search

### Goal
Everything the UI needs from the data, so Phases 4 and 5 only expose it. I can:
- rate my **interest** in a recipe before cooking it: *want to cook*, *curious* or *not for me*. "Not for me" hides it, such as one of the recipes in a "4 recipes" video.
- give a recipe I've cooked a **verdict**, by how often I'd make it again: *regularly*, *once in a while*, *special occasion only* or *not again*. A recipe I wouldn't make again stays shown, so I remember I tried it.
- **find** recipes: search their names and ingredients, filter them (by interest, by verdict, cooked or not, with ingredients or not) and sort them (by name, interest or verdict, either way)

I hide videos that aren't recipes by rating them "not for me".

Each part comes with its API route, so it's tested the way the UI will use it. Phase 4 adds the routes the UI needs, and Phase 8 adds refreshing and access control.

### How the data is kept
- **My ratings are kept apart from built data,** in their own table, one row per recipe. Building never reads or writes them, and a recipe without a row has no ratings and is shown.
- **Search is one function** in `storage`, a case-insensitive `LIKE` for each word searched, over each recipe's name and the text of its ingredient lines as written, read from the JSON with `json_each`. At this size every search reads every recipe, which is fast enough. On Postgres, SQLAlchemy writes the same search as `ILIKE`, but the JSON functions differ.

### Tables
- **`recipe_ratings`** (PR 1): `recipe_id` (the key, and a foreign key to `recipes`), `interest` (`want_to_cook`, `curious`, `not_for_me`, or none), `verdict` (`regularly`, `once_in_a_while`, `special_occasion`, `with_changes` from Phase 5, `not_again`, or none), `notes` (from Phase 5, or none), `starred` (from Phase 5), and `updated_at`. There's no `hidden` column: "not for me" is what hides a recipe. Every rating is set by hand, so there's no `_by` column. Per-user ratings, if anyone else uses the app, would add a `user_id` to the key.

### PRs
**1. Interest and verdicts** *(done)*
- The `recipe_ratings` table, and storage functions to set each rating (`set_interest` and `set_verdict`, where `None` clears it). Each saves with one upsert (insert, or update if the row exists) and returns the recipe's ratings.
- The API's first routes, in FastAPI: `PUT /recipes/{id}/interest` (`{"interest": "curious"}`) and `PUT /recipes/{id}/verdict` (`{"verdict": "regularly"}`), where `null` clears the rating. Each answers with the recipe's ratings, or 404 for a recipe that isn't stored. The app opens the database when it starts, and won't start if it needs migrating.
- *Plain code only.*

**2. Finding recipes** *(done)*
- One `find_recipes` function: an optional search over names and ingredient lines, and the filters and sorts above. It leaves out recipes rated "not for me" (unless asked for) and those whose video left the playlist. Sorting by a rating puts unrated recipes last, in either direction, and ties go by name.
- A `GET /recipes` route calls it. Its filters are query parameters, a list repeats its parameter (`?interest=curious&interest=want_to_cook`), and an unknown parameter or value is refused. It answers with each recipe's ID, name, video, start, ratings and whether it has ingredients.
- Videos that aren't recipes aren't spotted in code: I rate them "not for me" by hand.
- *Plain code only.*

*Done when:*
- A recipe's ratings survive building again, and can be changed and cleared.
- Searches for real ingredients ("leek", "garlic") find the recipes that use them, and the filters and sorts are tested on real data from the test fixtures.
- The tests pass.


## 7. Phase 4: the UI, run locally

### Goal
A UI I can use every day to find something to cook: search and filter the library, open a recipe's ingredients and method, jump to where it starts in its video, and rate it. Built in sections, each one usable and reviewed for usability and code before the next.

### How it's built
- **`web/`:** a Vite single-page app in React + TypeScript. FastAPI stays the only server, with every route under `/api`: in development Vite forwards `/api` to it, and later FastAPI serves the built files beside it.
- **API types** are generated by orval from FastAPI's OpenAPI schema, so the UI's types can't drift from the API. (openapi-typescript, the usual choice, stopped receiving updates in November 2026.)
- **TanStack Query** keeps what the API sent, and updates a rating on screen before the API answers. **TanStack Router** keeps the search, filters and open recipe in the URL, typed, so they survive a reload and the back button works.
- **CSS Modules and native form elements,** which are accessible without a component library.
- **Vitest, Testing Library and MSW** for tests; oxlint (what the Vite template now ships, instead of ESLint) and Prettier for lint and format.

### Sections
1. **Browse and search:** every recipe as a card with its video's thumbnail, name, video and channel, linking to where it starts. A search box over names and ingredients.
2. **Filters and sort:** interest, verdict, cooked or not, with ingredients or not, and showing "not for me"; sort by name, interest or verdict, either way.
3. **Rating:** set and clear interest and verdict from the list.
4. **Details:** a `GET /recipes/{id}` route and a view of a recipe's ingredients, method and where they came from.
5. **One more feature,** the most useful one the reviews of sections 1–4 point to, in the API and the UI. Chosen: **"not rated yet"** (`GET /api/recipes?rated=false`, and a toggle by the sort). The library starts unrated, so rating it is the first job, and nothing showed what was left. A cook mode (screen kept on, ingredients ticked off) came second, but needs no API.
6. **One round of feedback** on how it looks and works:
   - Purple and green branding: a header band with a logo, in light and dark.
   - **"Recently added"** is the default sort: the newest videos in the playlist first, each video's recipes together in video order. Videos now keep when they were added to the playlist.
   - **Videos play in place,** on a card or in a recipe's details, from where the recipe starts, one at a time. Videos whose creators block embedding link to YouTube from their details.
   - The rating buttons line up as an even row. Other rating levels were considered, and the current ones kept.

*Done when:* the UI runs locally on the real library, each section has been reviewed for usability and code, and the tests pass.


## 8. Phase 5: verdicts with changes, notes, and stars

### Goal
- A fifth **verdict**, *again, with changes*: I'd cook it again, but not as written. It sits beside *special occasion*, which stays for dishes I'd only make for an occasion.
- **Notes** on a recipe, written in its details: what wasn't great, or what to change next time.
- **Stars** on recipes I want to make next, with one tap on a card or in a recipe's details, and a filter that lists them.

### How the data is kept
- **The verdict** is a new value, `with_changes`, in the `Verdict` type and the column's check. It ranks after `special_occasion` when sorting by verdict.
- **Notes** are a `notes` text column in `recipe_ratings`, beside the ratings, since they're my own opinion of the recipe and building never touches them. Blank notes are stored as none. A separate notes table, or many dated notes per recipe, would add a join for no use yet.
- **Stars** are a `starred` true-or-false column in `recipe_ratings`, for the same reason. A star isn't a rating, so a recipe that's only starred is still unrated. Taking the star off when I give a verdict is left for later: I might star a recipe I've cooked, to make it again.

### PRs
**1. Verdicts with changes, notes, and stars**, in commits:
1. **Again, with changes:** a migration that widens the verdict check, the API's type, and its label in the UI.
2. **Notes in the API:** a migration adding `notes`, `set_notes` in storage, and `PUT /recipes/{id}/notes` (`{"notes": "..."}`, where `null` or blank clears them, up to 2,000 characters). The ratings it answers with, and a recipe's details, include its notes.
3. **Notes in the UI:** a notes box in a recipe's details, shown once I've given it a verdict or written notes, and kept while the recipe is open. On a card in the library, it comes up when I pick a verdict there, and stays while the card is shown. The list sends each recipe's notes, so the card's box starts with them. They're saved when I leave it or close the recipe, one save at a time and in order. Notes that couldn't be saved are kept, with a message, and shown again when the recipe is reopened.
4. **Stars:** a migration adding `starred`, `PUT /recipes/{id}/starred` (`{"starred": true}`), a `starred` filter on `GET /recipes`, and in the UI a star button beside the verdict, a "Starred" filter, and a "Starred" button beside "Not rated yet" to see them in one tap.

*Done when:* I can give a recipe either verdict, write notes on it and star it, they survive building again, and the tests pass.


## 9. Phase 6: stats

### Goal
A page that tells me something about my playlist from what I've added to it, and makes me curious to cook more. It shows:
- **At a glance:** videos saved, recipes, hours of video, cooked, and starred.
- **Cooked so far:** how many of the recipes I mean to cook I've cooked. A recipe with a verdict or "want to cook" always counts, unrated ones count by default, and curious ones don't (curious is often not why I saved a video). Both can be switched beside the count, and the choice is kept in the URL. "Not for me" never counts, and hides cooked recipes too, as the library's filters do.
- **Interest and verdicts:** a donut of each, the verdicts over cooked recipes only. Each slice links to the library filtered to it, so its count matches the list it opens. The interest donut covers every recipe, so it also has a slice, without a link, for cooked recipes without an interest, as I usually go straight to a verdict. Verdicts run from purple ("regularly") through grey ("special occasion") to orange and red ("not again").
- **Top channels:** by videos saved or recipes cooked, and "untried": the channels I save from most but have never cooked from. Ranking by hit rate (the share of cooked recipes I'd make again) was dropped: on the real library almost every channel's is 100%.
- **Saving over time:** videos added to the playlist per month.
- **Shorts vs long videos:** how many recipes each has, and the share I've cooked. A Short is 3 minutes or less, as in Phase 1.
- **Videos with the most to cook:** the 5 videos with the most recipes I mean to cook, counted as in "Cooked so far", whether or not I've cooked from them yet, with how many of each one's I've cooked, and which. A recipe opens over the stats (`/stats/recipes/{id}`), not the library. Listing every video I've cooked from was too long, and "waiting longest" was dropped: it barely changes, and the library sorted by oldest shows the same.

### How it's counted
- **One route, `GET /api/stats`,** counted in the database, so the rules sit beside the library's own. Phase 7's counts over time will need the server anyway. The UI counting what `GET /recipes` sends was rejected: it would fetch every recipe to count them.
- **`storage.py` becomes a package,** `storage/`, still the only code that touches the database, with a module each for the tables, fetched data and built recipes, ratings, finding and stats.
- **Months are counted in Python,** from when each video was added, since SQLite and Postgres format dates differently.

### How it's drawn
- **Recharts** for the charts: hover, tooltips and animation are built in, and it draws SVG, so the brand's colours in light and dark work as they are. Rejected: hand-written SVG with d3-shape (smallest, but hover and tooltips would be ours to write), MUI X Charts (needs Material UI), Nivo (no release since May 2025), TanStack Charts (alpha), and canvas libraries such as Chart.js (they can't use CSS variables).
- Each chart's numbers are also links in text, for the keyboard and screen readers.
- **One header for every page,** with links to the library and stats. The cooking plan adds its own link to it.

### PRs
**1. Stats**, in commits: this plan; storage as a package; the API's counts, then its channels, months, kinds, waiting recipes and videos; the shared header; the page's top half (at a glance, cooked, the donuts); then the rest.

*Done when:* the page runs on the real library, its counts match the lists their links open, and the tests pass.


## 10. Phase 7: the cooking plan

### Goal
I don't plan what I eat each day, or even each week: I pick what to cook next, shop for it, and eat from the freezer and other prep around it. I often plan on a Friday for a weekend shop while still cooking from the last one. The plan:
- **lists what I'm going to cook,** one tap from the header, with what's left to cook. A recipe without a verdict is cooked once I give it one, with the same "Cooked it?" menu as in the library.
- **merges the ingredients of what I haven't shopped for yet into one shopping list** ("Garlic: 7 cloves", with the recipes that use it), where I tick what I already have and what I've bought.

Pantry items, swaps, leftovers, translations and how many meals the plan covers are left for later (Section 3).

### How the data is kept
- **One rolling list, by shop, not by week.** A recipe stays on the plan until it's cooked, and cooked ones stay shown until I clear them. From PR 2, each recipe is also to shop for, or shopped for: the shopping list covers the recipes not yet shopped for, and "Done shopping" moves them on. So I can add next shop's recipes while still cooking from the last. Weeks were considered: starting a new week would hide what I'm still cooking from the last shop.
- **Cleared recipes are kept,** as history: what I planned, and when I cooked it.
- **Each recipe on the plan is cooked or not.** Giving a verdict to a recipe on the plan marks it cooked, wherever I give it, so the "Cooked it?" menu works as it always has. One that already had a verdict offers "Same as last time" first. "Not cooked after all" undoes it, and puts back the verdict it had before.
- **Stars stay as they are:** the longer list of what to make some time. A starred recipe can be added to the plan in one tap.
- **Ingredient lines are read once, at build,** by Claude Haiku 5.5, each recipe on its own. Each line gets an amount (with a maximum for ranges), a unit and its ingredient. An amount is kept only if it's in the line. Each is stored with who set it. **To read recipes again** after the prompt or the synonyms improve, that PR includes a migration that empties `ingredients_read_by` for the recipes it affects, never those marked `hand`: the next build reads them again, and each keeps its old reading until the new one replaces it (with nothing, if Claude declines). A name fixed from the shopping list still applies where the new reading gives the same name; a new name starts unmerged. ingredient-parser-nlp was tried on real lines: it reads English amounts well, but keeps names as written ("ripe avocados", "cilantro") and misreads typos and Swedish.
- **Each ingredient is one row,** named in UK English as I'd buy it, so lines that give the same name are one ingredient. A list of common synonyms in code (zucchini and courgette, cilantro and coriander) is the only other merging done for everyone: whether two things are the same to buy (cherry tomatoes and tomatoes) is up to whoever's shopping.
- **The shopping list adds up amounts** of the same ingredient. Units of the same kind are converted in code (tbsp and tsp, g and kg); amounts it can't add up are listed side by side ("1 tin + 200 g"), and lines without an amount are listed by recipe.
- **Names are fixed as I meet them,** from the shopping list: rename an ingredient, or merge two. That's kept apart from what Claude read, as a choice of mine, so others can make their own once the app has accounts. There's no review of the whole library: I only ever cook a few recipes at a time.
- **The shopping list's ticks are kept in the database,** so they're there on any device once the app is deployed. A tick means "I don't need to buy this", whether I had it or bought it.
- **The list takes anything I type,** such as milk, kept as typed.
- **A recipe with no ingredient list can be given one by hand,** kept for every time it's planned. Its lines are read in code, so they're on the list at once: the number, the unit, and the rest as the name, matched to an ingredient already known where there is one.

### Tables
- **`plan_recipes`** (PR 1): `id`, `recipe_id`, `added_at`, `cooked_at` (or none until it's cooked), and `cleared_at` (or none while it's on the plan). A recipe is on the plan once at a time: a unique index on `recipe_id` where `cleared_at` is none, which SQLite and Postgres both support (partial indexes). A recipe's verdict says whether I've ever cooked it; `cooked_at` says whether I have since planning it. Calendar-based planners (Grocy, Mealie, Tandoor) key their plans by date, which doesn't fit planning by shop.
- **`ingredients`** (PR 2): `id` and a unique `name`.
- **`recipe_ingredients`** (PR 2): what each ingredient line was read as. `id`, `recipe_id`, `line` (its place in the recipe's `ingredients` list), `ingredient_id`, `amount` and `max_amount` (or none), `unit` (or none for a plain count, "2 onions"), `size` and `size_unit` (a tin's or pack's size, when the line gives one), `optional` ("to serve", "for garnish") and `set_by` (`ai`, or `hand` for a list I wrote). A line with two ingredients ("salt + pepper") has two rows; a heading or a note has none. Mealie, Tandoor and Grocy keep one food per row the same way, with the original line beside it, as `recipes.ingredients` already is.
- **`recipes.ingredients_read_by`** (PR 2): `ai` once a recipe's lines have been read, or `hand` for lines I wrote, so one whose lines hold no ingredients isn't read again. Emptied, it's read again at the next build.
- **`plan_recipes.shopped_at`** (PR 2): when "Done shopping" was tapped with the recipe on the list, or none while it's to shop for.
- **`shopping_ticks`** (PR 2): `ingredient_id` (the key) and `ticked_at`. "Done shopping" leaves it, so undoing that brings the ticks back; a tick older than a recipe doesn't count for it. The list is worked out from the plan each time, not copied, so taking a recipe off the plan, or renaming an ingredient, shows at once. Mealie, Tandoor and KitchenOwl copy recipes' ingredients into list rows, because they have several lists and other people; this app has neither. Rejected: a `shops` table with `plan_recipes.shop_id`, which keeps a history of shops that nothing shows.
- **`shopping_items`** (PR 2): what's on the list that isn't from a recipe on it: `name`, `amount` (blank for what I type), `added_at`, `ticked_at`, `kept_at` (when "Done shopping" kept it for next time) and `done_at` (none while it's on the list).
- **`plan_recipes.verdict_before`** (PR 2): the verdict a recipe had when it was marked cooked, to put back if it wasn't.
- **`ingredient_merges`** (PR 2): `ingredient_id` (the key) and `into_id`: an ingredient the shopping list shows as another. Renaming is a merge into the new name, made if it's new. What Claude read is left as it was, so a merge is a choice made over it, which can later belong to one person. Tandoor and Mealie merge by changing the recipes' rows instead, which is one choice for everyone.

### PRs
The PRs build on Phase 6's shared header.

**1. The plan**, in commits:
1. **This plan.**
2. **The plan in storage:** `plan_recipes` in `storage/tables.py` with its migration, and a `storage/plan.py` module: the recipes on the plan, adding one, removing one (which clears it), marking one cooked or not, and clearing the cooked ones. Giving a verdict also marks a recipe cooked, if it's on the plan and isn't yet; clearing the verdict leaves it.
3. **The plan in the API:**
   - `GET /api/plan`: the recipes on the plan, as `GET /recipes` sends them, with `added_at` and `cooked_at`.
   - `PUT` and `DELETE /api/plan/recipes/{id}`: add and remove a recipe, safe to repeat.
   - `PATCH /api/plan/recipes/{id}` (`{"cooked": true}`): mark it cooked, or not.
   - `DELETE /api/plan/cooked`: clear the cooked ones.

   There's one plan, so its paths need no ID. Each change answers with the plan.
4. **The "Plan" page** at `/plan`, with a "Plan" link in the header showing how many are left to cook. Recipes to cook come first, then those cooked, with "Clear cooked"; a card cooked while I'm on the page stays where it is until I come back, so nothing jumps. A recipe opens over the plan (`/plan/recipes/{id}`), not the library. They're shown as cards with the same rating controls as the library's, so giving a verdict there marks it cooked and brings up its notes box. A recipe that already has a verdict gets a "Cooked again" button beside it. An "Add recipes" panel lists my starred recipes and searches any other, each with the same "+"; it's open while nothing's planned, and its search is kept in the URL so opening a recipe and closing it comes back to it.
5. **Adding to the plan:** a "+" beside each card's star ("✓" once it's on), and "Add to plan" / "On the plan" in a recipe's details. There's no "add all": I don't cook everything I've starred or searched for. The UI fetches the plan once, and each card reads whether it's on it from that query (TanStack Query's `select`), so adding or removing changes one cached entry, and only the card that changed is drawn again. Giving a verdict to a recipe on the plan updates that query too, so the page and the header's count follow. Rejected: an `on_plan` field on every recipe `GET /recipes` sends, which would mean patching every cached list on each toggle.

Cleared recipes are kept, but not shown.

*Done when:* I can add recipes to the plan from the library, see what's left to cook, mark them cooked (with a verdict, or "Cooked again"), clear the cooked ones, and the tests pass.

**2. Reading ingredients and shopping**, in commits. One PR, not two: whether a mistake in the readings is caught before or after the shopping list is built, reading again costs the same, and the shopping list is where the readings are tried for real.
1. **This plan.**
2. **The readings in storage:** `ingredients`, `recipe_ingredients` and `recipes.ingredients_read_by`, with their migration, and a `storage/ingredients.py` module: the recipes not read yet, and saving what a recipe's lines were read as. Saving replaces a recipe's earlier reading.
3. **Asking Claude:** a `read_ingredients` request in `ai.py`, like the other two: Claude Haiku 5.5 with a JSON schema, given one recipe's lines (numbered, notes marked), and asked for each ingredient's name in UK English as it's bought, without how it's cut or cooked ("Garlic", not "minced garlic"). The list of common synonyms, US and UK spellings and names, is written for this PR, and applied in code to what comes back. Each ingredient comes back with its line, amount, maximum, unit and whether it's optional. Code then drops what the schema can't rule out: a line number the recipe doesn't have, and an amount whose number isn't in the line.
4. **Reading at build:** `recipes build` reads the lines of every recipe not read yet, one at a time, after splitting and details, so new recipes are read as they arrive and the first build reads the library. It prints how many it read and the tokens that took.
5. **The shopping list in storage:** `plan_recipes.shopped_at`, `shopping_ticks` and `ingredient_merges`, and a `shopping.py` module that works out the list: the rows of the planned recipes not shopped for or cooked, added up per ingredient.
6. **The shopping list in the API:**
   - `GET /api/shopping`: the list, each ingredient with its amounts, the recipes that use it, and its tick; then the recipes with no ingredient list, to check in their video.
   - `PUT` and `DELETE /api/shopping/ticks/{ingredient_id}`: tick and untick.
   - `POST /api/shopping/items` (`{"name": ...}`), `PATCH` (`{"ticked": ...}`) and `DELETE /api/shopping/items/{id}`: what I add myself.
   - `POST /api/shopping/done` (`{"keep": true}`): "Done shopping", which marks the planned recipes shopped for (cooked ones too, so one marked not cooked after all doesn't come back). What isn't ticked is kept for next time, or dropped. A recipe without ingredients stays to shop for. It answers with when it was done, and `DELETE /api/shopping/done/{done_at}` undoes that one, so it can't reach an older shop.
   - `PUT /api/ingredients/{id}/merge` (`{"name": ...}`): show an ingredient as another, by its name, made if it's new; `DELETE` undoes it.

   Each change answers with the list, and "Done shopping" with the plan, whose marks it changes.
7. **The "Shopping" page** at `/shopping`, in the header's nav: the list, made for a phone in a shop. Tapping a row ticks it, and that's its only control; ticked rows move to a folded group at the bottom. A box at the top adds anything. Optional ones ("for garnish") are in their own group. "Edit" shows what fixes a row: its name, its recipes' links, and removing what I added. "Done shopping" asks what to do with what isn't ticked, and can be undone.
8. **Renaming and merging,** in "Edit": type a new name, or pick one that's on the list to merge them, and undo it. Merged ones are ticked only if both were.
9. **A check on a sample** before the library is read: 25 recipes, chosen to include Swedish, German, ranges, tins and lines with two ingredients, read on the test copy. The answers are checked by hand, the prompt changed until they're right, and the cost measured. This is scratch work, left out of the PR. It read 6 of the 25 without a mistake at first, and 17 after two rounds of changes (Swedish dl, pinches, water, names kept the same across recipes); most of the rest name one thing two ways, which merging on the list is for.

**Units** are a fixed list in the schema, so Claude can't make one up: g, kg, ml, dl (Swedish recipes use it), l, tsp, tbsp, cup, fl oz, oz, lb, and counted ones (clove, head, bunch, sprig, stick, slice, tin, jar, pack, pinch, handful). A plain count ("2 onions") has no unit.

**A tin is a tin:** "1 x 400 g tin of lentils" is 1 tin, with 400 g kept as its size, and a can is a tin. "1 tin" is how it's bought, and easier to shop for if you cook less. Of the library's 131 lines with a tin or can, 90 give a size too, in the sizes of where the recipe's from (400 g, 15 oz, 540 ml): a US recipe's "15 oz can" is a 400 g tin in a UK shop, which "425 g" would hide. Tins add up with tins ("2 tins"); a line in grams beside them is listed beside them, with the tins' size ("2 tins (400 g) + 200 g").

**Adding up** converts within a kind, in a small table in code: weights to g or kg, volumes to ml or l, and teaspoons and tablespoons to each other (UK 5 and 15 ml). Cups aren't converted, since a recipe's cup may be US, metric or imperial, and weights and volumes never are. What can't be added is listed side by side ("1 tin + 200 g"), and ranges add at both ends ("6–7 cloves"). Rejected: Python's `pint`, which uses US measures (a 14.8 ml tablespoon) and has no cloves or tins.

**There's one list at a time:** the recipes not yet shopped for. "Done shopping" starts the next one, and no tick outlives its shop. Planning another recipe that uses a ticked ingredient unticks it (garlic ticked on Friday, then a recipe with more garlic planned on Saturday), so it's checked again with the new total. A tick counts only if it's later than every planned recipe that uses it, so nothing needs undoing. Rejected: showing only the extra ("Garlic: 2 more cloves"), as Mealie does, which is more to build for a rare case.

**Names are merged only a little, for everyone:** the same name, and the common synonyms. Rejected: giving Claude the names used so far, to reuse one when it's the same thing to buy, or asking it to merge every name afterwards. Both build one person's idea of "the same thing" into everyone's readings. Keeping names exactly as written leaves "garlic cloves", "Garlic" and "minced garlic" as three lines.

10. **Fewer buttons, from trying it.** Every card had 8 or 9 controls, a planned recipe without ingredients was a dead end, and "Done shopping" forgot what the shop didn't have.
   - **Plan cards** play the video, open the recipe, and say it's cooked. One "Cooked it?" menu covers cooking it, cooking it again, undoing that, planning it again and taking it off, with an Undo in the card's place. Headings split "Shopped for" from "Still to shop for" only when there are both. Cooked recipes fold away, and clearing them can be undone.
   - **The recipe's page** uses words, not icons, with one menu for the rating. A recipe without an ingredient list has a box to write one (`PUT /api/recipes/{id}/ingredients`), read by simple rules in code; a line they can't read is listed as typed.
   - `PUT /api/plan/recipes/{id}` plans a cooked recipe again, and `POST /api/plan/recipes/{id}/restore` undoes taking one off.
   - Rejected: a "Have it" tick beside "bought", since nothing used the difference; adding items to one planned recipe, since they'd be typed again next time; asking Claude to read what I write, which would wait for a build.

*Done when:* `recipes build` reads every recipe's ingredient lines, the sample reads right, I can shop for what I've planned from one merged list, ticking what I don't need to buy, add to it, fix a wrong name from it, undo a mistaken "Done shopping", and the tests pass.

This PR finishes the phase.
