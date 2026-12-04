import { createContext, useContext } from "react";

import type { Nullable, ServiceRequestSearch } from "../types";

type ServiceRequestContextType = {
  serviceRequests: ServiceRequestSearch;
};

export const ServiceRequestContext =
  createContext<Nullable<ServiceRequestContextType>>(null);

export const useServiceRequestContext = (): ServiceRequestContextType => {
  const serviceRequestContext = useContext(ServiceRequestContext);
  if (!serviceRequestContext) {
    throw new Error(
      "useServiceRequestContext must be used inside ServiceRequestProvider",
    );
  }
  return serviceRequestContext;
};
