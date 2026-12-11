import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { reloadOnMissingBuildFile } from "./missing-build-file";

const RELOADED_BUILD_STORAGE_KEY = "missing-build-file-reloaded-build";

const reportMissingBuildFile = () =>
  window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));

const watchPageReload = () => {
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
  return reload;
};

describe("reloadOnMissingBuildFile", () => {
  beforeAll(() => {
    reloadOnMissingBuildFile();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reloads the page when a file of the build it was loaded from is gone", () => {
    const reload = watchPageReload();

    reportMissingBuildFile();

    expect(reload).toHaveBeenCalledOnce();
  });

  it("reloads only once for the same build, however long the reload took, so the error page shows", () => {
    vi.useFakeTimers({ now: new Date("2026-12-11T10:00:00Z") });
    const reload = watchPageReload();

    reportMissingBuildFile();
    vi.setSystemTime(new Date("2026-12-11T10:05:00Z"));
    reportMissingBuildFile();
    reportMissingBuildFile();

    expect(reload).toHaveBeenCalledOnce();
  });

  it("reloads again when the earlier reload was for another build", () => {
    sessionStorage.setItem(
      RELOADED_BUILD_STORAGE_KEY,
      "https://portal.example.test/assets/index-earlier-build.js",
    );
    const reload = watchPageReload();

    reportMissingBuildFile();

    expect(reload).toHaveBeenCalledOnce();
  });
});
