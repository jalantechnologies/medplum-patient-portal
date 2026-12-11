const RELOAD_TIME_STORAGE_KEY = "missing-build-file-reload-time";
const RELOAD_INTERVAL_MILLISECONDS = 10_000;

const hasReloadedRecently = () =>
  Date.now() - Number(sessionStorage.getItem(RELOAD_TIME_STORAGE_KEY)) <
  RELOAD_INTERVAL_MILLISECONDS;

export const reloadOnMissingBuildFile = () => {
  window.addEventListener("vite:preloadError", () => {
    if (hasReloadedRecently()) {
      return;
    }
    sessionStorage.setItem(RELOAD_TIME_STORAGE_KEY, String(Date.now()));
    window.location.reload();
  });
};
