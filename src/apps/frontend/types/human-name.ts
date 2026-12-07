import type { HumanName } from "@medplum/fhirtypes";

import type { HUMAN_NAME_USE } from "../constants/fhir";

export type FormerName = HumanName & {
  use: (typeof HUMAN_NAME_USE)["MAIDEN" | "OLD"];
};
