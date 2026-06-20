# KPI

A lightweight web app for visualizing monthly KPI scores. Upload a CSV file to see an animated bar chart that ranks people by score each month, with playback controls to scrub through the timeline.

No build step or server required — open `index.html` in a browser.

## Quick start

1. Open `index.html` in any modern browser.
2. Drag and drop a `.csv` file onto the upload zone, or click to browse.
3. Watch the chart animate through each month. Rankings update as KPI values change.
4. Use the playback controls below the chart to pause, scrub, or step through months.

Sample files are included:

- `sample.csv` — 20 people, 12 months, random scores 1–200

## CSV format

The first column is the person's name. Every column after that is a month label with the KPI score for that person.

```csv
Name,3/2025,4/2025,5/2025
Tommy,10,5,4
Tang,9,1,9
```

| Column | Description |
|---|---|
| Column 1 | Person name |
| Column 2+ | Month label (header) and KPI score (value) |

**Rules**

- First row must be headers.
- Month labels can be any text (e.g. `3/2025`, `Jan 2025`).
- KPI values should be numbers. Empty cells are treated as `0`.
- Quoted fields and commas inside quotes are supported.

## Features

### Animated bar chart

- Ranks people by KPI for the active month — higher score appears higher on the chart.
- Animates smoothly between months: bar widths grow/shrink, positions reorder, and values count up or down.
- Pauses on each month, then transitions to the next.
- Loops back to the first month after the last (configurable).

### Playback controls

A custom timeline scrubber sits below the chart. Each tick mark represents one month.

| Control | Action |
|---|---|
| **Play / Pause** | Start or stop auto-advance through months |
| **Drag scrubber** | Jump to any month; chart shows that month's exact rankings |
| **Click a tick** | Jump directly to that month |
| **Scroll wheel** | Step one month forward or backward (over the chart or scrubber) |
| **Arrow keys** | Step one month when the scrubber is focused |

Manual scrubbing always snaps to a month and shows that month's data. During auto-play, the chart animates smoothly between months while the scrubber thumb moves along the track.

### Data table

- Shows the full uploaded dataset below the chart.
- Name column stays fixed when scrolling horizontally on wide datasets.
- Can be hidden via `config.js`.

## Project structure

```
KPI/
├── index.html      # Page layout
├── styles.css      # Styling
├── script.js       # CSV parsing, chart animation, playback, table rendering
├── config.js       # User-editable settings
├── sample.csv      # Small sample dataset
├── sample2.csv     # Larger sample dataset (values 1–200)
└── README.md
```

Scripts load in this order: `config.js` → `script.js`.

## Configuration

All settings live in `config.js`. Edit the file and reload the page — no other changes needed.

### App and labels

```js
app: {
  title: "KPI",
  subtitle: "Upload a CSV with names in the first column and monthly KPI scores in the rest",
},
```

```js
labels: {
  resetButton: "Upload another file",
  emptyData: "No data rows found in this CSV file.",
  fileLabel: "File",
  personSingular: "person",
  personPlural: "people",
  monthSingular: "month",
  monthPlural: "months",
},
```

### Animation timing

```js
animation: {
  transitionMs: 4000,   // Milliseconds to morph between two months
  holdMs: 1500,         // Milliseconds to pause on each month
  positionLerp: 0.09,   // Bar movement smoothness (lower = smoother/slower)
},
```

| Setting | Default | Effect |
|---|---|---|
| `transitionMs` | `4000` | How long bars take to move between months |
| `holdMs` | `1500` | How long each month is held before advancing |
| `positionLerp` | `0.09` | How quickly bars ease into new rank positions |

### Chart

```js
chart: {
  title: "Monthly ranking",
  barHeight: 44,
  barColors: ["#3b82f6", "#8b5cf6", ...],
  showDecimalsWhileAnimating: true,
  loop: true,
},
```

| Setting | Default | Effect |
|---|---|---|
| `barHeight` | `44` | Height of each bar row in pixels |
| `barColors` | 10 colors | Bar fill color per person (cycles if more people than colors) |
| `showDecimalsWhileAnimating` | `true` | Show one decimal place while values are animating |
| `loop` | `true` | Restart from month 1 after the last month |

### Playback

```js
playback: {
  autoPlay: true,
  scrollStep: 1,
  playLabel: "Play",
  pauseLabel: "Pause",
},
```

| Setting | Default | Effect |
|---|---|---|
| `autoPlay` | `true` | Start animating automatically when a CSV is loaded |
| `scrollStep` | `1` | How many months to step per scroll wheel tick |
| `playLabel` | `"Play"` | Accessible label for the play button |
| `pauseLabel` | `"Pause"` | Accessible label for the pause button |

### CSV columns

```js
csv: {
  nameColumnHeader: "Name",
  nameColumnIndex: 0,
  firstMonthColumnIndex: 1,
},
```

Change these if your name column is not the first column.

### Table visibility

```js
table: {
  show: true,  // Set to false to hide the data table
},
```

### Upload

```js
upload: {
  title: "Drop your CSV here",
  hint: "or click to browse",
  formatExample: "Name, 3/2025, 4/2025, 5/2025 …",
  acceptedExtension: ".csv",
  invalidFileMessage: "Please upload a .csv file.",
},
```

## Browser support

Works in current versions of Chrome, Firefox, Safari, and Edge. Requires JavaScript enabled.

## License

Free to use and modify for personal or internal use.