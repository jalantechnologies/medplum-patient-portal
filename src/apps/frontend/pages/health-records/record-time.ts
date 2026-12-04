import { isDateString, toPeriod } from "@medplum/core";

const DATE_LENGTH = "0000-00-00".length;
const YEAR_START = "0000-01-01T00:00:00.000";

const completeWithStart = (date: string): string =>
  `${date}${YEAR_START.slice(date.length)}`;

export const readRecordTime = (
  dateTime: string | undefined,
): number | undefined => {
  if (dateTime === undefined) {
    return undefined;
  }
  const time = Date.parse(
    isDateString(dateTime) ? completeWithStart(dateTime) : dateTime,
  );
  return Number.isNaN(time) ? undefined : time;
};

export const readLatestTimeListedAfter = (
  dateTime: string,
): number | undefined => {
  const rowTime = readRecordTime(dateTime);
  if (rowTime === undefined) {
    return undefined;
  }
  const serverStart = toPeriod({ start: dateTime })?.start;
  if (serverStart === undefined) {
    return rowTime;
  }
  const serverDate = serverStart.slice(0, DATE_LENGTH);
  return Math.max(
    rowTime,
    Date.parse(serverStart),
    Date.parse(completeWithStart(serverDate)),
  );
};
