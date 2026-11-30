import {
  formatSearchQuery,
  getReferenceString,
  Operator,
  type Filter,
  type IncludeTarget,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type { Appointment, Location, Resource } from "@medplum/fhirtypes";

import {
  APPOINTMENT_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import {
  ServiceResponse,
  type AppointmentPage,
  type ListAppointmentsParameters,
  type LocationsByReference,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

export default class AppointmentService extends MedplumService {
  private static readonly visitLocation: IncludeTarget = {
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    searchParam: SEARCH_PARAMETER.LOCATION,
  };

  getNextAppointment = async (
    patientReference: string,
  ): Promise<ServiceResponse<Appointment>> => {
    const searchRequest: SearchRequest<Appointment> = {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      filters: [
        {
          code: SEARCH_PARAMETER.PATIENT,
          operator: Operator.EQUALS,
          value: patientReference,
        },
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.EQUALS,
          value: APPOINTMENT_STATUS.BOOKED,
        },
        {
          code: SEARCH_PARAMETER.DATE,
          operator: Operator.GREATER_THAN_OR_EQUALS,
          value: new Date().toISOString(),
        },
      ],
      sortRules: [{ code: SEARCH_PARAMETER.DATE }],
    };
    const appointment = await this.medplumClient.searchOne(
      searchRequest.resourceType,
      formatSearchQuery(searchRequest),
      MedplumService.freshRequestOptions,
    );
    return new ServiceResponse(appointment);
  };

  listUpcomingAppointments = async (
    parameters: ListAppointmentsParameters,
  ): Promise<ServiceResponse<AppointmentPage>> => {
    const { includedResources, page } = await this.readAllPages(
      RESOURCE_TYPE.APPOINTMENT,
      AppointmentService.toVisitSearch(
        parameters,
        Operator.GREATER_THAN_OR_EQUALS,
      ),
    );
    return new ServiceResponse({
      ...page,
      locations: AppointmentService.mapLocations(includedResources),
      resources: [...page.resources].reverse(),
    });
  };

  listPastAppointments = async (
    parameters: ListAppointmentsParameters,
  ): Promise<ServiceResponse<AppointmentPage>> => {
    const { includedResources, page } = await this.readNextPage(
      RESOURCE_TYPE.APPOINTMENT,
      AppointmentService.toVisitSearch(parameters, Operator.LESS_THAN),
      parameters.previousPage,
    );
    return new ServiceResponse({
      ...page,
      locations: new Map([
        ...(parameters.previousPage?.locations ?? []),
        ...AppointmentService.mapLocations(includedResources),
      ]),
    });
  };

  private static toVisitSearch(
    { patientReference, recordFilter }: ListAppointmentsParameters,
    startOperator: Operator,
  ) {
    return {
      dateParameter: SEARCH_PARAMETER.DATE,
      filters: [
        ...AppointmentService.toVisitFilters(patientReference, startOperator),
        ...MedplumService.toRecordFilters(recordFilter),
      ],
      include: [AppointmentService.visitLocation],
    };
  }

  private static toVisitFilters(
    patientReference: string,
    startOperator: Operator,
  ): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: APPOINTMENT_STATUS.ENTERED_IN_ERROR,
      },
      {
        code: SEARCH_PARAMETER.DATE,
        operator: startOperator,
        value: new Date().toISOString(),
      },
    ];
  }

  private static mapLocations(
    includedResources: WithId<Resource>[],
  ): LocationsByReference {
    return new Map(
      includedResources
        .filter((resource): resource is WithId<Location> =>
          MedplumService.isOfType(resource, RESOURCE_TYPE.LOCATION),
        )
        .map((location) => [getReferenceString(location), location]),
    );
  }
}
