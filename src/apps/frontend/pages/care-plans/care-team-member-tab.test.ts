import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CARE_PLANS_TAB } from "../../constants/routes";
import {
  AsynchronousOperationError,
  type Nullable,
  type RecordFilter,
  type RecordListTab,
} from "../../types";
import type {
  CareTeamMemberSummary,
  CareTeamSummary,
} from "./care-team-member";
import useCareTeamMemberTab from "./care-team-member-tab.hook";

interface CareTeamTabState {
  error?: Nullable<AsynchronousOperationError>;
  isRequesting?: boolean;
  recordFilter?: RecordFilter;
  records: CareTeamSummary[];
}

const ALL_SOURCES: RecordFilter = { sourceAddresses: [], text: "" };
const OAK_DERMATOLOGY: RecordFilter = {
  sourceAddresses: ["https://oak-dermatology.example"],
  text: "",
};

const createTeam = (identifier: string, name: string): CareTeamSummary => ({
  identifier,
  members: [{ clinic: "", identifier: name, name, roles: [] }],
});

const MIRA_TEAMS = [
  createTeam("first", "Dr. Mira Synthetic"),
  createTeam("second", "Dr. Mira Synthetic"),
];
const LENA_TEAM = createTeam("third", "Dr. Lena Synthetic");

const renderMemberTab = (initialState: CareTeamTabState) => {
  let state = initialState;
  const listMoreRecords = vi.fn(() => {
    state = { ...state, isRequesting: true };
  });
  const createCareTeamTab = (): RecordListTab<CareTeamSummary> => ({
    ...CARE_PLANS_TAB.CARE_TEAM,
    clearRecordFilter: vi.fn(),
    emptyDescription: "",
    emptyTitle: "",
    error: state.error ?? null,
    hasFailed: false,
    hasMoreRecords: true,
    isFiltered: false,
    isLoading: false,
    isRequesting: state.isRequesting ?? false,
    listMoreRecords,
    recordOwnerSubjectPronoun: "you",
    records: state.records,
    retry: vi.fn(),
  });
  const { rerender, result } = renderHook(() =>
    useCareTeamMemberTab(
      createCareTeamTab(),
      state.recordFilter ?? ALL_SOURCES,
    ),
  );
  const answer = (nextState: CareTeamTabState) => {
    state = nextState;
    rerender();
  };
  return { answer, listMoreRecords, result };
};

const listNames = (tab: RecordListTab<CareTeamMemberSummary>) =>
  tab.records.map(({ name }) => name);

describe("useCareTeamMemberTab", () => {
  it('reads on after "Show more" while a page names only clinicians already listed, keeping them listed, and stops once a page adds a clinician', () => {
    const { answer, listMoreRecords, result } = renderMemberTab({
      records: MIRA_TEAMS.slice(0, 1),
    });
    expect(listMoreRecords).not.toHaveBeenCalled();

    act(() => result.current.listMoreRecords());
    answer({ records: MIRA_TEAMS });

    expect(listMoreRecords).toHaveBeenCalledTimes(2);
    expect(listNames(result.current)).toEqual(["Dr. Mira Synthetic"]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isRequesting).toBe(true);

    answer({ records: [...MIRA_TEAMS, LENA_TEAM] });

    expect(listMoreRecords).toHaveBeenCalledTimes(2);
    expect(listNames(result.current)).toEqual([
      "Dr. Mira Synthetic",
      "Dr. Lena Synthetic",
    ]);
    expect(result.current.isRequesting).toBe(false);
  });

  it('does not read on for a new source\'s first page, though "Show more" was pressed under the source before', () => {
    const { answer, listMoreRecords, result } = renderMemberTab({
      records: MIRA_TEAMS.slice(0, 1),
    });
    act(() => result.current.listMoreRecords());

    answer({ recordFilter: OAK_DERMATOLOGY, records: MIRA_TEAMS.slice(0, 1) });

    expect(listMoreRecords).toHaveBeenCalledTimes(1);
    expect(result.current.isRequesting).toBe(false);
  });

  it('does not read on when the source "Show more" was pressed under is chosen again and read from its first page', () => {
    const { answer, listMoreRecords, result } = renderMemberTab({
      records: MIRA_TEAMS.slice(0, 1),
    });
    act(() => result.current.listMoreRecords());

    answer({ recordFilter: OAK_DERMATOLOGY, records: MIRA_TEAMS.slice(0, 1) });
    answer({ recordFilter: ALL_SOURCES, records: MIRA_TEAMS.slice(0, 1) });

    expect(listMoreRecords).toHaveBeenCalledTimes(1);
    expect(listNames(result.current)).toEqual(["Dr. Mira Synthetic"]);
    expect(result.current.isRequesting).toBe(false);
  });

  it('keeps the clinicians listed and offers "Show more" again when a page it reads on its own fails', () => {
    const { answer, listMoreRecords, result } = renderMemberTab({
      records: MIRA_TEAMS.slice(0, 1),
    });
    act(() => result.current.listMoreRecords());

    answer({
      error: new AsynchronousOperationError("The next page failed"),
      records: MIRA_TEAMS,
    });

    expect(listMoreRecords).toHaveBeenCalledTimes(1);
    expect(listNames(result.current)).toEqual(["Dr. Mira Synthetic"]);
    expect(result.current.hasFailed).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isRequesting).toBe(false);
  });
});
