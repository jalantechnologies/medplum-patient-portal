import type { FC, ReactNode } from "react";

import LandingIcon, { type LandingIconName } from "./landing-icon";
import usePageTour from "./page-tour.hook";
import useTabListKeyboard from "./tab-list-keyboard.hook";
import {
  CARE_PLANS_DRAWING,
  PEOPLE_AND_ACCESS_DRAWING,
} from "./tour-care-pages";
import {
  APPOINTMENTS_DRAWING,
  HEALTH_PROFILE_DRAWING,
  HOME_DRAWING,
} from "./tour-first-pages";
import {
  HEALTH_RECORDS_DRAWING,
  MEDICATIONS_DRAWING,
  TEST_RESULTS_DRAWING,
} from "./tour-later-pages";

interface TourPage {
  name: string;
  icon: LandingIconName;
  line: string;
  drawing: ReactNode;
}

const TOUR_PAGES: TourPage[] = [
  {
    name: "Home",
    icon: "spark",
    line: "Your next visit, your ongoing plans, where your records come from, and when they last arrived.",
    drawing: HOME_DRAWING,
  },
  {
    name: "Health profile",
    icon: "user",
    line: "A summary of your health, and any other names your clinics recorded you under.",
    drawing: HEALTH_PROFILE_DRAWING,
  },
  {
    name: "Appointments",
    icon: "calendar",
    line: "Upcoming and past visits, with each clinic's address and how to prepare.",
    drawing: APPOINTMENTS_DRAWING,
  },
  {
    name: "Medications",
    icon: "pill",
    line: "Your prescriptions, each with the clinic and the clinician that sent it.",
    drawing: MEDICATIONS_DRAWING,
  },
  {
    name: "Test results",
    icon: "flask",
    line: "Each result beside its source's reference range, with its flag.",
    drawing: TEST_RESULTS_DRAWING,
  },
  {
    name: "Health records",
    icon: "folder",
    line: "Conditions, allergies, procedures, immunizations and measurements, newest first or by kind.",
    drawing: HEALTH_RECORDS_DRAWING,
  },
  {
    name: "Care plans",
    icon: "clipboard",
    line: "Current and past plans, your goals, referrals and orders, and your care teams.",
    drawing: CARE_PLANS_DRAWING,
  },
  {
    name: "People & access",
    icon: "users",
    line: "The account owner, the patient and the people helping with care, each kept separate with their own access.",
    drawing: PEOPLE_AND_ACCESS_DRAWING,
  },
];

interface TourStageProperties {
  activeIndex: number;
}

const TourStage: FC<TourStageProperties> = ({ activeIndex }) => {
  const { drawing, line, name } = TOUR_PAGES[activeIndex];
  return (
    <div
      className="stage"
      role="tabpanel"
      id="tour-panel"
      aria-labelledby={`tab-${activeIndex}`}
      tabIndex={0}
    >
      <div className="frame" key={activeIndex}>
        <div className="frame-bar">
          <span />
          <span />
          <span />
          <b>{name}</b>
          <em>Eleanor Walsh · example data</em>
        </div>
        {drawing}
      </div>
      <p className="stage-line">
        <b>{name}.</b> {line}
      </p>
    </div>
  );
};

interface TourTabsProperties {
  activeIndex: number;
  isPlaying: boolean;
  choosePage: (index: number) => void;
  showNextPage: () => void;
}

const TourTabs: FC<TourTabsProperties> = ({
  activeIndex,
  choosePage,
  isPlaying,
  showNextPage,
}) => {
  const { moveByKey, referTab } = useTabListKeyboard(
    TOUR_PAGES.length,
    activeIndex,
    choosePage,
  );
  return (
    <div
      className="tabs"
      role="tablist"
      aria-label="Pages in the portal"
      aria-orientation="vertical"
      onKeyDown={moveByKey}
    >
      {TOUR_PAGES.map((page, index) => (
        <button
          key={page.name}
          ref={referTab(index)}
          type="button"
          role="tab"
          id={`tab-${index}`}
          aria-selected={index === activeIndex}
          aria-controls="tour-panel"
          tabIndex={index === activeIndex ? 0 : -1}
          className={`tab ${index === activeIndex ? "on" : ""}`}
          onClick={() => choosePage(index)}
        >
          <span className="tab-ico">
            <LandingIcon name={page.icon} size={18} />
          </span>
          {page.name}
          {index === activeIndex && isPlaying && (
            <span
              className="tick"
              onAnimationEnd={showNextPage}
              data-testid="tour-progress"
            />
          )}
        </button>
      ))}
    </div>
  );
};

const PageTour: FC = () => {
  const {
    activeIndex,
    choosePage,
    holdTour,
    isMotionAllowed,
    isPlaying,
    showNextPage,
    toggleTour,
  } = usePageTour(TOUR_PAGES.length);
  return (
    <>
      {isMotionAllowed && (
        <button
          type="button"
          className="btn btn-sec btn-sm tour-pause"
          onClick={toggleTour}
          data-testid="tour-pause"
        >
          {isPlaying ? "Pause tour" : "Play tour"}
        </button>
      )}
      <div
        className="tour"
        onMouseEnter={holdTour}
        onFocus={holdTour}
        data-testid="page-tour"
      >
        <TourTabs
          activeIndex={activeIndex}
          choosePage={choosePage}
          isPlaying={isPlaying}
          showNextPage={showNextPage}
        />
        <TourStage activeIndex={activeIndex} />
      </div>
    </>
  );
};

export default PageTour;
