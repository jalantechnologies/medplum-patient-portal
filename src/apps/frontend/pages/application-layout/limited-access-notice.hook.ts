import { useEffect } from "react";

import { useFamilyCareContext, usePatientContext } from "../../contexts";
import { useReader, useRecordOwner } from "../../hooks";
import type { FamilyAccessLevel } from "../../types";
import { describeAccess, findAccessConsent } from "../../utilities";

const NO_NOTICE = { hasFailed: false, isUnrecorded: false, notice: "" };

const NOTICE_BY_ACCESS_LEVEL: Record<
  FamilyAccessLevel,
  (recordName: string) => string
> = {
  full: () => "",
  limited: (recordName) =>
    `Your access to ${recordName} covers appointments and where the records come from, apart from appointments the clinic marks restricted. Pages for anything else show nothing from this record.`,
  unrecorded: (recordName) =>
    `The clinic has not recorded what your access to ${recordName} covers. A page that shows nothing may be one your access leaves out, not an empty record.`,
};

const useLimitedAccessNotice = () => {
  const { accountPatient, selectedPatient } = usePatientContext();
  const { fullName } = useRecordOwner();
  const isAccountRecord = selectedPatient.id === accountPatient.id;
  const { consentListState, listConsents } = useFamilyCareContext();
  const { error, hasAnswer, result: consents } = useReader(consentListState);

  useEffect(() => {
    if (!isAccountRecord) {
      void Promise.allSettled([listConsents()]);
    }
  }, [isAccountRecord, listConsents]);

  const recordName = fullName ? `${fullName}'s record` : "this record";
  if (isAccountRecord) {
    return NO_NOTICE;
  }
  if (error) {
    return {
      ...NO_NOTICE,
      hasFailed: true,
      notice: `Could not load what your access to ${recordName} covers.`,
    };
  }
  if (!hasAnswer) {
    return NO_NOTICE;
  }
  const { level } = describeAccess(
    findAccessConsent(consents ?? [], selectedPatient),
  );
  return {
    ...NO_NOTICE,
    isUnrecorded: level === "unrecorded",
    notice: NOTICE_BY_ACCESS_LEVEL[level](recordName),
  };
};

export default useLimitedAccessNotice;
