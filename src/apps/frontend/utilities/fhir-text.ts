import { capitalize, formatDate, formatDateTime } from "@medplum/core";
import type {
  AllergyIntolerance,
  CodeableConcept,
  Period,
  Reference,
  Resource,
} from "@medplum/fhirtypes";

import constant from "../constants";
import { DATE_FORMAT } from "../constants/date-format";
import { CONTAINED_REFERENCE_PREFIX } from "../constants/fhir";
import { joinDetails } from "./detail-line";

const CODE_WORD_SEPARATOR = "-";
const DATE_PART_SEPARATOR = "-";
const TIME_SEPARATOR = "T";
const PERIOD_SEPARATOR = " - ";

export const humanizeCode = (code: string | undefined): string =>
  code ? capitalize(code.replaceAll(CODE_WORD_SEPARATOR, " ")) : "";

export const nameCodeableConcept = (
  concept: CodeableConcept | undefined,
): string =>
  concept?.text ||
  concept?.coding?.find(({ display }) => display)?.display ||
  "";

export const nameAllergyIntolerance = (
  allergyIntolerance: AllergyIntolerance,
): string => nameCodeableConcept(allergyIntolerance.code) || "Allergy";

const selectCalendarDateFormat = (date: string) => {
  const [, month, day] = date.split(DATE_PART_SEPARATOR);
  if (day) {
    return DATE_FORMAT.DAY;
  }
  if (month) {
    return DATE_FORMAT.MONTH;
  }
  return DATE_FORMAT.YEAR;
};

export const formatRecordDate = (date: string | undefined): string => {
  if (!date) {
    return "";
  }
  // Medplum's formatDate reads a date in UTC. That keeps a calendar date as written, but moves a time of day to the wrong day in most time zones.
  if (date.includes(TIME_SEPARATOR)) {
    return formatDateTime(date, constant.LOCALE, DATE_FORMAT.DAY);
  }
  return formatDate(date, constant.LOCALE, selectCalendarDateFormat(date));
};

export const formatPeriodOnPatientCalendar = ({
  end,
  start,
}: Period): string => {
  const startDate = formatRecordDate(start);
  const endDate = formatRecordDate(end);
  if (startDate && endDate) {
    return [startDate, endDate].join(PERIOD_SEPARATOR);
  }
  if (startDate) {
    return `From ${startDate}`;
  }
  return endDate && `Until ${endDate}`;
};

export const findContainedResource = (
  { contained }: { contained?: Resource[] },
  reference: Reference | undefined,
): Resource | undefined =>
  contained?.find(
    ({ id }) => `${CONTAINED_REFERENCE_PREFIX}${id}` === reference?.reference,
  );

export const formatRecordDateTime = (date: string | undefined): string =>
  date?.includes(TIME_SEPARATOR)
    ? joinDetails(
        formatRecordDate(date),
        formatDateTime(date, constant.LOCALE, DATE_FORMAT.TIME),
      )
    : formatRecordDate(date);
