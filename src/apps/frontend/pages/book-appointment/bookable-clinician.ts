import {
  ALL_SERVICE_TYPES_CODE,
  extractServiceTypeReferences,
  getReferenceString,
  SCHEDULING_SERVICE_TYPE_SYSTEM,
  type WithId,
} from "@medplum/core";
import type {
  HealthcareService,
  Organization,
  Schedule,
} from "@medplum/fhirtypes";

import type { BookingDirectory } from "../../types";
import { nameCodeableConcept } from "../../utilities";

export interface BookableVisit {
  name: string;
  reference: string;
  service: WithId<HealthcareService>;
}

export interface BookableClinician {
  clinic: string;
  identifier: string;
  name: string;
  scheduleReference: string;
  visits: BookableVisit[];
}

const NAME_SEPARATOR = ", ";

export const UNNAMED_CLINICIAN = "Name not recorded";

const nameVisit = (service: HealthcareService): string =>
  service.name ||
  (service.type ?? []).map(nameCodeableConcept).find(Boolean) ||
  "Visit";

const toVisit = (service: WithId<HealthcareService>): BookableVisit => ({
  name: nameVisit(service),
  reference: getReferenceString(service),
  service,
});

const offersEveryService = ({ serviceType = [] }: Schedule): boolean =>
  serviceType.some(({ coding = [] }) =>
    coding.some(
      ({ code, system }) =>
        system === SCHEDULING_SERVICE_TYPE_SYSTEM &&
        code === ALL_SERVICE_TYPES_CODE,
    ),
  );

const listOfferedServices = (
  schedule: Schedule,
  servicesByReference: ReadonlyMap<string, WithId<HealthcareService>>,
): WithId<HealthcareService>[] => {
  if (offersEveryService(schedule)) {
    return [...servicesByReference.values()];
  }
  const offeredReferences = new Set(
    extractServiceTypeReferences(schedule.serviceType).map(
      ({ reference }) => reference,
    ),
  );
  return [...offeredReferences].flatMap((reference) => {
    const service = servicesByReference.get(reference);
    return service ? [service] : [];
  });
};

const nameClinic = (
  services: HealthcareService[],
  organizationsByReference: ReadonlyMap<string, Organization>,
): string =>
  [
    ...new Set(
      services.map(
        ({ providedBy }) =>
          organizationsByReference.get(providedBy?.reference ?? "")?.name ||
          providedBy?.display,
      ),
    ),
  ]
    .filter(Boolean)
    .join(NAME_SEPARATOR);

const nameScheduleActors = ({ actor }: Schedule): string =>
  [...new Set(actor.map(({ display }) => display).filter(Boolean))].join(
    NAME_SEPARATOR,
  ) || UNNAMED_CLINICIAN;

const compareClinicians = (
  first: BookableClinician,
  second: BookableClinician,
): number =>
  first.name.localeCompare(second.name) ||
  first.identifier.localeCompare(second.identifier);

export const summarizeBookableClinicians = ({
  organizations,
  schedules,
  services,
}: BookingDirectory): BookableClinician[] => {
  const servicesByReference = new Map(
    services.map((service) => [getReferenceString(service), service] as const),
  );
  const organizationsByReference = new Map(
    organizations.map(
      (organization) =>
        [getReferenceString(organization), organization] as const,
    ),
  );
  return schedules
    .map((schedule) => {
      const offeredServices = listOfferedServices(
        schedule,
        servicesByReference,
      );
      return {
        clinic: nameClinic(offeredServices, organizationsByReference),
        identifier: schedule.id,
        name: nameScheduleActors(schedule),
        scheduleReference: getReferenceString(schedule),
        visits: offeredServices.map(toVisit),
      };
    })
    .filter(({ visits }) => visits.length > 0)
    .sort(compareClinicians);
};
