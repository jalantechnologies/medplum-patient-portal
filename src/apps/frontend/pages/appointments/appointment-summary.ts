import {
  formatAddress,
  formatHumanName,
  isResource,
  tryParseReference,
  type WithId,
} from "@medplum/core";
import type {
  Address,
  Appointment,
  AppointmentParticipant,
  Location,
  Practitioner,
  Resource,
} from "@medplum/fhirtypes";

import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import type { AppointmentPage, RecordSourceNames } from "../../types";
import {
  findContainedResource,
  formatRecordDateTime,
  nameCodeableConcept,
} from "../../utilities";

export interface AppointmentSummary {
  address: string;
  clinic: string;
  clinician: string;
  identifier: string;
  preparation: string;
  status: string;
  title: string;
  when: string;
}

interface ParticipantActor {
  contained: Resource | undefined;
  display: string | undefined;
  identifier: string | undefined;
  isDeclined: boolean;
  type: string | undefined;
}

const NAME_SEPARATOR = ", ";

const APPOINTMENT_STATUS_WORDS = {
  [APPOINTMENT_STATUS.ARRIVED]: "Arrived",
  [APPOINTMENT_STATUS.BOOKED]: "Scheduled",
  [APPOINTMENT_STATUS.CANCELLED]: "Canceled",
  [APPOINTMENT_STATUS.CHECKED_IN]: "Checked in",
  [APPOINTMENT_STATUS.ENTERED_IN_ERROR]: "Entered in error",
  [APPOINTMENT_STATUS.FULFILLED]: "Completed",
  [APPOINTMENT_STATUS.NO_SHOW]: "Missed",
  [APPOINTMENT_STATUS.PENDING]: "Awaiting confirmation",
  [APPOINTMENT_STATUS.PROPOSED]: "Proposed",
  [APPOINTMENT_STATUS.WAITLIST]: "On the waitlist",
} satisfies Record<Appointment["status"], string>;

const CLINICIAN_RESOURCE_TYPES: string[] = [
  RESOURCE_TYPE.PRACTITIONER,
  RESOURCE_TYPE.PRACTITIONER_ROLE,
];

const readActor = (
  appointment: Appointment,
  participant: AppointmentParticipant,
): ParticipantActor => {
  const contained = findContainedResource(appointment, participant.actor);
  const [referenceType, identifier] =
    tryParseReference(participant.actor) ?? [];
  return {
    contained,
    display: participant.actor?.display,
    identifier,
    isDeclined: participant.status === APPOINTMENT_PARTICIPANT_STATUS.DECLINED,
    type: contained?.resourceType ?? referenceType ?? participant.actor?.type,
  };
};

const listNames = (names: (string | undefined)[]): string =>
  [...new Set(names.filter(Boolean))].join(NAME_SEPARATOR);

const nameContainedClinician = (contained: Resource | undefined): string => {
  const name =
    isResource<Practitioner>(contained, RESOURCE_TYPE.PRACTITIONER) &&
    contained.name?.[0];
  return name ? formatHumanName(name) : "";
};

const nameClinicians = (actors: ParticipantActor[]): string =>
  listNames(
    actors
      .filter(
        ({ isDeclined, type }) =>
          CLINICIAN_RESOURCE_TYPES.includes(type ?? "") && !isDeclined,
      )
      .map(
        ({ contained, display }) =>
          display || nameContainedClinician(contained),
      ),
  );

const describeAddress = (address: Address | undefined): string =>
  (address && formatAddress(address)) || address?.text || "";

const findLocation = (
  { contained, identifier }: ParticipantActor,
  { locations }: AppointmentPage,
): Location | undefined =>
  isResource<Location>(contained, RESOURCE_TYPE.LOCATION)
    ? contained
    : locations.get(identifier ?? "");

const listLocationActors = (actors: ParticipantActor[]) =>
  actors.filter(({ type }) => type === RESOURCE_TYPE.LOCATION);

const describeLocations = (
  actors: ParticipantActor[],
  page: AppointmentPage,
): string =>
  listNames(
    listLocationActors(actors).map((actor) => {
      const location = findLocation(actor, page);
      return (
        describeAddress(location?.address) || location?.name || actor.display
      );
    }),
  );

const nameLocations = (
  actors: ParticipantActor[],
  page: AppointmentPage,
): string =>
  listNames(
    listLocationActors(actors).map(
      (actor) => findLocation(actor, page)?.name || actor.display,
    ),
  );

const nameVisit = ({
  appointmentType,
  description,
  serviceType,
}: Appointment): string =>
  description ||
  serviceType?.map(nameCodeableConcept).find(Boolean) ||
  nameCodeableConcept(appointmentType) ||
  "Visit";

export const summarizeAppointment = (
  appointment: WithId<Appointment>,
  page: AppointmentPage,
  recordSourceNames: RecordSourceNames,
): AppointmentSummary => {
  const actors = appointment.participant.map((participant) =>
    readActor(appointment, participant),
  );
  return {
    address: describeLocations(actors, page),
    clinic: appointment.meta?.source
      ? recordSourceNames.findName(appointment.meta.source)
      : nameLocations(actors, page),
    clinician: nameClinicians(actors),
    identifier: appointment.id,
    preparation: appointment.patientInstruction ?? "",
    status: APPOINTMENT_STATUS_WORDS[appointment.status],
    title: nameVisit(appointment),
    when: formatRecordDateTime(appointment.start),
  };
};
