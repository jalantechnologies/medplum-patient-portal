import { Link } from "react-router";

import routes from "../../constants/routes";
import LandingIcon from "./landing-icon";
import { EXAMPLE_SOURCES } from "./landing-content";
import SourceBadge from "./source-badge";
import { StatusTag } from "./tour-marks";

export const HOME_DRAWING = (
  <div className="art art-h2">
    <div className="ec h2-next">
      <span className="k">
        <LandingIcon name="calendar" size={15} /> Next visit
      </span>
      <b className="big">Care review</b>
      <span className="when">Nov 3, 2026 · 10:30 AM Central</span>
      <span className="who2">
        Dr. Mira Chen · <SourceBadge source="Oak Dermatology" />
      </span>
      <p className="why">
        <b>Why:</b> the follow-up review recorded in her eczema care plan.
      </p>
    </div>
    <div className="ec h2-n">
      <span className="k">Ongoing plans</span>
      <b className="num">1</b>
      <span>Eczema care</span>
    </div>
    <div className="ec h2-n">
      <span className="k">Last received</span>
      <b className="num sm">Oct 29, 2026</b>
    </div>
    <div className="ec h2-src">
      <span className="k">4 sources</span>
      <span className="dots">
        {EXAMPLE_SOURCES.map((source) => (
          <SourceBadge key={source} source={source} />
        ))}
      </span>
    </div>
  </div>
);

export const HEALTH_PROFILE_DRAWING = (
  <div className="art art-pf">
    <div className="ec pf-who">
      <span className="av">EW</span>
      <div>
        <b>Eleanor Walsh</b>
        <span>Her own record · 4 sources</span>
      </div>
    </div>
    <div className="pf-grid">
      <div className="ec">
        <span className="k">Conditions</span>
        <p>
          Eczema <StatusTag text="Active" isHighlighted />
        </p>
        <p>
          Seasonal allergic rhinitis <StatusTag text="Active" isHighlighted />
        </p>
      </div>
      <div className="ec">
        <span className="k">Allergies</span>
        <p>
          Penicillin <StatusTag text="Unconfirmed" />
        </p>
        <p>
          Grass pollen <StatusTag text="Confirmed" isHighlighted />
        </p>
      </div>
      <div className="ec">
        <span className="k">Measurements</span>
        <p>
          Blood pressure <b>118/76 mmHg</b>
        </p>
        <p>
          Body weight <b>68 kg</b>
        </p>
      </div>
    </div>
  </div>
);

export const APPOINTMENTS_DRAWING = (
  <div className="art art-ap">
    <div className="ec ap-next">
      <div className="ec-h">
        <b className="big">Care review</b>
        <StatusTag text="Booked" isHighlighted />
      </div>
      <span className="when">Nov 3, 2026 · 10:30 AM Central</span>
      <span className="who2">
        Dr. Mira Chen · <SourceBadge source="Oak Dermatology" />
      </span>
      <p className="ap-l">
        <LandingIcon name="source" size={15} />
        <span>
          <b>Address</b> 120 Example Lane, Austin, TX
        </span>
      </p>
      <p className="ap-l">
        <LandingIcon name="check" size={15} />
        <span>
          <b>How to prepare</b> Bring your medication list, insurance
          information, and questions.
        </span>
      </p>
    </div>
    <div className="ap-past">
      <span className="k">Past visits</span>
      <p>
        <span>
          Eczema visit<small>Oct 20, 2026</small>
        </span>
        <SourceBadge source="Oak Dermatology" />
      </p>
      <p>
        <span>
          Dental checkup<small>Apr 8, 2025</small>
        </span>
        <SourceBadge source="Maple Dental" />
      </p>
    </div>
    <Link
      className="appt-book"
      to={routes.SIGN_IN}
      data-testid="tour-book-appointment"
    >
      <LandingIcon name="plus" size={16} /> Book appointment
    </Link>
  </div>
);
