import { getReferenceString, type WithId } from "@medplum/core";
import type { CarePlan } from "@medplum/fhirtypes";
import { useMedplumProfile } from "@medplum/react-hooks";
import type { Key } from "react";

import { CARE_PLANS_TAB, ROUTE_SEARCH_PARAMETER } from "../../constants/routes";
import { useCarePlanListContext, useRecordSourceContext } from "../../contexts";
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
  const tabs = useCarePlanTabs({
    activeTabKey,
    patientReference,
    recordListFilter,
    recordSourceNames,
  });

  return {
    activeTabKey,
    closePlan: closeRecord,
    openPlan: openRecord,
    openTab,
    openedPlan: findOpenedRecord(tabs),
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  };
};

export default useCarePlans;
