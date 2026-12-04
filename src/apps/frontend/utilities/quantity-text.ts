import { formatQuantity } from "@medplum/core";
import type { Quantity, TimingRepeat } from "@medplum/fhirtypes";

import { TIMING_PERIOD_UNIT } from "../constants/fhir";

type TimeUnit = NonNullable<TimingRepeat["periodUnit"]>;

const UNIT_ANNOTATION = /^\{(.+)\}$/;

const TIME_UNIT_WORDS = {
  [TIMING_PERIOD_UNIT.DAY]: { one: "day", many: "days" },
  [TIMING_PERIOD_UNIT.HOUR]: { one: "hour", many: "hours" },
  [TIMING_PERIOD_UNIT.MINUTE]: { one: "minute", many: "minutes" },
  [TIMING_PERIOD_UNIT.MONTH]: { one: "month", many: "months" },
  [TIMING_PERIOD_UNIT.SECOND]: { one: "second", many: "seconds" },
  [TIMING_PERIOD_UNIT.WEEK]: { one: "week", many: "weeks" },
  [TIMING_PERIOD_UNIT.YEAR]: { one: "year", many: "years" },
} satisfies Record<TimeUnit, { one: string; many: string }>;

export const isTimeUnit = (code: string): code is TimeUnit =>
  Object.hasOwn(TIME_UNIT_WORDS, code);

export const nameTimeUnit = (unit: TimeUnit, isSingular: boolean): string => {
  const { many, one } = TIME_UNIT_WORDS[unit];
  return isSingular ? one : many;
};

const nameUnitCode = (
  value: number | undefined,
  code: string | undefined,
): string | undefined => {
  if (code === undefined) {
    return undefined;
  }
  if (isTimeUnit(code)) {
    return nameTimeUnit(code, value === 1);
  }
  return UNIT_ANNOTATION.exec(code)?.[1] ?? code;
};

export const fillUnitFromCode = (
  quantity: Quantity | undefined,
): Quantity | undefined =>
  quantity && {
    ...quantity,
    unit: quantity.unit ?? nameUnitCode(quantity.value, quantity.code),
  };

export const formatQuantityWithUnit = (
  quantity: Quantity | undefined,
): string =>
  quantity?.value === undefined
    ? ""
    : formatQuantity(fillUnitFromCode(quantity));
