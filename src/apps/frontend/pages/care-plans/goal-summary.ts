import { getCodeBySystem, type WithId } from "@medplum/core";
import type { Goal, GoalTarget } from "@medplum/fhirtypes";

import {
  CODE_SYSTEM,
  GOAL_ACHIEVEMENT_STATUS,
  GOAL_LIFECYCLE_STATUS,
} from "../../constants/fhir";
import type { HealthRecordNote, RecordSourceNames } from "../../types";
import {
  formatMeasurementValue,
  formatQuantityWithUnit,
  formatRecordDate,
  joinDetails,
  nameCodeableConcept,
  nameRecordReference,
  nameReference,
  summarizeNote,
} from "../../utilities";

export interface GoalSummary {
  achievementStatus: string;
  addresses: string;
  expressedBy: string;
  identifier: string;
  notes: HealthRecordNote[];
  received: string;
  source: string;
  started: string;
  status: string;
  statusChanged: string;
  targets: string[];
  title: string;
}

const GOAL_STATUS_WORDS = {
  [GOAL_LIFECYCLE_STATUS.ACCEPTED]: "Accepted",
  [GOAL_LIFECYCLE_STATUS.ACTIVE]: "Active",
  [GOAL_LIFECYCLE_STATUS.CANCELLED]: "Canceled",
  [GOAL_LIFECYCLE_STATUS.COMPLETED]: "Completed",
  [GOAL_LIFECYCLE_STATUS.ENTERED_IN_ERROR]: "Entered in error",
  [GOAL_LIFECYCLE_STATUS.ON_HOLD]: "On hold",
  [GOAL_LIFECYCLE_STATUS.PLANNED]: "Planned",
  [GOAL_LIFECYCLE_STATUS.PROPOSED]: "Proposed",
  [GOAL_LIFECYCLE_STATUS.REJECTED]: "Rejected",
} satisfies Record<Goal["lifecycleStatus"], string>;

type GoalAchievementCode =
  (typeof GOAL_ACHIEVEMENT_STATUS)[keyof typeof GOAL_ACHIEVEMENT_STATUS];

const GOAL_ACHIEVEMENT_WORDS = {
  [GOAL_ACHIEVEMENT_STATUS.ACHIEVED]: "Achieved",
  [GOAL_ACHIEVEMENT_STATUS.IMPROVING]: "Improving",
  [GOAL_ACHIEVEMENT_STATUS.IN_PROGRESS]: "In progress",
  [GOAL_ACHIEVEMENT_STATUS.NO_CHANGE]: "No change",
  [GOAL_ACHIEVEMENT_STATUS.NO_PROGRESS]: "No progress",
  [GOAL_ACHIEVEMENT_STATUS.NOT_ACHIEVED]: "Not achieved",
  [GOAL_ACHIEVEMENT_STATUS.NOT_ATTAINABLE]: "Not attainable",
  [GOAL_ACHIEVEMENT_STATUS.SUSTAINING]: "Sustaining",
  [GOAL_ACHIEVEMENT_STATUS.WORSENING]: "Worsening",
} satisfies Record<GoalAchievementCode, string>;

const DETAIL_SEPARATOR = ": ";
const LIST_SEPARATOR = ", ";

const isGoalAchievementCode = (
  code: string | undefined,
): code is GoalAchievementCode =>
  code !== undefined && Object.hasOwn(GOAL_ACHIEVEMENT_WORDS, code);

const nameAchievementStatus = ({ achievementStatus }: Goal): string => {
  const code =
    achievementStatus &&
    getCodeBySystem(achievementStatus, CODE_SYSTEM.GOAL_ACHIEVEMENT);
  return isGoalAchievementCode(code)
    ? GOAL_ACHIEVEMENT_WORDS[code]
    : nameCodeableConcept(achievementStatus);
};

const describeTargetDetail = ({
  detailBoolean,
  detailCodeableConcept,
  detailInteger,
  detailQuantity,
  detailRange,
  detailRatio,
  detailString,
  measure = {},
}: GoalTarget): string =>
  formatMeasurementValue({
    code: measure,
    valueBoolean: detailBoolean,
    valueCodeableConcept: detailCodeableConcept,
    valueInteger: detailInteger,
    valueQuantity: detailQuantity,
    valueRange: detailRange,
    valueRatio: detailRatio,
    valueString: detailString,
  });

const describeTargetDue = ({ dueDate, dueDuration }: GoalTarget): string => {
  if (dueDate) {
    return `By ${formatRecordDate(dueDate)}`;
  }
  const length = formatQuantityWithUnit(dueDuration);
  return length ? `Within ${length} of the start` : "";
};

const describeTarget = (target: GoalTarget): string => {
  const measure = nameCodeableConcept(target.measure);
  const detail = describeTargetDetail(target);
  const aim =
    measure && detail
      ? `${measure}${DETAIL_SEPARATOR}${detail}`
      : measure || detail;
  return joinDetails(aim, describeTargetDue(target));
};

export const summarizeGoal = (
  goal: WithId<Goal>,
  recordSourceNames: RecordSourceNames,
): GoalSummary => ({
  achievementStatus: nameAchievementStatus(goal),
  addresses: (goal.addresses ?? [])
    .map((reference) => nameRecordReference(goal, reference))
    .filter(Boolean)
    .join(LIST_SEPARATOR),
  expressedBy: nameReference(goal, goal.expressedBy),
  identifier: goal.id,
  notes: goal.note?.map(summarizeNote) ?? [],
  received: formatRecordDate(goal.meta?.lastUpdated),
  source: recordSourceNames.findName(goal.meta?.source),
  started:
    formatRecordDate(goal.startDate) ||
    nameCodeableConcept(goal.startCodeableConcept),
  status: GOAL_STATUS_WORDS[goal.lifecycleStatus],
  statusChanged: joinDetails(
    formatRecordDate(goal.statusDate),
    goal.statusReason ?? "",
  ),
  targets: (goal.target ?? []).map(describeTarget).filter(Boolean),
  title: nameCodeableConcept(goal.description) || "Goal",
});
