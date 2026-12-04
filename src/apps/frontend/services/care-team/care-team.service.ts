import { Operator, type Filter } from "@medplum/core";

import {
  CARE_TEAM_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
} from "../../constants/fhir";
import type {
  CareTeamPage,
  ListCareTeamsParameters,
  ServiceResponse,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const CURRENT_STATUSES = [CARE_TEAM_STATUS.ACTIVE, CARE_TEAM_STATUS.SUSPENDED];

export default class CareTeamService extends MedplumService {
  listCareTeams = (
    parameters: ListCareTeamsParameters,
  ): Promise<ServiceResponse<CareTeamPage>> =>
    this.searchPage(
      RESOURCE_TYPE.CARE_TEAM,
      {
        dateParameter: SEARCH_PARAMETER.DATE,
        filters: CareTeamService.toFilters(parameters),
      },
      parameters.previousPage,
    );

  private static toFilters({
    patientReference,
    recordFilter,
  }: ListCareTeamsParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: CURRENT_STATUSES.join(SEARCH_VALUE_SEPARATOR),
      },
      ...MedplumService.toRecordFilters(recordFilter),
    ];
  }
}
