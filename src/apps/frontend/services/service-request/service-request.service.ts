import { Operator, type Filter } from "@medplum/core";

import {
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
  SERVICE_REQUEST_INTENT,
  SERVICE_REQUEST_STATUS,
} from "../../constants/fhir";
import type {
  ListServiceRequestsParameters,
  ServiceRequestPage,
  ServiceResponse,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const UNLISTED_STATUSES = [
  SERVICE_REQUEST_STATUS.DRAFT,
  SERVICE_REQUEST_STATUS.ENTERED_IN_ERROR,
];

const SUGGESTED_INTENTS = [
  SERVICE_REQUEST_INTENT.OPTION,
  SERVICE_REQUEST_INTENT.PROPOSAL,
];

export default class ServiceRequestService extends MedplumService {
  listServiceRequests = (
    parameters: ListServiceRequestsParameters,
  ): Promise<ServiceResponse<ServiceRequestPage>> =>
    this.searchPage(
      RESOURCE_TYPE.SERVICE_REQUEST,
      {
        dateParameter: SEARCH_PARAMETER.AUTHORED,
        filters: ServiceRequestService.toFilters(parameters),
      },
      parameters.previousPage,
    );

  private static toFilters({
    patientReference,
    recordFilter,
  }: ListServiceRequestsParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: UNLISTED_STATUSES.join(SEARCH_VALUE_SEPARATOR),
      },
      {
        code: SEARCH_PARAMETER.INTENT,
        operator: Operator.NOT,
        value: SUGGESTED_INTENTS.join(SEARCH_VALUE_SEPARATOR),
      },
      ...MedplumService.toRecordFilters(recordFilter),
    ];
  }
}
