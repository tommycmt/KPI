const CONFIG = {
  app: {
    title: "KPI",
    subtitle: "Upload a CSV with names in the first column and monthly KPI scores in the rest",
  },

  upload: {
    title: "Drop your CSV here",
    hint: "or click to browse",
    formatExample: "Name, 3/2025, 4/2025, 5/2025 …",
    acceptedExtension: ".csv",
    invalidFileMessage: "Please upload a .csv file.",
  },

  chart: {
    title: "Monthly ranking",
    barHeight: 44,
    barColors: [
      "#3b82f6",
      "#8b5cf6",
      "#06b6d4",
      "#10b981",
      "#f59e0b",
      "#ef4444",
      "#ec4899",
      "#6366f1",
      "#14b8a6",
      "#f97316",
    ],
    showDecimalsWhileAnimating: true,
    loop: true,
  },

  animation: {
    transitionMs: 4000,
    holdMs: 1500,
    positionLerp: 0.09,
  },

  csv: {
    nameColumnHeader: "Name",
    nameColumnIndex: 0,
    firstMonthColumnIndex: 1,
  },

  table: {
    show: true,
  },

  playback: {
    autoPlay: true,
    scrollStep: 1,
    playLabel: "Play",
    pauseLabel: "Pause",
  },

  demo: {
    autoLoad: true,
    buttonLabel: "Try demo data",
  },

  labels: {
    resetButton: "Upload another file",
    emptyData: "No data rows found in this CSV file.",
    fileLabel: "File",
    personSingular: "person",
    personPlural: "people",
    monthSingular: "month",
    monthPlural: "months",
  },
};