import { getReferenceString, type WithId } from "@medplum/core";
import type {
  AllergyIntolerance,
  Condition,
  Immunization,
  Observation,
  Procedure,
} from "@medplum/fhirtypes";
import { useMedplumProfile } from "@medplum/react-hooks";
import type { Key } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import {
  ALL_HEALTH_RECORDS_TAB,
  HEALTH_RECORDS_TAB,
} from "../../constants/routes";
import {
  useAllergyIntoleranceContext,
  useConditionContext,
  useImmunizationContext,
  useObservationContext,
  useProcedureContext,
  useRecordSourceContext,
} from "../../contexts";
import {
  useRecordFilter,
  useRecordListTab,
  useRecordSourceNames,
} from "../../hooks";
import type {
  Nullable,
  RecordListFilter,
  RecordListTabText,
  RecordSourceNames,
} from "../../types";
import {
  buildHealthRecordsTabSearch,
  readHealthRecordsTabKey,
} from "../../utilities";
import buildAllRecordsTab, { type RecordPlace } from "./all-records";
import useFailedKindKeys from "./failed-kind-keys.hook";
import {
  summarizeAllergyIntolerance,
  summarizeCondition,
  summarizeImmunization,
  summarizeProcedure,
  summarizeVitalSign,
} from "./health-record-summary";
import useSearchMemory from "./search-memory.hook";

const HEALTH_RECORD_TAB_TEXT = {
  ALL_RECORDS: {
    ...ALL_HEALTH_RECORDS_TAB,
    emptyDescription: "No health record information has been shared.",
    emptyTitle: "No records available",
  },
  CONDITIONS: {
    ...HEALTH_RECORDS_TAB.CONDITIONS,
    emptyDescription: "No condition information has been shared.",
    emptyTitle: "No conditions available",
  },
  ALLERGIES: {
    ...HEALTH_RECORDS_TAB.ALLERGIES,
    emptyDescription: "No allergy information has been shared.",
    emptyTitle: "No allergies available",
  },
  PROCEDURES: {
    ...HEALTH_RECORDS_TAB.PROCEDURES,
    emptyDescription: "No procedure information has been shared.",
    emptyTitle: "No procedures available",
  },
  IMMUNIZATIONS: {
    ...HEALTH_RECORDS_TAB.IMMUNIZATIONS,
    emptyDescription: "No immunization information has been shared.",
    emptyTitle: "No immunizations available",
  },
  MEASUREMENTS: {
    ...HEALTH_RECORDS_TAB.MEASUREMENTS,
    emptyDescription: "No measurement information has been shared.",
    emptyTitle: "No measurements available",
  },
} as const;

const readKindActiveTabKey = (
  activeTabKey: Key,
  { key }: RecordListTabText,
): Key => (activeTabKey === ALL_HEALTH_RECORDS_TAB.key ? key : activeTabKey);

interface HealthRecordTabSource {
  activeTabKey: Key;
  patientReference: string | undefined;
  recordListFilter: RecordListFilter;
  recordSourceNames: RecordSourceNames;
}

const useConditionTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: HealthRecordTabSource) =>
  useRecordListTab({
    ...useConditionContext().conditions,
    ...recordListFilter,
    activeTabKey: readKindActiveTabKey(
      activeTabKey,
      HEALTH_RECORD_TAB_TEXT.CONDITIONS,
    ),
    patientReference,
    summarize: (condition: WithId<Condition>) =>
      summarizeCondition(condition, recordSourceNames),
    text: HEALTH_RECORD_TAB_TEXT.CONDITIONS,
  });

const useAllergyIntoleranceTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: HealthRecordTabSource) =>
  useRecordListTab({
    ...useAllergyIntoleranceContext().allergyIntolerances,
    ...recordListFilter,
    activeTabKey: readKindActiveTabKey(
      activeTabKey,
      HEALTH_RECORD_TAB_TEXT.ALLERGIES,
    ),
    patientReference,
    summarize: (allergyIntolerance: WithId<AllergyIntolerance>) =>
      summarizeAllergyIntolerance(allergyIntolerance, recordSourceNames),
    text: HEALTH_RECORD_TAB_TEXT.ALLERGIES,
  });

const useProcedureTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: HealthRecordTabSource) =>
  useRecordListTab({
    ...useProcedureContext().procedures,
    ...recordListFilter,
    activeTabKey: readKindActiveTabKey(
      activeTabKey,
      HEALTH_RECORD_TAB_TEXT.PROCEDURES,
    ),
    patientReference,
    summarize: (procedure: WithId<Procedure>) =>
      summarizeProcedure(procedure, recordSourceNames),
    text: HEALTH_RECORD_TAB_TEXT.PROCEDURES,
  });

const useImmunizationTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: HealthRecordTabSource) =>
  useRecordListTab({
    ...useImmunizationContext().immunizations,
    ...recordListFilter,
    activeTabKey: readKindActiveTabKey(
      activeTabKey,
      HEALTH_RECORD_TAB_TEXT.IMMUNIZATIONS,
    ),
    patientReference,
    summarize: (immunization: WithId<Immunization>) =>
      summarizeImmunization(immunization, recordSourceNames),
    text: HEALTH_RECORD_TAB_TEXT.IMMUNIZATIONS,
  });

const useVitalSignTab = ({
  activeTabKey,
  patientReference,
  recordListFilter,
  recordSourceNames,
}: HealthRecordTabSource) =>
  useRecordListTab({
    ...useObservationContext().vitalSigns,
    ...recordListFilter,
    activeTabKey: readKindActiveTabKey(
      activeTabKey,
      HEALTH_RECORD_TAB_TEXT.MEASUREMENTS,
    ),
    patientReference,
    summarize: (vitalSign: WithId<Observation>) =>
      summarizeVitalSign(vitalSign, recordSourceNames),
    text: HEALTH_RECORD_TAB_TEXT.MEASUREMENTS,
  });

const useHealthRecordKindTabs = (tabSource: HealthRecordTabSource) => [
  useConditionTab(tabSource),
  useAllergyIntoleranceTab(tabSource),
  useProcedureTab(tabSource),
  useImmunizationTab(tabSource),
  useVitalSignTab(tabSource),
];

const useHealthRecordTabs = (tabSource: HealthRecordTabSource) => {
  const { activeTabKey, recordListFilter } = tabSource;
  const kindTabs = useHealthRecordKindTabs(tabSource);
  const failedKindKeys = useFailedKindKeys(
    kindTabs,
    recordListFilter.recordFilter,
  );
  const [rememberedPlace, rememberPlace] = useSearchMemory<
    Nullable<RecordPlace>
  >(recordListFilter.recordFilter, null);
  const { oldestListedPlace, tab, unreadKindTitles } = buildAllRecordsTab({
    failedKindKeys,
    kindTabs,
    oldestListedPlace: rememberedPlace,
    recordListFilter,
    text: HEALTH_RECORD_TAB_TEXT.ALL_RECORDS,
  });
  if (
    activeTabKey === ALL_HEALTH_RECORDS_TAB.key &&
    oldestListedPlace !== rememberedPlace
  ) {
    rememberPlace(oldestListedPlace);
  }
  return { tabs: [tab, ...kindTabs], unreadKindTitles };
};

const useHealthRecords = () => {
  const profile = useMedplumProfile();
  const patientReference = profile && getReferenceString(profile);
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const [searchParameters] = useSearchParams();
  const activeTabKey = readHealthRecordsTabKey(searchParameters);
  const { recordSourceNames, recordSourceRequest, recordSources } =
    useRecordSourceNames({
      ...useRecordSourceContext(),
      patientReference,
    });
  const { recordFilterChoices, recordListFilter } = useRecordFilter({
    hasRecordSourcesFailed: recordSourceRequest.error !== null,
    isSearchable: true,
    recordSources,
  });
  const { tabs, unreadKindTitles } = useHealthRecordTabs({
    activeTabKey,
    patientReference,
    recordListFilter,
    recordSourceNames,
  });

  const openTab = (tabKey: Key) =>
    navigate(
      {
        hash,
        search: buildHealthRecordsTabSearch(
          tabKey,
          searchParameters,
        ).toString(),
      },
      { replace: true, state },
    );

  return {
    activeTabKey,
    openTab,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
    unreadKindTitles,
  };
};

export default useHealthRecords;
