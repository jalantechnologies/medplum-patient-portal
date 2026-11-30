import routes, {
  APPOINTMENTS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../constants/routes";

type AppointmentsTabKey =
  (typeof APPOINTMENTS_TAB)[keyof typeof APPOINTMENTS_TAB]["key"];

const appointmentsTabKeys: AppointmentsTabKey[] = Object.values(
  APPOINTMENTS_TAB,
).map(({ key }) => key);

export const buildUpcomingVisitPath = (identifier: string): string => {
  const search = new URLSearchParams();
  search.set(ROUTE_SEARCH_PARAMETER.TAB, APPOINTMENTS_TAB.UPCOMING.key);
  search.set(ROUTE_SEARCH_PARAMETER.VISIT, identifier);
  return `${routes.APPOINTMENTS}?${search}`;
};

export const readAppointmentsTabKey = (
  search: URLSearchParams,
): AppointmentsTabKey => {
  const requestedTabKey = search.get(ROUTE_SEARCH_PARAMETER.TAB);
  return (
    appointmentsTabKeys.find((tabKey) => tabKey === requestedTabKey) ??
    APPOINTMENTS_TAB.UPCOMING.key
  );
};
