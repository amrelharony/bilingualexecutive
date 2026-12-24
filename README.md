# The Bilingual Executive — companion app

Static SPA (Tailwind + Alpine + GSAP, Supabase, `<model-viewer>`) deployed on Vercel.

## Build

The Vercel build in `vercel.json` stages the website in `site-output/`.
The static mirror still uses the original index and the files in `dist/`.
The staging step verifies the split welcome page, browser assets, chapter
files and reader rewrites. Keep standalone scripts outside the bundle
manifest. Add any new public root files to `scripts/stage-public.mjs`.
The original Book 1 text and ebook stay local. Ask Amr uses the server
synopsis, current tool context and a local question library. Visitors can
still read the summary and download the free second book. The build
excludes test scripts, SQL, the unused GLB and individual sources already
compiled into the app bundle. Vercel builds `api/` as functions separately.

`npm run build` produces two artifacts in `dist/`:

```bash
npm install        # restores the build toolchain (dev dependencies only)
npm run build      # build:css (Tailwind) + build:js (script bundle)
npm run watch      # rebuild Tailwind on change while developing
```

### `dist/tailwind.css` — precompiled Tailwind
Replaces the runtime Play CDN (which downloaded the compiler and rebuilt the CSS in
every visitor's browser).
- `index.html` loads it via `<link rel="stylesheet" href="dist/tailwind.css">`.
- `tailwind.config.js` holds the theme (formerly the inline `tailwind.config`) and a
  `safelist` for the classes built dynamically in JS (e.g. `'bg-' + color`).

### `dist/app.bundle.js` — concatenated app scripts
The ~177 local `js/**` scripts are concatenated (in load order) into one file, so the
browser makes a single request instead of ~177.
- **Load order is defined by `scripts/js-bundle.manifest.json`** — the single source of
  truth. When you add or remove a `js/**` file, update the manifest (and rebuild).
- The deferred, lazy `js/mascot/mascot-loader.js` is intentionally **not** bundled and
  still loads via its own `<script defer>` tag.
- Files are concatenated verbatim (no minification, no module wrapping) joined by `;`,
  so execution order and global scope are byte-for-byte identical to the old separate
  tags. Regenerate the manifest with:
  `node -e "..."` — or just keep it in sync by hand; `npm run build` then bundles it.

**Both `dist/*` files are committed** so the site stays styled and functional on
pure-static hosts that don't run a build (e.g. the GitHub Pages mirror). Rebuild and
commit them after changing markup/classes, the Tailwind config, or any `js/**` file.
The mirror keeps the site in a folder, so pages reach their files and each other with
relative addresses (`../assets/…`, not `/assets/…`).
On Vercel, `npm run build` runs automatically (`buildCommand` in `vercel.json`), so
production always gets fresh artifacts.

Third-party libraries (Alpine, Supabase, GSAP, Chart.js, …) stay on CDN, and the `api/`
Edge functions need no build.

## Series artwork

The covers split into navy and teal, and the site's artwork follows them. The left half is engraved like a banknote. The right half shows the same lines as data.

- `scripts/art/scenes.mjs` models each illustration in 3D: 23 chapters, the Academy, Radar, Forge and Sims of Book 1, the Tools, Academy, Radar and Forge of Book 2, and the four headers (city, clockwork, vault and library).
- Each Book 2 chapter has a second camera in the same room, listed in `closer`. `b2-08-close` is the view halfway through chapter 8, which `closerLook` in `human-ai/book.js` puts in front of the section nearest the middle. Scenes marked `still` are printed only.
- `scripts/art/worlds.mjs` holds what surrounds them: the six settings (hall, works, city, study, strongroom, sea), the people, and the marks cut into each surface. `settings` says which scene stands where and who is in it.
- `scripts/art/cutaway.mjs` builds Meridian Trust, the bank on the home page, with a Book 2 chapter scene in each room. It also gives the five floors that illustrate the parts of Book 2. If you move a room or the camera, copy the new link positions into `index.html`: `node -e "import('./scripts/art/cutaway.mjs').then(m=>console.table(m.places()))"`.
- `scripts/art/bake.mjs` renders those models into `assets/plates/`. Each scene gets a relief (`b2-08-relief.webp`), which holds its shape, light and depth, and a still print (`b2-08.webp`) for lists. Phones get smaller copies of both (`b2-08-relief-small.webp`, `b2-08-small.webp`). The headers have a relief only, and the floors a print only. After changing a scene, run `node scripts/art/bake.mjs b2-08` and commit all four files. Add `--quick --out=/tmp/plates` for a rough proof. It needs Playwright with Chromium.
- `js/series-art.js` inks a relief live on a `<canvas data-series-art="aside" data-relief="vault">`. `title` puts the seam between the title words, `aside` centres the scene on the cover, portrait or `.relief-at` box, `plate` fits a chapter scene, and `cutaway` fits the bank. A mouse lights the room under it and a click walks in. On a touch screen a tap, or a swipe over the picture or the list below, moves the camera to a room, and a second tap opens its chapter. For a canvas added after the page has loaded, call `SeriesArt.mount(canvas)`. It fades in finished and stays still until a mouse, the scroll or a tilted phone moves the light. Scrolling also moves the camera into the scene. The lighting pass follows each line of sight through the relief's depth, so near things pass in front of far ones when the view moves. A phone that cannot keep up gets a coarser picture first and a still one last. Reduced motion keeps every scene still. A change to the ink alters the prints too, so run `node scripts/art/bake.mjs --prints`.
- `js/series-tilt.js` reads the phone's orientation sensor and gives the scenes, the models and the objects in its `objects` list two numbers, `x` and `y`, from -1 to 1. CSS sees them as `--lean-x` and `--lean-y`. Where the browser sends readings freely, as Chrome on Android does by default, the pictures lean from the start. An iPhone sends none until the reader taps "Tilt to look around" on a picture and agrees. The same button turns tilt off, and that choice lasts and is shared with Amr (`js/mascot/amr-tilt.js`). Readings are never stored. Test it with `node --test scripts/test-amr-series-tilt-outcomes.cjs`, and in Chrome's developer tools under Sensors.
- To make a large print live, wrap it: `<div class="art-field plate-live"><img class="plate" …><canvas data-series-art="plate" data-relief="b2-04" aria-hidden="true"></canvas></div>`. The print shows until the scene fades in over it.
- The CSS books do without `preserve-3d`, because WebKit can draw such a book in the corner of the screen. Each side carries the whole pose (`--pose`). After a change, check them in Safari or WebKitGTK as well as Chrome.
- Without WebGL, headings and tool pages show the finished print instead. The four headers keep their soft proof, because words lie across the whole picture.
- `human-ai/scene.js` turns a Book 2 heading into a live scene. The figures inside Book 2 stay as grey PNGs, and two SVG filters in `human-ai/index.html` colour them for the light and dark themes.
- `assets/series-art.css` holds the headers, the CSS 3D books (`.book-3d`) and plate layouts. It also carries a 56-pixel proof of every scene, written by `bake.mjs`, so a soft version is there from the first paint. Bump `?v=` in the HTML pages and `human-ai/sw.js` together.
- After changing a relief, raise `edition` in `js/series-art.js` and the matching `-relief.webp?v=` in the pages, `scripts/build-human-ai-seo.mjs` and `human-ai/sw.js`. Browsers keep these files for a year. The pages request their first scene from the head (`window.seriesScene`), so it does not wait for other scripts.
- `js/series-model.js` draws a small 3D model live and prints it with the same ink. `stage(host).show(model)` takes a list of parts (boxes, cylinders, columns, people) with a `key`, and moves each part to its new place when the numbers change. Labels are HTML, so they stay sharp and readable. `human-ai/models.js` turns each Book 2 tool's result into such a model, and the thin bars stay in the page for readers without WebGL2.
- `js/tool-city.js` draws the Radar and Forge lists of Book 1 as a city, with a block for each chapter and a building for each tool. `districtStarts` in `js/app.js` names the first tool of each chapter. Keep it in step when you add or move tools.
- `js/components/shared/tool-face.js` gives the open Radar, Forge or Sims tool its opening picture. `js/tool-coin.js` strikes the coin from the tool's `label` and `icon`, so a new tool gets one without any artwork.
- `js/tool-results.js` builds the live models for 22 Book 1 tools from the numbers each tool has worked out, such as a market stall of melons, icebergs, a tug of war and a boardroom table that fills with coins while the meeting runs. To give another tool one, add a builder there and put `<div class="tool-model" x-effect="drawToolModel($el, 'name', result)"></div>` in its results. Only the last five models used keep a drawing context. The others let go of theirs and take it up again when they are back in view.
- In the Academy, `js/course-bank.js` raises a column of the bank for each finished chapter, `js/idea-map.js` draws the knowledge map as islands and bridges, `js/activity-city.js` builds a town from the days of activity, and `js/quiz-bridge.js` turns a quiz result into a bridge. The lists and grids next to them hold the same record. `js/card-turn.js` turns the flashcards of both books, and `js/vault-door.js` is the door on the access panel.
- `scripts/art/stills.mjs` photographs the pictures that are not live: the four share cards in `assets/social/`, a medal for each achievement in `assets/medals/`, and the course certificate. Run it with `medals`, `share` or `certificate` after changing a title, an achievement or a scene.
- `js/components/shared/chart-engraving.js` prints every chart that goes through `ChartHelpers`. It keeps the meaning of a tool's colours and uses the nearest of five inks, each checked for colour-blind readers in both themes.

## Amr and the book chat

Amr floats over the Book screen and the toolkit. Each catalog tool has a sheet of its own with eight drawings of him working with its prop. As you enter information, he watches the form and works with that prop. When a result is available, his caption reports the tool’s output. His expression follows its verdict. For searches and documents he presents the result without grading it.

Tap or click Amr once to open chat. He turns his head and eyes toward the pointer, cups his ear when you linger, and marks his place when scrolling stops in the book. Hold for a high-five or drag him horizontally and vertically to a spot that suits your screen. Visibility, sound and optional phone tilt are in Settings. [Gesture guide](docs/amr-motion.md) · [Scene gallery](https://bilingualexecutive.amrelharony.com/docs/amr-scenes.html)

While a chat is open he stands on the page next to it, never inside the window. He is turned to the conversation, glances at the reader and points or opens his hand towards the messages. There is room for him beside the window on computers, tablets and phones held sideways. On a phone held upright he stands on the upper edge of the chat, and he waits out of sight while the keyboard needs that room. `assets/amr-agile-panel.css` (Book 1) and `human-ai/mentor.css` (Book 2) choose the place and name it in `--amr-beside` and `--mn-side`. `homes` in `amr-studio.js` turns the standing figure that way.

He also answers what a visitor does on the page. `js/mascot/amr-senses.js` notices a mouse resting on a link, a fast scroll, a copy, a download, a trailer, a theme change, and someone leaving or coming back. It never reads what was typed, copied or selected. Book 1, the welcome page, Book 2 (`human-ai/mentor.js`) and the plain pages (`js/mascot/amr-visitor.js`) each map those cues to their own drawings. To have Amr introduce a control, give it `data-amr-say="One short sentence."`. He says it once a visit, on hover or, on a phone, when the page settles on it. Add `data-amr-watch` to a control that opens a video.

When nothing else is going on he stands and breathes. `js/mascot/amr-stand.js` draws that from `assets/companion/motion/stand.webp`, a sheet of parts cut from the approved full-body drawing. His weight shifts, the free arm swings, the eyes move before the head, and blinks and small idle acts come at uneven times. Every head on the sheet has its own drawn neck, and a turn steps through each drawing on the way, so nothing slides over his collar. Looking up has twelve heads of its own, five to each side, so he can follow something right over his head. `js/mascot/amr-flow.js` joins any two drawings: the new head starts where the old one was, and the old drawing melts away under the new. To cut the sheet again, run `scripts/art/amr-stand.py` with the reference drawing. It takes the heads from the movement sheets, each with its own neck. `scripts/art/amr-retouch.py` holds the corrections made to finished drawings, such as a shorter neck in one of them. Run it before `amr-stand.py`, and raise the `?v=` of the drawings after either.

Amr is always one drawing. `assets/amr-279/` holds 79 whole drawings, which `js/mascot/amr-art.js` uses for the stories, the seasons and small habits (the `gestures` table), and a body assembled from separate parts, which stands stiff and is only shown in the gallery at `docs/amr-scenes.html`. When he speaks he uses the hands of `motion/talk.webp`, and the words choose one of six mouths from `motion/lips.webp`. Run `scripts/art/amr-lips.py` to cut the mouths again. `node --test scripts/test-amr-one-piece-outcomes.cjs` checks both.

Inside a tool he keeps that tool’s prop and answers the visitor. `js/mascot/amr-bench.js` turns the mouse, the keyboard and presses into beats such as press, study and show, and he does something small every few seconds while the visitor thinks. He follows the thumb of a slider with his eyes and reads along with typing. He never uses the approval drawing without a real result, and only studies and tries his prop after a poor one. A hold on him is a pat, an ear or a high five, and a hold on the prop shows what the tool does. Book 2 does the same in `human-ai/amr-figure.js`.

`js/mascot/amr-props.js` keeps the prop in view while he does anything else. It knows where he stands in each tool’s first drawing and which part of that drawing is the prop, so the living figure and the movement films play next to it. In nine tools he holds the prop or stands on it, and there he keeps to that tool’s own drawings. Its `hands` table says at which heights his hand meets each prop. `company` in `amr-art.js` uses it to let him press, point at, rest on, reach over or crouch by a prop only where his hand really lands on it, and falls back to the tool’s own drawings elsewhere. The Radar, Forge, Academy and Sims pages have no drawings of their own, so there he works beside a prop from one of their tools (`hosts` in `js/mascot/amr-art.js`).

He can be picked up on every page. `js/mascot/amr-page.js` handles that in Book 1 and on the welcome page, and `js/mascot/amr-carry.js` in Book 2 and on the plain pages. His movements are 4 × 2 sheets in `assets/companion/motion/`, one continuous movement each, and the tools are in `assets/companion/tools/`. Both are shown exactly as drawn. `film()` in `js/mascot/amr-art.js` and the gestures in `human-ai/amr-figure.js` set their order and timing. In the air he has six sheets: `picked-up`, `swing-left`, `swing-right`, `fall`, `thrown` and `land`. A swing sheet is named after the side his legs trail to, so he shows `swing-left` while he is dragged to the right. A walk is a turn, thirteen drawings for every two steps and a stop, and he moves at the speed of his shoes. He puts the headphones on while an `<audio>` element plays, and naps after about 90 quiet seconds.

Holidays, weather and scenes with something in his hands are movement sheets too. The `acts` table in `js/mascot/amr-art.js` gives each of those sheets its hold times, the drawing that stands for it in a still picture, and three other orders, so the same day does not play the same way every time. A scene in `amr-context.js` or `amr-moments.js` that adds a painted detail, such as the Christmas tree or snow, names its sheet as `film:<sheet>` and uses the numbers printed on it.

To add or replace a sheet, put the drawing on its magenta background in a folder and run `python scripts/art/amr-sheets.py <folder> [name …]` (needs Pillow, NumPy and SciPy). It removes the background, lines him up, matches his colours to the standing figure and updates the tables in `amr-props.js`. Then add its checksum to `scripts/amr-figure-hashes.json`. The older `tool-actions/` and `amr-kit-*` sheets are only there for pages that were already open when the new ones arrived.

Every reaction is on unless the reader turns on **Reduce Amr’s motion** or the device asks for reduced motion.

On the Book screen, open **Settings → Amr scenes** for actions that follow Cairo’s clock, weather and calendar. Choose an action to take tea, observe the sky or join the day’s celebration. On a tool page Amr keeps that tool’s prop while you work.

Repeat a task and tap Amr for **What changed?** or **What should I try next?** These answers use the completed tool output directly and work without the chat provider. The first run establishes a baseline. When you return, Amr can recall the matching task, its completion time and the change since its previous run.

Results are saved in the current browser by default. To share them with your phone, open **Settings → Saved tool results → Link a phone with QR** on your desktop. Scan the QR with your phone’s camera and tap **Link this phone**. The QR works once and expires after five minutes. Generating a new one replaces the previous invitation.

You can also pair manually using **Show private code** on a linked device and **Link this device** on the other. Anyone with the private code can read or clear the linked history. The first pairing includes results already saved in that browser. Runs completed offline sync when the app reconnects.

**Unlink this device** returns to its separate browser-only history. **Clear linked history** clears shared results for the linked devices. The Supabase migrations `20261212090000_sync_amr_results.sql` and `20261212093000_pair_amr_by_qr.sql` supply the sync and QR pairing functions.

- `js/mascot/amr-senses.js` turns page activity into cues. Test it with `node --test scripts/test-amr-senses-outcomes.cjs`.
- `js/mascot/amr-stand.js`, `amr-flow.js`, `amr-props.js` and `amr-bench.js` are his standing figure, the joins between drawings, the props and his work beside a tool. Test them with `node --test scripts/test-amr-stand-outcomes.cjs scripts/test-amr-bench-outcomes.cjs`.
- `js/mascot/mascot-loader.js` loads the chat after app entry or when a reader opens it.
- `js/mascot/amr-art.js` maps tool IDs to full-body frames in `assets/companion/`. The browser loads each WebP sheet on demand.
- `js/mascot/companion-sprites.js` chooses poses for the current tool, section, Cairo weather, calendar and reader interactions.
- `js/mascot/mascot-assistant.js` connects the chat and reading notifications to Amr and the Settings menu.
- `js/mascot/book-chat.js` — `window._BookChat`: a local keyword knowledge base (authored from
  the book) **and** the streaming client for `/api/chat`.
- `api/chat.js` — Vercel **Edge** function that proxies an OpenAI-compatible chat gateway and
  streams the response. Rate-limited per-IP + globally via a Supabase RPC.

The chat tries the server first and **falls back to the local KB** on any error, so the mascot
works even with no key configured (KB-only mode, zero cost).

### Environment variables (Vercel)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `CHAT_API_KEY` | **yes** | — | Bearer token for the chat gateway. If unset, `/api/chat` returns 503 and the client uses the local KB. |
| `CHAT_BASE_URL` | no | `https://chat.amrelharony.com/v1` | Gateway base URL (`/chat/completions` is appended). For Z.AI GLM: `https://api.z.ai/api/paas/v4`. |
| `CHAT_MODEL` | no | `openclaw` | Model name. For Z.AI GLM: `glm-4.6` or `glm-5.1`. |
| `CHAT_DAILY_PER_IP` | no | `25` | Max chat requests per IP per day. |
| `CHAT_DAILY_GLOBAL` | no | `500` | Max chat requests across all users per day (cost ceiling). |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` | no | app's public values | Used by the rate-limit RPC. |
| `SUPABASE_SERVICE_ROLE_KEY` | after the lock below | public key | Secret. Counts chat questions once only the server may do so. Set it in Vercel and never in the repository. |

> Note: setting env vars through the plugin-wrapped `vercel env add` CLI has stored **empty**
> values here — prefer the Vercel dashboard or REST API, and verify the stored value.

### Rate-limit setup

`/api/chat` calls the Supabase RPC `chat_rate_check` (a `SECURITY DEFINER` function backed by the
`chat_usage` table). Apply `supabase/migrations/20260531120000_chat_rate_limit.sql`. Without it,
rate-limiting fails open (chat still works, but the per-IP/global caps aren't enforced).

Anyone can call that function with the public key and use up the day's questions for every reader.
To close it, set `SUPABASE_SERVICE_ROLE_KEY` in Vercel, redeploy, and only then run
`supabase/lock_chat_counter.sql` by hand in the SQL editor. In the other order the limits stop working,
so the file stays outside the migrations folder, where `supabase db push` would run it too early.

### Guestbook and team access

Deploy the site first, then apply `supabase/migrations/20261224100000_repair_guestbook_and_team_access.sql`.
The site works with the database before and after it. A page left open from an older version cannot read
the guestbook afterwards until it is reloaded. `scripts/test-guestbook-team-db.sql` checks the result on a
test database.
