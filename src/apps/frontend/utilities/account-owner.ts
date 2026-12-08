import { formatGivenName, type WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";

import { chooseNameInUse, formatNameInUse } from "./human-name";

export const nameAccountOwner = (
  accountPatient: WithId<Patient> | undefined,
) => {
  const names = accountPatient?.name ?? [];
  const nameInUse = chooseNameInUse(names);
  return {
    fullName: formatNameInUse(names),
    givenName: nameInUse ? formatGivenName(nameInUse) : "",
  };
};
