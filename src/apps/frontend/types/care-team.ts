import type { WithId } from "@medplum/core";
import type { CareTeam } from "@medplum/fhirtypes";

import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export type CareTeamPage = SearchPage<WithId<CareTeam>>;

export type CareTeamSearch = RecordSearch<WithId<CareTeam>, CareTeamPage>;

export type ListCareTeamsParameters = ListRecordsParameters<CareTeamPage>;
