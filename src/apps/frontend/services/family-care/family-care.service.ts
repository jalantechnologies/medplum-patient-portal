import {
  createReference,
  getReferenceString,
  Operator,
  type Filter,
  type WithId,
} from "@medplum/core";
import type { CodeableConcept, Consent } from "@medplum/fhirtypes";

import {
  ANOTHER_ADULT_ROLE,
  CONSENT_CODING,
  CONSENT_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  FAMILY_ROLE,
  formatSearchToken,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
} from "../../constants/fhir";
import {
  ServiceResponse,
  type CreateFamilyCareRequestParameters,
  type FamilyRelationship,
  type ListFamilyCareConsentsParameters,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const PERSON_IDENTIFIER = "person";

const LISTED_STATUSES = [
  CONSENT_STATUS.ACTIVE,
  CONSENT_STATUS.PROPOSED,
  CONSENT_STATUS.REJECTED,
];

const ACCOUNT_OWNER_ROLE: Record<FamilyRelationship, CodeableConcept> = {
  "another-adult": ANOTHER_ADULT_ROLE,
  child: { coding: [FAMILY_ROLE.PARENT] },
  parent: { coding: [FAMILY_ROLE.CHILD] },
  "spouse-or-partner": { coding: [FAMILY_ROLE.SIGNIFICANT_OTHER] },
};

export default class FamilyCareService extends MedplumService {
  listConsents = async (
    parameters: ListFamilyCareConsentsParameters,
  ): Promise<ServiceResponse<WithId<Consent>[]>> =>
    new ServiceResponse(
      await this.searchAllPages(
        RESOURCE_TYPE.CONSENT,
        FamilyCareService.toFilters(parameters),
      ),
    );

  createRequest = async (
    parameters: CreateFamilyCareRequestParameters,
  ): Promise<ServiceResponse<WithId<Consent>>> =>
    new ServiceResponse(
      await this.medplumClient.createResource(
        FamilyCareService.toRequest(parameters),
      ),
    );

  private static toFilters({
    accountPatient,
  }: ListFamilyCareConsentsParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.ACTOR,
        operator: Operator.EQUALS,
        value: getReferenceString(accountPatient),
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: LISTED_STATUSES.join(SEARCH_VALUE_SEPARATOR),
      },
      {
        code: SEARCH_PARAMETER.SCOPE,
        operator: Operator.EQUALS,
        value: formatSearchToken(
          CONSENT_CODING.PRIVACY_CONSENT.system,
          CONSENT_CODING.PRIVACY_CONSENT.code,
        ),
      },
    ];
  }

  private static toRequest({
    accountPatient,
    birthDate,
    firstName,
    lastName,
    relationship,
  }: CreateFamilyCareRequestParameters): Consent {
    return {
      resourceType: RESOURCE_TYPE.CONSENT,
      status: CONSENT_STATUS.PROPOSED,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      contained: [
        {
          resourceType: RESOURCE_TYPE.PATIENT,
          id: PERSON_IDENTIFIER,
          name: [{ given: [firstName], family: lastName }],
          birthDate,
        },
      ],
      patient: {
        reference: `${CONTAINED_REFERENCE_PREFIX}${PERSON_IDENTIFIER}`,
      },
      dateTime: new Date().toISOString(),
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      provision: {
        actor: [
          {
            role: ACCOUNT_OWNER_ROLE[relationship],
            reference: createReference(accountPatient),
          },
        ],
      },
    };
  }
}
