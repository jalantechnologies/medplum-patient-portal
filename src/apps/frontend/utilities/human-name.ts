import { formatHumanName } from "@medplum/core";
import type { HumanName } from "@medplum/fhirtypes";

import { HUMAN_NAME_USE } from "../constants/fhir";
import type { FormerName } from "../types";

const findNameByUse = (names: HumanName[], use: HumanName["use"]) =>
  names.find((name) => name.use === use);

export const isFormerName = (name: HumanName): name is FormerName =>
  name.use === HUMAN_NAME_USE.MAIDEN || name.use === HUMAN_NAME_USE.OLD;

export const chooseNameInUse = (names: HumanName[]): HumanName | undefined =>
  findNameByUse(names, HUMAN_NAME_USE.OFFICIAL) ??
  findNameByUse(names, HUMAN_NAME_USE.USUAL) ??
  names.find((name) => !isFormerName(name));

export const formatNameInUse = (names: HumanName[]): string => {
  const name = chooseNameInUse(names);
  return name ? formatHumanName(name) : "";
};
