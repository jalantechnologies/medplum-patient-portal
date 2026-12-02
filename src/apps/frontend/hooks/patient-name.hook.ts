import { formatGivenName, formatHumanName } from "@medplum/core";
import { useMedplumProfile } from "@medplum/react-hooks";

import { chooseNameInUse } from "../utilities";

const usePatientName = () => {
  const name = chooseNameInUse(useMedplumProfile()?.name ?? []);
  const fullName = name ? formatHumanName(name) : "";

  return {
    fullName,
    givenName: name ? formatGivenName(name) : "",
    recordOwner: fullName ? `Your record · ${fullName}` : "Your record",
  };
};

export default usePatientName;
