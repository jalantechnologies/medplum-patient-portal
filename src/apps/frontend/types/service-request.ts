import type { WithId } from "@medplum/core";
import type { ServiceRequest } from "@medplum/fhirtypes";

import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export type ServiceRequestPage = SearchPage<WithId<ServiceRequest>>;

export type ServiceRequestSearch = RecordSearch<
  WithId<ServiceRequest>,
  ServiceRequestPage
>;

export type ListServiceRequestsParameters =
  ListRecordsParameters<ServiceRequestPage>;
