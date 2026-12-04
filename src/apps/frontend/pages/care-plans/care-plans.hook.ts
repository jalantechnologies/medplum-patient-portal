import { getReferenceString, type WithId } from "@medplum/core";
import type {
  CarePlan,
  CareTeam,
  Goal,
  ServiceRequest,
} from "@medplum/fhirtypes";
import { useMedplumProfile } from "@medplum/react-hooks";
import { useEffect, useState, type Key } from "react";

import { CARE_PLANS_TAB, ROUTE_SEARCH_PARAMETER } from "../../constants/routes";
import {
  useCarePlanListContext,
  useCareTeamContext,
  useGoalContext,
  useRecordSourceContext,
  useServiceRequestContext,
} from "../../contexts";
import {
  useRecordFilter,
  useRecordListAddress,
  useRecordListTab,
  useRecordSourceNames,
} from "../../hooks";
import type {
  CarePlanSummary,
  RecordListFilter,
  RecordListTab,
  RecordSourceNames,
} from "../../types";
import { summarizeCarePlan } from "../../utilities";
import {
  listCareTeamMembers,
  summarizeCareTeam,
  type CareTeamMemberSummary,
  type CareTeamSummary,
} from "./care-team-member";
import { summarizeGoal, type GoalSummary } from "./goal-summary";
import {
  summarizeServiceRequest,
  type ServiceRequestSummary,
} from "./service-request-summary";

type CarePlansTabSummary =
  CarePlanSummary | CareTeamMemberSummary | GoalSummary | ServiceRequestSummary;

const CARE_PLANS_TAB_KEYS = Object.values(CARE_PLANS_TAB).map(({ key }) => key);

const CARE_PLAN_TAB_TEXT = {
  CURRENT: {
    ...CARE_PLANS_TAB.CURRENT,
    emptyDescription: "No current care plan has been shared.",
    emptyTitle: "No current plans available",
  },
  PAST: {
    ...CARE_PLANS_TAB.PAST,
    emptyDescription: "No earlier care plan has been shared.",
    emptyTitle: "No past plans available",
  },
  GOALS: {
    ...CARE_PLANS_TAB.GOALS,
    emptyDescription:
      "Goals are clinical targets with an author, status, and target date. They are distinct from appointments and tasks.",
    emptyTitle: "No separately recorded goals available",
  },
  REFERRALS_AND_ORDERS: {
    ...CARE_PLANS_TAB.REFERRALS_AND_ORDERS,
    emptyDescription:
      "Referral requests, authorizations, and appointment bookings are distinct. An order may exist at a source that has not shared it.",
    emptyTitle: "No referrals or orders available",
  },
  CARE_TEAM: {
    ...CARE_PLANS_TAB.CARE_TEAM,
    emptyDescription: "No current care team has been shared.",
    emptyTitle: "No care team members available",
  },
} as const;

interface CarePlanTabsSource {
  activeTabKey: Key;
  patientReference: string | undefined;
  recordListFilter: RecordListFilter;
  recordSourceNames: RecordSourceNames;
}

const useCarePlanTabs = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: CarePlanTabsSource): RecordListTab<CarePlanSummary>[] => {
  const { currentCarePlans, pastCarePlans } = useCarePlanListContext();
  const summarize = (carePlan: WithId<CarePlan>) =>
    summarizeCarePlan(carePlan, recordSourceNames);
  return [
    useRecordListTab({
      ...currentCarePlans,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize,
      text: CARE_PLAN_TAB_TEXT.CURRENT,
    }),
    useRecordListTab({
      ...pastCarePlans,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize,
      text: CARE_PLAN_TAB_TEXT.PAST,
    }),
  ];
};

const useGoalTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: CarePlanTabsSource): RecordListTab<GoalSummary> =>
  useRecordListTab({
    ...useGoalContext().goals,
    ...recordListFilter,
    activeTabKey,
    patientReference,
    summarize: (goal: WithId<Goal>) => summarizeGoal(goal, recordSourceNames),
    text: CARE_PLAN_TAB_TEXT.GOALS,
  });

const useServiceRequestTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: CarePlanTabsSource): RecordListTab<ServiceRequestSummary> =>
  useRecordListTab({
    ...useServiceRequestContext().serviceRequests,
    ...recordListFilter,
    activeTabKey,
    patientReference,
    summarize: (serviceRequest: WithId<ServiceRequest>) =>
      summarizeServiceRequest(serviceRequest, recordSourceNames),
    text: CARE_PLAN_TAB_TEXT.REFERRALS_AND_ORDERS,
  });

const useCareTeamMemberTab = (
  careTeamTab: RecordListTab<CareTeamSummary>,
): RecordListTab<CareTeamMemberSummary> => {
  const members = listCareTeamMembers(careTeamTab.records);
  const isReadingNextPage = members.length === 0 && careTeamTab.hasMoreRecords;
  const canReadNextPage =
    isReadingNextPage &&
    !careTeamTab.isRequesting &&
    careTeamTab.error === null;
  const { listMoreRecords } = careTeamTab;

  useEffect(() => {
    if (canReadNextPage) {
      listMoreRecords();
    }
  }, [canReadNextPage, listMoreRecords]);

  return {
    ...careTeamTab,
    hasFailed:
      careTeamTab.hasFailed ||
      (isReadingNextPage && careTeamTab.error !== null),
    isLoading:
      careTeamTab.isLoading ||
      (isReadingNextPage && careTeamTab.error === null),
    records: members,
  };
};

const useCareTeamTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: CarePlanTabsSource): RecordListTab<CareTeamMemberSummary> => {
  const [now] = useState(() => new Date());
  return useCareTeamMemberTab(
    useRecordListTab({
      ...useCareTeamContext().careTeams,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize: (careTeam: WithId<CareTeam>) =>
        summarizeCareTeam(careTeam, { now, recordSourceNames }),
      text: CARE_PLAN_TAB_TEXT.CARE_TEAM,
    }),
  );
};

const useCarePlansPageTabs = (tabsSource: CarePlanTabsSource) => {
  const carePlanTabs = useCarePlanTabs(tabsSource);
  const goalTab = useGoalTab(tabsSource);
  const serviceRequestTab = useServiceRequestTab(tabsSource);
  const careTeamTab = useCareTeamTab(tabsSource);
  const tabs: RecordListTab<CarePlansTabSummary>[] = [
    ...carePlanTabs,
    goalTab,
    serviceRequestTab,
    careTeamTab,
  ];
  return { carePlanTabs, careTeamTab, goalTab, serviceRequestTab, tabs };
};

const useCarePlans = () => {
  const profile = useMedplumProfile();
  const patientReference = profile && getReferenceString(profile);
  const { activeTabKey, closeRecord, findOpenedRecord, openRecord, openTab } =
    useRecordListAddress({
      defaultTabKey: CARE_PLANS_TAB.CURRENT.key,
      recordParameter: ROUTE_SEARCH_PARAMETER.PLAN,
      tabKeys: CARE_PLANS_TAB_KEYS,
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
  const pageTabs = useCarePlansPageTabs({
    activeTabKey,
    patientReference,
    recordListFilter,
    recordSourceNames,
  });

  return {
    ...pageTabs,
    activeTabKey,
    closePlan: closeRecord,
    openPlan: openRecord,
    openTab,
    openedPlan: findOpenedRecord(pageTabs.carePlanTabs),
    recordFilterChoices,
    recordSourceRequest,
  };
};

export default useCarePlans;
