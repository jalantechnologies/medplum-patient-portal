import type { WithId } from "@medplum/core";
import type {
  Appointment,
  HealthcareService,
  Organization,
  Patient,
  Schedule,
} from "@medplum/fhirtypes";

export interface BookingDirectory {
  organizations: WithId<Organization>[];
  schedules: WithId<Schedule>[];
  services: WithId<HealthcareService>[];
}

export interface OpenTimeSearch {
  scheduleReference: string;
  serviceReference: string;
}

export interface FindOpenTimesParameters extends OpenTimeSearch {
  end: Date;
  start: Date;
}

export interface OpenTimes extends OpenTimeSearch {
  appointments: Appointment[];
}

export interface Booking {
  description: string;
  openTime: Appointment;
  service: WithId<HealthcareService>;
}

export interface BookAppointmentParameters extends Booking {
  accountPatient: WithId<Patient>;
}

export type FindBookedAppointmentParameters = Pick<
  BookAppointmentParameters,
  "accountPatient" | "openTime"
>;
