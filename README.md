# SheetToTask (`v53`)

A free, simple task & checklist planner, laid out like Google Keep and Google Calendar.

Add tasks or interactive checklists in one screen, view your next 3 days or full schedule & calendar at a glance, sync with your own private Google Sheet in 2 minutes (zero coding), and track progress in a monthly report.

> **Permanent Non-Coder Rule:** Every time an updated `SheetToTask.zip` package is delivered, plain-English **Step-by-Step Implementation Instructions** (including exact old filenames to delete from `docs/assets/`) are updated right here so you never need to touch code.
> **Separate Repo Rule:** SheetToTask is **100% standalone & public (MIT)** and stays completely separate from personal studio / Business Health files. Its own `README.md`, `RULES.md`, `DESIGN.md`, and `PROJECT_HANDOFF.md` always live inside this repo.

**▶ Live App:** https://pankajkukreti.github.io/SheetToTask/

> Free public demo · nothing to install · your tasks stay on your own device.
> Want your tasks synced across your phone and laptop? [Connect your own Google Sheet](#connect-your-own-google-sheet-2-minutes-diy) or [Step-by-Step GitHub Upload](#step-by-step-how-to-upload-v53-to-github-non-coder-guide).

---

## Step-by-Step: How to Upload `v53` to GitHub (Non-Coder Guide)

Follow these exact click-by-click steps on `github.com/PankajKukreti/SheetToTask` — no terminal or coding needed:

### Step 1 — Unzip `SheetToTask-v53.zip` on your computer
1. Download `SheetToTask-v53.zip` and extract it.
2. Open the extracted **`SheetToTask`** folder so you can see `README.md`, `RULES.md`, `DESIGN.md`, `PROJECT_HANDOFF.md`, `apps-script/`, `docs/`, `src/`, `package.json`, etc.

### Step 2 — Delete the 2 Old `v52` Files in GitHub (`docs/assets/`)
1. Open your repository on GitHub → click the **`docs`** folder → click **`assets`**.
2. Delete these two old `v52` files (click file → `...` menu on right → **Delete file** → **Commit changes**):
   - `docs/assets/index-wC7uMRdx.js`
   - `docs/assets/index-CiNf4lwo.css`
3. Only the two new `v53` files (`index-6_zFCIuh.js` and `index-DUOz0e5G.css`) should remain after uploading.

### Step 3 — Upload the Updated `v53` Files
1. Go back to the main page of your GitHub repository → click **Add file → Upload files**.
2. Drag and drop the **contents** inside your unzipped `SheetToTask/` folder (especially `README.md`, `RULES.md`, `DESIGN.md`, `PROJECT_HANDOFF.md`, `package.json`, `apps-script/`, `src/`, `docs/`).
3. Type `Update to SheetToTask v53` in **Commit changes** and click **Commit changes**.
4. Wait ~1 minute and refresh `https://pankajkukreti.github.io/SheetToTask/` (`Ctrl+Shift+R`) — the subtle footer/drawer label will show **`v53`**.

---

## What's New in v53

- **Interactive Checklists inside tasks:** Google Keep-style sub-items directly inside any task card. Tick off sub-items right from Day view, Month Schedule, or inside the editor.
- **Calm, uncluttered Editor + Voice Typing:** Clean Checklist box with compact **Add note**, **Add link**, and **Copy text** buttons underneath. Also works seamlessly with your phone/laptop keyboard microphone (`Win + H` on Windows / Dictation on Mac).
- **Google Calendar-Style Schedule + Collapsible Dot Calendar (Phone):**
  - Tap the top month bar (e.g. `Dec '26 ▾`) to smoothly slide the calendar open or up out of the way.
  - Scrolling down automatically collapses the calendar and flows day-by-day through every date. Empty days show slim, compact boxes so you always know what's open without clutter.
  - One-tap **Day view** button in the sub-bar or tap any day header to switch back cleanly.
- **Auto-Save & Toast Feedback:** Edits auto-save softly with a floating status badge (**Saving…** → green **✓ Saved**), plus a **Go back without saving?** guard if you hit Back/Close mid-edit, and smart session resume if refreshed.
- **Every Week Repeat:** Repeats now support **Every day · Every week · Every month · Every 3 months · Every year**.
- **DIY Private Google Sheet Sync (100% under your control):** Connect your own Google Sheet via a 1-file Apps Script Web App (`apps-script/Code.gs`) — no developer holds your data, no Google OAuth approval screen required.

---

## Where Your Data Lives

| Mode | Where tasks are saved | Who can see them |
|---|---|---|
| **Public Demo** | Browser localStorage on this device | Only you |
| **DIY Google Sheet (`Code.gs`)** | **Your own private Google Sheet** (`Tasks` tab) | Only you (protected by your own Apps Script deployment + optional Passcode) |
| **Optional Firebase** | Your own Firebase project (`users/{uid}`) | Only you |

> **Responsibility & Privacy Notice:** SheetToTask is MIT-licensed open-source DIY software. The author does not host a central database or access your tasks or Google Sheet. You are responsible for keeping your Web App URL and optional Sync Passcode private.

---

## Connect Your Own Google Sheet (2 Minutes DIY)

Want your personal phone & laptop to sync through your own Google Sheet? Follow these 4 steps:

1. Open [Google Sheets](https://sheets.google.com) and create a new spreadsheet (for example, name it `My Tasks`).
2. Click **Extensions → Apps Script**. Delete any sample code in `Code.gs` and paste the entire contents of [`apps-script/Code.gs`](apps-script/Code.gs).
   - *(Optional)* Add extra privacy: go to **Project Settings → Script Properties → Add** property named `SYNC_TOKEN` with any secret passcode you choose.
3. Click **Deploy → New deployment → Type: Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` (or `Anyone with the link` — required so Chrome/PWA can call it without iframe login errors; use `SYNC_TOKEN` above if you want a passcode lock).
   - Click **Deploy**, grant Sheet permissions to *your own* script, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
4. In SheetToTask, open **Connect Sheet / Sync** (top bar or `☰` menu) → paste your **Web app URL** (and Passcode if you set `SYNC_TOKEN`) → **Connect & Sync**.

It automatically creates a **`Tasks`** tab with formatting and keeps both your sheet and app in two-way sync!

---

## Add Custom PWA Icon to Home Screen (Phone & Desktop)

Always install/bookmark **your GitHub Pages URL** (`https://YOUR-NAME.github.io/SheetToTask/` or the live demo URL), **not** the `script.google.com` URL:

- **Android / Desktop Chrome or Edge:** Open the app URL → tap the **Install** icon in the address bar (or **`⋮` → Install app / Add to Home screen**).
- **iPhone / iPad Safari:** Tap **Share → Add to Home Screen**.
- Because GitHub Pages serves the Web App Manifest and custom icons, you get the custom white tick app icon and instant offline open, while syncing seamlessly with your connected Google Sheet via **Connect Sheet**!

---

## Make it yours (Host Your Own Copy on GitHub Pages)

1. Click **Fork** → **Create fork**.
2. Go to **Settings → Pages → Source: Deploy from a branch → Branch: `main`, folder: `/docs` → Save**.
3. Open `https://YOUR-NAME.github.io/SheetToTask/` (takes ~1 minute after enabling Pages).

---

## Project Documentation Files

| File | Purpose |
|---|---|
| `README.md` | Non-coder upload guide, DIY Google Sheet setup, and custom Home Screen icon guide |
| `RULES.md` | Complete product, layout, animation, privacy, and delivery rules |
| `DESIGN.md` | Visual palette, Day/Schedule/Calendar/Sheet/Report UI and `500ms ease-in-out` motion spec |
| `PROJECT_HANDOFF.md` | Developer resume point, build assets, and full version history |

## For Developers

```bash
npm install
npm run lint         # TypeScript check
npm run dev          # local preview (with /api/link-preview support)
npm run build:pages  # builds static GitHub Pages output into docs/
```

React 19 + TypeScript + Vite 8 + Tailwind v4 + `vite-plugin-pwa`. See [`RULES.md`](RULES.md) and [`DESIGN.md`](DESIGN.md) before editing.

## License

MIT. Free to use, fork, modify, and share. See [LICENSE](LICENSE).

Made by [Pankaj Kukreti](https://pankajkukreti.com/).
