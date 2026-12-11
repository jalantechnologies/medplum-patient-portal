import { useEffect, useState } from "react";

import { TOUR_INTERVAL_MILLISECONDS } from "./landing-content";
import useMotionAllowed from "./motion-allowed.hook";

const usePageTour = (pageCount: number) => {
  const isMotionAllowed = useMotionAllowed();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHeld, setIsHeld] = useState(false);
  const isPlaying = isMotionAllowed && !isHeld;

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const timeout = setTimeout(
      () => setActiveIndex((index) => (index + 1) % pageCount),
      TOUR_INTERVAL_MILLISECONDS,
    );
    return () => clearTimeout(timeout);
  }, [activeIndex, isPlaying, pageCount]);

  return {
    activeIndex,
    isMotionAllowed,
    isPlaying,
    choosePage: (index: number) => {
      setActiveIndex(index);
      setIsHeld(true);
    },
    holdTour: () => setIsHeld(true),
    toggleTour: () => setIsHeld((wasHeld) => !wasHeld),
  };
};

export default usePageTour;
