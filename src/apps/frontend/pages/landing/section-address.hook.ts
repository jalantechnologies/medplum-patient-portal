import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

const useScrollToAddressSection = () => {
  const { hash } = useLocation();
  const addressSectionIdentifier = useRef(hash.slice(1));

  useEffect(() => {
    if (addressSectionIdentifier.current) {
      document
        .getElementById(addressSectionIdentifier.current)
        ?.scrollIntoView();
    }
  }, []);
};

export default useScrollToAddressSection;
