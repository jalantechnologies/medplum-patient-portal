import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { reloadOnMissingBuildFile } from "./missing-build-file";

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

  it("reloads only once when the file is still gone after the reload, so the error page shows", () => {
    vi.useFakeTimers({ now: new Date("2026-12-11T10:00:00Z") });
    const reload = watchPageReload();

    reportMissingBuildFile();
    vi.setSystemTime(new Date("2026-12-11T10:00:09Z"));
    reportMissingBuildFile();

    expect(reload).toHaveBeenCalledOnce();
  });

  it("reloads again for a later deployment, once ten seconds have passed", () => {
    vi.useFakeTimers({ now: new Date("2026-12-11T10:00:00Z") });
    const reload = watchPageReload();

    reportMissingBuildFile();
    vi.setSystemTime(new Date("2026-12-11T10:00:10Z"));
    reportMissingBuildFile();

    expect(reload).toHaveBeenCalledTimes(2);
  });
});
