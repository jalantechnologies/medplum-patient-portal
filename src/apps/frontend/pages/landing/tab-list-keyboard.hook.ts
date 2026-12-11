import { useRef, type KeyboardEvent } from "react";

const KEY_STEPS: Record<string, number> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

const useTabListKeyboard = (
  tabCount: number,
  activeIndex: number,
  chooseTab: (index: number) => void,
) => {
  const tabReferences = useRef<(HTMLButtonElement | null)[]>([]);

  const findNextIndex = (key: string) => {
    if (key === "Home") {
      return 0;
    }
    if (key === "End") {
      return tabCount - 1;
    }
    const step = KEY_STEPS[key];
    return step === undefined
      ? undefined
      : (activeIndex + step + tabCount) % tabCount;
  };

  const moveByKey = (event: KeyboardEvent) => {
    const nextIndex = findNextIndex(event.key);
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    chooseTab(nextIndex);
    tabReferences.current[nextIndex]?.focus();
  };

  const referTab = (index: number) => (tab: HTMLButtonElement | null) => {
    tabReferences.current[index] = tab;
  };

  return { moveByKey, referTab };
};

export default useTabListKeyboard;
