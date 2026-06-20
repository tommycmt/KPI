const uploadSection = document.getElementById("upload-section");
const uploadZone = document.getElementById("upload-zone");
const csvInput = document.getElementById("csv-input");
const dataSection = document.getElementById("data-section");
const emptyState = document.getElementById("empty-state");
const fileNameEl = document.getElementById("file-name");
const metaCountEl = document.getElementById("meta-count");
const tableHead = document.getElementById("table-head");
const tableBody = document.getElementById("table-body");
const resetBtn = document.getElementById("reset-btn");
const demoBtn = document.getElementById("demo-btn");
const chartStage = document.getElementById("chart-stage");
const chartBars = document.getElementById("chart-bars");
const chartMonthEl = document.getElementById("chart-month");
const chartProgressEl = document.getElementById("chart-progress");
const playbackControls = document.getElementById("playback-controls");
const playPauseBtn = document.getElementById("play-pause-btn");
const scrubberWrap = document.getElementById("scrubber-wrap");
const scrubberTicks = document.getElementById("scrubber-ticks");
const scrubberRail = document.getElementById("scrubber-rail");
const scrubberThumb = document.getElementById("scrubber-thumb");
const chartSection = document.querySelector(".chart-section");
const scrubber = document.getElementById("scrubber");
const scrubberTime = document.getElementById("scrubber-time");

const { app, upload, chart, animation, csv, table, playback, demo, labels } = CONFIG;

let chartData = null;
let barMap = null;
let barPositions = new Map();
let settledMonthIndex = 0;
let fromMonthIndex = 0;
let toMonthIndex = 0;
let animationFrameId = null;
let animationPhase = "hold";
let timelinePosition = 0;
let playbackTime = 0;
let lastFrameTime = null;
let isPlaying = false;
let isScrubbing = false;

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function formatKpiValue(value, settled) {
  if (settled || !chart.showDecimalsWhileAnimating) {
    return String(Math.round(value));
  }
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function applyPageConfig() {
  document.title = app.title;

  document.querySelector(".header-content h1").textContent = app.title;
  document.querySelector(".subtitle").textContent = app.subtitle;
  document.querySelector(".upload-title").textContent = upload.title;
  document.querySelector(".upload-hint").textContent = upload.hint;
  document.querySelector(".upload-format").textContent = upload.formatExample;
  document.querySelector(".chart-title").textContent = chart.title;
  document.querySelector("#empty-state p").textContent = labels.emptyData;
  document.querySelector(".file-label").textContent = labels.fileLabel;
  resetBtn.textContent = labels.resetButton;
  demoBtn.textContent = demo.buttonLabel;
  csvInput.accept = `${upload.acceptedExtension},text/csv`;

  const tableWrapper = document.querySelector(".table-wrapper");
  if (tableWrapper) {
    tableWrapper.classList.toggle("hidden", !table.show);
  }
}

function parseCSV(text) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(current.trim());
      current = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i++;
      row.push(current.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      current = "";
    } else {
      current += char;
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);
  }

  return rows;
}

function parseKpiValue(value) {
  const trimmed = (value ?? "").trim();
  if (trimmed === "") return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : trimmed;
}

function buildChartData(rows) {
  const [headers, ...dataRows] = rows;
  const months = headers.slice(csv.firstMonthColumnIndex);
  const people = dataRows.map((row) => ({
    name: row[csv.nameColumnIndex] ?? "",
    values: row.slice(csv.firstMonthColumnIndex).map((cell) => {
      const parsed = parseKpiValue(cell);
      return typeof parsed === "number" ? parsed : 0;
    }),
  }));

  const maxValue = Math.max(1, ...people.flatMap((person) => person.values));

  return { months, people, maxValue };
}

function getBarColor(index) {
  return chart.barColors[index % chart.barColors.length];
}

function getSegmentDuration() {
  return animation.holdMs + animation.transitionMs;
}

function getMaxTimelinePosition() {
  return Math.max(0, (chartData?.months.length ?? 1) - 1);
}

function positionFromPlaybackTime(timeMs) {
  const segment = getSegmentDuration();
  const holdRatio = animation.holdMs / segment;
  const step = Math.floor(timeMs / segment);
  const elapsed = timeMs % segment;
  let offset = 0;

  if (elapsed > animation.holdMs) {
    const transProgress = (elapsed - animation.holdMs) / animation.transitionMs;
    offset = holdRatio + transProgress * (1 - holdRatio);
  }

  return step + offset;
}

function playbackTimeFromPosition(position) {
  const segment = getSegmentDuration();
  const holdRatio = animation.holdMs / segment;
  const step = Math.floor(position);
  const frac = position - step;

  if (frac <= holdRatio) {
    return step * segment + (holdRatio === 0 ? 0 : (frac / holdRatio) * animation.holdMs);
  }

  const transProgress = (frac - holdRatio) / (1 - holdRatio);
  return step * segment + animation.holdMs + transProgress * animation.transitionMs;
}

function updatePlayPauseButton() {
  playPauseBtn.textContent = isPlaying ? "❚❚" : "▶";
  playPauseBtn.setAttribute(
    "aria-label",
    isPlaying ? playback.pauseLabel : playback.playLabel
  );
}

function getMonthIndex(position = timelinePosition) {
  const max = getMaxTimelinePosition();
  return Math.max(0, Math.min(Math.round(position), max));
}

function positionToPercent(position) {
  const max = getMaxTimelinePosition();
  if (max === 0) return 0;
  return (position / max) * 100;
}

function getMonthFromPointer(clientX) {
  const rect = scrubberRail.getBoundingClientRect();
  const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
  const max = getMaxTimelinePosition();
  if (max === 0) return 0;
  return Math.round((x / rect.width) * max);
}

function updateActiveTick(monthIndex) {
  scrubberTicks.querySelectorAll(".scrubber-tick").forEach((tick, index) => {
    tick.classList.toggle("is-active", index === monthIndex);
  });
}

function updateScrubberUI(position = timelinePosition) {
  if (!chartData) return;

  const monthIndex = getMonthIndex(position);
  const thumbPosition = isPlaying ? position : monthIndex;

  scrubberThumb.style.transition = isPlaying ? "left 0.08s linear" : "none";
  scrubberThumb.style.left = `${positionToPercent(thumbPosition)}%`;
  scrubberRail.setAttribute("aria-valuenow", String(monthIndex));
  scrubberRail.setAttribute("aria-valuemax", String(getMaxTimelinePosition()));
  scrubberTime.textContent = chartData.months[monthIndex] ?? "—";
  updateActiveTick(monthIndex);
}

function buildScrubberTicks(months) {
  scrubberTicks.innerHTML = "";

  if (months.length <= 1) return;

  months.forEach((month, index) => {
    const tick = document.createElement("button");
    tick.type = "button";
    tick.className = "scrubber-tick";
    tick.style.left = `${positionToPercent(index)}%`;
    tick.title = month;
    tick.setAttribute("aria-label", month);
    tick.addEventListener("click", (event) => {
      event.stopPropagation();
      seekToMonth(index);
    });
    scrubberTicks.appendChild(tick);
  });
}

function setupPlaybackControls(months) {
  if (months.length <= 1) {
    playbackControls.classList.add("hidden");
    scrubberTicks.innerHTML = "";
    return;
  }

  const max = months.length - 1;
  scrubberRail.setAttribute("aria-valuemin", "0");
  scrubberRail.setAttribute("aria-valuemax", String(max));
  scrubberRail.setAttribute("aria-valuenow", "0");
  buildScrubberTicks(months);
  playbackControls.classList.remove("hidden");
  updatePlayPauseButton();
}

function stopChart() {
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  chartData = null;
  barMap = null;
  barPositions = new Map();
  settledMonthIndex = 0;
  fromMonthIndex = 0;
  toMonthIndex = 0;
  timelinePosition = 0;
  playbackTime = 0;
  lastFrameTime = null;
  isPlaying = false;
  isScrubbing = false;
  animationPhase = "hold";
  playbackControls.classList.add("hidden");
  scrubberTicks.innerHTML = "";
  updatePlayPauseButton();
}

function createBarElement(person, index) {
  const bar = document.createElement("div");
  bar.className = "chart-bar";
  bar.dataset.name = person.name;
  bar.style.setProperty("--bar-color", getBarColor(index));
  bar.style.setProperty("--bar-height", `${chart.barHeight}px`);

  bar.innerHTML = `
    <span class="chart-bar-rank">—</span>
    <span class="chart-bar-name"></span>
    <div class="chart-bar-track">
      <div class="chart-bar-fill"></div>
    </div>
    <span class="chart-bar-value">0</span>
  `;

  bar.querySelector(".chart-bar-name").textContent = person.name;
  return bar;
}

function initChart(data) {
  chartBars.innerHTML = "";
  const stageHeight = data.people.length * chart.barHeight;
  chartStage.style.height = `${stageHeight}px`;
  chartBars.style.height = `${stageHeight}px`;

  data.people.forEach((person, index) => {
    chartBars.appendChild(createBarElement(person, index));
  });

  barMap = new Map(
    [...chartBars.children].map((bar) => [bar.dataset.name, bar])
  );

  const initialRanked = [...data.people]
    .map((person) => ({
      name: person.name,
      value: person.values[0] ?? 0,
    }))
    .sort((a, b) => b.value - a.value);

  initialRanked.forEach((entry, rank) => {
    barPositions.set(entry.name, rank * chart.barHeight);
  });
}

function renderChartFrame(progress, useEasing = true) {
  if (!chartData || !barMap) return;

  const blend = useEasing ? easeInOutSine(progress) : progress;
  const settled = progress >= 1;
  const { months, people, maxValue } = chartData;

  const activeMonthIndex =
    animationPhase === "hold"
      ? settledMonthIndex
      : blend >= 0.5
        ? toMonthIndex
        : fromMonthIndex;

  chartMonthEl.textContent = months[activeMonthIndex] ?? "—";
  chartMonthEl.style.opacity = settled ? "1" : String(0.8 + blend * 0.2);
  chartProgressEl.textContent = `${activeMonthIndex + 1} / ${months.length}`;

  const ranked = people
    .map((person) => ({
      name: person.name,
      value: lerp(
        person.values[fromMonthIndex] ?? 0,
        person.values[toMonthIndex] ?? 0,
        blend
      ),
    }))
    .sort((a, b) => b.value - a.value);

  ranked.forEach((entry, rank) => {
    const bar = barMap.get(entry.name);
    if (!bar) return;

    const targetY = rank * chart.barHeight;
    const currentY = barPositions.get(entry.name) ?? targetY;
    const lerpFactor = isScrubbing ? 0.22 : animation.positionLerp;
    const smoothY = lerp(currentY, targetY, lerpFactor);
    barPositions.set(entry.name, smoothY);

    const widthPct = (entry.value / maxValue) * 100;

    bar.style.transform = `translate3d(0, ${smoothY}px, 0)`;
    bar.querySelector(".chart-bar-fill").style.width = `${widthPct}%`;
    bar.querySelector(".chart-bar-value").textContent = formatKpiValue(
      entry.value,
      settled && !isScrubbing
    );
    bar.querySelector(".chart-bar-rank").textContent = rank + 1;
    bar.classList.toggle("is-leader", rank === 0);
  });
}

function renderAtPosition(position, useEasing = true) {
  if (!chartData) return;

  const max = getMaxTimelinePosition();
  const pos = Math.max(0, Math.min(position, max));
  const from = Math.floor(pos);
  const frac = pos - from;
  const isSettled = frac < 0.001 || from >= max;

  timelinePosition = pos;

  if (isSettled) {
    const month = from >= max ? max : from;
    settledMonthIndex = month;
    fromMonthIndex = month;
    toMonthIndex = month;
    animationPhase = "hold";
    renderChartFrame(1, useEasing);
  } else {
    const to = Math.min(from + 1, max);
    settledMonthIndex = from;
    fromMonthIndex = from;
    toMonthIndex = to;
    animationPhase = "transition";
    renderChartFrame(frac, useEasing);
  }

  updateScrubberUI(isPlaying ? pos : getMonthIndex(pos));
}

function seekToMonth(monthIndex) {
  if (!chartData) return;

  const month = getMonthIndex(monthIndex);

  isPlaying = false;
  updatePlayPauseButton();

  timelinePosition = month;
  playbackTime = playbackTimeFromPosition(month);
  settledMonthIndex = month;
  fromMonthIndex = month;
  toMonthIndex = month;
  animationPhase = "hold";
  renderChartFrame(1, false);
  updateScrubberUI(month);
}

function chartAnimationLoop(timestamp) {
  if (!chartData) return;

  if (lastFrameTime === null) lastFrameTime = timestamp;
  const delta = timestamp - lastFrameTime;
  lastFrameTime = timestamp;

  if (isPlaying && !isScrubbing) {
    const max = getMaxTimelinePosition();
    const totalDuration = max * getSegmentDuration();

    playbackTime += delta;

    if (playbackTime >= totalDuration) {
      if (chart.loop) {
        playbackTime = 0;
      } else {
        playbackTime = totalDuration;
        isPlaying = false;
        updatePlayPauseButton();
      }
    }

    timelinePosition = positionFromPlaybackTime(playbackTime);
    renderAtPosition(timelinePosition, true);
  }

  animationFrameId = requestAnimationFrame(chartAnimationLoop);
}

function startChart(data) {
  stopChart();
  chartData = data;

  if (data.months.length === 0 || data.people.length === 0) return;

  initChart(data);
  setupPlaybackControls(data.months);

  timelinePosition = 0;
  playbackTime = 0;
  lastFrameTime = null;
  renderAtPosition(0, false);

  if (data.months.length === 1) return;

  isPlaying = playback.autoPlay;
  updatePlayPauseButton();
  animationFrameId = requestAnimationFrame(chartAnimationLoop);
}

function seekBy(delta) {
  if (!chartData) return;
  seekToMonth(getMonthIndex() + delta);
}

function bindPlaybackControls() {
  let dragging = false;

  playPauseBtn.addEventListener("click", () => {
    if (!chartData || chartData.months.length <= 1) return;

    isPlaying = !isPlaying;
    if (isPlaying) {
      playbackTime = playbackTimeFromPosition(getMonthIndex());
      lastFrameTime = null;
    }
    updatePlayPauseButton();
  });

  const startScrub = (event) => {
    if (!chartData || chartData.months.length <= 1) return;

    dragging = true;
    isScrubbing = true;
    isPlaying = false;
    updatePlayPauseButton();
    scrubberRail.setPointerCapture(event.pointerId);
    seekToMonth(getMonthFromPointer(event.clientX));
  };

  const moveScrub = (event) => {
    if (!dragging) return;
    seekToMonth(getMonthFromPointer(event.clientX));
  };

  const endScrub = (event) => {
    if (!dragging) return;

    dragging = false;
    isScrubbing = false;
    playbackTime = playbackTimeFromPosition(getMonthIndex());

    if (event.pointerId !== undefined && scrubberRail.hasPointerCapture(event.pointerId)) {
      scrubberRail.releasePointerCapture(event.pointerId);
    }
  };

  scrubberRail.addEventListener("pointerdown", startScrub);
  scrubberRail.addEventListener("pointermove", moveScrub);
  scrubberRail.addEventListener("pointerup", endScrub);
  scrubberRail.addEventListener("pointercancel", endScrub);

  scrubberRail.addEventListener("keydown", (event) => {
    if (!chartData || chartData.months.length <= 1) return;

    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      seekBy(1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      seekBy(-1);
    }
  });

  const handleTimelineScroll = (event) => {
    if (!chartData || chartData.months.length <= 1) return;

    event.preventDefault();
    const direction = event.deltaY > 0 ? 1 : -1;
    seekBy(direction * Math.max(1, Math.round(playback.scrollStep)));
  };

  scrubberWrap.addEventListener("wheel", handleTimelineScroll, { passive: false });
  chartSection.addEventListener("wheel", handleTimelineScroll, { passive: false });
}

function renderTable(rows) {
  tableHead.innerHTML = "";
  tableBody.innerHTML = "";

  if (rows.length === 0) return;

  const [headers, ...dataRows] = rows;
  const monthHeaders = headers.slice(csv.firstMonthColumnIndex);

  const headRow = document.createElement("tr");

  const nameTh = document.createElement("th");
  nameTh.className = "th-name";
  nameTh.textContent = headers[csv.nameColumnIndex] || csv.nameColumnHeader;
  headRow.appendChild(nameTh);

  monthHeaders.forEach((month) => {
    const th = document.createElement("th");
    th.className = "th-month";
    th.textContent = month;
    headRow.appendChild(th);
  });

  tableHead.appendChild(headRow);

  dataRows.forEach((cells) => {
    const tr = document.createElement("tr");

    const nameTd = document.createElement("td");
    nameTd.className = "col-name";
    nameTd.textContent = cells[csv.nameColumnIndex] ?? "";
    tr.appendChild(nameTd);

    monthHeaders.forEach((_, index) => {
      const td = document.createElement("td");
      td.className = "col-kpi";

      const value = parseKpiValue(cells[index + csv.firstMonthColumnIndex]);

      if (value === null) {
        td.textContent = "—";
        td.classList.add("is-empty");
      } else if (typeof value === "number") {
        td.textContent = value;
      } else {
        td.textContent = value;
      }

      tr.appendChild(td);
    });

    tableBody.appendChild(tr);
  });
}

function loadData(rows, fileName) {
  uploadSection.classList.add("hidden");
  emptyState.classList.add("hidden");
  dataSection.classList.add("hidden");
  stopChart();

  fileNameEl.textContent = fileName;

  if (rows.length <= 1) {
    emptyState.classList.remove("hidden");
    metaCountEl.textContent = "";
    return;
  }

  const peopleCount = rows.length - 1;
  const monthCount = Math.max(rows[0].length - csv.firstMonthColumnIndex, 0);

  metaCountEl.textContent =
    `· ${peopleCount} ${peopleCount === 1 ? labels.personSingular : labels.personPlural}` +
    ` · ${monthCount} ${monthCount === 1 ? labels.monthSingular : labels.monthPlural}`;

  renderTable(rows);
  startChart(buildChartData(rows));
  dataSection.classList.remove("hidden");
}

function loadDemoData() {
  if (typeof DEMO_DATA === "undefined") return;
  loadData(DEMO_DATA.rows, DEMO_DATA.fileName);
}

function handleFile(file) {
  const extension = upload.acceptedExtension.toLowerCase();
  if (!file || !file.name.toLowerCase().endsWith(extension)) {
    alert(upload.invalidFileMessage);
    return;
  }

  const reader = new FileReader();
  reader.onload = (event) => {
    loadData(parseCSV(event.target.result), file.name);
  };

  reader.readAsText(file);
}

function reset() {
  stopChart();
  csvInput.value = "";
  chartBars.innerHTML = "";
  chartMonthEl.textContent = "—";
  chartProgressEl.textContent = "";
  chartStage.style.height = "";
  uploadSection.classList.remove("hidden");
  dataSection.classList.add("hidden");
  emptyState.classList.add("hidden");
}

csvInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) handleFile(file);
});

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("dragover");
});

uploadZone.addEventListener("dragleave", () => {
  uploadZone.classList.remove("dragover");
});

uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("dragover");
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

resetBtn.addEventListener("click", reset);
demoBtn.addEventListener("click", loadDemoData);

bindPlaybackControls();
applyPageConfig();

if (demo.autoLoad) {
  loadDemoData();
}