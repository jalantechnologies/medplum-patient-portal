import { formatAddress, tryParseReference, type WithId } from "@medplum/core";
import type {
  Address,
  Appointment,
  AppointmentParticipant,
} from "@medplum/fhirtypes";

import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import type { AppointmentPage, RecordSourceNames } from "../../types";
import { formatRecordDateTime, nameCodeableConcept } from "../../utilities";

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

const readActorType = ({ actor }: AppointmentParticipant): string | undefined =>
  tryParseReference(actor)?.[0];

const listNames = (names: (string | undefined)[]): string =>
  [...new Set(names.filter(Boolean))].join(NAME_SEPARATOR);

const nameClinicians = (participants: AppointmentParticipant[]): string =>
  listNames(
    participants
      .filter(
        (participant) =>
          CLINICIAN_RESOURCE_TYPES.includes(readActorType(participant) ?? "") &&
          participant.status !== APPOINTMENT_PARTICIPANT_STATUS.DECLINED,
      )
      .map(({ actor }) => actor?.display),
  );

const describeAddress = (address: Address | undefined): string =>
  (address && formatAddress(address)) || address?.text || "";

const describeLocations = (
  participants: AppointmentParticipant[],
  { locations }: AppointmentPage,
): string =>
  listNames(
    participants
      .filter(
        (participant) => readActorType(participant) === RESOURCE_TYPE.LOCATION,
      )
      .map(({ actor }) => {
        const location = locations.get(actor?.reference ?? "");
        return (
          describeAddress(location?.address) || location?.name || actor?.display
        );
      }),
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
): AppointmentSummary => ({
  address: describeLocations(appointment.participant, page),
  clinic: recordSourceNames.findName(appointment.meta?.source),
  clinician: nameClinicians(appointment.participant),
  identifier: appointment.id,
  preparation: appointment.patientInstruction ?? "",
  status: APPOINTMENT_STATUS_WORDS[appointment.status],
  title: nameVisit(appointment),
  when: formatRecordDateTime(appointment.start),
});
