# SheetToTask: Visual & Interaction Design (`DESIGN.md`)

> Standalone open-source design constitution for **SheetToTask (`v53`)**, built on Google Keep + Google Calendar clarity.

---

## 1. Visual Principles & Surfaces

- **10-Second Clarity:** Calm neutral cards, subtle hairlines, crisp hierarchy (`Title` → `Date / Tag / Checklist` → `Note`), never shouting color fills across normal rows.
- **Highlight Discipline:** Full card border/tint highlights appear **only** on `📌 Pinned`, `Multi-selected`, or `Just moved` cards — never on everyday tasks.
- **Light & Dark Modes:**
  - **Light:** Soft white cards (`#ffffff`) over warm paper mist (`#f8f9fa`), slate ink (`#202124`), subtle 1px border (`#dadce0`).
  - **Darker / Matte Charcoal:** Deep neutral charcoal (`#131314` / `#1e1f20`), crisp pale ink (`#e3e3e3`), Google Calendar blue accent (`#a8c7fa`).
- **Strict Zero-Flicker Animation Rule:** All drawers, modals, collapsible calendars, toast badges, and desktop hover reveals use smooth **`500ms ease-in-out`** (or longer) transitions so cards never jump or flicker.

---

## 2. Mobile Experience (`< 768px`)

- **Top Bar:** `☰` Drawer trigger · unified Month/Year pill (`Dec '26` / `Jan '27`) · `Search` · `☀ Light / 🌙 Dark` pill.
- **Day View (Default):**
  - Full-height horizontal swipe container (`500ms ease-in-out` day switching).
  - Crisp `16px` (`1.5px`) circular `○` rings (`RoundCheckButton`) aligned on line 1 with invisible thumb-friendly hit zone.
  - Inline **Checklist** sub-items (`☑` / `☐`) tappable directly inside Day cards.
  - Long-press multi-select bar with `↑` / `↓` manual ordering, Pin, Done, Delete + bottom **Undo** bar.
- **Month & Schedule View (Google Calendar-Style):**
  - **Unified Top Header (`Dec '26 ▾`) + `Day view` button:** Tapping the month label smoothly toggles the 7-column dot calendar up or down (`500ms ease-in-out`).
  - **Auto-Collapse Scroll:** Scrolling down the continuous daily list smoothly slides the calendar away to maximize reading space.
  - **Slim Empty-Day Boxes:** Dates with no tasks render as compact single-line separated boxes (`Nothing planned · + Add`) instead of giant blank cells or fake sample tasks.

---

## 3. Desktop & Tablet Experience (`>= 768px`)

- **3-Day View (Default):** Today centered cleanly between Yesterday and Tomorrow, smooth `500ms+` wheel/arrow stepping, Windows Explorer-style drag & drop across day folders.
- **Split View / Month Grid / Sheet View / Report View:** Fixed-height month cells (max 3 dots + `+N more`), interactive Sheet mirror, analytics Report (`Completion %`, `Overdue`, Tag breakdown, Repeat tracking, clickable Notes).

---

## 4. Editor, Voice Hint, Back Guard & Toast

- **Calm 2-Box + Checklist Layout:** Underline **Title** → `Today / Tomorrow / Date` chips → Repeat row (`No repeat`, `Every day`, `Every week`, `Every month`, `Every 3 months`, `Every year`) → Tag dots → interactive **Checklist** box → quiet **Add note / Add link / Copy text** toolbar + subtle keyboard microphone (`Win + H`) hint.
- **Unsaved Changes Guard:** Closing or pressing Android Back mid-edit asks **`Go back without saving? [Go back] [Stay]`**. Active draft & current view survive page refresh.
- **Floating Auto-Save Toast:** Bottom-right floating status indicator (**`Saving…`** spinner → green **`✓ Saved`** / **`✓ Saved to Sheet`**) confirming real-time state cleanly.

---

## 5. Custom PWA App Icon

- Branded blue (`#4f7cac`) rounded-square white tick mark (`public/icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`) bundled with the GitHub Pages PWA manifest so Home Screen installs always carry the native SheetToTask icon.
