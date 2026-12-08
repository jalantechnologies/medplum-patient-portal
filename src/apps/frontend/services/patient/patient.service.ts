import {
  formatSearchQuery,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

import constant from "../../constants";
import { RESOURCE_TYPE } from "../../constants/fhir";
import { ServiceResponse } from "../../types";
import MedplumService from "../medplum/medplum.service";

export default class PatientService extends MedplumService {
  private static readonly searchRequest: SearchRequest<Patient> = {
    resourceType: RESOURCE_TYPE.PATIENT,
    count: constant.SEARCH_PAGE_SIZE,
  };

  listPatients = async (): Promise<ServiceResponse<WithId<Patient>[]>> => {
    const patientsByIdentifier = new Map<string, WithId<Patient>>();
    for await (const page of this.medplumClient.searchResourcePages(
      PatientService.searchRequest.resourceType,
      formatSearchQuery(PatientService.searchRequest),
      MedplumService.freshRequestOptions,
    )) {
      for (const patient of page) {
        patientsByIdentifier.set(patient.id, patient);
      }
    }
    return new ServiceResponse([...patientsByIdentifier.values()]);
  };
}
