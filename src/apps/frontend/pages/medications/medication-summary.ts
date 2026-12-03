import {
  capitalize,
  formatQuantity,
  formatRange,
  formatTiming,
  formatWallTime,
  getCodeBySystem,
  type WithId,
} from "@medplum/core";
import type {
  CodeableConcept,
  Dosage,
  DosageDoseAndRate,
  MedicationRequest,
  Quantity,
  Range,
  Ratio,
  Timing,
  TimingRepeat,
} from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  CODE_SYSTEM,
  TIMING_ABBREVIATION,
  TIMING_EVENT,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import {
  PrescribedMedicine,
  type MedicationRequestPage,
  type RecordSourceNames,
} from "../../types";
import {
  formatPeriodOnPatientCalendar,
  formatRecordDate,
  humanizeCode,
  joinDetails,
  nameCodeableConcept,
} from "../../utilities";

export interface MedicationSummary {
  date: string;
  identifier: string;
  instructions: string[];
  isDoNotPerform: boolean;
  prescriber: string;
  received: string;
  source: string;
  status: string;
  title: string;
}

type TimingEvent = NonNullable<TimingRepeat["when"]>[number];
type TimeUnit = NonNullable<TimingRepeat["periodUnit"]>;

const SEQUENCE_WHEN_MISSING = Number.MAX_SAFE_INTEGER;
const TIME_OF_DAY_SEPARATOR = ", ";
const DAY_OF_WEEK_SEPARATOR = ", ";
const RANGE_WORD = " to ";
const UNIT_ANNOTATION = /^\{(.+)\}$/;
const STARTS_WITH_CAPITALIZED_WORD = /^[A-Z][a-z]/;

const TIME_OF_DAY_WORDS = {
  [TIMING_EVENT.AFTER_BREAKFAST]: "after breakfast",
  [TIMING_EVENT.AFTER_DINNER]: "after dinner",
  [TIMING_EVENT.AFTER_LUNCH]: "after lunch",
  [TIMING_EVENT.AFTER_MEAL]: "after a meal",
  [TIMING_EVENT.AFTER_SLEEP]: "after sleep",
  [TIMING_EVENT.AFTERNOON]: "in the afternoon",
  [TIMING_EVENT.AFTERNOON_EARLY]: "early in the afternoon",
  [TIMING_EVENT.AFTERNOON_LATE]: "late in the afternoon",
  [TIMING_EVENT.BEFORE_BREAKFAST]: "before breakfast",
  [TIMING_EVENT.BEFORE_DINNER]: "before dinner",
  [TIMING_EVENT.BEFORE_LUNCH]: "before lunch",
  [TIMING_EVENT.BEFORE_MEAL]: "before a meal",
  [TIMING_EVENT.BEFORE_SLEEP]: "before sleep",
  [TIMING_EVENT.EVENING]: "in the evening",
  [TIMING_EVENT.EVENING_EARLY]: "early in the evening",
  [TIMING_EVENT.EVENING_LATE]: "late in the evening",
  [TIMING_EVENT.MEAL]: "with a meal",
  [TIMING_EVENT.MEAL_BREAKFAST]: "with breakfast",
  [TIMING_EVENT.MEAL_DINNER]: "with dinner",
  [TIMING_EVENT.MEAL_LUNCH]: "with lunch",
  [TIMING_EVENT.MORNING]: "in the morning",
  [TIMING_EVENT.MORNING_EARLY]: "early in the morning",
  [TIMING_EVENT.MORNING_LATE]: "late in the morning",
  [TIMING_EVENT.NIGHT]: "at night",
  [TIMING_EVENT.NOON]: "at noon",
  [TIMING_EVENT.WAKE]: "on waking",
} satisfies Record<TimingEvent, string>;

const TIME_UNIT_WORDS = {
  [TIMING_PERIOD_UNIT.DAY]: { one: "day", many: "days" },
  [TIMING_PERIOD_UNIT.HOUR]: { one: "hour", many: "hours" },
  [TIMING_PERIOD_UNIT.MINUTE]: { one: "minute", many: "minutes" },
  [TIMING_PERIOD_UNIT.MONTH]: { one: "month", many: "months" },
  [TIMING_PERIOD_UNIT.SECOND]: { one: "second", many: "seconds" },
  [TIMING_PERIOD_UNIT.WEEK]: { one: "week", many: "weeks" },
  [TIMING_PERIOD_UNIT.YEAR]: { one: "year", many: "years" },
} satisfies Record<TimeUnit, { one: string; many: string }>;

const TIME_OF_DAY_ABBREVIATIONS: string[] = [
  TIMING_ABBREVIATION.AT_BEDTIME,
  TIMING_ABBREVIATION.EVERY_AFTERNOON,
  TIMING_ABBREVIATION.EVERY_MORNING,
];

const compareDosageSequence = (first: Dosage, second: Dosage) =>
  (first.sequence ?? SEQUENCE_WHEN_MISSING) -
  (second.sequence ?? SEQUENCE_WHEN_MISSING);

const lowercaseFirst = (text: string): string =>
  STARTS_WITH_CAPITALIZED_WORD.test(text)
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;

const isTimeUnit = (code: string): code is TimeUnit =>
  Object.hasOwn(TIME_UNIT_WORDS, code);

const isTimingEvent = (code: string): code is TimingEvent =>
  Object.hasOwn(TIME_OF_DAY_WORDS, code);

const isTimeOfDayAbbreviation = (
  code: CodeableConcept | undefined,
): boolean => {
  const abbreviation =
    code && getCodeBySystem(code, CODE_SYSTEM.TIMING_ABBREVIATION);
  return (
    abbreviation !== undefined &&
    TIME_OF_DAY_ABBREVIATIONS.includes(abbreviation)
  );
};

const nameUnitCode = (
  value: number | undefined,
  code: string | undefined,
): string | undefined => {
  if (code === undefined) {
    return undefined;
  }
  if (isTimeUnit(code)) {
    const { many, one } = TIME_UNIT_WORDS[code];
    return value === 1 ? one : many;
  }
  return UNIT_ANNOTATION.exec(code)?.[1] ?? code;
};

const fillUnitFromCode = (
  quantity: Quantity | undefined,
): Quantity | undefined =>
  quantity && {
    ...quantity,
    unit: quantity.unit ?? nameUnitCode(quantity.value, quantity.code),
  };

const formatQuantityWithUnit = (quantity: Quantity | undefined): string =>
  quantity?.value === undefined
    ? ""
    : formatQuantity(fillUnitFromCode(quantity));

const describeNumberRange = (low: number, high: number | undefined): string =>
  high === undefined || high === low
    ? String(low)
    : `${low}${RANGE_WORD}${high}`;

const formatDose = ({ doseQuantity, doseRange }: DosageDoseAndRate): string =>
  formatQuantity(doseQuantity) || formatRange(doseRange);

const describeDose = (doseAndRate: DosageDoseAndRate[] | undefined): string => {
  const dose = doseAndRate?.map(formatDose).find(Boolean);
  return dose ? `Dose: ${dose}` : "";
};

const describeSite = (site: CodeableConcept | undefined): string => {
  const name = nameCodeableConcept(site);
  return name ? `Where: ${name}` : "";
};

const describeTimes = (
  frequency: number = 1,
  frequencyMax: number | undefined,
): string => {
  const times = describeNumberRange(frequency, frequencyMax);
  return times === "1" ? "Once" : `${times} times`;
};

const describeLengthOfTime = (
  period: number = 1,
  periodMax: number | undefined,
  unit: TimeUnit,
): string => {
  const length = describeNumberRange(period, periodMax);
  const { many, one } = TIME_UNIT_WORDS[unit];
  return length === "1" ? one : `${length} ${many}`;
};

const describeDaysOfWeek = (
  dayOfWeek: TimingRepeat["dayOfWeek"] = [],
): string =>
  dayOfWeek.length > 0
    ? `on ${dayOfWeek.map(capitalize).join(DAY_OF_WEEK_SEPARATOR)}`
    : "";

const describeRepeatRange = (
  { dayOfWeek, frequency, frequencyMax, period, periodMax }: TimingRepeat,
  unit: TimeUnit,
): string =>
  [
    `${describeTimes(frequency, frequencyMax)} per ${describeLengthOfTime(period, periodMax, unit)}`,
    describeDaysOfWeek(dayOfWeek),
  ]
    .filter(Boolean)
    .join(" ");

const describeHowOften = (repeat: TimingRepeat = {}): string =>
  repeat.periodUnit &&
  isTimeUnit(repeat.periodUnit) &&
  (repeat.frequencyMax !== undefined || repeat.periodMax !== undefined)
    ? describeRepeatRange(repeat, repeat.periodUnit)
    : formatTiming({ repeat: { ...repeat, timeOfDay: undefined } });

const narrowToLimit = (repeat: TimingRepeat): TimingRepeat => ({
  ...repeat,
  frequency: repeat.frequencyMax ?? repeat.frequency,
  frequencyMax: undefined,
  periodMax: undefined,
});

const describeTiming = (
  timing: Timing | undefined,
  isAsNeeded: boolean,
): string => {
  const repeat =
    isAsNeeded && timing?.repeat
      ? narrowToLimit(timing.repeat)
      : timing?.repeat;
  const howOftenByRepeat = describeHowOften(repeat);
  const howOften =
    timing?.code?.text || howOftenByRepeat || nameCodeableConcept(timing?.code);
  const isLimit =
    isAsNeeded &&
    (howOften === howOftenByRepeat || !isTimeOfDayAbbreviation(timing?.code));
  return howOften && isLimit ? `At most ${lowercaseFirst(howOften)}` : howOften;
};

const describeTimeOfDay = ({
  timeOfDay = [],
  when = [],
}: TimingRepeat = {}): string =>
  capitalize(
    [
      ...new Set([
        ...when.filter(isTimingEvent).map((event) => TIME_OF_DAY_WORDS[event]),
        ...timeOfDay.map(
          (time) => `at ${formatWallTime(time, constant.LOCALE)}`,
        ),
      ]),
    ].join(TIME_OF_DAY_SEPARATOR),
  );

const isSameUnit = (low: Quantity, high: Quantity): boolean =>
  low.code === undefined && high.code === undefined
    ? low.unit === high.unit
    : low.code === high.code;

const describeRangeInOneUnit = (
  low: number,
  high: number,
  unit: string | undefined,
): string => [describeNumberRange(low, high), unit].filter(Boolean).join(" ");

const describeCourseLength = ({ high, low }: Range = {}): string => {
  const lowLength = formatQuantityWithUnit(low);
  const highLength = formatQuantityWithUnit(high);
  if (low?.value !== undefined && high?.value !== undefined) {
    return isSameUnit(low, high)
      ? describeRangeInOneUnit(
          low.value,
          high.value,
          fillUnitFromCode(high)?.unit,
        )
      : `${lowLength}${RANGE_WORD}${highLength}`;
  }
  if (lowLength) {
    return `at least ${lowLength}`;
  }
  return highLength && `up to ${highLength}`;
};

const describeCourse = ({
  boundsDuration,
  boundsPeriod,
  boundsRange,
}: TimingRepeat = {}): string => {
  const length =
    formatQuantityWithUnit(boundsDuration) || describeCourseLength(boundsRange);
  if (length) {
    return `For ${length}`;
  }
  return boundsPeriod ? formatPeriodOnPatientCalendar(boundsPeriod) : "";
};

const describeDoseCount = ({ count, countMax }: TimingRepeat = {}): string => {
  if (count === undefined) {
    return "";
  }
  const doses = describeNumberRange(count, countMax);
  return doses === "1" ? "For 1 dose" : `For ${doses} doses`;
};

const describePeriod = (period: Quantity | undefined): string => {
  const periodWithUnit = fillUnitFromCode(period);
  if (periodWithUnit?.value === undefined || !periodWithUnit.unit) {
    return "";
  }
  return periodWithUnit.value === 1
    ? periodWithUnit.unit
    : formatQuantity(periodWithUnit);
};

const describeMaximumPerPeriod = (maximum: Ratio | undefined): string => {
  const amount = formatQuantityWithUnit(maximum?.numerator);
  const period = describePeriod(maximum?.denominator);
  return amount && period ? `Up to ${amount} per ${period}` : "";
};

const describeMaximum = (
  maximum: Quantity | undefined,
  limit: string,
): string => {
  const amount = formatQuantityWithUnit(maximum);
  return amount ? `Up to ${amount} ${limit}` : "";
};

const describeAsNeeded = ({
  asNeededBoolean,
  asNeededCodeableConcept,
}: Dosage): string => {
  if (asNeededCodeableConcept) {
    const reason = nameCodeableConcept(asNeededCodeableConcept);
    return reason ? `As needed for ${reason}` : "As needed";
  }
  return asNeededBoolean ? "As needed" : "";
};

const describeCodedDosage = (dosage: Dosage): string => {
  const asNeeded = describeAsNeeded(dosage);
  const parts = [
    asNeeded,
    nameCodeableConcept(dosage.method),
    describeDose(dosage.doseAndRate),
    nameCodeableConcept(dosage.route),
    describeSite(dosage.site),
    describeTiming(dosage.timing, Boolean(asNeeded)),
    describeTimeOfDay(dosage.timing?.repeat),
    formatTiming({ event: dosage.timing?.event }),
    describeCourse(dosage.timing?.repeat),
    describeDoseCount(dosage.timing?.repeat),
    describeMaximumPerPeriod(dosage.maxDosePerPeriod),
    describeMaximum(dosage.maxDosePerAdministration, "at a time"),
    describeMaximum(dosage.maxDosePerLifetime, "in total"),
    ...(dosage.additionalInstruction ?? []).map(nameCodeableConcept),
  ];
  return joinDetails(...new Set(parts));
};

const describeDosage = (dosage: Dosage): string[] => {
  const instruction =
    dosage.patientInstruction || dosage.text || describeCodedDosage(dosage);
  return instruction ? [instruction] : [];
};

export const summarizeMedicationRequest = (
  medicationRequest: WithId<MedicationRequest>,
  { medications }: MedicationRequestPage,
  recordSourceNames: RecordSourceNames,
): MedicationSummary => ({
  date: formatRecordDate(medicationRequest.authoredOn),
  identifier: medicationRequest.id,
  instructions: [...(medicationRequest.dosageInstruction ?? [])]
    .sort(compareDosageSequence)
    .flatMap(describeDosage),
  isDoNotPerform: medicationRequest.doNotPerform ?? false,
  prescriber: medicationRequest.requester?.display ?? "",
  received: formatRecordDate(medicationRequest.meta?.lastUpdated),
  source: recordSourceNames.findName(medicationRequest.meta?.source),
  status: humanizeCode(medicationRequest.status),
  title:
    new PrescribedMedicine(medicationRequest, medications).names.at(0) ??
    "Medication",
});
