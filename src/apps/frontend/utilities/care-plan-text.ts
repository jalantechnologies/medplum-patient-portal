import { formatHumanName, formatTiming, type WithId } from "@medplum/core";
import type {
  CarePlan,
  CarePlanActivityDetail,
  Timing,
} from "@medplum/fhirtypes";

import {
  CARE_PLAN_ACTIVITY_STATUS,
  CARE_PLAN_STATUS,
  CARE_PLAN_STATUS_GROUP,
} from "../constants/fhir";
import type { CarePlanSummary, Nullable, RecordSourceNames } from "../types";
import { findContainedResource } from "./contained-resource";
import { describeCount } from "./count-text";
import { joinDetails } from "./detail-line";
import {
  formatPeriodOnPatientCalendar,
  formatRecordDate,
  nameCodeableConcept,
} from "./fhir-text";
import { chooseNameInUse } from "./human-name";
import { summarizeNote } from "./note-text";

const CARE_PLAN_STATUS_WORDS = {
  [CARE_PLAN_STATUS.ACTIVE]: "Ongoing in source",
  [CARE_PLAN_STATUS.COMPLETED]: "Completed",
  [CARE_PLAN_STATUS.DRAFT]: "Draft",
  [CARE_PLAN_STATUS.ENTERED_IN_ERROR]: "Entered in error",
  [CARE_PLAN_STATUS.ON_HOLD]: "On hold",
  [CARE_PLAN_STATUS.REVOKED]: "Stopped early",
  [CARE_PLAN_STATUS.UNKNOWN]: "Status unknown",
} satisfies Record<CarePlan["status"], string>;

const CURRENT_STATUSES: readonly CarePlan["status"][] =
  CARE_PLAN_STATUS_GROUP.CURRENT;

const FINISHED_ACTIVITY_STATUSES: readonly CarePlanActivityDetail["status"][] =
  [
    CARE_PLAN_ACTIVITY_STATUS.CANCELLED,
    CARE_PLAN_ACTIVITY_STATUS.COMPLETED,
    CARE_PLAN_ACTIVITY_STATUS.ENTERED_IN_ERROR,
    CARE_PLAN_ACTIVITY_STATUS.STOPPED,
  ];

export const describeActiveCarePlans = (
  activeCarePlanCount: Nullable<number>,
): string =>
  describeCount(activeCarePlanCount, {
    none: "No ongoing plans",
    plural: "ongoing plans",
    singular: "ongoing plan",
  });

const describeScheduledTiming = ({ event = [], repeat }: Timing): string =>
  joinDetails(
    formatTiming({ repeat }),
    ...new Set(event.map(formatRecordDate)),
  );

const describeNextStep = ({
  code,
  description,
  doNotPerform,
  scheduledPeriod,
  scheduledString,
  scheduledTiming,
}: CarePlanActivityDetail): string => {
  const name = description || nameCodeableConcept(code) || "Planned activity";
  const scheduled =
    formatRecordDate(scheduledPeriod?.start) ||
    scheduledString ||
    (scheduledTiming ? describeScheduledTiming(scheduledTiming) : "");
  return joinDetails(doNotPerform ? `Do not: ${name}` : name, scheduled);
};

const listNextSteps = ({ activity = [] }: CarePlan): string[] =>
  activity.flatMap(({ detail }) =>
    detail && !FINISHED_ACTIVITY_STATUSES.includes(detail.status)
      ? [describeNextStep(detail)]
      : [],
  );

const linksSteps = ({ activity = [] }: CarePlan): boolean =>
  activity.some(({ reference }) => reference !== undefined);

const nameContainedAuthor = (carePlan: CarePlan): string => {
  const containedAuthor = findContainedResource(carePlan, carePlan.author);
  if (!containedAuthor || !("name" in containedAuthor)) {
    return "";
  }
  const { name } = containedAuthor;
  if (typeof name === "string") {
    return name;
  }
  const nameInUse = chooseNameInUse(name ?? []);
  return nameInUse ? formatHumanName(nameInUse) : "";
};

const nameAuthor = (carePlan: CarePlan): string =>
  carePlan.author?.display || nameContainedAuthor(carePlan);

export const summarizeCarePlan = (
  carePlan: WithId<CarePlan>,
  recordSourceNames: Nullable<RecordSourceNames>,
): CarePlanSummary => {
  const isCurrent = CURRENT_STATUSES.includes(carePlan.status);
  return {
    author: nameAuthor(carePlan),
    date: formatRecordDate(carePlan.period?.start ?? carePlan.period?.end),
    description: carePlan.description ?? "",
    hasLinkedSteps: linksSteps(carePlan),
    identifier: carePlan.id,
    isCurrent,
    nextSteps: isCurrent ? listNextSteps(carePlan) : [],
    notes: carePlan.note?.map(summarizeNote) ?? [],
    period: carePlan.period
      ? formatPeriodOnPatientCalendar(carePlan.period)
      : "",
    received: formatRecordDate(carePlan.meta?.lastUpdated),
    recorded: formatRecordDate(carePlan.created),
    source: recordSourceNames?.findName(carePlan.meta?.source) ?? "",
    status: CARE_PLAN_STATUS_WORDS[carePlan.status],
    title:
      carePlan.title ||
      carePlan.category?.map(nameCodeableConcept).find(Boolean) ||
      "Care plan",
  };
};
