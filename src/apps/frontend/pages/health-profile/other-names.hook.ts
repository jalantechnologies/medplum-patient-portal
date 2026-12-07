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
import type { FormerName } from "../../types";
import { isFormerName, joinDetails } from "../../utilities";

const OTHER_NAME_KIND = {
  [HUMAN_NAME_USE.MAIDEN]: "Maiden name",
  [HUMAN_NAME_USE.OLD]: "Former name",
} satisfies Record<FormerName["use"], string>;

interface OtherNameDescription {
  kind: string;
  name: string;
  years: string;
}

const YEAR_RANGE_SEPARATOR = " - ";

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

const describeOtherName = (name: FormerName): OtherNameDescription => ({
  kind: OTHER_NAME_KIND[name.use],
  name: formatHumanName(name),
  years: describeYearsUsed(name.period),
});

const isUndatedCopyOfDatedName = (
  description: OtherNameDescription,
  descriptions: OtherNameDescription[],
): boolean =>
  !description.years &&
  descriptions.some(
    (other) =>
      Boolean(other.years) &&
      other.name === description.name &&
      other.kind === description.kind,
  );

const listOtherNames = (names: HumanName[]): string[] => {
  const descriptions = names
    .filter(isFormerName)
    .map(describeOtherName)
    .filter(({ name }) => Boolean(name));
  const lines = descriptions
    .filter(
      (description) => !isUndatedCopyOfDatedName(description, descriptions),
    )
    .map(({ kind, name, years }) => joinDetails(name, kind, years));
  return [...new Set(lines)];
};

const useOtherNames = (): string[] =>
  listOtherNames(useMedplumProfile()?.name ?? []);

export default useOtherNames;
