import type { WithId } from "@medplum/core";
import type { CarePlan } from "@medplum/fhirtypes";

import type { HealthRecordNote } from "./health-record-note";
import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export interface ListCarePlanPreviewParameters {
  patientReference: string;
}

export type CarePlanPage = SearchPage<WithId<CarePlan>>;

export type CarePlanSearch = RecordSearch<WithId<CarePlan>, CarePlanPage>;

export type ListCarePlansParameters = ListRecordsParameters<CarePlanPage>;

export interface CarePlanSummary {
  author: string;
  date: string;
  description: string;
  hasLinkedSteps: boolean;
  identifier: string;
  isCurrent: boolean;
  nextSteps: string[];
  notes: HealthRecordNote[];
  period: string;
  received: string;
  recorded: string;
  source: string;
  status: string;
  title: string;
}
