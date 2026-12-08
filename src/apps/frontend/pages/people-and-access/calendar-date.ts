const DATE_PART_LENGTH = 2;

const DATE_PART_PADDING = "0";

const DATE_PART_SEPARATOR = "-";

const formatCalendarDate = (date: Date): string =>
  [
    String(date.getFullYear()),
    String(date.getMonth() + 1).padStart(DATE_PART_LENGTH, DATE_PART_PADDING),
    String(date.getDate()).padStart(DATE_PART_LENGTH, DATE_PART_PADDING),
  ].join(DATE_PART_SEPARATOR);

export default formatCalendarDate;
