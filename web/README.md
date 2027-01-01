# 2027 Planner — web

Next.js App Router / TypeScript web counterpart to the existing Flutter app. Run:

```sh
cd web
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. For production: `npm run build`, then `npm start`.

Calendar year/month/week/day, task/event/note editing, goal steps, habit logs and streaks, search, native-style theme/paper/accent settings, keyboard shortcuts, browser storage, and version-1 Flutter-compatible backup import/export. Existing native apps remain unchanged.

## Google account and cloud backup

Cloud backup is optional. Open Settings → Google account to sign in with Google, upload your local planner or restore your account backup. Local planning requires no account and data remains on this browser after sign-out; treat a shared browser accordingly.

The server-side route at `/api/planner` forwards the allowed actions to the PHP service using `PLANNER_API_URL` (server-only, no `NEXT_PUBLIC_` variables). Set `PLANNER_WEB_ORIGIN` to the exact web origin for same-origin checks. The proxy keeps the server session in an HttpOnly cookie; it never returns the session token to browser JavaScript. Google OAuth client ID/secret and callback configuration are set on PHP only. Refer to [backend setup](../backend/README.md).

## Views

Each page has its own address: `/year`, `/month`, `/week`, `/day`, `/goals`, `/habits` and `/plan`. `/` opens the calendar view used last. They are one app (`app/planner.tsx`), so moving between them doesn't reload.

- Year, Month, Week and Day share a filter: everything, without routine (anything that repeats more than three times), or tasks only. Week and Day are timelines; click a free spot to add, drag with a mouse to move. Phones show Week as a list.
- Goals switch between year, quarter, month and all. A quarter gathers the goals of its three months.

The chosen tabs are remembered in the browser and are not part of backups.

## Public page

Settings → Public gives a signed-in person a page at `/@username`. It is off until they turn it on. Streaks and goals all show by default, and each one, or a whole group, can be switched off.

The browser sends a separate copy holding only what is switched on: habit names, colours and logged days, and goal titles with their progress. Calendar entries, notes, goal steps and the email address are never part of it. Changes appear within about 20 seconds. Only the device that turned the page on updates it; another device can take over from the same screen. Deleting everything also turns the page off. Search engines are asked not to list it.

## Notifications

Signed-in browsers get reminders by web push, even when the planner is closed. The PHP cron job sends them; see [backend setup](../backend/README.md). Without an account they show only while the planner is open. iPhones need the planner added to the Home Screen first (iOS 16.4 or newer).

## AI planning

Plan (key `7`) talks through days, routines and goals using the Groq API, then suggests items you can tick and add. Nothing is saved until you accept, and each accepted answer can be reverted later, including from earlier chats. Chats and their undo history stay in this browser.

Data & export → Delete everything clears entries, goals, habits and chats on this device. It keeps settings and the cloud backup, and an empty planner can't replace that backup. Your messages and a summary of your planner (titles, dates, goals and habits, not note text) go to Groq. It needs a signed-in account; the key stays on PHP.

## Planner UI and data tools

The web editor has custom date (with month jump) and time pickers, a live hue/saturation/brightness/HEX colour mixer, and separate Appearance, Calendar, and Account settings. Year-view dates are directly selectable and month grids show just the necessary weeks.

Use **Data & export** for the complete version-1 JSON backup, separate CSV files for entries/goals/habits, and an ICS calendar file for tasks and events (floating local times). JSON import and cloud restoration offer an explicit preview, merge, replace, or cancel. Custom entry/habit HEX colours are an optional web extension; the original native colour index remains as a fallback. The Flutter app can import the core backup data but does not currently display/preserve the web-only custom item colour on re-export.

No changes to the PHP deployment or Google OAuth configuration are required for the UI update.
