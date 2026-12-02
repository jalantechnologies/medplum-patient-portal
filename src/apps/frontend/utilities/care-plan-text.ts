import { formatHumanName, formatTiming, type WithId } from "@medplum/core";
import type {
  CarePlan,
  CarePlanActivity,
  CarePlanActivityDetail,
} from "@medplum/fhirtypes";

import {
  CARE_PLAN_ACTIVITY_STATUS,
  CARE_PLAN_STATUS,
  CARE_PLAN_STATUS_GROUP,
} from "../constants/fhir";
import type { CarePlanSummary, Nullable, RecordSourceNames } from "../types";
import { describeCount } from "./count-text";
import { joinDetails } from "./detail-line";
import {
  findContainedResource,
  formatPeriodOnPatientCalendar,
  formatRecordDate,
  nameCodeableConcept,
} from "./fhir-text";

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

const FINISHED_ACTIVITY_STATUSES: readonly (
  CarePlanActivityDetail["status"] | undefined
)[] = [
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

const describeNextStep = ({ detail, reference }: CarePlanActivity): string => {
  const name =
    detail?.description ||
    nameCodeableConcept(detail?.code) ||
    reference?.display ||
    "Planned activity";
  const scheduled =
    formatRecordDate(detail?.scheduledPeriod?.start) ||
    detail?.scheduledString ||
    formatTiming(detail?.scheduledTiming);
  return joinDetails(
    detail?.doNotPerform ? `Do not: ${name}` : name,
    scheduled,
  );
};

const listNextSteps = ({ activity = [] }: CarePlan): string[] =>
  activity
    .filter(
      ({ detail }) => !FINISHED_ACTIVITY_STATUSES.includes(detail?.status),
    )
    .map(describeNextStep);

const nameContainedAuthor = (carePlan: CarePlan): string => {
  const containedAuthor = findContainedResource(carePlan, carePlan.author);
  if (!containedAuthor || !("name" in containedAuthor)) {
    return "";
  }
  const { name } = containedAuthor;
  if (typeof name === "string") {
    return name;
  }
  return name?.[0] ? formatHumanName(name[0]) : "";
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
    identifier: carePlan.id,
    isCurrent,
    nextSteps: isCurrent ? listNextSteps(carePlan) : [],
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
