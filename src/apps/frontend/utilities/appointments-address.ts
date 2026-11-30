import routes, {
  APPOINTMENTS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../constants/routes";

export const buildUpcomingVisitPath = (identifier: string): string => {
  const search = new URLSearchParams();
  search.set(ROUTE_SEARCH_PARAMETER.TAB, APPOINTMENTS_TAB.UPCOMING.key);
  search.set(ROUTE_SEARCH_PARAMETER.VISIT, identifier);
  return `${routes.APPOINTMENTS}?${search}`;
};
