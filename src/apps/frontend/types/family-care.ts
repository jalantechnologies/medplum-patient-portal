import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

export type FamilyAccessLevel = "full" | "limited" | "unrecorded";

export interface FamilyAccess {
  coverage: string;
  level: FamilyAccessLevel;
  status: string;
}

export type FamilyRelationship =
  "another-adult" | "child" | "parent" | "spouse-or-partner";

export interface FamilyCareRequest {
  birthDate: string;
  firstName: string;
  lastName: string;
  relationship: FamilyRelationship;
}

export interface CreateFamilyCareRequestParameters extends FamilyCareRequest {
  accountPatient: WithId<Patient>;
}

export interface ListFamilyCareConsentsParameters {
  accountPatient: WithId<Patient>;
}
