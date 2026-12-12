# SheetToTask: Project Handoff

> **How to use this file:** give it (with `RULES.md`) to any developer or new AI chat. It holds the current state, how the project is built and the next steps, so work continues without repeating questions.
> **Rule:** update *Current state* and *Progress log* after every finished change.

---

## 1. Current state

- **Last updated:** 12 Dec 2026 (`v53`)
- **Status:** Unified Google Keep & Google Tasks design (`v52`) across mobile (<768px) and laptop/tablet (>=768px): simplified 2-box **Title + Note** editor (no confusing duplicate Description box), universal **Merge vs Start fresh (Replace all)** import choices (+ Undo), CSV Repeat & Note import restoration, full-screen mobile Day swipe, top-bar Light/Dark switch on mobile, crisp Google Tasks-style `16px` `○` rings, Keep-style task Photo attach & Quick Link OG previews, **Share SheetToTask**, and rebuilt GitHub Pages `docs/` folder.
- **Live app:** https://pankajkukreti.github.io/SheetToTask/
- **Repo:** https://github.com/PankajKukreti/SheetToTask (Public, MIT)
- **Latest build files in `docs/assets/`:** `index-6_zFCIuh.js`, `index-DUOz0e5G.css` (delete old `v52` files `index-wC7uMRdx.js` and `index-CiNf4lwo.css` on GitHub when uploading)
- **Owner:** Pankaj Kukreti (https://pankajkukreti.com/)

## 2. What the app is

A free, simple task planner like Google Keep and Calendar. Tasks are saved in the browser by default. Optional sync with the user's **own** Firebase.
It started as the "3-Day Tasks" page inside *Studio Ledger & Job Finder* (AI Studio) and was moved out as a standalone app on 12 Dec 2026. Studio Ledger is untouched.

All UI and behaviour rules → **`RULES.md`** · Design spec → **`DESIGN.md`** · Non-coder steps → **`README.md`**.

## 3. How it's built

- **Stack:** React 19 + TypeScript + Vite + Tailwind 4 + `vite-plugin-pwa`. Icons: lucide-react.
- **PWA:** Manifest, Service Worker (`autoUpdate`), and home-screen icons (`public/icon.svg`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`) so mobile users can install SheetToTask.
- **Firebase:** loaded from Google's CDN (v10.12.2) **only** when `firebase-config.js` is filled in. Nothing to install.

```
server.ts                  Optional Express server for AI Studio / local Node dev (SSRF-safe GET /api/link-preview)
src/
  App.tsx                  page wrapper (dark mode class + theme-color meta sync)
  types.ts                 task row shape (including photo, link, linkPreview)
  components/
    TaskBoard.tsx          main screen: desktop/tablet views, phone top bar, Create/Edit screen
    TaskAttachmentView.tsx photo thumbnail + OG/YouTube link preview card + PhotoLightboxModal
    MobileDrawer.tsx       phone (<768px) ☰ drawer: grouped Views/Overview/Schedule/Tags/Sort/Tools (incl. Share) + bottom About section
    MobileDayView.tsx      phone (<768px) Day cards with RoundCheckButton `○` rings, full-screen day-to-day horizontal swipe, non-repeating Today jump chip, and long-press multi-select
    MobileMonthView.tsx    phone (<768px) half-and-half dot calendar + month chip strip ('27) + collapsible day task list
    MobileSheetList.tsx    phone (<768px) card-based Sheet view with RoundCheckButton & inline tag select
    MobileSearchOverlay.tsx phone (<768px) full-width search overlay with highlighted matches
    RoundCheckButton.tsx   clean Google Tasks-style hollow circle check button replacing all native square checkboxes across phone & laptop
    TaskReport.tsx         monthly report (numbers, donut, bars)
    RepeatingPanel.tsx     ↻ Repeating list
    ImportDialog.tsx       .csv / .ics import, duplicate check, preview
    SyncButton.tsx         sign in / synced status + privacy note
  data/
    sampleTasks.ts         demo tasks, dates relative to today (ids start "s-")
    cloudSync.ts           optional Firebase sync (users/{uid}, tasks as JSON)
  lib/
    dates.ts               TODAY (local), date helpers, REPEAT_PLANS, isDailyRepeat, short/month helpers
    tags.ts                tag colours & pinned-only subtle highlight card style
    taskText.tsx           title / notes / links
    media.ts               client-side image compression for task photos
    linkPreview.ts         URL normalization, YouTube thumbnail extractor, and /api/link-preview fetcher
    csv.ts                 export + sorting
    importers.ts           CSV + ICS parsers, dedupe key
    usePWAInstall.ts       PWA install prompt & iOS standalone detection hook
public/
  firebase-config.js       optional sync settings (copied to docs/firebase-config.js)
  og-image.jpg             Open Graph preview image (1200x675) for social sharing
  icon.svg                 vector app icon
  apple-touch-icon.png     iOS home screen icon (180x180)
  pwa-192x192.png          PWA icon (192x192)
  pwa-512x512.png          PWA icon (512x512)
  pwa-maskable-512x512.png Android maskable icon (512x512)
docs/                      Built GitHub Pages static site (`npm run build:pages`, served from `main /docs`)
LICENSE                    MIT License (Copyright (c) 2026 Pankaj Kukreti)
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
| `photo` | compressed local JPEG/image data URL attached to the task |
| `link` | normalized `http(s)` quick link attached to the task |
| `linkPreview` | cached `{ title?, image?, site? }` Open Graph / YouTube preview metadata |
| `pinned` | `true` if pinned to top of its day (Google Keep style) |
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
16. **Phone layout (<640 px) & PWA:** laptop/tablet (`>=640 px`) kept untouched. Added Google Calendar-style phone top bar (`☰ · Month · 🔍 · [12]`), `MobileDrawer` (labeled views, Sort, Import/Export, Theme, Sync, Add to Home screen), `MobileDayView` (default single-day swipe card opening on Today, no blank box, no drag/`Move:` buttons, 44×44 px checkboxes), `MobileMonthView` (half-and-half dot calendar + month chip strip + tapped day's tasks below, collapsing calendar on scroll/swipe/`December ▾` tap), `MobileSheetList` cards, `MobileSearchOverlay`, compact mobile Overdue/Sample chips, sticky bottom Save/Update bar on Create/Edit, Android Back `popstate` overlay closing, short phone notice text, and full PWA install support (`vite-plugin-pwa` + icons).
17. **Phone polish & workflow rules:** Moved phone Tags into `MobileDrawer` (eliminating top-bar collision and repetition), added touch up/down task reordering (`⠿` grip in Manual order) to `MobileDayView`, simplified mobile Create/Edit screen to match Google Calendar's clean divider layout with sticky top `✕` + `Save`, enforced strict box/screen boundary containment (`RepeatingPanel`, `index.css`, mobile cards), and added Rule #1: do not write code or compile until the user finishes feedback and says "code".
18. **Mobile UX refinement batch:** Grouped `MobileDrawer` with uppercase section labels and dividers (`Views`, `Overview`, `Schedule`, `Tags`, `Sort tasks`, `Tools`) plus a bottom `About SheetToTask` section (hiding the duplicate page footer on `<768px`); extended mobile layout up to `<768px` and tightened `768–1023px` top bar search toggle so landscape phones and tablets never clip; made the sticky header solid with `overflow-x-clip` and `pt-4` spacing so `Overdue` / `Sample` chips never bleed through or collide with `Dec 2026`; replaced mobile edit title `<input>` with an auto-sizing left-aligned `<textarea>` without end-scrolling on edit; added Google-style `<mark>` search highlighting in mobile and desktop search results; added smooth `ease-out` finger-tracking and drop-slot animation for mobile drag reordering; and added `'27` short year suffix to next-year month headers and chips (`January '27`, `Jan '27`).
19. **Keep-style cards, two-color swipe & Gmail multi-select:** Removed native white square checkboxes on mobile (`MobileDayView` is checkbox-free; `MobileMonthView`, `MobileSheetList`, and `MobileSearchOverlay` use thin circular `RoundCheckButton` rings). Added two-sided card swipe in `MobileDayView` (**right → Green Done/Reopen**, **left → Red Delete** with bottom **Undo** toast) plus a one-time peek nudge animation (first 2 visits) and **long-press Multi-Select** bar (`Done/Reopen`, `📌 Pin/Unpin`, `Delete`). Added Google Keep-style **📌 Pin to top** (editor header + multi-select + day sorting) and subtle **7% tag color card tints** across mobile and desktop cards.
20. **Unified Keep + Google Tasks laptop design & mobile pick-up blur / scroll protection:**
    - **Mobile pick-up blur & floating card (`MobileDayView.tsx`):** Reordering a task on phone now matches desktop—dims and blurs the entire background (`bg-black/65 backdrop-blur-[5px]`), keeps the active day list crisp above the blur (`z-40`), and floats a lifted `1°`-tilted copy of the card with glowing tag border & deep shadow (`z-50`) over the `"Move here"` slot.
    - **Accidental touch & scroll protection (`MobileDayView.tsx`):** Replaced instant pointer-down drag capture on `⠿` with a steady `200ms` touch-hold trigger (`touchAction: 'pan-y'` until picked up, cancelling immediately if vertical scroll starts, and only committing reorder if dragged `>= 8px` to another slot) plus tighter horizontal-vs-vertical swipe detection so normal scrolling never grabs or swipes cards by mistake.
    - **Unified laptop design (`TaskBoard.tsx` + `RoundCheckButton.tsx`):** Replaced every remaining native `<input type="checkbox">` across 3-Day cards, Split Keep panel, Sheet table, Search dropdown, Floating Picked Card, and the Edit screen with clean circular `RoundCheckButton` rings; added hover **📌 Pin/Unpin** and **Select multiple** buttons (`Ctrl/Shift+Click` also supported) plus a desktop Gmail-style **Multi-Select** bar (`Done/Reopen`, `Pin/Unpin`, `Delete` + bottom **Undo** toast) and enriched the desktop Floating Picked Card with tag tints & `Pinned` badge.
21. **Mobile `↑` / `↓` arrow reordering, neutral cards & strict `≥ 0.5s ease-in-out` animations:**
    - **Removed mobile touch drag-and-drop (`MobileDayView.tsx`):** Removed `⠿` grip handles, blur overlay, and lifted floating card on mobile so cards stay 100% clean and scrolling never gets stuck. Replaced it with simple **`↑` / `↓` reorder arrows** in the Long-Press Multi-Select top bar whenever 1 open task is selected in `Manual order`.
    - **Calm, un-highlighted cards (`tags.ts`, `TaskBoard.tsx`, mobile views):** Stopped giving every tagged card a 24% colored border & background tint (which made every card look highlighted in dark mode). Regular cards stay neutral with tag badges & colored `○` rings; tinted highlights/borders apply only to **📌 Pinned**, **Selected**, and **Just moved** cards.
    - **Strict `≥ 0.5s ease-in-out` animation standard & flicker-free desktop hover (`index.css`, `TaskBoard.tsx`):** Set Tailwind's global default transition variables (`500ms ease-in-out`) and updated all CSS keyframes and component transitions to `>= 500ms ease-in-out`. Replaced desktop's instant `hidden → flex` hover action bar with smooth `grid-template-rows` + `opacity` `500ms ease-in-out` (+ `150ms` hover-intent delay) so moving the pointer across cards never flickers or makes nearby tasks jump.
22. **Removed per-card left/right swipe on mobile (`MobileDayView.tsx`, `index.css`):** Removed left/right task card swipe and the peek animation so cards never swipe accidentally and **Delete (+ Undo)** stays cleanly inside **Long-Press Multi-Select**. Added unified circular `RoundCheckButton` (`○`) rings to mobile Day cards (matching laptop, Month, and Sheet for 1-tap Done/Reopen) and restored smooth left/right swiping anywhere on the Day view to switch days.
23. **Full-screen mobile Day swipe, top-bar Light/Dark toggle, Share + OG image, and Keep-style Photo & Quick Link previews:**
    - **Full-height Day swipe (`MobileDayView.tsx`):** Wrapped Day view in a `flex-1` full-height touch container so swiping left/right anywhere—including empty space below short or empty cards—switches days cleanly. Added a non-repeating `Today` chip in the Day & Month headers only when viewing another day.
    - **Non-repeating mobile Light/Dark switch (`TaskBoard.tsx`, `MobileDrawer.tsx`):** Replaced the repeating `[12]` Today badge in the mobile top bar with the `☀ Light / 🌙 Dark` button and removed the duplicate theme row from `MobileDrawer`.
    - **Photo attach & Quick Link + Open Graph preview (`server.ts`, `media.ts`, `linkPreview.ts`, `TaskAttachmentView.tsx`, `TaskBoard.tsx`):** Added compressed local photo attachments with a full-screen tap-to-zoom lightbox, plus a Quick Link input that extracts YouTube thumbnails client-side and fetches `og:image` / `og:title` / `og:site_name` safely via `/api/link-preview` (blocking private/internal addresses), with graceful fallback on static hosts.
    - **Share SheetToTask & app `og:image` (`index.html`, `public/og-image.jpg`, `MobileDrawer.tsx`, `TaskBoard.tsx`):** Added a **Share SheetToTask** button inside the `☰` drawer (and desktop footer) using Web Share with clipboard fallback, plus `og:image` / `twitter:image` metadata pointing to `/og-image.jpg`.
24. **Crisp Google Tasks-style `16px` check circle & Title-first card alignment (`RoundCheckButton.tsx`, `MobileDayView.tsx`, `MobileMonthView.tsx`, `MobileSearchOverlay.tsx`, `TaskBoard.tsx`):** Shrunk the `○` circle from `20px` (with a wide `44px` gutter) down to a clean `16px` / `1.5px` ring (`15px` compact) using an invisible extended tap target so thumb tapping stays effortless without visual bulk. Moved task titles up to line 1 aligned directly with `○`, and tucked details, notes, attachments, and `• Tag` / `↻ Repeat` / `📌 Pinned` badges neatly below across mobile and desktop cards.
25. **GitHub repo & Pages build alignment (`LICENSE`, `README.md`, `public/firebase-config.js`, `public/icon.svg`, `public/pwa-*.png`, `index.html`, `vite.config.ts`, `package.json`, `docs/`):** Preserved the MIT `LICENSE` (`Copyright (c) 2026 Pankaj Kukreti`), `README.md` (`Make it yours` Firebase instructions), `public/firebase-config.js` comments, and original `#4f7cac` blue rounded-square white tick-mark app icon (`icon.svg` + matching `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`) from `https://github.com/PankajKukreti/SheetToTask`. Configured relative `./` paths + `https://pankajkukreti.github.io/SheetToTask/` Open Graph URLs in `index.html` and `vite.config.ts`, added `build:pages`, and built the clean static `docs/` folder (`docs/assets/index-B0pttt6Y.js`, `docs/assets/index-DcMM5N--.css`).
26. **CSV Repeat & Note import restoration (`src/lib/importers.ts`):** Updated CSV import to parse both `Repeat` (supporting current `#id` exports, older CSV exports without `#id`, and plain Excel labels like `Daily`/`Monthly`/`Yearly`, plus auto-expanding single hand-typed non-daily Excel rows) and `Note` (`📝`), as well as Excel `DD-Mon-YY` dates (e.g. `12-Dec-26`). Rebuilt `docs/` (`docs/assets/index-4kGeZpVD.js`).
27. **v52 release — 2-box `Title + Note` editor, `Merge / Start fresh` import rule & visible version (`types.ts`, `package.json`, `taskText.tsx`, `ImportDialog.tsx`, `MobileDrawer.tsx`, `MobileDayView.tsx`, `MobileMonthView.tsx`, `TaskBoard.tsx`, `vite.config.ts`, `server.ts`):**
    - **2-box editor:** Removed the extra middle `Description / notes` box so Create/Edit cleanly has **Title** + **Note** (details, clickable links, or what happened — shown on cards and in Report). Opening older tasks merges any legacy description into **Note** so nothing is lost.
    - **One import rule for all (`Merge` vs `Start fresh`):** Import always offers **Merge with current tasks** (default, skips duplicates) or **Start fresh (Replace all tasks)** (+ 7s **Undo** bar).
    - **Version `v52` & clean dev preview:** Bumped version to `v52` (`52.0.0`), shown subtly in the desktop footer and mobile `☰` **About SheetToTask** section; disabled Vite dev HMR WebSocket in `server.ts`/`vite.config.ts` so AI Studio preview stays error-free; rebuilt `docs/` (`docs/assets/index-wC7uMRdx.js`, `docs/assets/index-CiNf4lwo.css`).

## 6. Open points / possible next steps

- [ ] User testing of v1 on phone and computer. Collect feedback.
- [ ] Firebase sync is **untested with a real project**. Test once a Firebase project is set up.
- [ ] Optional: split `TaskBoard.tsx` (~2,700 lines) into smaller files.
- [ ] Optional: let monthly/yearly repeats also skip "overdue" (currently they count; daily doesn't).
- [ ] Later: Google sign-in → save to Firebase or own Google Sheet (RULES.md 7.7, 7.8). Kept for the future.
- [ ] Repo page: add Website link + topics (`task-manager todo planner productivity react firebase github-pages open-source`).

---

## v53 Release Summary (12 Dec 2026)

- **Version:** `v53` (`53.0.0`) — synced across `src/types.ts`, `package.json`, `README.md`, `RULES.md`, and `docs/`.
- **New DIY Backend (`apps-script/Code.gs`):** Self-contained Apps Script using `SpreadsheetApp.getActiveSpreadsheet()`, `Tasks` tab (7 columns including `Checklist`), `LockService`, optional `SYNC_TOKEN`, and `text/plain` CORS-safe `doPost`.
- **Interactive Checklists (`src/lib/checklist.ts`, `src/components/ChecklistCardBlock.tsx`):** Sub-item toggling directly on mobile Day/Month cards and inside Editor, serialized in CSV column 7 (`Checklist`).
- **Every Week Repeat (`src/lib/dates.ts`):** Added `every: 7` (`Every week`, 12 occurrences).
- **Phone Schedule & Collapsible Dot Calendar (`src/components/MobileMonthView.tsx`):** Smooth `500ms ease-in-out` scroll-collapse calendar, continuous daily stream with slim separated empty-day boxes, `Day view` shortcut, and unified `Dec '26` / `Jan '27` headers (`formatMobileTopMonth`).
- **Editor UX (`src/components/TaskBoard.tsx`):** Auto-save with floating status toast (**Saving…** → green **✓ Saved**), Back/Close unsaved-changes guard, session draft & route resume, quiet toolbar, keyboard voice typing hint, and 1-tap Move-overdue Undo.
- **GitHub Pages Assets Cleanup Checklist:** When uploading `docs/` to GitHub, **delete** the old `v52` files in `docs/assets/` (`index-wC7uMRdx.js`, `index-CiNf4lwo.css`) and keep only the newly built `v53` files.
