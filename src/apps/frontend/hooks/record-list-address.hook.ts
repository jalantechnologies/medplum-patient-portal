import type { Key } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { ROUTE_SEARCH_PARAMETER } from "../constants/routes";
import type { Nullable, RecordListTab, RecordSummary } from "../types";
import useRecordAddress from "./record-address.hook";

type RouteSearchParameter =
  (typeof ROUTE_SEARCH_PARAMETER)[keyof typeof ROUTE_SEARCH_PARAMETER];

interface RecordListAddressSource<TabKey extends string> {
  defaultTabKey: TabKey;
  recordParameter: RouteSearchParameter;
  tabKeys: readonly TabKey[];
}

const useRecordListAddress = <TabKey extends string>({
  defaultTabKey,
  recordParameter,
  tabKeys,
}: RecordListAddressSource<TabKey>) => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [searchParameters] = useSearchParams();
  const { entryState } = useRecordAddress();
  const requestedTabKey = searchParameters.get(ROUTE_SEARCH_PARAMETER.TAB);
  const activeTabKey =
    tabKeys.find((tabKey) => tabKey === requestedTabKey) ?? defaultTabKey;
  const openedRecordIdentifier = searchParameters.get(recordParameter);

  const changeAddress = (change: Record<string, Nullable<string>>) => {
    const search = new URLSearchParams(searchParameters);
    for (const [name, value] of Object.entries(change)) {
      if (value === null) {
        search.delete(name);
      } else {
        search.set(name, value);
      }
    }
    void navigate(
      { hash, search: search.toString() },
      { replace: true, state: entryState },
    );
  };

  return {
    activeTabKey,
    closeRecord: () => changeAddress({ [recordParameter]: null }),
    findOpenedRecord: <Summary extends RecordSummary>(
      tabs: RecordListTab<Summary>[],
    ): Nullable<Summary> =>
      tabs
        .find(({ key }) => key === activeTabKey)
        ?.records.find(
          ({ identifier }) => identifier === openedRecordIdentifier,
        ) ?? null,
    openRecord: (identifier: string) =>
      changeAddress({ [recordParameter]: identifier }),
    openTab: (tabKey: Key) =>
      changeAddress({
        [recordParameter]: null,
        [ROUTE_SEARCH_PARAMETER.TAB]: String(tabKey),
      }),
  };
};

export default useRecordListAddress;
