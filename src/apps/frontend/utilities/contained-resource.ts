import type { Reference, Resource } from "@medplum/fhirtypes";

import { CONTAINED_REFERENCE_PREFIX } from "../constants/fhir";

export const findContainedResource = (
  { contained }: { contained?: Resource[] },
  reference: Reference | undefined,
): Resource | undefined =>
  contained?.find(
    ({ id }) => `${CONTAINED_REFERENCE_PREFIX}${id}` === reference?.reference,
  );
