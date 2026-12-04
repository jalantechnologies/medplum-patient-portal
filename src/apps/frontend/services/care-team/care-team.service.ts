import { Operator, type Filter } from "@medplum/core";

import {
  CARE_TEAM_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import type {
  CareTeamPage,
  ListCareTeamsParameters,
  ServiceResponse,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const ENDED_OR_UNSTARTED_STATUSES = [
  CARE_TEAM_STATUS.PROPOSED,
  CARE_TEAM_STATUS.INACTIVE,
  CARE_TEAM_STATUS.ENTERED_IN_ERROR,
];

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
      ...ENDED_OR_UNSTARTED_STATUSES.map((status) => ({
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: status,
      })),
      ...MedplumService.toSourceFilters(recordFilter),
    ];
  }
}
