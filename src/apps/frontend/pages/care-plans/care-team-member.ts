import { isDateString, tryParseReference, type WithId } from "@medplum/core";
import type {
  CareTeam,
  CareTeamParticipant,
  Period,
  Reference,
} from "@medplum/fhirtypes";

import {
  CONTAINED_REFERENCE_PREFIX,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import type { RecordSourceNames } from "../../types";
import {
  findContainedResource,
  nameCodeableConcept,
  nameReference,
} from "../../utilities";

export interface CareTeamMemberSummary {
  clinic: string;
  identifier: string;
  name: string;
  roles: string[];
}

export interface CareTeamSummary {
  identifier: string;
  members: CareTeamMemberSummary[];
}

interface CareTeamReading {
  now: Date;
  recordSourceNames: RecordSourceNames;
}

const CLINICIAN_TYPES: readonly string[] = [
  RESOURCE_TYPE.PRACTITIONER,
  RESOURCE_TYPE.PRACTITIONER_ROLE,
];

const DATE_PART_SEPARATOR = "-";
const IDENTIFIER_SEPARATOR = " ";

const readCalendarDate = (date: Date): string =>
  [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join(DATE_PART_SEPARATOR);

const hasEnded = (end: string | undefined, now: Date): boolean => {
  if (!end) {
    return false;
  }
  return isDateString(end)
    ? end < readCalendarDate(now).slice(0, end.length)
    : Date.parse(end) < now.getTime();
};

const hasStarted = (start: string | undefined, now: Date): boolean => {
  if (!start) {
    return true;
  }
  return isDateString(start)
    ? start <= readCalendarDate(now).slice(0, start.length)
    : Date.parse(start) <= now.getTime();
};

const isCurrent = (period: Period | undefined, now: Date): boolean =>
  hasStarted(period?.start, now) && !hasEnded(period?.end, now);

const readMemberType = (
  careTeam: CareTeam,
  member: Reference,
): string | undefined =>
  findContainedResource(careTeam, member)?.resourceType ??
  tryParseReference(member)?.[0] ??
  member.type;

const isContained = ({ reference }: Reference): boolean =>
  reference?.startsWith(CONTAINED_REFERENCE_PREFIX) ?? false;

const identifyMember = (member: Reference, name: string): string => {
  const parsedReference = tryParseReference(member);
  if (parsedReference) {
    return parsedReference.join(REFERENCE_SEGMENT_SEPARATOR);
  }
  return member.reference && !isContained(member) ? member.reference : name;
};

const summarizeMember = (
  careTeam: WithId<CareTeam>,
  { member, role = [] }: CareTeamParticipant,
  recordSourceNames: RecordSourceNames,
): CareTeamMemberSummary[] => {
  const name = member ? nameReference(careTeam, member) : "";
  const memberType = member && readMemberType(careTeam, member);
  if (
    !member ||
    !name ||
    !memberType ||
    !CLINICIAN_TYPES.includes(memberType)
  ) {
    return [];
  }
  return [
    {
      clinic: recordSourceNames.findName(careTeam.meta?.source),
      identifier: [
        careTeam.meta?.source ?? "",
        identifyMember(member, name),
      ].join(IDENTIFIER_SEPARATOR),
      name,
      roles: role.map(nameCodeableConcept).filter(Boolean),
    },
  ];
};

export const summarizeCareTeam = (
  careTeam: WithId<CareTeam>,
  { now, recordSourceNames }: CareTeamReading,
): CareTeamSummary => ({
  identifier: careTeam.id,
  members: isCurrent(careTeam.period, now)
    ? (careTeam.participant ?? [])
        .filter(({ period }) => isCurrent(period, now))
        .flatMap((participant) =>
          summarizeMember(careTeam, participant, recordSourceNames),
        )
    : [],
});

export const listCareTeamMembers = (
  careTeams: CareTeamSummary[],
): CareTeamMemberSummary[] => {
  const membersByIdentifier = new Map<string, CareTeamMemberSummary>();
  for (const member of careTeams.flatMap(({ members }) => members)) {
    const listedMember = membersByIdentifier.get(member.identifier);
    membersByIdentifier.set(member.identifier, {
      ...(listedMember ?? member),
      roles: [...new Set([...(listedMember?.roles ?? []), ...member.roles])],
    });
  }
  return [...membersByIdentifier.values()];
};
