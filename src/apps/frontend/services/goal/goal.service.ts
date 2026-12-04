import { Operator, type Filter } from "@medplum/core";

import {
  GOAL_LIFECYCLE_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import type {
  GoalPage,
  ListGoalsParameters,
  ServiceResponse,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

export default class GoalService extends MedplumService {
  listGoals = (
    parameters: ListGoalsParameters,
  ): Promise<ServiceResponse<GoalPage>> =>
    this.searchPage(
      RESOURCE_TYPE.GOAL,
      {
        dateParameter: SEARCH_PARAMETER.START_DATE,
        filters: GoalService.toFilters(parameters),
      },
      parameters.previousPage,
    );

  private static toFilters({
    patientReference,
    recordFilter,
  }: ListGoalsParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.LIFECYCLE_STATUS,
        operator: Operator.NOT,
        value: GOAL_LIFECYCLE_STATUS.ENTERED_IN_ERROR,
      },
      ...MedplumService.toRecordFilters(recordFilter),
    ];
  }
}
