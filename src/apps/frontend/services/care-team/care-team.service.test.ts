import { getReferenceString } from "@medplum/core";
import { MockClient } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import { RESOURCE_TYPE } from "../../constants/fhir";
import { readSearchRequest } from "../../test-medplum";
import {
  answerAsServer,
  isSourceFilter,
  isTextFilter,
} from "../../test-record-filter";
import CareTeamService from "./care-team.service";

describe("CareTeamService", () => {
  it("searches care teams by source only, since FHIR gives a care team no code to search its text by", async () => {
    const medplum = new MockClient();
    const searches = answerAsServer(medplum);

    await new CareTeamService(medplum).listCareTeams({
      patientReference: getReferenceString({
        resourceType: RESOURCE_TYPE.PATIENT,
        id: "eleanor",
      }),
      previousPage: null,
      recordFilter: {
        sourceAddresses: ["https://oak-dermatology.example"],
        text: "eczema",
      },
    });

    const [[resourceType, query]] = searches.mock.calls;
    const { filters = [] } = readSearchRequest(medplum, resourceType, query);
    expect(filters.filter(isSourceFilter)).toHaveLength(1);
    expect(filters.filter(isTextFilter)).toEqual([]);
  });
});
