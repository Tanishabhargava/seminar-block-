# Seminar Block Scheduler — Simple Full-Month Version (Unit II DSA)

A **clean, easy-to-explain** website where you can book seminar rooms for a **single day, a custom date range, all weekdays, or the entire month** — built using only **4 readable files** and zero external libraries.

## Files
- `trees.js` — All 3 Unit II data structures (~155 lines total):
  1. **Interval Tree** — Blocks room clashes (`findClash`, `insert`)
  2. **Segment Tree** — Tracks people in the block at any hour (`addRange`, `getPeopleAt`, `getPeakPeople`)
  3. **Union Tree** — Computes Power & AC runtime without double-counting overlaps (`updateRange`, `getTotalHours`)
- `index.html` — Single clean page with monthly calendar, booking form, selected day timetable, and viva cheat sheet
- `app.js` — Stores one set of 3 trees per day inside `daysMap[dateKey]` and loops across days for full-month booking
- `style.css` — Clean, bright, responsive styling

## Quick Demo Script for Class
1. Show the **Monthly Calendar** (`December 2026`): recurring classes already appear across the month with booking counts and exact AC hours per day.
2. **Full-Month Booking (Interval Tree):** Change **Repeat** to **Every Day (Whole Month)**, pick **Room A**, `10:00–12:00`, and click **Add Booking** → it automatically books free days and **skips clashing days** caught by each day's Interval Tree!
3. **Click any day** on the calendar and drag the **Check People** slider (**Segment Tree**) to see the exact headcount hour by hour.
4. Point to the **Union Tree** card to show total **Power & AC hours for the entire month** vs. the naive sum of room hours!

## Run Locally
```bash
python3 -m http.server 8000
```
Open `http://localhost:8000`.

## Publish on GitHub Pages
```bash
git init
git add .
git commit -m "Simple full-month Seminar Block Scheduler"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```
Then open **Settings → Pages** → deploy from `main` / `(root)`.
