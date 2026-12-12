# SheetToTask: Project Handoff

> **How to use this file:** give it (with `RULES.md`) to any developer or new AI chat. It holds the current state, how the project is built and the next steps, so work continues without repeating questions.
> **Rule:** update *Current state* and *Progress log* after every finished change.

---

## 1. Current state

- **Last updated:** 12 Dec 2026
- **Status:** v1 live and working. Waiting for user feedback.
- **Live app:** https://pankajkukreti.github.io/SheetToTask/
- **Repo:** https://github.com/PankajKukreti/SheetToTask (Public, MIT)
- **Test link (Claude artifact):** https://claude.ai/artifact/M8r9na7nfoK9QbN846sYYS
- **Latest build files** in `docs/assets/`: `index-DnDde7Ti.js`, `index-BhSs5jzs.css` (delete any others)
- **Owner:** Pankaj Kukreti (https://pankajkukreti.com/)

## 2. What the app is

A free, simple task planner like Google Keep and Calendar. Tasks are saved in the browser by default. Optional sync with the user's **own** Firebase.
It started as the "3-Day Tasks" page inside *Studio Ledger & Job Finder* (AI Studio) and was moved out as a standalone app on 12 Dec 2026. Studio Ledger is untouched.

All UI and behaviour rules → **`RULES.md`**.

## 3. How it's built

- **Stack:** React 19 + TypeScript + Vite + Tailwind 4. Icons: lucide-react.
- **Build output:** `npm run build` → `docs/` (GitHub Pages serves `main` / `/docs`). `base: './'`, so it works under any repo name.
- **Firebase:** loaded from Google's CDN (v10.12.2) **only** when `firebase-config.js` is filled in. Nothing to install.

```
src/
  App.tsx                  page wrapper (dark mode class)
  types.ts                 task row shape
  components/
    TaskBoard.tsx          main screen: views, drag & drop, Create/Edit screen (~2700 lines, could be split)
    TaskReport.tsx         monthly report (numbers, donut, bars)
    RepeatingPanel.tsx     ↻ Repeating list
    ImportDialog.tsx       .csv / .ics import, duplicate check, preview
    SyncButton.tsx         sign in / synced status + privacy note
  data/
    sampleTasks.ts         demo tasks, dates relative to today (ids start "s-")
    cloudSync.ts           optional Firebase sync (users/{uid}, tasks as JSON)
  lib/
    dates.ts               TODAY (local), date helpers, REPEAT_PLANS, isDailyRepeat
    tags.ts                tag colours
    taskText.tsx           title / notes / links
    csv.ts                 export + sorting
    importers.ts           CSV + ICS parsers, dedupe key
public/firebase-config.js  optional sync settings (copied to docs/)
firestore.rules            database security rules
sample-import.csv          example file for Import
```

### Task row

| Field | Meaning |
|---|---|
| `id` | `s-…` sample · `t-…` created · `i-…` imported · `r-…-n` daily top-up |
| `date` | `YYYY-MM-DD` |
| `done` | true / false |
| `tag` | Work, Household, Shopping, Utility, Personal, Urgent, Calendar, or custom |
| `text` | line 1 = title, then notes / links |
| `order` | position within the day |
| `repeatId` | same on every copy of one repeat |
| `repeatIndex` / `repeatTotal` | copy number / copies made |
| `repeatEvery` | 0 = daily · 1 = monthly · 3 = every 3 months · 12 = yearly |
| `repeatEnded` | daily repeat stopped (no more top-ups) |
| `note` | what happened (shown on the card and in the Report) |
| `created` | when it was added (ms), for "Sort: Newest added" |

### Browser storage keys
`sheettotask.tasks.v1` · `sheettotask.theme` · `sheettotask.lastTag` · `sheettotask.syncNoteSeen`

## 4. How to update the live site

1. Unzip the new `SheetToTask.zip` and open the `SheetToTask` folder.
2. On GitHub, go to the repo → **Add file → Upload files**, drag in everything *inside* the folder, then **Commit**.
3. In `docs/assets/`, delete every `index-….js` / `index-….css` that isn't in the new zip.
4. Wait for the green ✓ (about 1 min). The site updates by itself.

## 5. Progress log (12 Dec 2026)

1. **Monthly repeat** added (3 / 6 / 12 months, later replaced; see 7).
2. **Create screen:** Today/Tomorrow/day-after chips + Pick date; Mark as completed only when editing; repeat as a small chip.
3. **Inline quick-add removed:** one **+ Add task** per day; every add opens the full screen.
4. **+ Create:** first made solid blue (rejected, hurt the eyes), then light and prominent (kept).
5. **Improvements:** Enter saves, N shortcut, overdue bar, last tag remembered, phone + button. **Report** view added.
6. **Tags:** dots only, no checkboxes.
7. **Standalone SheetToTask:** real "today", sample tasks with Clear, Import (.csv / .ics), Export, optional Firebase sync, README "Make it yours", MIT license; uploaded to GitHub and live.
8. **Repeat box** moved to its own left row (grey box); **↻ Repeating** list added.
9. **Repeat redesigned** to *how often* (day / month / 3 months / year) + **Starts on** date; no "Don't repeat" inside the list.
10. **Every day** added: rolling until stopped, never counted as overdue.
11. **Repeat can be changed while editing**, with an **OK / Cancel warning**; **Update entry** button; Delete removed from the edit screen (use 🗑 on cards).
12. **Decided not to** add SheetToTask into the Job Finder Apps Script for now.
13. **Feedback round (14 points):** name/Today → home with today in the middle; tag colours in Sheet view; Light/Dark switch with label, following the device; divider before Report; repeating separator + new tasks on top; tags bar shows used tags only, tap = show only that tag; done tasks always visible struck through, one-tap un-tick, columns scroll; Description + new **Note** field (shown in Report); done-task editing (auto un-tick + ask on save); repeating edits ask "This entry only / All entries"; **Delete task** with warning (all entries for repeats); year shown as '27; Sheet view 15 rows + Show more; search top 5.
14. **Google sign-in kept for the future** (keep the app simple).
15. **Second feedback round:** tags bar counts open tasks only; month & split views get a month bar + wheel/swipe (and arrow keys now work after clicking a button); Report counts each repeating task once + "Repeating tasks" card; Report notes show a bold date + tag and jump-and-highlight the task; Sheet view rebuilt (Open/Done, tag dropdown, click row to open, Sort menu, one row per repeating task, no Open / Back buttons); sample tasks named "Sample · …" with Undo and "Show sample tasks"; rule added: every change updates RULES.md + PROJECT_HANDOFF.md.

## 6. Open points / possible next steps

- [ ] User testing of v1 on phone and computer. Collect feedback.
- [ ] Firebase sync is **untested with a real project**. Test once a Firebase project is set up.
- [ ] Optional: split `TaskBoard.tsx` (~2,700 lines) into smaller files.
- [ ] Optional: let monthly/yearly repeats also skip "overdue" (currently they count; daily doesn't).
- [ ] Later: Google sign-in → save to Firebase or own Google Sheet (RULES.md 7.7, 7.8). Kept for the future.
- [ ] Repo page: add Website link + topics (`task-manager todo planner productivity react firebase github-pages open-source`).
