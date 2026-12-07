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
  teamCount: number;
}

const NO_MORE_MEMBERS_REQUEST: MoreMembersRequest = {
  memberCount: 0,
  recordFilter: null,
  teamCount: 0,
};

const useCareTeamMemberTab = (
  careTeamTab: RecordListTab<CareTeamSummary>,
  recordFilter: Nullable<RecordFilter>,
): RecordListTab<CareTeamMemberSummary> => {
  const members = listCareTeamMembers(careTeamTab.records);
  const [moreMembersRequest, setMoreMembersRequest] = useState(
    NO_MORE_MEMBERS_REQUEST,
  );
  const isMoreMembersRequestPending =
    isSameRecordFilter(moreMembersRequest.recordFilter, recordFilter) &&
    careTeamTab.records.length > moreMembersRequest.teamCount;
  const memberCountToPass = isMoreMembersRequestPending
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
      setMoreMembersRequest({
        memberCount: members.length,
        recordFilter,
        teamCount: careTeamTab.records.length,
      });
      listMoreRecords();
    },
    records: members,
  };
};

export default useCareTeamMemberTab;
