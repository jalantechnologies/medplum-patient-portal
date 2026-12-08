import { useEffect } from "react";

import { useFamilyCareContext, usePatientContext } from "../../contexts";
import { useReader, useRecordOwner } from "../../hooks";
import { describeAccess, findAccessConsent } from "../../utilities";

const useLimitedAccessNotice = () => {
  const { accountPatient, selectedPatient } = usePatientContext();
  const { fullName } = useRecordOwner();
  const isAccountRecord = selectedPatient.id === accountPatient.id;
  const { consentListState, listConsents } = useFamilyCareContext();
  const { error, result: consents } = useReader(consentListState);

  useEffect(() => {
    if (!isAccountRecord) {
      void Promise.allSettled([listConsents()]);
    }
  }, [isAccountRecord, listConsents]);

  const recordName = fullName ? `${fullName}'s record` : "this record";
  if (isAccountRecord) {
    return { hasFailed: false, notice: "" };
  }
  if (error) {
    return {
      hasFailed: true,
      notice: `Could not load what your access to ${recordName} covers.`,
    };
  }
  const { covers, isLimited, leavesOut } = describeAccess(
    findAccessConsent(consents ?? [], selectedPatient),
  );
  return {
    hasFailed: false,
    notice: isLimited
      ? `Your access to ${recordName} ${covers} and ${leavesOut}. Other pages show nothing from it.`
      : "",
  };
};

export default useLimitedAccessNotice;
