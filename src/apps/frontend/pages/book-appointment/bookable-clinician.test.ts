import {
  ALL_SERVICE_TYPES_CODE,
  getReferenceString,
  SCHEDULING_SERVICE_TYPE_SYSTEM,
  ServiceTypeReferenceURI,
  type WithId,
} from "@medplum/core";
import type {
  HealthcareService,
  Organization,
  Schedule,
} from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import { CODE_SYSTEM, RESOURCE_TYPE } from "../../constants/fhir";
import {
  summarizeBookableClinicians,
  UNNAMED_CLINICIAN,
} from "./bookable-clinician";

const oak: WithId<Organization> = {
  resourceType: RESOURCE_TYPE.ORGANIZATION,
  id: "oak",
  name: "Oak Synthetic Dermatology",
};

const createService = (
  identifier: string,
  fields: Partial<HealthcareService> = {},
): WithId<HealthcareService> => ({
  resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
  id: identifier,
  active: true,
  providedBy: { reference: getReferenceString(oak) },
  ...fields,
});

const skinConcern = createService("skin-concern", { name: "Skin concern" });
const followUp = createService("follow-up", { name: "Follow-up review" });

const offer = (...services: WithId<HealthcareService>[]) =>
  services.map((service) => ({
    extension: [
      {
        url: ServiceTypeReferenceURI,
        valueReference: { reference: getReferenceString(service) },
      },
    ],
  }));

const referClinician = (identifier: string) =>
  getReferenceString({
    resourceType: RESOURCE_TYPE.PRACTITIONER,
    id: identifier,
  });

const createSchedule = (
  identifier: string,
  fields: Partial<Schedule> = {},
): WithId<Schedule> => ({
  resourceType: RESOURCE_TYPE.SCHEDULE,
  id: identifier,
  active: true,
  actor: [
    { reference: referClinician(identifier), display: "Dr. Mira Synthetic" },
  ],
  serviceType: offer(skinConcern),
  ...fields,
});

describe("summarizeBookableClinicians", () => {
  it("names each clinician, their clinic and the kinds of visit their schedule offers, in the order it lists them", () => {
    expect(
      summarizeBookableClinicians({
        organizations: [oak],
        schedules: [
          createSchedule("mira", { serviceType: offer(skinConcern, followUp) }),
        ],
        services: [skinConcern, followUp],
      }),
    ).toEqual([
      {
        clinic: "Oak Synthetic Dermatology",
        identifier: "mira",
        name: "Dr. Mira Synthetic",
        scheduleReference: getReferenceString(createSchedule("mira")),
        visits: [
          {
            name: "Skin concern",
            reference: getReferenceString(skinConcern),
            service: skinConcern,
          },
          {
            name: "Follow-up review",
            reference: getReferenceString(followUp),
            service: followUp,
          },
        ],
      },
    ]);
  });

  it("offers every active kind of visit on a schedule marked as offering all of them", () => {
    const [clinician] = summarizeBookableClinicians({
      organizations: [oak],
      schedules: [
        createSchedule("mira", {
          serviceType: [
            {
              coding: [
                {
                  system: SCHEDULING_SERVICE_TYPE_SYSTEM,
                  code: ALL_SERVICE_TYPES_CODE,
                },
              ],
            },
          ],
        }),
      ],
      services: [skinConcern, followUp],
    });

    expect(clinician.visits.map(({ name }) => name)).toEqual([
      "Skin concern",
      "Follow-up review",
    ]);
  });

  it("leaves out a schedule whose kinds of visit are not active or not listed, and a kind of visit listed twice once", () => {
    expect(
      summarizeBookableClinicians({
        organizations: [oak],
        schedules: [
          createSchedule("closed", { serviceType: offer(followUp) }),
          createSchedule("none", { serviceType: undefined }),
          createSchedule("twice", {
            serviceType: offer(skinConcern, skinConcern),
          }),
        ],
        services: [skinConcern],
      }).map(({ identifier, visits }) => ({
        identifier,
        visits: visits.map(({ name }) => name),
      })),
    ).toEqual([{ identifier: "twice", visits: ["Skin concern"] }]);
  });

  it("names a clinician with no name, a clinic only by its reference's name or not at all, and a kind of visit by its type or as a visit", () => {
    const typedService = createService("typed", {
      providedBy: { display: "Maple Synthetic Dental" },
      type: [
        {
          coding: [
            {
              system: CODE_SYSTEM.SNOMED_CLINICAL_TERMS,
              display: "Dental checkup",
            },
          ],
        },
      ],
    });
    const unnamedService = createService("unnamed", { providedBy: undefined });

    expect(
      summarizeBookableClinicians({
        organizations: [],
        schedules: [
          createSchedule("lena", {
            actor: [{ reference: referClinician("lena") }],
            serviceType: offer(typedService, unnamedService),
          }),
        ],
        services: [typedService, unnamedService],
      }).map(({ clinic, name, visits }) => ({
        clinic,
        name,
        visits: visits.map((visit) => visit.name),
      })),
    ).toEqual([
      {
        clinic: "Maple Synthetic Dental",
        name: UNNAMED_CLINICIAN,
        visits: ["Dental checkup", "Visit"],
      },
    ]);
  });

  it("lists clinicians by name, whatever order Medplum returns them in", () => {
    expect(
      summarizeBookableClinicians({
        organizations: [oak],
        schedules: [
          createSchedule("owen", {
            actor: [{ display: "Dr. Owen Synthetic" }],
          }),
          createSchedule("lena", {
            actor: [{ display: "Dr. Lena Synthetic" }],
          }),
          createSchedule("mira", {
            actor: [{ display: "Dr. Mira Synthetic" }],
          }),
        ],
        services: [skinConcern],
      }).map(({ name }) => name),
    ).toEqual([
      "Dr. Lena Synthetic",
      "Dr. Mira Synthetic",
      "Dr. Owen Synthetic",
    ]);
  });
});
