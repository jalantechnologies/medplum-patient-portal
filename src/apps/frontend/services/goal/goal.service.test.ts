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
import GoalService from "./goal.service";

describe("GoalService", () => {
  it("searches goals by source only, since FHIR gives a goal no code to search its text by", async () => {
    const medplum = new MockClient();
    const searches = answerAsServer(medplum);

    await new GoalService(medplum).listGoals({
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
