const RELOADED_BUILD_STORAGE_KEY = "missing-build-file-reloaded-build";
const RUNNING_BUILD = import.meta.url;

export const reloadOnMissingBuildFile = () => {
  window.addEventListener("vite:preloadError", () => {
    if (sessionStorage.getItem(RELOADED_BUILD_STORAGE_KEY) === RUNNING_BUILD) {
      return;
    }
    sessionStorage.setItem(RELOADED_BUILD_STORAGE_KEY, RUNNING_BUILD);
    window.location.reload();
  });
};
