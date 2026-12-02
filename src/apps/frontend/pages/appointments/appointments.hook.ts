import { getReferenceString, type WithId } from "@medplum/core";
import type { Appointment } from "@medplum/fhirtypes";
import { useMedplumProfile } from "@medplum/react-hooks";
import type { Key } from "react";

import {
  APPOINTMENTS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../../constants/routes";
import {
  useAppointmentListContext,
  useRecordSourceContext,
} from "../../contexts";
import {
  useRecordFilter,
  useRecordListAddress,
  useRecordListTab,
  useRecordSourceNames,
} from "../../hooks";
import type {
  AppointmentPage,
  RecordListFilter,
  RecordListTab,
  RecordSourceNames,
} from "../../types";
import {
  summarizeAppointment,
  type AppointmentSummary,
} from "./appointment-summary";

const APPOINTMENTS_TAB_KEYS = Object.values(APPOINTMENTS_TAB).map(
  ({ key }) => key,
);

const APPOINTMENT_TAB_TEXT = {
  UPCOMING: {
    ...APPOINTMENTS_TAB.UPCOMING,
    emptyDescription: "No upcoming visit has been shared.",
    emptyTitle: "No upcoming visits",
  },
  PAST: {
    ...APPOINTMENTS_TAB.PAST,
    emptyDescription: "No earlier visit has been shared.",
    emptyTitle: "No past visits",
  },
} as const;

interface AppointmentTabsSource {
  activeTabKey: Key;
  patientReference: string | undefined;
  recordListFilter: RecordListFilter;
  recordSourceNames: RecordSourceNames;
}

const useAppointmentTabs = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: AppointmentTabsSource): RecordListTab<AppointmentSummary>[] => {
  const { pastAppointments, upcomingAppointments } =
    useAppointmentListContext();
  const summarize = (appointment: WithId<Appointment>, page: AppointmentPage) =>
    summarizeAppointment(appointment, page, recordSourceNames);
  return [
    useRecordListTab({
      ...upcomingAppointments,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize,
      text: APPOINTMENT_TAB_TEXT.UPCOMING,
    }),
    useRecordListTab({
      ...pastAppointments,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize,
      text: APPOINTMENT_TAB_TEXT.PAST,
    }),
  ];
};

const useAppointments = () => {
  const profile = useMedplumProfile();
  const patientReference = profile && getReferenceString(profile);
  const { activeTabKey, closeRecord, findOpenedRecord, openRecord, openTab } =
    useRecordListAddress({
      defaultTabKey: APPOINTMENTS_TAB.UPCOMING.key,
      recordParameter: ROUTE_SEARCH_PARAMETER.VISIT,
      tabKeys: APPOINTMENTS_TAB_KEYS,
    });
  const { recordSourceNames, recordSourceRequest, recordSources } =
    useRecordSourceNames({
      ...useRecordSourceContext(),
      patientReference,
    });
  const { recordFilterChoices, recordListFilter } = useRecordFilter({
    hasRecordSourcesFailed: recordSourceRequest.error !== null,
    isSearchable: false,
    recordSources,
  });
  const tabs = useAppointmentTabs({
    activeTabKey,
    patientReference,
    recordListFilter,
    recordSourceNames,
  });

  return {
    activeTabKey,
    closeVisit: closeRecord,
    openTab,
    openVisit: openRecord,
    openedVisit: findOpenedRecord(tabs),
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  };
};

export default useAppointments;
