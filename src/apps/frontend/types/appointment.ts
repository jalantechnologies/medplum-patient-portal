import type { WithId } from "@medplum/core";
import type { Appointment, Location } from "@medplum/fhirtypes";

import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export type LocationsByIdentifier = ReadonlyMap<string, Location>;

export interface AppointmentPage extends SearchPage<WithId<Appointment>> {
  locations: LocationsByIdentifier;
}

export type AppointmentSearch = RecordSearch<
  WithId<Appointment>,
  AppointmentPage
>;

export type ListAppointmentsParameters = ListRecordsParameters<AppointmentPage>;
