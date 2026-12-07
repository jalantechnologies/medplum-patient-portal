import { formatHumanName } from "@medplum/core";
import type { CodeableConcept, Reference, Resource } from "@medplum/fhirtypes";

import { findContainedResource } from "./contained-resource";
import { nameCodeableConcept } from "./fhir-text";
import { chooseNameInUse } from "./human-name";

type ResourceWithContained = { contained?: Resource[] };

const nameContainedResource = (
  resource: ResourceWithContained,
  reference: Reference | undefined,
): string => {
  const containedResource = findContainedResource(resource, reference);
  if (!containedResource || !("name" in containedResource)) {
    return "";
  }
  const { name } = containedResource;
  if (typeof name === "string") {
    return name;
  }
  const nameInUse = chooseNameInUse(name ?? []);
  return nameInUse ? formatHumanName(nameInUse) : "";
};

export const nameReference = (
  resource: ResourceWithContained,
  reference: Reference | undefined,
): string => reference?.display || nameContainedResource(resource, reference);

const nameContainedRecord = (
  resource: ResourceWithContained,
  reference: Reference | undefined,
): string => {
  const containedResource = findContainedResource(resource, reference);
  return containedResource && "code" in containedResource
    ? nameCodeableConcept(containedResource.code as CodeableConcept)
    : "";
};

export const nameRecordReference = (
  resource: ResourceWithContained,
  reference: Reference | undefined,
): string => reference?.display || nameContainedRecord(resource, reference);
