import { useState } from "react";

import useMotionAllowed from "./motion-allowed.hook";

const usePageTour = (pageCount: number) => {
  const isMotionAllowed = useMotionAllowed();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHeld, setIsHeld] = useState(false);

  return {
    activeIndex,
    isMotionAllowed,
    isPlaying: isMotionAllowed && !isHeld,
    choosePage: (index: number) => {
      setActiveIndex(index);
      setIsHeld(true);
    },
    holdTour: () => setIsHeld(true),
    showNextPage: () => setActiveIndex((index) => (index + 1) % pageCount),
    toggleTour: () => setIsHeld((wasHeld) => !wasHeld),
  };
};

export default usePageTour;
