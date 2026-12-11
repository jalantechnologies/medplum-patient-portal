import { useEffect, useState } from "react";

const MOTION_ALLOWED_QUERY = "(prefers-reduced-motion: no-preference)";

const useMotionAllowed = () => {
  const [isMotionAllowed, setIsMotionAllowed] = useState(
    () => window.matchMedia(MOTION_ALLOWED_QUERY).matches,
  );

  useEffect(() => {
    const mediaQueryList = window.matchMedia(MOTION_ALLOWED_QUERY);
    const updateMotionAllowed = () =>
      setIsMotionAllowed(mediaQueryList.matches);
    updateMotionAllowed();
    mediaQueryList.addEventListener("change", updateMotionAllowed);
    return () =>
      mediaQueryList.removeEventListener("change", updateMotionAllowed);
  }, []);

  return isMotionAllowed;
};

export default useMotionAllowed;
