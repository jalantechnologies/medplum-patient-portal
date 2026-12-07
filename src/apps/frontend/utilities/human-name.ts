import type { HumanName } from "@medplum/fhirtypes";

import { HUMAN_NAME_USE } from "../constants/fhir";

const findNameByUse = (names: HumanName[], use: HumanName["use"]) =>
  names.find((name) => name.use === use);

export const isFormerName = ({ use }: HumanName): boolean =>
  use === HUMAN_NAME_USE.MAIDEN || use === HUMAN_NAME_USE.OLD;

export const chooseNameInUse = (names: HumanName[]): HumanName | undefined =>
  findNameByUse(names, HUMAN_NAME_USE.OFFICIAL) ??
  findNameByUse(names, HUMAN_NAME_USE.USUAL) ??
  names.find((name) => !isFormerName(name));
