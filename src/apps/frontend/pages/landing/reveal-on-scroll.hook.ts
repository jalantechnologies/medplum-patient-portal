import { useEffect } from "react";

const REVEAL_SELECTOR = "[data-reveal]";
const REVEAL_THRESHOLD = 0.12;
const REVEALED_CLASS = "is-in";
const REVEALING_CLASS = "rv-on";

const revealOnceVisible = (elements: HTMLElement[]) => {
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add(REVEALED_CLASS);
          observer.unobserve(entry.target);
        }
      }),
    { threshold: REVEAL_THRESHOLD, rootMargin: "0px 0px -6% 0px" },
  );
  elements
    .filter((element) => !element.classList.contains(REVEALED_CLASS))
    .forEach((element) => observer.observe(element));
  return observer;
};

const useRevealOnScroll = () => {
  useEffect(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR),
    );
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.forEach((element) => element.classList.add(REVEALED_CLASS));
      return;
    }
    const viewportHeight = window.innerHeight;
    elements
      .filter(
        (element) =>
          element.getBoundingClientRect().top < viewportHeight * 0.92,
      )
      .forEach((element) => element.classList.add(REVEALED_CLASS));
    document.documentElement.classList.add(REVEALING_CLASS);
    const observer = revealOnceVisible(elements);
    return () => {
      observer.disconnect();
      document.documentElement.classList.remove(REVEALING_CLASS);
    };
  }, []);
};

export default useRevealOnScroll;
