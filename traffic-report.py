#!/usr/bin/env python3
"""
traffic-report.py — interactive HTML traffic + engagement report for
robbmorgan.com, built from App Insights ("robbmorgan", RG "sdk").

Pulls everything ONCE (from the App Insights resource's creation date to
today) and writes a self-contained traffic-report.html that switches date
ranges client-side (Today / 7 / 30 days / Month / Year / 90 days) — no re-run
needed to change the window. Opens it in the default browser.

  ./traffic-report.py             # opens with "Today" selected
  ./traffic-report.py 7           # ...or 7 / 30 / month / ytd / all preselected
  ./traffic-report.py --no-open   # write the file only
  ./traffic-report.py --include-me  # count your own visits too

What's in it: unique users (hero), sessions, page views, events; unique
users per day (column chart, hover + table view); top pages; visitors by
country; devices (OS); and every custom-event breakdown the SVG engagement
report has (hotspots, Thoughts posts/parts, mobile apps, music, time-of-day
picker, sound, easter egg, rocket game incl. best score).

Unique users / sessions are NOT additive across days, so the exact count for
each preset window is queried directly (dcountif per window) — the daily
column chart is per-day uniques, and the hero number is the true window
total (≤ the sum of the bars).

App Insights keeps only 90 days of data, so the widest range is the last 90
days and "Year" shows what's retained. Crawlers (OS matching bot / spider /
crawl) are excluded from every number and listed in their own card.

Your own visits are excluded by browser ID (App Insights masks IPs, so
there's no IP to filter on): traffic-exclude.json (gitignored) lists your
user_Ids. A new ID appears when cookies are cleared / a new browser or
device is used — add it there.

Dates are UTC days (App Insights' clock), same as update-traffic.py /
update-engagement.py, which still exist for the SVG charts.

The output contains analytics data and is gitignored (traffic-report.html).
Requires: az CLI logged in, Python 3.8+.
"""

from __future__ import annotations

import json
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

AI_APP = "robbmorgan"
AI_RG = "sdk"
OUT = Path(__file__).parent / "traffic-report.html"

# Hotspot key -> label. Mirrors SPOT_LABELS in update-engagement.py (and the
# spots[] in landing.ts). Keep in sync if a key/label changes.
SPOT_LABELS = {
    "resume": "Resume", "web-apps": "Code", "mobile-apps": "Mobile Apps",
    "roots": "Certs", "novels": "Novels", "blog": "Thoughts", "music": "Music",
    "break": "Take a Break", "desk": "The Desk", "rocket": "Rocket game",
    "contact": "Contact", "keyboard": "Scenes", "not-me": "NOT ME!",
    "sound": "Sound toggle",
}

PRESET_ORDER = ["today", "7", "30", "month", "ytd", "all"]


# ---------- az helpers ----------

def run_az(*args: str) -> str:
    r = subprocess.run(["az", *args], capture_output=True, text=True)
    if r.returncode != 0:
        print(f"az failed: {r.stderr.strip()}", file=sys.stderr)
        sys.exit(1)
    return r.stdout


def ai_query(kql: str, lookback_days: int) -> list:
    # --offset is required: the CLI silently caps the time window otherwise.
    raw = run_az("monitor", "app-insights", "query", "--app", AI_APP, "-g", AI_RG,
                 "--analytics-query", kql, "--offset", f"{max(35, lookback_days + 5)}d",
                 "-o", "json")
    return json.loads(raw)["tables"][0]["rows"]


def ai_created() -> date:
    raw = run_az("monitor", "app-insights", "component", "show", "--app", AI_APP,
                 "-g", AI_RG, "--query", "creationDate", "-o", "tsv")
    return datetime.fromisoformat(raw.strip()).date()


def dt(d: date) -> str:
    return f"datetime({d.isoformat()})"


# ---------- presets ----------

RETENTION_DAYS = 90   # App Insights default retention: older data is gone
# Crawlers / automation: bot-named OS, or a headless browser (automated
# screenshots). Excluded from every number; shown in their own card.
BOT = ("(client_OS matches regex @'(?i)bot|spider|crawl' "
       "or client_Browser matches regex @'(?i)headless|bot|spider|crawl')")
EXCLUDE_FILE = Path(__file__).parent / "traffic-exclude.json"   # your own user_Ids (gitignored)


def presets(today: date, created: date) -> dict:
    created = max(created, today - timedelta(days=RETENTION_DAYS - 1))  # oldest retained day
    p = {
        "today": (today, "Today"),
        "7": (today - timedelta(days=6), "Last 7 days"),
        "30": (today - timedelta(days=29), "Last 30 days"),
        "month": (today.replace(day=1), today.strftime("%B") + " to date"),
        "ytd": (today.replace(month=1, day=1), f"{today.year} to date"),
        "all": (created, f"Last {RETENTION_DAYS} days (all retained data)"),
    }
    return {k: {"start": max(s, created).isoformat(), "label": lab} for k, (s, lab) in p.items()}


# ---------- main ----------

def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    initial = (args[0].lower() if args else "today")
    if initial not in PRESET_ORDER:
        print(f"Unknown range {initial!r}; use one of: {', '.join(PRESET_ORDER)}", file=sys.stderr)
        sys.exit(2)

    today = datetime.now(timezone.utc).date()
    end = today + timedelta(days=1)
    print("Querying App Insights...", file=sys.stderr)
    created = ai_created()
    pre = presets(today, created)
    created = date.fromisoformat(pre["all"]["start"])   # oldest retained day
    lookback = (end - created).days
    win = f"where timestamp between ({dt(created)} .. {dt(end)})"
    # Your own visits: App Insights masks IPs (0.0.0.0), so they're excluded
    # by the anonymous browser ID (user_Id cookie) listed in traffic-exclude.json.
    mine = []
    if EXCLUDE_FILE.exists() and "--include-me" not in sys.argv:
        mine = [u for u in json.loads(EXCLUDE_FILE.read_text()).get("user_ids", []) if u]
    if mine:
        win += f" | where user_Id !in (dynamic({json.dumps(mine)}))"

    # Exact unique users / sessions per preset window (not additive by day).
    cols = []
    for k in PRESET_ORDER:
        s = date.fromisoformat(pre[k]["start"])
        cols.append(f"u_{k}=dcountif(user_Id, timestamp >= {dt(s)})")
        cols.append(f"s_{k}=dcountif(session_Id, timestamp >= {dt(s)})")
    human = f"{win} | where not({BOT})"
    row = ai_query(f"union pageViews, customEvents | {human} | summarize {', '.join(cols)}", lookback)[0]
    totals = {k: {"users": int(row[2 * i]), "sessions": int(row[2 * i + 1])}
              for i, k in enumerate(PRESET_ORDER)}

    # Visitors (unique users) by country, per preset window.
    ccols = ", ".join(f"u_{k}=dcountif(user_Id, timestamp >= {dt(date.fromisoformat(pre[k]['start']))})"
                      for k in PRESET_ORDER)
    crows = ai_query(f"union pageViews, customEvents | {human} "
                     f"| summarize {ccols} by Country=client_CountryOrRegion", lookback)
    countries = {k: sorted([[r[0] or "Unknown", int(r[1 + i])] for r in crows if int(r[1 + i]) > 0],
                           key=lambda x: -x[1])
                 for i, k in enumerate(PRESET_ORDER)}

    # Per-day series (users/sessions are per-day uniques).
    drows = ai_query(f"union pageViews, customEvents | {human} "
                     f"| summarize Users=dcount(user_Id), Sessions=dcount(session_Id) "
                     f"by Day=format_datetime(startofday(timestamp), 'yyyy-MM-dd')", lookback)
    # Page loads by title (the SPA logs a page view on load only; the URL
    # field is empty, the document title names the route).
    vrows = ai_query(f"pageViews | {win} | summarize Views=count() "
                     f"by Day=format_datetime(startofday(timestamp), 'yyyy-MM-dd'), "
                     f"Page=name, OS=client_OS, Bot=iff({BOT}, iff(client_Browser matches regex @'(?i)headless', "
                     f"'Headless browser', client_OS), '')", lookback)
    erows = ai_query(f"customEvents | {human} | project Day=format_datetime(startofday(timestamp), "
                     f"'yyyy-MM-dd'), name, customDimensions", lookback)

    events = []
    for d, name, dims in erows:
        if isinstance(dims, str):
            try:
                dims = json.loads(dims) if dims else {}
            except json.JSONDecodeError:
                dims = {}
        events.append([d, name, dims or {}])

    data = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "today": today.isoformat(),
        "created": created.isoformat(),
        "initial": initial,
        "order": PRESET_ORDER,
        "presets": pre,
        "totals": totals,
        "countries": countries,
        "daily": [[d, int(u), int(s)] for d, u, s in drows],
        "views": [[d, p or "?", o or "Unknown", int(c), b or ""] for d, p, o, b, c in vrows],
        "excludedMe": len(mine),
        "events": events,
        "spotLabels": SPOT_LABELS,
    }
    print(f"  {lookback} days since {created}; {len(drows)} active days, "
          f"{sum(r[3] for r in data['views'])} page views, {len(events)} events", file=sys.stderr)

    html = TEMPLATE.replace("/*__DATA__*/null", json.dumps(data, separators=(",", ":")))
    OUT.write_text(html)
    print(f"Wrote {OUT}", file=sys.stderr)
    if "--no-open" not in sys.argv:
        subprocess.run(["open", str(OUT)])


TEMPLATE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>robbmorgan.com — traffic report</title>
<style>
.viz-root {
  color-scheme: light;
  --page: #f9f9f9; --surface-1: #ffffff;
  --text-primary: #191919; --text-secondary: #666666;
  --grid: #e7e7e7; --axis: #c2c2c2; --ring: rgba(11,11,11,0.10);
  --series-1: #257de0; --series-1-hover: #1b64be; --wash: rgba(37,125,224,0.10);
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) .viz-root {
    color-scheme: dark;
    --page: #0b0b0b; --surface-1: #191919;
    --text-primary: #efefef; --text-secondary: #9c9c9c;
    --grid: #303030; --axis: #474747; --ring: rgba(255,255,255,0.10);
    --series-1: #338ced; --series-1-hover: #6aabf1; --wash: rgba(51,140,237,0.14);
  }
}
* { box-sizing: border-box; }
body { margin: 0; }
.viz-root {
  min-height: 100vh; background: var(--page); color: var(--text-primary);
  font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  padding: 28px clamp(16px, 4vw, 48px) 64px;
}
header h1 { font-size: 20px; margin: 0 0 2px; font-weight: 650; }
header p { margin: 0; color: var(--text-secondary); font-size: 12.5px; }
.filters { display: flex; gap: 6px; flex-wrap: wrap; margin: 20px 0 18px; }
.filters button {
  font: inherit; font-size: 13px; padding: 6px 12px; border-radius: 8px; cursor: pointer;
  border: 1px solid var(--ring); background: var(--surface-1); color: var(--text-primary);
}
.filters button:hover { background: var(--wash); }
.filters button[aria-pressed="true"] { font-weight: 650; border-color: var(--series-1); box-shadow: inset 0 0 0 1px var(--series-1); }
.filters button[aria-pressed="true"]::before { content: "✓ "; font-weight: 800; }
.range-note { color: var(--text-secondary); font-size: 12.5px; margin: -8px 0 18px; }
.grid { display: grid; gap: 16px; grid-template-columns: repeat(12, 1fr); }
.card {
  background: var(--surface-1); border: 1px solid var(--ring); border-radius: 12px;
  padding: 16px 18px; min-width: 0;
}
.card h2 { font-size: 13.5px; font-weight: 650; margin: 0 0 2px; }
.card .sub { color: var(--text-secondary); font-size: 12px; margin: 0 0 12px; }
.span-12 { grid-column: span 12; } .span-6 { grid-column: span 6; } .span-4 { grid-column: span 4; }
.span-3 { grid-column: span 3; }
@media (max-width: 900px) { .span-6, .span-4, .span-3 { grid-column: span 12; } }
.tile .label { color: var(--text-secondary); font-size: 12.5px; }
.tile .value { font-size: 30px; font-weight: 650; margin-top: 2px; }
.tile.hero .value { font-size: 52px; line-height: 1.05; }
.tile .note { color: var(--text-secondary); font-size: 11.5px; margin-top: 4px; }
svg text { fill: var(--text-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
.col { fill: var(--series-1); }
.hit { fill: transparent; cursor: default; }
.hit:hover + .col, .hit:focus + .col { fill: var(--series-1-hover); }
.hit:focus { outline: none; }
.gridline { stroke: var(--grid); stroke-width: 1; }
.baseline { stroke: var(--axis); stroke-width: 1; }
.bars { display: grid; grid-template-columns: minmax(90px, 38%) 1fr; gap: 6px 10px; align-items: center; }
.bars .name { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bars .track { position: relative; height: 16px; display: flex; align-items: center; gap: 6px; }
.bars .bar { height: 14px; background: var(--series-1); border-radius: 0 4px 4px 0; min-width: 2px; }
.bars .row:hover .bar, .bars .bar.on { background: var(--series-1-hover); }
.bars .num { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.bars .row { display: contents; }
.empty { color: var(--text-secondary); font-size: 12.5px; font-style: italic; }
details { margin-top: 10px; }
summary { cursor: pointer; color: var(--text-secondary); font-size: 12.5px; }
table { border-collapse: collapse; margin-top: 8px; font-size: 12.5px; font-variant-numeric: tabular-nums; }
th, td { text-align: right; padding: 3px 12px 3px 0; border-bottom: 1px solid var(--grid); }
th:first-child, td:first-child { text-align: left; }
th { color: var(--text-secondary); font-weight: 600; }
#tip {
  position: fixed; pointer-events: none; z-index: 10; display: none;
  background: var(--surface-1); color: var(--text-primary); border: 1px solid var(--ring);
  border-radius: 8px; padding: 8px 10px; font-size: 12px; box-shadow: 0 4px 16px rgba(0,0,0,0.12);
}
#tip strong { font-size: 15px; display: block; }
#tip .k { color: var(--text-secondary); }
#tip .key { display: inline-block; width: 12px; height: 2px; background: var(--series-1); vertical-align: middle; margin-right: 6px; }
</style>
</head>
<body>
<div class="viz-root">
  <header>
    <h1>robbmorgan.com — traffic report</h1>
    <p id="meta"></p>
  </header>
  <div class="filters" role="group" aria-label="Date range" id="filters"></div>
  <p class="range-note" id="rangeNote"></p>

  <div class="grid">
    <div class="card tile hero span-6"><div class="label">Unique users</div><div class="value" id="kUsers"></div><div class="note">Distinct visitors in the range (people who visit on several days count once).</div></div>
    <div class="card tile span-3"><div class="label">Sessions</div><div class="value" id="kSessions"></div><div class="note">Distinct visits (crawlers excluded)</div></div>
    <div class="card tile span-3"><div class="label">Page loads</div><div class="value" id="kViews"></div><div class="note" id="kEvents"></div></div>

    <div class="card span-12">
      <h2>Unique users per day</h2>
      <p class="sub">Hover a day for details. Each bar counts that day's distinct visitors.</p>
      <div id="dailyChart"></div>
      <details><summary>Show as table</summary><div id="dailyTable"></div></details>
    </div>

    <div class="card span-6"><h2>Pages loaded</h2><p class="sub">Direct visits and refreshes by page (clicks around the desk are under Desk hotspots)</p><div id="pages"></div></div>
    <div class="card span-6"><h2>Visitors by country</h2><p class="sub">Unique users</p><div id="countries"></div></div>

    <div class="card span-6"><h2>Desk hotspots</h2><p class="sub">Which objects on the desk get clicked</p><div id="hotspots"></div></div>
    <div class="card span-3"><h2>Devices</h2><p class="sub">Page loads by OS</p><div id="os"></div></div>
    <div class="card span-3"><h2>Crawlers</h2><p class="sub">Bot page loads (excluded everywhere else)</p><div id="bots"></div></div>

    <div class="card span-4"><h2>Thoughts posts</h2><p class="sub">Posts opened</p><div id="posts"></div></div>
    <div class="card span-4"><h2>Mobile apps</h2><p class="sub">Apps viewed</p><div id="apps"></div></div>
    <div class="card span-4"><h2>Music</h2><p class="sub">Tracks played</p><div id="music"></div></div>

    <div class="card span-4"><h2>Time-of-day scenes</h2><p class="sub">Scene changes (and how)</p><div id="scenes"></div></div>
    <div class="card span-4"><h2>Ambient sound</h2><p class="sub">Toggles</p><div id="sound"></div></div>
    <div class="card span-4"><h2>Rocket game</h2><p class="sub" id="rocketSub">Launches vs. games finished</p><div id="rocket"></div></div>

    <div class="card span-6"><h2>Essay parts</h2><p class="sub">Multi-part essay sections opened</p><div id="parts"></div></div>
    <div class="card span-6"><h2>Easter eggs</h2><p class="sub">“NOT ME!” clicks and video reveals</p><div id="eggs"></div></div>
  </div>
  <div id="tip" role="tooltip"></div>
</div>

<script>
const DATA = /*__DATA__*/null;
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString();
const tip = $('tip');

function showTip(e, lines) {
  tip.replaceChildren();
  for (const [cls, text] of lines) {
    const el = document.createElement(cls === 'strong' ? 'strong' : 'div');
    if (cls === 'k') el.className = 'k';
    if (cls === 'key') { const k = document.createElement('span'); k.className = 'key'; el.appendChild(k); }
    el.appendChild(document.createTextNode(text));
    tip.appendChild(el);
  }
  tip.style.display = 'block';
  const r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : { left: e.clientX, top: e.clientY, width: 0 };
  const x = (e.clientX ?? (r.left + r.width / 2)) + 14;
  const y = (e.clientY ?? r.top) - 10;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(x, innerWidth - w - 8) + 'px';
  tip.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
}
const hideTip = () => { tip.style.display = 'none'; };

function days(start, end) {
  const out = []; let d = new Date(start + 'T00:00:00Z'); const e = new Date(end + 'T00:00:00Z');
  while (d <= e) { out.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 864e5); }
  return out;
}
// Whole-number axis: pick a step from 1/2/5 x 10^k giving <= 5 intervals.
function axis(v) {
  v = Math.max(1, v);
  for (let p = 1; ; p *= 10) for (const m of [1, 2, 5]) { const st = m * p; if (Math.ceil(v / st) <= 5) return { max: Math.ceil(v / st) * st, step: st }; }
}
function osFamily(os) {
  if (/^mac|os x/i.test(os)) return 'macOS';
  if (/^ios|iphone|ipad/i.test(os)) return 'iOS';
  if (/windows/i.test(os)) return 'Windows';
  if (/android/i.test(os)) return 'Android';
  if (/chrome ?os/i.test(os)) return 'ChromeOS';
  if (/linux|ubuntu/i.test(os)) return 'Linux';
  return os || 'Unknown';
}
const pageName = (t) => { const n = String(t).replace(/\s*[—-]\s*Robb Morgan$/, '').trim(); return !n || n === 'Robb Morgan' ? 'Desk (home)' : n; };
const label = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longLabel = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function barList(id, rows, opts = {}) {
  const host = $(id); host.replaceChildren();
  rows = rows.filter(r => r[1] > 0);
  if (!rows.length) { const p = document.createElement('div'); p.className = 'empty'; p.textContent = opts.empty || 'Nothing in this range.'; host.appendChild(p); return; }
  const limit = opts.limit || 10;
  let shown = rows.slice(0, limit);
  if (rows.length > limit) shown.push(['Other (' + (rows.length - limit) + ')', rows.slice(limit).reduce((a, r) => a + r[1], 0)]);
  const max = Math.max(...shown.map(r => r[1]));
  const total = rows.reduce((a, r) => a + r[1], 0);
  const wrap = document.createElement('div'); wrap.className = 'bars';
  for (const [name, n] of shown) {
    const row = document.createElement('div'); row.className = 'row';
    const nm = document.createElement('div'); nm.className = 'name'; nm.textContent = name; nm.title = name;
    const tr = document.createElement('div'); tr.className = 'track';
    const bar = document.createElement('div'); bar.className = 'bar'; bar.style.width = (n / max * 82) + '%';
    const num = document.createElement('div'); num.className = 'num'; num.textContent = fmt(n);
    tr.append(bar, num); row.append(nm, tr); wrap.appendChild(row);
    const lines = [['strong', fmt(n) + (opts.unit ? ' ' + opts.unit : '')], ['', name]];
    if (!opts.noShare && total > 0) lines.push(['k', Math.round(n / total * 100) + '% of ' + fmt(total)]);
    for (const el of [nm, tr]) {
      el.addEventListener('pointermove', (e) => { bar.classList.add('on'); showTip(e, lines); });
      el.addEventListener('pointerleave', () => { bar.classList.remove('on'); hideTip(); });
    }
  }
  host.appendChild(wrap);
}

function countBy(list, keyFn) {
  const m = new Map();
  for (const x of list) { const k = keyFn(x); if (k == null) continue; m.set(k, (m.get(k) || 0) + (x.__n || 1)); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function dailyChart(range, byDay, viewsByDay) {
  const host = $('dailyChart'); host.replaceChildren();
  const W = Math.max(320, host.clientWidth || 900), H = 240, L = 36, R = 8, T = 10, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const ax = axis(Math.max(...range.map(d => byDay[d]?.[0] || 0))), ymax = ax.max;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', '100%'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Unique users per day');
  const el = (tag, attrs, text) => { const n = document.createElementNS(ns, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; svg.appendChild(n); return n; };
  for (let t = 0; t <= ymax; t += ax.step) {
    const y = T + ph - (t / ymax) * ph;
    if (t > 0) el('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'gridline' });
    el('text', { x: L - 6, y: y + 4, 'text-anchor': 'end' }, fmt(t));
  }
  el('line', { x1: L, x2: W - R, y1: T + ph, y2: T + ph, class: 'baseline' });
  const band = pw / range.length, bw = Math.max(1, Math.min(24, band - 2));
  const every = range.length <= 14 ? 1 : range.length <= 45 ? 7 : range.length <= 120 ? 14 : 30;
  range.forEach((d, i) => {
    const [u, s] = byDay[d] || [0, 0];
    const v = viewsByDay[d] || 0;
    const x = L + i * band + (band - bw) / 2, h = u ? Math.max(2, (u / ymax) * ph) : 0, y = T + ph - h;
    const hit = el('rect', { x: L + i * band, y: T, width: band, height: ph, class: 'hit', tabindex: 0 });
    const r = Math.min(4, bw / 2, h);
    if (h > 0) el('path', { class: 'col', d: `M${x},${T + ph} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${T + ph} Z` });
    else el('rect', { x, y: T + ph - 1, width: bw, height: 0 });
    const lines = [['strong', fmt(u) + ' unique user' + (u === 1 ? '' : 's')], ['', longLabel(d)], ['k', fmt(s) + ' sessions · ' + fmt(v) + ' page loads']];
    hit.addEventListener('pointermove', (e) => showTip(e, lines));
    hit.addEventListener('pointerleave', hideTip);
    hit.addEventListener('focus', (e) => { const b = hit.getBoundingClientRect(); showTip({ target: hit, clientX: b.left + b.width / 2, clientY: b.top + 30 }, lines); });
    hit.addEventListener('blur', hideTip);
    if (i % every === 0 || i === range.length - 1 && range.length <= 14)
      el('text', { x: L + i * band + band / 2, y: H - 8, 'text-anchor': 'middle' }, range.length === 1 ? longLabel(d) : label(d));
  });
  host.appendChild(svg);

  const tbl = document.createElement('table');
  const head = tbl.insertRow(); for (const h of ['Day (UTC)', 'Unique users', 'Sessions', 'Page loads']) { const th = document.createElement('th'); th.textContent = h; head.appendChild(th); }
  for (const d of [...range].reverse()) {
    const [u, s] = byDay[d] || [0, 0]; const r = tbl.insertRow();
    for (const v of [longLabel(d), fmt(u), fmt(s), fmt(viewsByDay[d] || 0)]) r.insertCell().textContent = v;
  }
  $('dailyTable').replaceChildren(tbl);
}

let current = DATA.initial;
function render() {
  const p = DATA.presets[current];
  const range = days(p.start, DATA.today);
  const inRange = (d) => d >= p.start && d <= DATA.today;
  const tot = DATA.totals[current];
  const allViews = DATA.views.filter(v => inRange(v[0]));
  const views = allViews.filter(v => !v[4]), bots = allViews.filter(v => v[4]);
  const events = DATA.events.filter(e => inRange(e[0]));
  const nViews = views.reduce((a, v) => a + v[3], 0);

  const clipped = p.start === DATA.created && current !== 'all' && current !== 'today';
  $('rangeNote').textContent = `${p.label}: ${longLabel(p.start)}${range.length > 1 ? ' – ' + longLabel(DATA.today) : ''} (UTC days)`
    + (clipped ? ' · App Insights keeps 90 days, so this range starts at the oldest retained day' : '');
  $('kUsers').textContent = fmt(tot.users);
  $('kSessions').textContent = fmt(tot.sessions);
  $('kViews').textContent = fmt(nViews);
  $('kEvents').textContent = fmt(events.length) + ' interaction events · ' + fmt(bots.reduce((a, v) => a + v[3], 0)) + ' crawler loads excluded';

  const byDay = {}; for (const [d, u, s] of DATA.daily) byDay[d] = [u, s];
  const viewsByDay = {}; for (const v of views) viewsByDay[v[0]] = (viewsByDay[v[0]] || 0) + v[3];
  dailyChart(range, byDay, viewsByDay);

  barList('pages', countBy(views.map(v => ({ k: pageName(v[1]), __n: v[3] })), x => x.k), { unit: 'loads' });
  barList('countries', DATA.countries[current] || [], { unit: 'users', noShare: true });
  barList('os', countBy(views.map(v => ({ k: osFamily(v[2]), __n: v[3] })), x => x.k), { unit: 'loads' });
  barList('bots', countBy(bots.map(v => ({ k: v[4].replace(/\s+[\d.]+$/, ''), __n: v[3] })), x => x.k), { unit: 'loads', empty: 'No crawler visits in this range.' });

  const of = (name) => events.filter(e => e[1] === name).map(e => e[2]);
  const SL = DATA.spotLabels;
  barList('hotspots', countBy(of('hotspot_click'), d => SL[d.spot] || d.spot || '?'), { unit: 'clicks' });
  barList('posts', countBy(of('blog_post_select'), d => d.slug || '?'), { unit: 'opens' });
  barList('apps', countBy(of('mobile_app_select'), d => d.slug || '?'), { unit: 'views' });
  barList('music', countBy(of('music_play'), d => d.title || '?'), { unit: 'plays' });
  barList('scenes', countBy(of('time_of_day_set'), d => `${d.time || '?'} (${d.via === 'mobile_cycle' ? 'mobile tap' : d.via || '?'})`), { unit: 'changes' });
  barList('sound', countBy(of('sound_toggle'), d => String(d.playing).toLowerCase() === 'true' ? 'Turned on' : 'Turned off'), { unit: 'toggles' });
  barList('parts', countBy(of('blog_part_select'), d => `${d.post || '?'} › ${d.part || '?'}`), { unit: 'opens' });
  const plays = of('rocket_play').length, overs = of('rocket_game_over');
  const best = overs.reduce((m, d) => Math.max(m, Number(d.score) || 0), 0);
  $('rocketSub').textContent = 'Launches vs. games finished' + (best ? ` · best score ${fmt(best)}` : '');
  barList('rocket', [['Games launched', plays], ['Games finished', overs.length]], { noShare: true, empty: 'No games played in this range.' });
  barList('eggs', [['“NOT ME!” clicks', of('easter_egg_not_me').length], ...countBy(of('music_video_open'), d => 'Video: ' + (d.title || '?'))], { noShare: true, empty: 'No easter eggs found in this range.' });

  for (const b of $('filters').children) b.setAttribute('aria-pressed', String(b.dataset.k === current));
}

$('meta').textContent = `Generated ${DATA.generated} · App Insights “robbmorgan” · data retained from ${longLabel(DATA.created)} (90 days) · crawlers excluded · ${DATA.excludedMe ? 'your ' + DATA.excludedMe + ' browser IDs excluded' : 'your own visits INCLUDED'}`;
for (const k of DATA.order) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k;
  b.textContent = ({ today: 'Today', '7': '7 days', '30': '30 days', month: 'Month', ytd: 'Year', all: '90 days' })[k];
  b.addEventListener('click', () => { current = k; render(); });
  $('filters').appendChild(b);
}
render();
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 150); });
</script>
</body>
</html>
"""

if __name__ == "__main__":
    main()
