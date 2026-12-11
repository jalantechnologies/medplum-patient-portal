import {
  createReference,
  formatSearchQuery,
  getReferenceString,
  isResource,
  Operator,
  type Filter,
  type IncludeTarget,
  type WithId,
} from "@medplum/core";
import type {
  Appointment,
  AppointmentParticipant,
  Bundle,
  HealthcareService,
  Organization,
  Parameters,
  Resource,
} from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BOOK_PARAMETER,
  FIND_PARAMETER,
  RESOURCE_TYPE,
  SCHEDULING_OPERATION,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import {
  AsynchronousOperationError,
  ServiceResponse,
  type BookAppointmentParameters,
  type BookingDirectory,
  type FindBookedAppointmentParameters,
  type FindOpenTimesParameters,
  type OpenTimes,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const OPEN_TIME_COUNT = 1000;

const ACTIVE_FILTER: Filter = {
  code: SEARCH_PARAMETER.ACTIVE,
  operator: Operator.EQUALS,
  value: String(true),
};

export default class BookingService extends MedplumService {
  private static readonly serviceOrganization: IncludeTarget = {
    resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
    searchParam: SEARCH_PARAMETER.ORGANIZATION,
    targetType: RESOURCE_TYPE.ORGANIZATION,
  };

  listBookingDirectory = async (): Promise<
    ServiceResponse<BookingDirectory>
  > => {
    const [schedules, serviceResources] = await Promise.all([
      this.searchAllPages(RESOURCE_TYPE.SCHEDULE, [ACTIVE_FILTER]),
      this.listServicesWithOrganizations(),
    ]);
    return new ServiceResponse({
      organizations: serviceResources.filter(
        (resource): resource is WithId<Organization> =>
          isResource<Organization>(resource, RESOURCE_TYPE.ORGANIZATION),
      ),
      schedules,
      services: serviceResources.filter(
        (resource): resource is WithId<HealthcareService> =>
          isResource<HealthcareService>(
            resource,
            RESOURCE_TYPE.HEALTHCARE_SERVICE,
          ),
      ),
    });
  };

  findOpenTimes = async (
    parameters: FindOpenTimesParameters,
  ): Promise<ServiceResponse<OpenTimes>> => {
    const bundle = await this.medplumClient.get<Bundle<Appointment>>(
      BookingService.toFindAddress(
        this.medplumClient.fhirUrl(
          RESOURCE_TYPE.APPOINTMENT,
          SCHEDULING_OPERATION.FIND,
        ),
        parameters,
      ),
      MedplumService.freshRequestOptions,
    );
    return new ServiceResponse({
      appointments: (bundle.entry ?? []).flatMap(({ resource }) =>
        resource ? [resource] : [],
      ),
      scheduleReference: parameters.scheduleReference,
      serviceReference: parameters.serviceReference,
    });
  };

  bookAppointment = async (
    parameters: BookAppointmentParameters,
  ): Promise<ServiceResponse<Appointment>> => {
    const bundle = await this.medplumClient.post<Bundle>(
      this.medplumClient.fhirUrl(
        RESOURCE_TYPE.APPOINTMENT,
        SCHEDULING_OPERATION.BOOK,
      ),
      BookingService.toBookParameters(parameters),
    );
    const appointment = (bundle.entry ?? [])
      .map(({ resource }) => resource)
      .find((resource): resource is Appointment =>
        isResource<Appointment>(resource, RESOURCE_TYPE.APPOINTMENT),
      );
    if (!appointment) {
      throw new AsynchronousOperationError(constant.DEFAULT_ERROR_MESSAGE);
    }
    return new ServiceResponse(appointment);
  };

  findBookedAppointment = async ({
    accountPatient,
    openTime,
  }: FindBookedAppointmentParameters): Promise<
    ServiceResponse<Appointment>
  > => {
    const clinicianReferences = BookingService.listActorReferences(openTime);
    const bookedAppointments = await this.searchAllPages(
      RESOURCE_TYPE.APPOINTMENT,
      BookingService.toBookedAppointmentFilters({ accountPatient, openTime }),
    );
    return new ServiceResponse(
      bookedAppointments.find((appointment) =>
        clinicianReferences.every((reference) =>
          BookingService.listActorReferences(appointment).includes(reference),
        ),
      ),
    );
  };

  private static listActorReferences({ participant }: Appointment): string[] {
    return participant.flatMap(({ actor }) =>
      actor?.reference ? [actor.reference] : [],
    );
  }

  private static toBookedAppointmentFilters({
    accountPatient,
    openTime,
  }: FindBookedAppointmentParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: getReferenceString(accountPatient),
      },
      {
        code: SEARCH_PARAMETER.DATE,
        operator: Operator.EQUALS,
        value: openTime.start ?? "",
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: APPOINTMENT_STATUS.BOOKED,
      },
    ];
  }

  private async listServicesWithOrganizations(): Promise<WithId<Resource>[]> {
    const resourcesByReference = new Map<string, WithId<Resource>>();
    for await (const page of this.medplumClient.searchResourcePages(
      RESOURCE_TYPE.HEALTHCARE_SERVICE,
      formatSearchQuery({
        resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
        filters: [ACTIVE_FILTER],
        include: [BookingService.serviceOrganization],
        sortRules: [{ code: SEARCH_PARAMETER.ID }],
        count: constant.SEARCH_PAGE_SIZE,
      }),
      MedplumService.freshRequestOptions,
    )) {
      for (const resource of page) {
        resourcesByReference.set(
          `${resource.resourceType}/${resource.id}`,
          resource,
        );
      }
    }
    return [...resourcesByReference.values()];
  }

  private static toFindAddress(
    address: URL,
    {
      end,
      scheduleReference,
      serviceReference,
      start,
    }: FindOpenTimesParameters,
  ): URL {
    const findAddress = new URL(address);
    const searchParameters = {
      [FIND_PARAMETER.START]: start.toISOString(),
      [FIND_PARAMETER.END]: end.toISOString(),
      [FIND_PARAMETER.SERVICE_TYPE_REFERENCE]: serviceReference,
      [FIND_PARAMETER.SCHEDULE]: scheduleReference,
      [FIND_PARAMETER.COUNT]: String(OPEN_TIME_COUNT),
    };
    for (const [name, value] of Object.entries(searchParameters)) {
      findAddress.searchParams.set(name, value);
    }
    return findAddress;
  }

  private static toBookParameters({
    accountPatient,
    description,
    openTime,
    service,
  }: BookAppointmentParameters): Parameters {
    const clinicLocations: AppointmentParticipant[] = (
      service.location ?? []
    ).map((location) => ({
      actor: location,
      status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
    }));
    return {
      resourceType: RESOURCE_TYPE.PARAMETERS,
      parameter: [
        {
          name: BOOK_PARAMETER.APPOINTMENT,
          resource: {
            ...openTime,
            description,
            participant: [
              ...openTime.participant,
              {
                actor: createReference(accountPatient),
                status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
              },
              ...clinicLocations,
            ],
          },
        },
      ],
    };
  }
}
