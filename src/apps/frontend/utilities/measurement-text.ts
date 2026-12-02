import {
  formatObservationValue,
  formatQuantity,
  formatRange,
  formatWallTime,
} from "@medplum/core";
import type { Ratio } from "@medplum/fhirtypes";

import constant from "../constants";
import type { Measurement } from "../types";
import { formatPeriodOnPatientCalendar, formatRecordDate } from "./fhir-text";

const RATIO_SEPARATOR = ":";

const formatRatio = ({ denominator, numerator }: Ratio): string =>
  [numerator, denominator].some((side) => side?.value !== undefined)
    ? [formatQuantity(numerator), formatQuantity(denominator)].join(
        RATIO_SEPARATOR,
      )
    : "";

const formatOtherValue = (measurement: Measurement): string => {
  if (measurement.valueInteger !== undefined) {
    return String(measurement.valueInteger);
  }
  if (measurement.valueBoolean !== undefined) {
    return measurement.valueBoolean ? "Yes" : "No";
  }
  if (measurement.valueRatio) {
    return formatRatio(measurement.valueRatio);
  }
  if (measurement.valueRange) {
    return formatRange(measurement.valueRange);
  }
  if (measurement.valuePeriod) {
    return formatPeriodOnPatientCalendar(measurement.valuePeriod);
  }
  if (measurement.valueSampledData) {
    return "Device recording, not shown here";
  }
  return (
    formatRecordDate(measurement.valueDateTime) ||
    formatWallTime(measurement.valueTime, constant.LOCALE)
  );
};

export const formatMeasurementValue = (measurement: Measurement): string =>
  formatObservationValue(measurement) || formatOtherValue(measurement);
