# SheetToTask: Rules & Decisions

Every rule and decision agreed while building SheetToTask (12 Dec 2026).
Read this before changing anything. If a change breaks a rule, ask first.

---

## 1. Working rules (how changes are made)

1. **FIRST & MAJOR RULE — Wait for "code":** **Do NOT write code, make changes, or compile until the user finishes giving all feedback and explicitly says "code".** Until then, only collect information, discuss, answer yes/no, and confirm what should be done so repetitive work is avoided.
2. **Understand first, code second.** If a request is unclear, repeat it back in plain words and wait for "go".
3. **Keep it simple.** Choose the easiest option that works. No extra features nobody asked for.
4. **Three design rules for everything:**
   - It must be **readable in 10 seconds**.
   - **Nothing is ever blank.** No empty boxes, dashes or "0" placeholders. Show a meaningful word, or hide it.
   - **Nothing ever goes outside its box or screen boundary.**
   - **Do not repeat information** in two places on the same screen.
5. **After every change (when told to code):** update the test link and give a fresh `SheetToTask.zip`.
6. **When uploading to GitHub:** name which old files in `docs/assets/` to delete. Keep only the newest `index-….js` and `index-….css`.
7. **Give complete files** ready to upload, never code snippets to paste in by hand.
8. **Every change updates `README.md`, `RULES.md`, `DESIGN.md`, and `PROJECT_HANDOFF.md`**, all inside the same zip, every time.
10. **Non-Coder Delivery Rule (`README.md`):** Every time a new package or change is handed over, put clear click-by-click implementation/upload steps inside `README.md` (and in the reply) for a non-coder, and keep SheetToTask's markdown files completely separate from personal studio / Business Health docs.
9. **Strict animation rule:** Every animation and transition across both desktop and mobile **must use `ease-in-out` and last at least `0.5s` (`500ms`)**. Desktop hover actions must expand/fade smoothly without flickering or snapping nearby cards up and down when scrolling the pointer over tasks.

---

## 2. Adding tasks

| # | Rule |
|---|---|
| 2.1 | **One way to add a task:** every "Add" opens the full-screen Create screen. The small inline quick-add box was removed. |
| 2.2 | **+ Create button:** bigger and bold, but **light**: a soft tint of the accent colour and a shadow. **No solid blue**, which hurts the eyes. Far left of the action row. |
| 2.3 | **Phone:** the top Create button is hidden, and a round **+** sits at the bottom-right instead (thumb reach). |
| 2.4 | **Each day** has one dashed **+ Add task** button. The "No open tasks" empty box was removed. |
| 2.5 | **Shortcuts:** press **N** anywhere to open Create; **Enter** in the title saves. |
| 2.6 | **Last used tag** is pre-selected next time. |

## 3. Create / Edit screen

| # | Rule |
|---|---|
| 3.1 | **Date row, in order:** **Today · Tomorrow · (day after, e.g. "Mon 14") · 📅 Pick date**. Picking a date shows it on the chip, e.g. "25 Dec 2026". |
| 3.2 | **Mark as completed** shows **only when editing** (using a clean circular check toggle). It makes no sense for a task that doesn't exist yet. |
| 3.3 | **Tags show a coloured dot only**, never a checkbox. The selected tag = tinted chip with a coloured border. |
| 3.4 | **Repeat sits on its own row**, left-aligned under the date, as a **grey box**: `↻ Doesn't repeat ⌄`. It must not be far right, where it's out of sight. |
| 3.5 | **Buttons & clean layout:** **📌 Pin** button + **Save** when creating (top-right next to top-left `✕`, like Google Keep & Calendar); **📌 Pin** + **Update** (top-right) and **Update entry** (bottom) when editing. On **phone**, keep divider rows clean with no nested boxes around every field or unselected chip; the title wraps left-aligned across lines without auto-scrolling to the end when editing an existing task. |
| 3.6 | **Delete task** = small grey link bottom-left of the edit screen (not next to Update). Asks first: normal task → "Delete this task completely?"; repeating task → "This task repeats. Delete all N entries of it?". The 🗑 on a card deletes only that one entry. |
| 3.8 | **2-box editor (`Title` + `Note`):** No separate Description box. Box 1 = **Title**; Box 2 = **Note** (details, clickable links, or what happened — shows on cards with `📝` and in the Report's "Notes this month"). Opening older tasks merges any legacy description into **Note** so nothing is lost. |
| 3.9 | **Editing a repeating task's title or tag** asks on save: **[This entry only] [All entries]**. When editing later, the Note stays with its own entry (creating a new repeat puts its initial Note on every copy). |
| 3.10 | **Opening a done task:** the first thing shown is "✓ This task is done · [Mark as not done]". The "Mark as completed" box is only for open tasks. |
| 3.11 | **Editing a done task** un-ticks it automatically with a short animation ("↩ Un-ticked because you edited it · [Keep it done]"). On save it asks: "This task was marked done. Save it as not done?" **[Keep it done] [Mark as not done]**. |
| 3.12 | **Attachments (Keep style):** Create/Edit includes a **Quick link** field (fetches Open Graph `og:image`, title & site name via `/api/link-preview`, or YouTube thumbnail client-side, falling back gracefully on static hosts) and an **Attach photo** picker (compressed locally in the browser, saved on device, shown as a card thumbnail with tap-to-zoom lightbox). |
| 3.7 | **One short note only.** Never two warnings or long text. |

## 4. Repeating tasks

| # | Rule |
|---|---|
| 4.1 | **Options (how often):** **Every day · Every month · Every 3 months · Every year**. "Don't repeat" is **not** inside the list; use the ✕ next to the box instead. |
| 4.2 | **Starts on 📅:** any date (e.g. the 1st), independent of today. It also sets the task's date. |
| 4.3 | **Copies created:** monthly = 12, every 3 months = 4, yearly = 5 (birthdays), daily = **rolling 30 days ahead, until stopped**. Topped up each time the app opens. |
| 4.4 | **Short dates:** 31st → last day in shorter months (28/29 Feb, 30 Apr…). |
| 4.5 | **Each copy is ticked off on its own.** Badge on cards: **↻ 2/12**, or **↻ Daily**. |
| 4.6 | **Daily tasks are never "overdue".** A missed day is not added to the Overdue bar, "Move to today" or the Report. Monthly / 3-monthly / yearly **do** count as overdue (missed bills matter). |
| 4.7 | **Changing a repeat while editing** (e.g. monthly → daily, or ✕): a warning appears under the options: *"⚠ Changing this also changes the scheduled entries after this one. Earlier entries stay."* **[Cancel] [OK]**. **OK** hides the warning and keeps the new choice highlighted. **Cancel** restores the old choice. The Update buttons stay greyed out, with a reason, until OK or Cancel is pressed. |
| 4.8 | **No warning** when the task was one-time before (nothing else is affected). |
| 4.9 | **On Update:** this entry + later copies are rebuilt with the new plan; earlier copies stay unchanged. |
| 4.10 | **↻ Repeating** chip in the Tags bar → one list of all repeats: name · how often · next date · done count. Tap a row to open its next entry. |
| 4.11 | **New task summary line:** "12 tasks: 1 Jan → 1 Dec 2027", or "Every day, until you stop it." |

## 5. Board & views

| # | Rule |
|---|---|
| 5.1 | **Views:** 3-Day (default) · Split · Month · │ · **Report** (a divider separates Report), plus Sheet (table). |
| 5.7 | **Home:** clicking the **SheetToTask** name or **Today** → 3-Day view with **today in the middle** (yesterday · today · tomorrow). |
| 5.8 | **Each day column (Keep + Google Tasks style), in order:** **📌 Pinned** tasks first → new one-time tasks (newest on top) → "↻ Repeating" line → repeating tasks → "Done (N)" line → done tasks, struck through, description in small light text, note 📝. **Regular cards stay calm and neutral** (`var(--line)` border, neutral background) so nothing looks permanently highlighted—tag badges and colored `○` rings identify categories cleanly, while tinted highlights/borders are reserved strictly for **📌 Pinned**, **Selected**, and **Just moved** cards. **One tap** on the `○` un-ticks. Hovering a card on laptop smoothly reveals (`≥ 0.5s ease-in-out`) **📌 Pin**, **Move**, **Select multiple** (or `Ctrl/Shift+Click`, opening a Gmail-style Multi-Select bar for `Done / Reopen`, `Pin`, `Delete` + bottom **Undo**), or **🗑 Delete**. Grabbing & dragging a card on laptop dims/blurs the background and floats a lifted `1°`-tilted card with a deep shadow over the drop slots. The column scrolls inside itself; **+ Add task** stays at the bottom. |
| 5.9 | **Tags bar** shows only tags that have tasks. **Tap a tag = show only that tag; tap again = show all.** All tags stay available in Create. |
| 5.10 | **Sheet view** shows clean `○` status circles (no square checkboxes), the tag's colour dot (same colours as the board), and 15 rows at a time + **Show more**. (See 5.18.) |
| 5.11 | **Search:** top 5 matches + "Show all N" (full scrollable list on phone), with clean `○` check circles. Searches title, description, tag, date and notes, and highlights matching text in warm yellow (`<mark>`). No "smart" suggestions. |
| 5.12 | **Another year** is shown short: `"5 Jan '27"`, `"January '27"`, `"Jan '27"`. Current-year month headers stay clean (`"December"`). |
| 5.14 | **Tags bar counts open tasks only** (done tasks don't count; a repeating task counts once), e.g. "Work 3". A tag with no open tasks is hidden. |
| 5.15 | **Month & Split calendars:** a "‹ Nov · December 2026 · Jan ›" bar on top; mouse wheel, ← → keys and swipe also change the month. Arrow keys work even right after clicking a button. |
| 5.16 | **Report counts a repeating task once**, not once per day. Big numbers / donut / tag bars = one-time tasks + each repeating task once (done when all its entries up to today are done). A "↻ Repeating tasks" card shows each one: name · tag · how often · "5 of 31 done this month". |
| 5.17 | **Report notes:** each row shows the **date in bold** ("Mon, 14 Dec"), tag, Done/Open, task name and 📝 note. **Tapping a note jumps to that day and highlights the task** with a short animation. It does not open the task. |
| 5.18 | **Sheet view:** columns **Date · Status (`○` Open / `✓` Done) · Tag · Task**. Tag is a real dropdown. **Tap a row to open the task.** No "Open" button and no "Back to…" button; a **Sort** menu instead: Date · Name (A–Z) · Newest added · Tag. One-time tasks first (15 at a time + Show more), then a **↻ Repeating** section with **one row per repeating task** ("Next: 14 Dec · Daily"). |
| 5.19 | **Sample tasks** start with **"Sample · "** (friendlier than "dummy"). **Clear sample tasks** shows "Sample tasks removed · Undo". The footer link **Show sample tasks** brings them back anytime. Your own tasks are never touched. |
| 5.13 | **Theme:** just **☀ Light / 🌙 Dark** with a text label. Follows the laptop/phone setting until the user flips the switch; then their choice is remembered. |
| 5.2 | **Overdue bar:** red "Overdue (3) · task, task…" with **Move to today**. Shows only when something is overdue. |
| 5.3 | **Sample notice:** "Tasks starting with Sample · are examples" + **Clear sample tasks**. Replaces the old Reset button, which could wipe real tasks. |
| 5.4 | **Tags bar (filter):** filled dot = shown; empty ring + crossed-out name = hidden. |
| 5.5 | **Report** (per month, arrows to change): big numbers **Done · Still open · Overdue** (Overdue hidden when 0) + **donut by tag** + **bar per tag** (done / total). |
| 5.6 | **Footer & Version (`v53` onwards):** "SheetToTask v53 · free & open source · Your tasks stay on this device · Make it yours" (bump `v53`, `v54`… on future releases; also shown in phone `☰` About section). |

## 5b. Phone layout (< 768 px, portrait & landscape)

Laptop & wide-tablet views (`>= 768 px`) keep the full workspace (compact header search toggle at `768–1023 px`, full inline search at `>= 1024 px`). Rules below apply to phones in both portrait and landscape (`< 768 px`):

| # | Rule |
|---|---|
| 5b.1 | **No sideways scrolling / boundary rule:** every card, row, and word stays inside its box and screen width (`overflow-x: clip`, `min-w-0`, `break-words`). Top notice shortens to *"ⓘ Saved in this browser only · Export to back up"*. |
| 5b.2 | **Top bar:** compact `h-12` solid-background sticky bar with `☰` menu · short month/year (e.g. `Dec 2026` or `Jan '27`, or `December ▾ / January '27 ▾` in Month view) · `🔍` Search · **☀ Light / 🌙 Dark** pill switch (replacing the old `[12]` badge so the day number never repeats above `12 Dec · Sat · Today`), with clear vertical spacing above the Overdue/Sample chips so nothing bleeds through or collides. When viewing another date in Day or Month view, a single non-repeating `Today` chip appears in the card header to jump back. |
| 5b.3 | **`☰` drawer (grouped with labels & dividers):** **Views** (**Day · Month**), **Overview** (**Report · Sheet**), **Schedule** (**Repeating**), **Tags** filter (coloured dots + open counts), **Sort tasks** (`Manual order`, `By tag`, `Open first`), **Tools** (**Import · Export · Share SheetToTask · Sync · Add to Home screen** — theme toggle lives only in the top bar so it is never repeated), and **About SheetToTask** at the bottom (open-source note, *"Your tasks stay on this device"*, *"Make it yours"*, and *"Show sample tasks"* when cleared; the page footer is hidden on `< 768 px` so nothing is repeated). |
| 5b.4 | **Default = single Day card (Keep + Google Tasks style):** opens on Today. Cards stay calm and neutral with crisp `16px` (`1.5px`) circular `○` rings aligned directly with the first line of the task title (tapping still uses an invisible thumb-friendly hit zone, with details, notes, attachments, and `• Tag` / `↻ Repeat` badges neatly left-aligned below). Tinted highlight/border applies only when **📌 Pinned** or **Selected**. Tap `○` for 1-tap Done/Reopen, tap a card to open & edit, or **long-press any card** to enter Gmail-style **Multi-Select** (`↑` / `↓` arrows when 1 open task is selected in `Manual order`, `Done / Reopen`, `📌 Pin`, `🗑 Delete` + bottom **Undo** bar). Swiping left/right **anywhere on the full-height Day screen**—including empty space below short or empty cards—switches days smoothly (`0.5s ease-in-out`). |
| 5b.5 | **Nothing is ever blank (empty day):** instead of a tall empty box, an empty day shows one compact row: `"Nothing planned for Fri, 11 Dec · + Add task"`. |
| 5b.6 | **Phone Month view (two states on one screen):** opens half-and-half with the compact 7-column dot calendar + horizontally scrollable month chip strip (`Nov · Dec · Jan '27 · Feb '27…`) on top, and the tapped day's tasks below (using thin `○` check rings instead of white squares). Scrolling the task list up, swiping up, or tapping `December ▾` / `Expand` slides the calendar away to show tasks full-screen; tapping `December ▴` / `Calendar` or pulling down brings it back. |
| 5b.7 | **Tags, Overdue & Sample on phone:** Tags live in the `☰` drawer (only showing a `Tag: … ✕` chip on the board when a filter is active); Overdue and Sample notices shrink to compact chips (`Overdue N ›` expandable chip, `Sample tasks · Clear`). |
| 5b.8 | **Sheet on phone:** renders as tap-to-edit task cards (with thin `○` check rings and inline tag dropdown) instead of a squeezed 4-column table. |
| 5b.9 | **Search on phone:** opens a full-width overlay with autofocused input and scrollable result cards underneath (using thin `○` check rings), highlighting matching text across tags, titles, descriptions, and notes. |
| 5b.10 | **Android Back button & PWA:** pressing Back closes the topmost open overlay (Editor, Search, `☰` drawer, Import, or Repeating) instead of leaving the app. Includes a Web App Manifest, Service Worker, and app icons so users can install SheetToTask to their Home screen. |

## 6. Import / Export

| # | Rule |
|---|---|
| 6.1 | **Import:** `.csv` and calendar `.ics` (Google Calendar, Outlook, Apple). Several files at once merge into one list. |
| 6.2 | **Merge or Start fresh (one rule for all):** Every import offers two clear choices: **Merge with current tasks** (default — keeps existing tasks, skips same-date + same-title duplicates, adds new ones) or **Start fresh (Replace all tasks)** (replaces everything currently on the board with the file's tasks + **Undo** bar). |
| 6.3 | **CSV columns:** Date, Done, Tag, Task (+ optional Notes, Repeat, Note). Dates `2026-12-31`, `31-12-2026`, `31/12/2026`, or Excel `31-Dec-26`. Repeat restores both new `#id` exports and older CSV exports. |
| 6.4 | **Calendar events** → tag "Calendar", with the time in front of the title ("10:00 Discovery Call"). Repeating calendar events come in once. |
| 6.5 | **Export** → `SheetToTask-<date>.csv`, columns: Date · Done · Tag · Task & Detail · Repeat. |

## 7. Data & privacy

| # | Rule |
|---|---|
| 7.1 | **Public demo = this device only.** No sign-in; the owner never holds anyone's data. |
| 7.2 | **"Make it yours":** people fork the repo and add **their own** Firebase in `docs/firebase-config.js` (one file, no rebuild needed). |
| 7.3 | **Sign in with Google** shares only name + email. No Drive access, so no "unverified app" warning. |
| 7.4 | **One-time privacy note** before sign-in. It must not promise "nobody can ever see it". |
| 7.5 | **Firestore rules:** each user can read/write only `users/{their uid}`. |
| 7.6 | **Not chosen:** public "anyone can edit" sheets (unsafe), the owner's own Firebase for strangers, Gmail emails (would bring back the warning). |
| 7.8 | **Google sign-in (save to Firebase or own Google Sheet)**: good idea, **kept for the future** (12 Dec 2026). Keep the app simple for now. |
| 7.7 | **Deferred:** "Connect my Google Sheet" (Job Finder Apps Script as storage), option B. Decided **not** to do it for now (12 Dec 2026). |

## 8. Naming

- App and repo name: **SheetToTask** (capital S, T, T, easy to read).
- Repo: `github.com/PankajKukreti/SheetToTask` · Live: `https://pankajkukreti.github.io/SheetToTask/`
- Repo description: *Free, simple task planner like Google Keep and Calendar: 3-day, month and report views, monthly repeats, CSV and calendar import. Your tasks stay on your device.*

---

## 9. v53 Upgrades (Checklists, Weekly Repeat, Schedule Month & DIY Google Sheet)

| # | Rule |
|---|---|
| 9.1 | **Interactive Checklists (`checklist?: ChecklistItem[]`):** Tasks can hold Google Keep-style checkable sub-items (`☐`). Users can tick/untick sub-items directly from Day view cards, Month Schedule cards, or inside the editor, persisted in Sheet CSV column 7 (`Checklist`) and Apps Script `Tasks` tab. |
| 9.2 | **Repeat includes Every Week:** `repeatEvery = 7` (`Every week · 12 weeks`) is added alongside `Daily`, `Monthly`, `3-Monthly`, and `Yearly`. |
| 9.3 | **Unified Month / Year Label (`Dec '26`, `Jan '27`):** All mobile view top bars (Day, Month & Schedule, Report) format month/year consistently via `formatMobileTopMonth`. |
| 9.4 | **Google Calendar-Style Phone Month & Schedule View:** Opens with a collapsible 7-column dot calendar above a continuous day-by-day task stream. Scrolling down smoothly collapses the calendar (`500ms ease-in-out`); tapping the top month header toggles it up/down. Empty days appear as slim, compact single-line separated boxes (`Nothing planned · +`) instead of tall empty boxes or fake samples. Includes a one-tap `Day view` toggle in the sub-bar or by tapping any day header. |
| 9.5 | **Calm Editor Toolbar + Native Voice Tip + Back Guard:** Editor displays Checklist prominently with quiet icon/text actions underneath (**Add note**, **Add link**, **Copy text**) plus a subtle keyboard microphone / `Win + H` voice typing tip. Closing/Back with unsaved changes prompts **Go back without saving? [Go back] [Stay]**. Existing tasks auto-save gently (`600ms`) and display a floating toast (**Saving…** → green **✓ Saved** / **Saved to Sheet**). Refresh resumes active navigation view and unsaved draft automatically. |
| 9.6 | **DIY Private Google Sheet Sync (`apps-script/Code.gs`):** Optional zero-cost two-way sync to the user’s own Google Sheet Web App URL (+ optional `SYNC_TOKEN` passcode), using `LockService`, `REV` revision tracking, `text/plain` POSTs, and local-only photo storage so Sheet 50k cell limits are never hit. Public users own and manage their own data/deployments. |
| 9.7 | **Custom PWA Icon Shortcut:** Home Screen install instructions guide users to bookmark/install their standalone GitHub Pages PWA URL (never raw `script.google.com` iframe URLs) while connecting DIY Google Sheet sync inside the app. |