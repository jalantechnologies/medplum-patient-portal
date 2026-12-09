import type { FC } from "react";
import { Outlet } from "react-router";

import useRecordChoiceCleanup from "./record-choice-cleanup.hook";

const RecordChoiceOutlet: FC = () => {
  const { isAddressForAnotherRecord } = useRecordChoiceCleanup();
  return isAddressForAnotherRecord ? null : <Outlet />;
};

export default RecordChoiceOutlet;
