# SheetToTask

A free, simple task planner, laid out like Google Keep and Google Calendar.
Add a task in one screen, see your next 3 days at a glance, and check a monthly report.

**▶ Try it:** https://pankajkukreti.github.io/SheetToTask/

> Free sample · nothing to install · your tasks stay on your own device.
> Want your tasks on every device? [Make it yours](#make-it-yours) in about 10 minutes.

---

## What it does

- **3-Day, Split, Month, Sheet and Report views.** Today sits in the middle of the 3 days. Use the arrows, keyboard `←` `→`, or swipe.
- **One Create screen** with Today / Tomorrow / day after chips, a date picker, a tag, a description, a **Note** (what happened, e.g. "client said no"), **Quick link** (fetches Open Graph / YouTube previews), and **Attach photo** (saved locally on your device).
- **Repeat** for bills, EMIs and birthdays: every day (until you stop it), every month, every 3 months or every year, starting on any date you pick. Missed daily tasks aren't counted as overdue. Each one is ticked off on its own. Tap **↻ Repeating** to see them all with their next date.
- **Overdue strip:** unticked tasks from earlier days, with one-tap "Move to today".
- **Pin, Drag & Multi-Select:** Pin important tasks to the top, drag tasks between days on laptop, or multi-select tasks for batch Done, Pin, or Delete (with Undo).
- **Report:** done vs open, overdue, a donut and bars by tag, and a list of this month's notes.
- **Import:** `.csv` files, or calendar files (`.ics`) from Google Calendar, Outlook or Apple Calendar. Pick several files to merge them; duplicates are skipped.
- **Export:** CSV that opens in Excel or Google Sheets.
- **Light / Dark** switch; follows your device's setting until you choose. Works on phones (installable PWA with a round `+` button at the bottom-right).
- **Shortcut:** press **N** anywhere to create a task.

## Where your data lives

| How you use it | Where tasks are saved | Who can see them |
|---|---|---|
| The demo link above | Your browser on that device | Only you |
| Your own copy with Firebase ("Make it yours") | Your own Firebase project | Only you, after signing in with Google |

Tip: on the demo, use **Export** now and then as a backup. Clearing the browser's data also clears the tasks.

---

## Make it yours

You get your own copy, on your own GitHub, with optional sync across your phone and computer. You don't need any coding.

### 1. Copy the project
1. Click **Fork** (top-right of this page) → **Create fork**.
2. In your fork: **Settings → Pages → Source: Deploy from a branch → Branch: `main`, folder: `/docs` → Save**.
3. After a minute your app is live at `https://YOUR-NAME.github.io/SheetToTask/`.

At this point it already works and saves tasks on each device. Stop here if that's all you need.

### 2. (Optional) Sync across devices with Firebase. It's free.
1. Go to [console.firebase.google.com](https://console.firebase.google.com) → **Add project** (Google Analytics is not needed).
2. **Build → Authentication → Get started → Google → Enable → Save.**
3. **Authentication → Settings → Authorized domains → Add domain:** `YOUR-NAME.github.io`
4. **Build → Firestore Database → Create database** → pick a location near you → **Production mode**.
5. In Firestore, open the **Rules** tab, paste everything from [`firestore.rules`](firestore.rules), and click **Publish**.
6. **Project settings (⚙) → Your apps → Web (`</>`)** → give it a name → **Register**. Copy the `firebaseConfig` values.
7. In your GitHub fork, open **`docs/firebase-config.js`** → ✏️ Edit. Replace `null` with your values:
   ```js
   window.SHEETTOTASK_FIREBASE = {
     apiKey: "AIza...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     appId: "1:1234567890:web:abc123"
   };
   ```
   Then **Commit changes**. Also paste the same values into `public/firebase-config.js` if you ever rebuild.
8. Open your app. A **Sign in to sync** button now appears at the top.

These Firebase values are safe to keep in a public repo. The rules in `firestore.rules` make sure each signed-in person can only read and write their own tasks.

---

## For developers

```bash
npm install
npm run dev          # local preview (with /api/link-preview support)
npm run build:pages  # builds into docs/ (what GitHub Pages serves)
```

React 19 + TypeScript + Vite + Tailwind + `vite-plugin-pwa`. Firebase is loaded from Google's CDN only when `firebase-config.js` is filled in.

```
server.ts                  optional Express server for local dev & /api/link-preview
src/
  App.tsx                  page wrapper (dark mode + theme-color)
  types.ts                 the task row shape
  components/
    TaskBoard.tsx          main screen: views, drag & drop, Create/Edit screen
    TaskAttachmentView.tsx photo thumbnail + OG/YouTube link preview + lightbox
    MobileDrawer.tsx       phone menu drawer + Share SheetToTask
    MobileDayView.tsx      phone single-day swipe view
    MobileMonthView.tsx    phone month calendar + day list
    MobileSheetList.tsx    phone card-based Sheet view
    MobileSearchOverlay.tsx phone search overlay
    RoundCheckButton.tsx   clean circular check ring
    TaskReport.tsx         monthly report
    ImportDialog.tsx       .csv / .ics import with duplicate check
    RepeatingPanel.tsx     list of all repeating tasks
    SyncButton.tsx         sign in / synced status
  data/
    sampleTasks.ts         demo tasks (dates relative to today)
    cloudSync.ts           optional Firebase sync
  lib/
    dates.ts  tags.ts  taskText.tsx  media.ts  linkPreview.ts  csv.ts  importers.ts  usePWAInstall.ts
public/firebase-config.js  optional sync settings
public/og-image.jpg        social share preview image
firestore.rules            database security rules
```

**Task format** (CSV, and each task in Firestore): `Date (YYYY-MM-DD) · Done (TRUE/FALSE) · Tag · Task & Detail · Repeat`.
Import also accepts day-first dates like `31-12-2026` or `31/12/2026`.

## License

MIT. Free to use, change and share. See [LICENSE](LICENSE).

Made by [Pankaj Kukreti](https://pankajkukreti.com/).
