import type { WithId } from "@medplum/core";
import type { Consent, Patient } from "@medplum/fhirtypes";
import { useEffect } from "react";

import { useFamilyCareContext, usePatientContext } from "../../contexts";
import { useFocusAfterRetry, useReader, useRecordOwner } from "../../hooks";
import type { FamilyAccessLevel, Nullable } from "../../types";
import { describeAccess, findAccessConsent } from "../../utilities";

interface NoticeParameters {
  consents: Nullable<WithId<Consent>[]>;
  hasAnswer: boolean;
  hasFailed: boolean;
  recordName: string;
  selectedPatient: WithId<Patient>;
}

const NO_NOTICE = { hasFailed: false, isUnrecorded: false, notice: "" };

const NOTICE_BY_ACCESS_LEVEL: Record<
  FamilyAccessLevel,
  (recordName: string) => string
> = {
  full: () => "",
  limited: (recordName) =>
    `Your access to ${recordName} covers appointments and where the records come from, apart from appointments the clinic marks restricted or very restricted. Pages for anything else show nothing from this record.`,
  unrecorded: (recordName) =>
    `The clinic has not recorded what your access to ${recordName} covers. A page that shows nothing may be one your access leaves out, not an empty record.`,
};

const describeNotice = ({
  consents,
  hasAnswer,
  hasFailed,
  recordName,
  selectedPatient,
}: NoticeParameters) => {
  if (!hasAnswer) {
    return hasFailed
      ? {
          ...NO_NOTICE,
          hasFailed,
          notice: `Could not load what your access to ${recordName} covers.`,
        }
      : NO_NOTICE;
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

  const { focusTargetReference, hasRetried, isRetrying, retryWithFocus } =
    useFocusAfterRetry<HTMLDivElement>(() =>
      Promise.allSettled([listConsents()]),
    );
  const recordName = fullName ? `${fullName}'s record` : "this record";

  const noticeState = isAccountRecord
    ? NO_NOTICE
    : describeNotice({
        consents,
        hasAnswer,
        hasFailed: error !== null || isRetrying,
        recordName,
        selectedPatient,
      });
  const isAccessLoaded = hasAnswer && !noticeState.notice && !isAccountRecord;
  return {
    ...noticeState,
    isRetrying,
    loadedStatus:
      hasRetried && isAccessLoaded
        ? `Loaded your access to ${recordName}: full access.`
        : "",
    noticeReference: focusTargetReference,
    retryConsentList: retryWithFocus,
  };
};

export default useLimitedAccessNotice;
