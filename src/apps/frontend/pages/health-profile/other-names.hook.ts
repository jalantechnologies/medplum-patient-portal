import {
  formatDate,
  formatDateTime,
  formatHumanName,
  isDateString,
} from "@medplum/core";
import type { HumanName, Period } from "@medplum/fhirtypes";
import { useMedplumProfile } from "@medplum/react-hooks";

import constant from "../../constants";
import { DATE_FORMAT } from "../../constants/date-format";
import { HUMAN_NAME_USE } from "../../constants/fhir";
import { isFormerName, joinDetails } from "../../utilities";

const OTHER_NAME_KIND = {
  [HUMAN_NAME_USE.MAIDEN]: "Maiden name",
  [HUMAN_NAME_USE.OLD]: "Former name",
} as const;

type OtherName = HumanName & { use: keyof typeof OTHER_NAME_KIND };

const YEAR_RANGE_SEPARATOR = " - ";

const isOtherName = (name: HumanName): name is OtherName => isFormerName(name);

const formatRecordYear = (date: string | undefined): string => {
  if (!date) {
    return "";
  }
  return isDateString(date)
    ? formatDate(date, constant.LOCALE, DATE_FORMAT.YEAR)
    : formatDateTime(date, constant.LOCALE, DATE_FORMAT.YEAR);
};

const describeYearsUsed = (period: Period | undefined): string => {
  const startYear = formatRecordYear(period?.start);
  const endYear = formatRecordYear(period?.end);
  if (startYear && endYear) {
    return startYear === endYear
      ? startYear
      : [startYear, endYear].join(YEAR_RANGE_SEPARATOR);
  }
  if (startYear) {
    return `from ${startYear}`;
  }
  return endYear && `until ${endYear}`;
};

const describeOtherName = (name: OtherName): string => {
  const formattedName = formatHumanName(name);
  return (
    formattedName &&
    joinDetails(
      formattedName,
      OTHER_NAME_KIND[name.use],
      describeYearsUsed(name.period),
    )
  );
};

const listOtherNames = (names: HumanName[]): string[] => {
  const descriptions = names
    .filter(isOtherName)
    .map(describeOtherName)
    .filter(Boolean);
  return [...new Set(descriptions)];
};

const useOtherNames = (): string[] =>
  listOtherNames(useMedplumProfile()?.name ?? []);

export default useOtherNames;
