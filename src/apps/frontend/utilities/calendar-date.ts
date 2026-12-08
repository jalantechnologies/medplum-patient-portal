import { isDateString } from "@medplum/core";

const YEAR_LENGTH = 4;

const DATE_PART_LENGTH = 2;

const DATE_PART_PADDING = "0";

const DATE_PART_SEPARATOR = "-";

export const formatCalendarDate = (date: Date): string =>
  [
    String(date.getFullYear()).padStart(YEAR_LENGTH, DATE_PART_PADDING),
    String(date.getMonth() + 1).padStart(DATE_PART_LENGTH, DATE_PART_PADDING),
    String(date.getDate()).padStart(DATE_PART_LENGTH, DATE_PART_PADDING),
  ].join(DATE_PART_SEPARATOR);

export const hasEnded = (end: string | undefined, now: Date): boolean => {
  if (!end) {
    return false;
  }
  return isDateString(end)
    ? end < formatCalendarDate(now).slice(0, end.length)
    : Date.parse(end) < now.getTime();
};
