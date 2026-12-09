import type { WithId } from "@medplum/core";
import type { MedicationRequest } from "@medplum/fhirtypes";
import { useState, type Key } from "react";

import { MEDICATIONS_TAB } from "../../constants/routes";
import {
  useMedicationRequestContext,
  useRecordSourceContext,
} from "../../contexts";
import {
  useRecordFilter,
  useRecordListTab,
  useRecordOwner,
  useRecordSourceNames,
} from "../../hooks";
import type { MedicationRequestPage } from "../../types";
import { summarizeMedicationRequest } from "./medication-summary";

const MEDICATION_TAB_TEXT = {
  ALL: {
    ...MEDICATIONS_TAB.ALL,
    emptyTitle: "No medication records available",
  },
  PAST: {
    ...MEDICATIONS_TAB.PAST,
    emptyTitle: "No past medicines available",
  },
} as const;

const useMedications = () => {
  const { patientReference, subjectPronoun } = useRecordOwner();
  const emptyDescription = `A missing medicine record does not confirm that ${subjectPronoun} take no medicines.`;
  const { allMedicationRequests, pastMedicationRequests } =
    useMedicationRequestContext();
  const [activeTabKey, setActiveTabKey] = useState<Key>(
    MEDICATION_TAB_TEXT.ALL.key,
  );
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
  const summarize = (
    medicationRequest: WithId<MedicationRequest>,
    page: MedicationRequestPage,
  ) => summarizeMedicationRequest(medicationRequest, page, recordSourceNames);
  const tabs = [
    useRecordListTab({
      ...allMedicationRequests,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize,
      text: { ...MEDICATION_TAB_TEXT.ALL, emptyDescription },
    }),
    useRecordListTab({
      ...pastMedicationRequests,
      ...recordListFilter,
      activeTabKey,
      patientReference,
      summarize,
      text: { ...MEDICATION_TAB_TEXT.PAST, emptyDescription },
    }),
  ];

  return {
    activeTabKey,
    openTab: setActiveTabKey,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  };
};

export default useMedications;
