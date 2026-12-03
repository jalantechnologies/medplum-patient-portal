const DATE_LENGTH = "0000-00-00".length;
const TIME_SEPARATOR = "T";
const UNIVERSAL_TIME_SUFFIX = "Z";
const YEAR_START = "0000-01-01T00:00:00.000";

const completeWithStart = (date: string): string =>
  `${date}${YEAR_START.slice(date.length)}`;

const hasTime = (dateTime: string): boolean =>
  dateTime.includes(TIME_SEPARATOR);

const readServerTime = (dateTime: string): number =>
  Date.parse(
    hasTime(dateTime)
      ? dateTime
      : `${completeWithStart(dateTime)}${UNIVERSAL_TIME_SUFFIX}`,
  );

export const readRecordTime = (
  dateTime: string | undefined,
): number | undefined => {
  if (dateTime === undefined) {
    return undefined;
  }
  const time = Date.parse(
    hasTime(dateTime) ? dateTime : completeWithStart(dateTime),
  );
  return Number.isNaN(time) ? undefined : time;
};

export const readLatestTimeListedAfter = (dateTime: string): number => {
  const serverTime = readServerTime(dateTime);
  const serverDate = new Date(serverTime).toISOString().slice(0, DATE_LENGTH);
  return Math.max(serverTime, Date.parse(completeWithStart(serverDate)));
};
