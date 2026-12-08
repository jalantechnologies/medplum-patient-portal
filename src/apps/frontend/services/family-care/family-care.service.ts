import {
  createReference,
  formatSearchQuery,
  getReferenceString,
  Operator,
  type Filter,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type { CodeableConcept, Consent } from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  CONSENT_CODING,
  CONSENT_PROVISION_TYPE,
  CONSENT_STATUS,
  CONTAINED_REFERENCE_PREFIX,
  FAMILY_ROLE,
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
  "another-adult": { text: "Another adult" },
  child: { coding: [FAMILY_ROLE.PARENT] },
  parent: { coding: [FAMILY_ROLE.CHILD] },
  "spouse-or-partner": { coding: [FAMILY_ROLE.SIGNIFICANT_OTHER] },
};

export default class FamilyCareService extends MedplumService {
  listConsents = async (
    parameters: ListFamilyCareConsentsParameters,
  ): Promise<ServiceResponse<WithId<Consent>[]>> => {
    const searchRequest: SearchRequest<Consent> = {
      resourceType: RESOURCE_TYPE.CONSENT,
      filters: FamilyCareService.toFilters(parameters),
      count: constant.SEARCH_PAGE_SIZE,
    };
    const consentsByIdentifier = new Map<string, WithId<Consent>>();
    for await (const page of this.medplumClient.searchResourcePages(
      searchRequest.resourceType,
      formatSearchQuery(searchRequest),
      MedplumService.freshRequestOptions,
    )) {
      for (const consent of page) {
        consentsByIdentifier.set(consent.id, consent);
      }
    }
    return new ServiceResponse([...consentsByIdentifier.values()]);
  };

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
        type: CONSENT_PROVISION_TYPE.PERMIT,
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
