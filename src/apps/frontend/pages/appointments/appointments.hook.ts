import { getReferenceString, type WithId } from "@medplum/core";
import type { Appointment } from "@medplum/fhirtypes";
import { useMedplumProfile } from "@medplum/react-hooks";
import type { Key } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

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
  useRecordListTab,
  useRecordSourceNames,
} from "../../hooks";
import type {
  AppointmentPage,
  Nullable,
  RecordListFilter,
  RecordListTab,
  RecordSourceNames,
} from "../../types";
import {
  summarizeAppointment,
  type AppointmentSummary,
} from "./appointment-summary";

type AppointmentsTabKey =
  (typeof APPOINTMENTS_TAB)[keyof typeof APPOINTMENTS_TAB]["key"];

const appointmentsTabKeys: AppointmentsTabKey[] = Object.values(
  APPOINTMENTS_TAB,
).map(({ key }) => key);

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

const readAppointmentsTabKey = (
  search: URLSearchParams,
): AppointmentsTabKey => {
  const requestedTabKey = search.get(ROUTE_SEARCH_PARAMETER.TAB);
  return (
    appointmentsTabKeys.find((tabKey) => tabKey === requestedTabKey) ??
    APPOINTMENTS_TAB.UPCOMING.key
  );
};

const useAppointmentsAddress = () => {
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const [searchParameters] = useSearchParams();

  const changeAddress = (change: Record<string, Nullable<string>>) => {
    const search = new URLSearchParams(searchParameters);
    for (const [name, value] of Object.entries(change)) {
      if (value === null) {
        search.delete(name);
      } else {
        search.set(name, value);
      }
    }
    void navigate(
      { hash, search: search.toString() },
      { replace: true, state },
    );
  };

  return {
    activeTabKey: readAppointmentsTabKey(searchParameters),
    changeAddress,
    openedVisitIdentifier: searchParameters.get(ROUTE_SEARCH_PARAMETER.VISIT),
  };
};

const findOpenedVisit = (
  tabs: RecordListTab<AppointmentSummary>[],
  activeTabKey: Key,
  openedVisitIdentifier: Nullable<string>,
): Nullable<AppointmentSummary> =>
  tabs
    .find(({ key }) => key === activeTabKey)
    ?.records.find(({ identifier }) => identifier === openedVisitIdentifier) ??
  null;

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
  const { activeTabKey, changeAddress, openedVisitIdentifier } =
    useAppointmentsAddress();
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
    closeVisit: () => changeAddress({ [ROUTE_SEARCH_PARAMETER.VISIT]: null }),
    openTab: (tabKey: Key) =>
      changeAddress({
        [ROUTE_SEARCH_PARAMETER.TAB]: String(tabKey),
        [ROUTE_SEARCH_PARAMETER.VISIT]: null,
      }),
    openVisit: (identifier: string) =>
      changeAddress({ [ROUTE_SEARCH_PARAMETER.VISIT]: identifier }),
    openedVisit: findOpenedVisit(tabs, activeTabKey, openedVisitIdentifier),
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  };
};

export default useAppointments;
