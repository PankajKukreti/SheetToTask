# SheetToTask: Rules & Decisions

Every rule and decision agreed while building SheetToTask (12 Dec 2026).
Read this before changing anything. If a change breaks a rule, ask first.

---

## 1. Working rules (how changes are made)

1. **Understand first, code second.** If a request is unclear, repeat it back in plain words and wait for "go".
2. **Keep it simple.** Choose the easiest option that works. No extra features nobody asked for.
3. **Two design rules for everything:**
   - It must be **readable in 10 seconds**.
   - **Nothing is ever blank.** No empty boxes, dashes or "0" placeholders. Show a meaningful word, or hide it.
4. **After every change:** update the test link and give a fresh `SheetToTask.zip`.
5. **When uploading to GitHub:** name which old files in `docs/assets/` to delete. Keep only the newest `index-….js` and `index-….css`.
6. **Give complete files** ready to upload, never code snippets to paste in by hand.
7. **Every change updates `PROJECT_HANDOFF.md` and `RULES.md`** (this rule book), in the same zip, every time.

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
| 3.2 | **Mark as completed** shows **only when editing**. It makes no sense for a task that doesn't exist yet. |
| 3.3 | **Tags show a coloured dot only**, never a checkbox. Checkboxes mean "task done" only. The selected tag = tinted chip with a coloured border. |
| 3.4 | **Repeat sits on its own row**, left-aligned under the date, as a **grey box**: `↻ Doesn't repeat ⌄`. It must not be far right, where it's out of sight. |
| 3.5 | **Buttons:** **Save** when creating; **Update** (top) and **Update entry** (bottom) when editing. |
| 3.6 | **Delete task** = small grey link bottom-left of the edit screen (not next to Update). Asks first: normal task → "Delete this task completely?"; repeating task → "This task repeats. Delete all N entries of it?". The 🗑 on a card deletes only that one entry. |
| 3.8 | **Description ≠ Note.** Description = what the task is. **Note** = what happened (e.g. "Client replied: no longer needs the service"). The Note shows on the card (📝) and in the Report's "Notes this month". The old "Meeting or reference link" field became the Note field; links in Description still work. |
| 3.9 | **Editing a repeating task's name / description / tag** asks on save: **[This entry only] [All entries]**. The Note always stays with its own entry. |
| 3.10 | **Opening a done task:** the first thing shown is "✓ This task is done · [Mark as not done]". The "Mark as completed" box is only for open tasks. |
| 3.11 | **Editing a done task** un-ticks it automatically with a short animation ("↩ Un-ticked because you edited it · [Keep it done]"). On save it asks: "This task was marked done. Save it as not done?" **[Keep it done] [Mark as not done]**. |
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
| 5.8 | **Each day column, in order:** new one-time tasks (newest on top) → "↻ Repeating" line → repeating tasks → "Done (N)" line → done tasks, struck through, description in small light text, note 📝. **One tap** on the box un-ticks. The column scrolls inside itself, so busy days keep the screen the same size. **+ Add task** stays at the bottom. |
| 5.9 | **Tags bar** shows only tags that have tasks. **Tap a tag = show only that tag; tap again = show all.** All tags stay available in Create. |
| 5.10 | **Sheet view** shows the tag's colour dot (same colours as the board) and 15 rows at a time + **Show more**. (See 5.18.) |
| 5.11 | **Search:** top 5 matches + "Show all N". Searches title, description, tag, date and notes. No "smart" suggestions. |
| 5.12 | **Another year** is shown short: "5 Jan '27". |
| 5.14 | **Tags bar counts open tasks only** (done tasks don't count; a repeating task counts once), e.g. "Work 3". A tag with no open tasks is hidden. |
| 5.15 | **Month & Split calendars:** a "‹ Nov · December 2026 · Jan ›" bar on top; mouse wheel, ← → keys and swipe also change the month. Arrow keys work even right after clicking a button. |
| 5.16 | **Report counts a repeating task once**, not once per day. Big numbers / donut / tag bars = one-time tasks + each repeating task once (done when all its entries up to today are done). A "↻ Repeating tasks" card shows each one: name · tag · how often · "5 of 31 done this month". |
| 5.17 | **Report notes:** each row shows the **date in bold** ("Mon, 14 Dec"), tag, Done/Open, task name and 📝 note. **Tapping a note jumps to that day and highlights the task** with a short animation. It does not open the task. |
| 5.18 | **Sheet view:** columns **Date · Status (Open / Done) · Tag · Task**. Tag is a real dropdown. **Tap a row to open the task.** No "Open" button and no "Back to…" button; a **Sort** menu instead: Date · Name (A–Z) · Newest added · Tag. One-time tasks first (15 at a time + Show more), then a **↻ Repeating** section with **one row per repeating task** ("Next: 14 Dec · Daily"). |
| 5.19 | **Sample tasks** start with **"Sample · "** (friendlier than "dummy"). **Clear sample tasks** shows "Sample tasks removed · Undo". The footer link **Show sample tasks** brings them back anytime. Your own tasks are never touched. |
| 5.13 | **Theme:** just **☀ Light / 🌙 Dark** with a text label. Follows the laptop/phone setting until the user flips the switch; then their choice is remembered. |
| 5.2 | **Overdue bar:** red "Overdue (3) · task, task…" with **Move to today**. Shows only when something is overdue. |
| 5.3 | **Sample notice:** "Tasks starting with Sample · are examples" + **Clear sample tasks**. Replaces the old Reset button, which could wipe real tasks. |
| 5.4 | **Tags bar (filter):** filled dot = shown; empty ring + crossed-out name = hidden. |
| 5.5 | **Report** (per month, arrows to change): big numbers **Done · Still open · Overdue** (Overdue hidden when 0) + **donut by tag** + **bar per tag** (done / total). |
| 5.6 | **Footer:** "SheetToTask · free & open source · Your tasks stay on this device · Make it yours". |

## 6. Import / Export

| # | Rule |
|---|---|
| 6.1 | **Import:** `.csv` and calendar `.ics` (Google Calendar, Outlook, Apple). Several files at once merge into one list. |
| 6.2 | **Duplicates** (same date + same title) are skipped. A preview comes before importing: "Found 42 · 5 already here · 37 new". |
| 6.3 | **CSV columns:** Date, Done, Tag, Task (+ optional Notes). Dates `2026-12-31`, `31-12-2026` or `31/12/2026`. |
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
