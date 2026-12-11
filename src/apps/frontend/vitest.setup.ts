import "@testing-library/jest-dom/vitest";

import { indexSearchParameterBundle } from "@medplum/core";
import { readJson, SEARCH_PARAMETER_BUNDLE_FILES } from "@medplum/definitions";
import type { Bundle, SearchParameter } from "@medplum/fhirtypes";
import { afterEach } from "vitest";

for (const filename of SEARCH_PARAMETER_BUNDLE_FILES) {
  indexSearchParameterBundle(readJson(filename) as Bundle<SearchParameter>);
}

// jsdom has no matchMedia; this stand-in matches no media query, as on a small screen.
window.matchMedia = (query: string) =>
  Object.assign(new EventTarget(), {
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });

window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;
window.AnimationEvent = class extends Event implements AnimationEvent {
  readonly animationName = "";
  readonly elapsedTime = 0;
  readonly pseudoElement = "";
};

window.IntersectionObserver = class {
  readonly root = null;
  readonly rootMargin = "";
  readonly scrollMargin = "";
  readonly thresholds = [];
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
  takeRecords = () => [];
};

afterEach(() => {
  globalThis.localStorage.clear();
});
