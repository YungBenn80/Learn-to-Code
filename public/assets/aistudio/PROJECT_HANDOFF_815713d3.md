# Learn to Code — Project Handoff

*A complete summary so another AI assistant (Gemini) can continue this project. Written at the end of a long build conversation with Claude. The full source files are in the project folder; this document explains what exists, why, and how to change it safely.*

---

## 1. What this project is

**"Learn to Code"** is a **local Windows desktop app** (Electron) for learning to code, modeled on the **Mimo** app (bite-sized lessons: short explanation → multiple-choice questions → hands-on exercise → review exercises). It runs offline. An **optional AI tutor** talks to a **local model through LM Studio** by default, with a switch to **cloud AI** (Anthropic API).

**The learner's goals:** learn web development and mobile app development, and — equally important — learn to **work with AI-written code as a human supervisor** (prompt well, review, test, debug, keep secrets safe). The course is an *introduction to each subject*, not a job-ready curriculum, and the app says so honestly.

**Current size:** 99 lessons in 10 categories, 579 steps in total, 117 teaching cards with diagrams.

## 2. About the learner and how to work with them

- Beginner with basic Python. Runs **Windows** (Windows 11-era build). Node.js **v26.13.1**, Electron **33.4.11** installed. Has a local model (**Qwen3.8 27B, ~15 GB Unsloth quant**) run via **LM Studio / Bionic**.
- Used Mimo before; wants this app to feel as friendly and complete as Mimo, but free and fully theirs.
- **Preferences they stated (keep these):** sky blue + pearlescent white palette with the **orange accent**; **flat, modern buttons** (they rejected heavy 3D/glossy ones); a **rounded font**; smooth animations everywhere (respecting reduced motion); a **green progress bar with a percentage**; the **"About" cards start collapsed**; varied welcome messages (never the same one twice in a row); a streak that **resets after 24 hours without finishing a lesson**; a hidden **easter egg on the logo**; progress that **resumes** and a **Start over** button on every lesson; "completed" lessons stay completed and show the learner's correct answers.
- **They value honesty.** They caught several bugs by using the app (a false "completed" mark, a layout jump, a review exercise that rejected a correct answer). Always say what was and was not actually tested. Do not claim something works if it was only reasoned about.
- Style that worked: make changes, test them, show results, give a short summary, and always say which files changed so they can replace just those.

## 3. Tech stack and how to run

- **Electron ^33** (main process + sandboxed renderer, `contextIsolation: true`, `nodeIntegration: false`). No frameworks, no bundler: plain HTML/CSS/JS.
- **Needs on the PC:** Node.js (to run Electron and JavaScript exercises) and Python (for Python exercises; invoked as `python`, falling back to `py`).
- **Run:** `npm install` then `npm start` inside the project folder.
- **Known install quirk on the learner's PC:** their npm blocks dependency install scripts by default, so Electron's engine did not download. Fix that worked: `npm install-scripts approve electron`, then `npm rebuild electron --ignore-scripts=false --foreground-scripts`; when unpacking was cut short, they downloaded the Electron v33.4.11 `win32-x64` zip manually into `node_modules\electron\dist` and created `node_modules\electron\path.txt` containing `electron.exe`. The README documents this.
- **No installer yet** (see roadmap).

## 4. Project files

| File | Size | Purpose |
|---|---|---|
| `README.txt` | 26 lines, 1 KB | Setup instructions for the learner |
| `app.js` | 210 lines, 32 KB | All app behavior: navigation, lesson player, progress, review, sandbox, paths, animations, easter egg |
| `fonts.css` | 7 lines, 619 KB | Poppins font embedded as base64 |
| `index.html` | 243 lines, 30 KB | Page structure and **all CSS** (layered overrides) |
| `lessons.js` | 782 lines, 194 KB | All course content, diagrams, intros, order, goals, learning paths |
| `main.js` | 84 lines, 4 KB | Electron main process: window, data file, code runner, AI calls |
| `package.json` | 2 lines, 0 KB | Electron dependency and start script |
| `preload.js` | 6 lines, 0 KB | Safe bridge exposing `window.api` to the page |

Other files in the zip: `package.json` (name `learn-code-app`, `"main": "main.js"`, script `start: electron .`).

## 5. Architecture

### Main process (`main.js`)
Registers IPC handlers (all called through `window.api` from `preload.js`):

| IPC | Does |
|---|---|
| `get` | Returns `{settings, progress}` from `%APPDATA%\learn-code-app\data.json` (cloud key is never sent to the renderer; only `hasCloudKey`). |
| `set` | Saves `progress` (replaces) and merges `settings`; a new `cloudKey` is encrypted with Electron `safeStorage` (`e:` prefix) with a plain fallback (`p:`). |
| `run(code, lang, input)` | Writes the code to a **temporary folder**, runs `python -X utf8 main.py` (fallback `py`) or `node main.js`, passes `input` on stdin, **10 s timeout**, **100 KB output cap**, deletes the folder afterwards. Returns `{stdout, err}`. Not a security sandbox (documented in the UI). |
| `models({baseUrl,key})` | `GET {baseUrl}/models` to list the loaded local model. |
| `ai({messages})` | **Local (default):** POST `{baseUrl}/chat/completions` (default `http://localhost:1234/v1`, LM Studio), sends `chat_template_kwargs:{enable_thinking:false}` and strips `<think>…</think>`. **Cloud:** Anthropic Messages API (`claude-sonnet-5-5` by default, editable), `anthropic-version: 2023-06-01`. |

### Renderer (`index.html` + `app.js` + `lessons.js` + `fonts.css`)
- `lessons.js` loads first and defines data (lessons, intros, paths, order). `app.js` is all the behavior.
- **CSP** (in `index.html`): `default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src about: 'self'`. Because of it, previews cannot run scripts, and fonts are embedded as data URIs.
- **Persistent state** lives in `D.progress` (saved through `api.set`, debounced 250 ms):
  - `done[]` (completed lesson ids), `streak`, `last` (legacy date string), `lastAt` (ms timestamp of last completion), `lastId` (last opened lesson),
  - `lessons[id] = {si, ans}` where `si` is the step to resume at and `ans[stepIndex]` holds `{ok, code?, v?, skipped?}`,
  - `introOpen[tab]` (which About cards the learner expanded), `sbx{py,js,html}` (saved Sandbox code).
- **Layout:** `#app` is a grid: left **sidebar** (`#side`: brand, grouped `#tabs` navigation with colored badges and progress counts, streak/done chips, Settings) and `#stage` (top `header` with ✕ close, centered `#bar` lesson progress, `#search`, "Ask tutor"; `#home` main; `#lesson` main with a fixed footer). `body.focus` hides the sidebar while a lesson is open. Below 900 px the sidebar becomes an icon rail.
- **Home view** (`homeRender`, wrapped by `home()` which animates `#hero` height smoothly): rotating greeting + tip, then a **banner** (dashboard stats and "Continue" card on Paths; progress banner with Start/Continue/Review on course tabs), the collapsible **About** card, then **lesson cards** in a grid (split into rows of 6 with "Lessons 1–6" headings). Search results reuse the card renderer.
- **Tabs (ids):** `paths, python, devtools, web, js, react, backend, mobile, ai, bughunt, projects, sandbox, review`. Course ids equal tab ids for the 10 course tabs. Tab buttons have `data-id` and `data-name` (useful for tests).
- **Other behavior:** Review mode (`REV`, 8 random quiz/fill steps from finished lessons, does not change completion), Sandbox (Python/JS/HTML), AI tutor drawer, settings dialog, rolling-24 h streak, logo easter egg (6 random effects + 5-click achievement), confetti on lesson completion, ripple on buttons, a "ready" pulse when Continue unlocks, quiz options shuffled on every render.

## 6. Lesson data model (`lessons.js`)

```js
{id:'l7', course:'python', title:'Working with text', kind:'', goal:'', steps:[ ...step objects... ]}
```
`kind` and `goal` are **filled in automatically at the end of the file** (from `PRE` + position, and from the `GOALS` map). Lessons are appended inside the `LESSONS` array, then sorted by the `ORDER` map (course → ordered ids) and `PATHS` define suggested routes.

**Step types** (created with small helper functions):

| Type | Helper | Fields |
|---|---|---|
| teach | `T(title,text,code,vis)`; `TJ` = runs as JavaScript; `TN` = no Run button | `code` runs in the lesson; code starting with `<` shows an HTML preview instead; `vis` is an SVG string |
| quiz | `Q(question,[options],correctIndex,why)` | the correct option is shuffled at render time |
| fill | `F(question,code,answer(s),why)` | code contains one `___`; accepts the missing part or the whole line; added to lessons through the `DRILLS` map |
| practice | `P(text,starter,check,expected,hint,solution)`; `PJ` = JavaScript | the app runs `userCode + "\n" + check` and compares **stdout** (trimmed) to `expected` and requires no stderr |
| web | `W(text,starter,mustRegexes,hint,solution)` | live HTML preview in a sandboxed iframe (no scripts); passes when every regex matches the code (case-insensitive) |
| try | `TRY(text,commands,checklist)` | "Try it on your PC" checklist; Continue unlocks when all boxes are ticked or the learner skips |

**Diagram helpers:** `svg, bx, FLOW, CELLS, KV, TABLE, STACK, CYCLE, BOXMODEL, BRANCH, TRACE`. `FLOW/CELLS/KV` exist before the lessons array; `TABLE/STACK/CYCLE/BOXMODEL/BRANCH/TRACE` are defined *after* it, so they must be attached with `V(lessonId, stepIndex, svgString)` at the end of the file (using them inline would throw a temporal-dead-zone error). Use `&lt;` and `&gt;` for angle brackets inside SVG text.

## 7. Course inventory (generated from the actual files)

### Python (`python`) — 20 lessons
- **Lesson 1** · Your first program (`l1`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 2** · Variables (`l2`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 3** · Functions (`l3`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 4** · Making decisions (`l4`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 5** · Combining conditions (`l10`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 6** · Loops and lists (`l5`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 7** · range and while (`l11`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 8** · Working with text (`l7`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 9** · Lists in depth (`l8`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 10** · Slicing and sorting (`l13`) — 2 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 11** · List comprehensions (`l17`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 12** · Dictionaries (`l9`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 13** · Handling errors (`l12`) — 2 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 14** · Find the bug (`l6`) — 1 teach, 2 quiz, 1 practice, 2 fill
- **Lesson 15** · Classes and objects (`l14`) — 2 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 16** · Reading and writing files (`l15`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 17** · Working with dates (`l20`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 18** · Modules and packages (`l16`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 19** · Unit testing with unittest (`l18`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Lesson 20** · Virtual environments and pip (`l19`) — 1 teach, 1 try, 2 quiz, 1 practice, 1 fill

### Dev Tools (`devtools`) — 8 lessons
- **Dev Tools 1** · The terminal (`d1`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 2** · Git: snapshots and undo (`d2`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 3** · Branches and reading diffs (`d3`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 4** · GitHub and pull requests (`d5`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 5** · .gitignore and secrets (`d6`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 6** · npm and package.json (`d7`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 7** · Reading tracebacks (`d4`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Dev Tools 8** · Debugging with print (`d8`) — 1 teach, 2 quiz, 1 practice, 1 fill

### HTML & CSS (`web`) — 9 lessons
- **HTML & CSS 1** · Your first web page (`w1`) — 2 teach, 2 quiz, 1 web, 2 fill
- **HTML & CSS 2** · Lists and links (`w2`) — 2 teach, 2 quiz, 1 web, 2 fill
- **HTML & CSS 3** · Page structure (`w5`) — 2 teach, 2 quiz, 1 web, 1 fill
- **HTML & CSS 4** · Styling with CSS (`w3`) — 2 teach, 2 quiz, 1 web, 2 fill
- **HTML & CSS 5** · Boxes and spacing (`w4`) — 2 teach, 2 quiz, 1 web, 2 fill
- **HTML & CSS 6** · Hover and screen size (`w6`) — 2 teach, 2 quiz, 1 web, 1 fill
- **HTML & CSS 7** · CSS Grid (`w8`) — 1 teach, 2 quiz, 1 web, 1 fill
- **HTML & CSS 8** · Forms (`w7`) — 1 teach, 2 quiz, 1 web, 1 fill
- **HTML & CSS 9** · Accessibility basics (`w9`) — 1 teach, 2 quiz, 1 web, 1 fill

### JavaScript (`js`) — 10 lessons
- **JavaScript 1** · JavaScript basics (`j1`) — 2 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 2** · Functions (`j2`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 3** · Conditions and loops (`j5`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 4** · Arrays and loops (`j3`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 5** · Array methods (`j6`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 6** · Objects and the DOM (`j4`) — 2 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 7** · Modern syntax: destructuring and modules (`j10`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 8** · Handling errors with try and catch (`j8`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 9** · Async and promises (`j7`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **JavaScript 10** · fetch and JSON (`j9`) — 1 teach, 2 quiz, 1 practice, 1 fill

### React (`react`) — 9 lessons
- **React 1** · Components and props (`r1`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 2** · Your first React app (`r5`) — 1 teach, 1 try, 2 quiz, 1 fill
- **React 3** · State (`r2`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 4** · Events and conditions (`r4`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 5** · Forms and controlled inputs (`r6`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 6** · Rendering lists (`r3`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 7** · Lists and objects in state (`r8`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 8** · Sharing state between components (`r7`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **React 9** · Fetching data with useEffect (`r9`) — 1 teach, 2 quiz, 1 practice, 1 fill

### Backend & APIs (`backend`) — 9 lessons
- **Backend 1** · How the web talks (`b1`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 2** · Routes: GET and POST (`b3`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 3** · CRUD and REST (`b5`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 4** · Status codes in depth (`b6`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 5** · JSON (`b2`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 6** · A tiny web server (`b4`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 7** · SQL: your first database (`b7`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 8** · SQL: filter, change, count (`b8`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Backend 9** · Passwords and authentication (`b9`) — 1 teach, 2 quiz, 1 practice, 1 fill

### Mobile (`mobile`) — 9 lessons
- **Mobile 1** · Building phone apps (`m1`) — 2 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 2** · Your first Expo app (`m4`) — 1 teach, 1 try, 2 quiz, 1 fill
- **Mobile 3** · Core components (`m5`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 4** · Layout and styles (`m2`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 5** · Touch and buttons (`m6`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 6** · Typing: forms and inputs (`m8`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 7** · Lists with FlatList (`m7`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 8** · Moving between screens (`m3`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **Mobile 9** · Saving data and calling APIs (`m9`) — 1 teach, 2 quiz, 1 practice, 1 fill

### AI Skills (`ai`) — 10 lessons
- **AI Skills 1** · Asking AI well (`a1`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 2** · Write a spec before you prompt (`a8`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 3** · Debugging with AI (`a3`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 4** · Checking AI code (`a2`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 5** · Tests: your safety net (`a5`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 6** · Reviewing AI code (`a6`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 7** · When AI makes things up (`a7`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 8** · Using AI agents safely (`a9`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 9** · Security basics (`a4`) — 1 teach, 2 quiz, 1 practice, 1 fill
- **AI Skills 10** · Privacy: what not to paste (`a10`) — 1 teach, 2 quiz, 1 practice, 1 fill

### Bug Hunt (`bughunt`) — 8 lessons
- **Bug Hunt 1** · Shopping cart review (`bh1`) — 1 teach, 3 quiz, 3 practice, 1 fill
- **Bug Hunt 2** · Signup checks (security) (`bh2`) — 1 teach, 2 quiz, 3 practice, 1 fill
- **Bug Hunt 3** · Gradebook review (JavaScript) (`bh3`) — 1 teach, 3 quiz, 3 practice, 1 fill
- **Bug Hunt 4** · To-do list review (JavaScript) (`bh4`) — 1 teach, 3 quiz, 3 practice, 1 fill
- **Bug Hunt 5** · Broken web page review (`bh5`) — 1 teach, 3 quiz, 3 web, 1 fill
- **Bug Hunt 6** · Capstone: library system (`bh6`) — 1 teach, 4 quiz, 3 practice, 1 fill
- **Bug Hunt 7** · Bank account review (classes) (`bh7`) — 1 teach, 3 quiz, 3 practice, 1 fill
- **Bug Hunt 8** · Order processing review (JavaScript) (`bh8`) — 1 teach, 4 quiz, 3 practice, 1 fill

### Projects (`projects`) — 7 lessons
- **Project 1** · Tip calculator (`p1`) — 1 teach, 3 practice, 1 quiz
- **Project 2** · Word counter (`p4`) — 2 teach, 3 practice, 1 quiz
- **Project 3** · To-do list logic (`p2`) — 3 teach, 3 practice, 1 quiz
- **Project 4** · Profile card (`p3`) — 2 teach, 3 web
- **Project 5** · Build a React notes app (`p5`) — 2 teach, 2 try, 3 practice, 1 quiz
- **Project 6** · Build a Flask tasks API (`p6`) — 3 teach, 3 practice, 1 try, 2 quiz
- **Project 7** · Full stack: React + Flask + SQLite (`p7`) — 4 teach, 4 quiz, 5 practice, 2 try

Step totals: teach: 131, quiz: 203, practice: 114, fill: 108, try: 8, web: 15.

**Paths tab:** **Web app builder** (25 lessons); **AI-assisted developer** (23 lessons); **Mobile app builder** (21 lessons); **Python foundations** (14 lessons).

## 8. Design system

- **Palette (CSS variables in `:root`):** `--sky:#87ceeb`, `--soft:#e4f4fc`, `--line:#b4dcf0`, `--ink:#24272f`, `--dim:#5f6677`, `--pri:#ff6b4a` (accent, used for borders/highlights), `--pri-btn:#cf3f18` (buttons with white text, 4.8:1 contrast), `--pri-text:#c2410c` (small orange text, 5.2:1), `--green:#4cd08a` (progress fills), page background is a faint pearlescent gradient.
- **Type:** Poppins (400/500/700) embedded as base64 in `fonts.css`; an optional `fonts/Nunito.ttf` is used first if the learner adds it. Code uses Cascadia Code / Consolas.
- **Buttons:** flat white with a thin outline; primary is solid dark orange; hover tints; press scales slightly. All interactive elements animate with spring-like easings; everything respects `prefers-reduced-motion`.
- **CSS convention:** the stylesheet is layered. New overrides are **appended just before the final `@media (prefers-reduced-motion:reduce)` block**, and rely on equal-or-higher specificity (`body button…`, `body #tabs button.tab…`) to win. When changing a look, search for an earlier rule that sets the same property.
- **Accessibility done so far:** visible focus rings, `aria-label`s, keyboard access for the logo easter egg, reduced-motion support, contrast fixes for orange text and buttons.

## 9. How to extend (and the traps)

**Add a lesson**
1. Insert an object into the `LESSONS` array in `lessons.js` (inside the array, before the closing `];`), with `course` set for non-Python courses (`python` is the default).
2. Add one fill drill in the `DRILLS` object (`Object.assign(DRILLS,{...})` before `Object.entries(DRILLS)`).
3. Add its id to `ORDER[course]`, a sentence to `GOALS`, and optionally to `INTRO[course].learn` and any `PATHS`.
4. Add its id to the `NEWER` array in `app.js` so a false "completed" mark is cleaned up unless saved answers prove it was finished.
5. Run the verification script (appendix).

**Add a category:** add the id to `TABS`, `GROUPS` and `BADGE` in `app.js`, to `INTRO`, `ORDER` and `PRE` in `lessons.js`, and give lessons `course:'<id>'`.

**Traps that already bit us**
- Strings in `lessons.js` are mostly **single-quoted JavaScript strings**: use `\n` for newlines, escape `\'`, avoid raw apostrophes in prose, and double the backslashes for Python regexes (`\\w`).
- When patching files with scripts, **`re.sub` replacement strings treat backslashes specially** (this once injected a real newline into a JS string and broke `app.js`). Use plain `str.replace`.
- Lesson checks compare **stdout only** and require empty stderr, so tests that print to stderr (`unittest`) must capture results (see the `is_palindrome` lesson for the pattern).
- Any practice whose starter code prints `None` or errors still must *not* equal the expected output (verify this).
- Do not put new HTML ids that duplicate existing ones; `app.js` looks elements up by id (`#tabs, #brand, #streak, #doneChip, #gear, #closeBtn, #bar, #fill, #pct, #search, #askBtn, #home, #hero, #hello, #banner, #intro, #list, #lesson, #card, #prac, #code, #prev, #out, #next, #back, #startover, #uncomplete, #tutor, #dlg`).
- Home navigation goes through `home()` (a wrapper that animates the greeting block), not `homeRender()` directly.

## 10. How it was tested (and what was NOT)

**Tested (headless, not in Electron):**
- A Python script using **Playwright + headless Chromium** loads `index.html` with a stubbed `window.api`, clicks through tabs, lessons, quizzes, exercises, search, settings, tutor drawer and the easter egg; steps through every lesson to catch errors; measures layout positions; checks computed animation names; and simulates restarts using `localStorage` as the fake data store.
- A **random-walk fuzz test** (thousands of random clicks) asserting no lesson becomes "done" unless its completion screen appeared.
- **Exercise verification** (appendix): for every practice step, the *solution* passes and the *starter* does not; every teaching demo runs; every fill drill has a blank; every SVG parses as valid XML; every path/order id exists.
- The Flask projects were verified by running the lesson's own `app.py` code with **Flask's test client** (status codes, CORS preflight, SQLite persistence).
- A fake clock was used to test the 24-hour streak rules.

**Never verified (be honest about these):**
- The app has **not been run inside Electron by the assistant**; everything above is browser and script based. The learner runs it on Windows and reports problems.
- **React/JSX and Expo code** in lessons were only checked for syntax balance and by simulating the logic; the JSX itself was never executed here.
- Animations were checked by reading computed styles, not by watching them move.

## 11. Roadmap and open ideas

- **Windows installer (`.exe`)** with electron-builder, so the app starts without a terminal (needs testing on the learner's PC).
- **A slower, human-style read-through** of all lessons for beginner clarity (the audit so far was automatic: average teaching card ≈ 38 words, none over 75).
- More Python depth, and more **Bug Hunt** projects with bigger apps (React component, small Flask API).
- Possible polish: animate the About card / list height changes, a streak grace period (e.g., 30 h) instead of strict 24 h, more welcome messages and logo easter-egg effects, a "mark lesson not done" entry on lesson cards.
- The learner's earlier "polish pass" list: clarity read-through, whole-course ordering check, consistency check, first-run experience, optional installer.

## 12. History in brief (decisions and fixes worth knowing)

1. Started as a plain list of Python exercises → rebuilt to the **teach → quiz → practice → review** format after the learner said it was not beginner friendly.
2. Redesigned several times (dark blue → sky blue/pearlescent white; glossy buttons → flat; added rounded font, animations, progress bars).
3. Added categories as tabs, then many courses; added Sandbox, Review, Paths, Projects, Bug Hunt, Dev Tools, AI Skills.
4. Bugs found by the learner and fixed: a Review exercise rejecting the full line as an answer; the tab bar jumping when greeting text changed height; a false "Tip calculator completed" mark (added automatic cleanup); layout shift from scrollbars.
5. Polish pass found that **191 of 203 quiz answers were option A** → answers are now shuffled at render time.
6. Latest redesign: sidebar navigation, banners, lesson cards, search, focus mode, centered lesson progress bar.

## 13. Suggested first message to Gemini

> I'm continuing a project called "Learn to Code" (Electron, local Windows app). I'm giving you the whole folder plus this handoff document. Please read `HANDOFF.md` first, then `main.js`, `index.html`, `app.js` and `lessons.js`. Keep the learner's preferences (section 2), follow the extension rules and traps (section 9), tell me exactly which files you change, and be honest about what you did and did not test. First task: *[write your request here]*.

---

## Appendix A — exercise verification script (Node)

Run from a scratch folder with the project's `lessons.js` path adjusted. It checks that every solution passes and every starter fails.

```js
const fs=require('fs'),{spawnSync:x}=require('child_process');
eval(fs.readFileSync('lessons.js','utf8')+';globalThis.LS=LESSONS;globalThis.OR=ORDER');
const ids=LS.map(l=>l.id),all=Object.values(OR).flat();
console.log('order covers all lessons:',all.length===ids.length&&new Set(all).size===ids.length);
let bad=0;
LS.forEach(l=>l.steps.forEach(s=>{
  if(s.t==='practice'){
    const js=s.lang==='js',run=c=>x(js?'node':'python3',['-'],{input:c,encoding:'utf8'});
    const a=run(s.solution+'\n'+s.check);
    if(a.stdout.trim()!==s.expected||a.stderr){bad++;console.log('SOLUTION FAILS',l.id)}
    const b=run(s.starter+'\n'+s.check);
    if(b.stdout.trim()===s.expected&&!b.stderr){bad++;console.log('STARTER ALREADY PASSES',l.id)}
  }
  if(s.t==='web'){
    if(!s.must.every(m=>new RegExp(m,'i').test(s.solution))){bad++;console.log('WEB SOLUTION FAILS',l.id)}
    if(s.must.every(m=>new RegExp(m,'i').test(s.starter))){bad++;console.log('WEB STARTER PASSES',l.id)}
  }
  if(s.t==='fill'&&s.code&&!s.code.includes('___')){bad++;console.log('NO BLANK',l.id)}
}));
console.log('problems:',bad);
```

## Appendix B — minimal browser-test stub

To test the renderer without Electron, inject a fake API before the page loads (Playwright `add_init_script`):

```js
window.api={
  get:async()=>({settings:{},progress:{done:[],streak:0,last:''}}),
  set:async()=>true,
  run:async()=>({stdout:'',err:''}),
  ai:async()=>({text:'ok'}),
  models:async()=>({ids:[]})
};
```
