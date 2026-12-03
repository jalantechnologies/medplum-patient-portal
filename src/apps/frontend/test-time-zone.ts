import { onTestFinished, vi } from "vitest";

export const showDatesInTimeZone = (timeZone: string) => {
  vi.stubEnv("TZ", timeZone);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
};

export const showDatesInChicago = () => showDatesInTimeZone("America/Chicago");
