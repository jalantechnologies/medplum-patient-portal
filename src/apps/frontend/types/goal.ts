import type { WithId } from "@medplum/core";
import type { Goal } from "@medplum/fhirtypes";

import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export type GoalPage = SearchPage<WithId<Goal>>;

export type GoalSearch = RecordSearch<WithId<Goal>, GoalPage>;

export type ListGoalsParameters = ListRecordsParameters<GoalPage>;
