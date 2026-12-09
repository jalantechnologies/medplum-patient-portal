import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

import { RESOURCE_TYPE } from "../../constants/fhir";
import { ServiceResponse } from "../../types";
import MedplumService from "../medplum/medplum.service";

export default class PatientService extends MedplumService {
  listPatients = async (): Promise<ServiceResponse<WithId<Patient>[]>> =>
    new ServiceResponse(await this.searchAllPages(RESOURCE_TYPE.PATIENT, []));
}
