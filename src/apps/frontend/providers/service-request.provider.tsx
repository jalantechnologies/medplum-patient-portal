import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { ServiceRequestContext } from "../contexts";
import { useRecordSearch } from "../hooks";
import { ServiceRequestService } from "../services";
import type { ServiceRequestSearch } from "../types";

export const ServiceRequestProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const serviceRequestService = useMemo(
    () => new ServiceRequestService(medplum),
    [medplum],
  );
  const serviceRequests: ServiceRequestSearch = useRecordSearch(
    serviceRequestService.listServiceRequests,
  );

  const value = useMemo(() => ({ serviceRequests }), [serviceRequests]);

  return (
    <ServiceRequestContext.Provider value={value}>
      {children}
    </ServiceRequestContext.Provider>
  );
};
