import "./christmas-theme.css";

// One edition, from 24 November through 6 January (Helligtrekonger).
// Both boundaries are midnight in Denmark (CET). Set VITE_CHRISTMAS_THEME=off
// before building to restore the ordinary cover during the window.
const christmasStart = Date.parse("2026-11-24T00:00:00+01:00");
const christmasEnd = Date.parse("2027-01-07T00:00:00+01:00");
const maxTimerDelay = 2_147_483_647;

export function applyChristmasTheme() {
  if (
    window.location.pathname !== "/" ||
    import.meta.env.VITE_CHRISTMAS_THEME === "off"
  ) {
    return;
  }

  const { dataset } = document.documentElement;
  let boundaryTimer: number | undefined;

  function refreshSeason() {
    window.clearTimeout(boundaryTimer);
    const now = Date.now();
    if (now >= christmasStart && now < christmasEnd) {
      dataset.season = "christmas";
    } else if (dataset.season === "christmas") {
      delete dataset.season;
    }

    const nextBoundary = now < christmasStart ? christmasStart : christmasEnd;
    if (now < nextBoundary) {
      boundaryTimer = window.setTimeout(
        refreshSeason,
        Math.min(nextBoundary - now, maxTimerDelay),
      );
    }
  }

  refreshSeason();
  window.addEventListener("pageshow", refreshSeason);
  window.addEventListener("focus", refreshSeason);
  document.addEventListener("resume", refreshSeason);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshSeason();
  });
}
