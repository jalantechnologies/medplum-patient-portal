import { useEffect, useState } from "react";

import type { Nullable, RecordFilter, RecordListTab } from "../../types";
import { isSameRecordFilter } from "../../utilities";
import {
  listCareTeamMembers,
  type CareTeamMemberSummary,
  type CareTeamSummary,
} from "./care-team-member";

interface MoreMembersRequest {
  memberCount: number;
  recordFilter: Nullable<RecordFilter>;
}

const NO_MORE_MEMBERS_REQUEST: MoreMembersRequest = {
  memberCount: 0,
  recordFilter: null,
};

const useCareTeamMemberTab = (
  careTeamTab: RecordListTab<CareTeamSummary>,
  recordFilter: Nullable<RecordFilter>,
): RecordListTab<CareTeamMemberSummary> => {
  const members = listCareTeamMembers(careTeamTab.records);
  const [moreMembersRequest, setMoreMembersRequest] = useState(
    NO_MORE_MEMBERS_REQUEST,
  );
  const memberCountToPass = isSameRecordFilter(
    moreMembersRequest.recordFilter,
    recordFilter,
  )
    ? moreMembersRequest.memberCount
    : 0;
  const isReadingNextPage =
    careTeamTab.hasMoreRecords && members.length <= memberCountToPass;
  const isReadingFirstMembers = isReadingNextPage && members.length === 0;
  const canReadNextPage =
    isReadingNextPage &&
    !careTeamTab.isRequesting &&
    careTeamTab.error === null;
  const { listMoreRecords } = careTeamTab;

  useEffect(() => {
    if (canReadNextPage) {
      listMoreRecords();
    }
  }, [canReadNextPage, listMoreRecords]);

  return {
    ...careTeamTab,
    hasFailed:
      careTeamTab.hasFailed ||
      (isReadingFirstMembers && careTeamTab.error !== null),
    isLoading:
      careTeamTab.isLoading ||
      (isReadingFirstMembers && careTeamTab.error === null),
    isRequesting:
      careTeamTab.isRequesting ||
      (isReadingNextPage && careTeamTab.error === null),
    listMoreRecords: () => {
      setMoreMembersRequest({ memberCount: members.length, recordFilter });
      listMoreRecords();
    },
    records: members,
  };
};

export default useCareTeamMemberTab;
