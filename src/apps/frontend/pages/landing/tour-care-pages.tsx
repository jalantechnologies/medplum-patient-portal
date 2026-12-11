import SourceBadge from "./source-badge";
import { StatusTag } from "./tour-marks";

export const CARE_PLANS_DRAWING = (
  <div className="art art-cp">
    <div className="ec cp-plan">
      <div className="ec-h">
        <b className="big">Eczema care</b>
        <StatusTag text="Active" isHighlighted />
      </div>
      <span className="who2">
        Since Oct 20, 2026 · <SourceBadge source="Oak Dermatology" />
      </span>
      <dl className="cp-d">
        <div>
          <dt>Goal</dt>
          <dd>Fewer eczema flare-ups</dd>
        </div>
        <div>
          <dt>Referral</dt>
          <dd>To an allergy clinic for patch testing</dd>
        </div>
        <div>
          <dt>Care team</dt>
          <dd>Dr. Mira Chen, dermatologist</dd>
        </div>
      </dl>
    </div>
    <div className="ec cp-plan cp-past">
      <div className="ec-h">
        <b>Dental checkup</b>
        <StatusTag text="Completed" />
      </div>
      <span className="who2">
        Apr 8, 2025 · <SourceBadge source="Maple Dental" />
      </span>
      <dl className="cp-d">
        <div>
          <dt>Goal</dt>
          <dd>Floss once a day · met</dd>
        </div>
        <div>
          <dt>Care team</dt>
          <dd>Dr. Lena Park, dentist</dd>
        </div>
      </dl>
    </div>
  </div>
);

export const PEOPLE_AND_ACCESS_DRAWING = (
  <div className="art art-people">
    <div className="pa-row">
      <span className="av">EW</span>
      <div>
        <b>Eleanor Walsh</b>
        <span>Account owner · access to your own record</span>
      </div>
      <span className="pa-acc">Full access</span>
    </div>
    <p className="pa-h">Family members</p>
    <div className="pa-row pa-fam">
      <span className="av av-l">TW</span>
      <div>
        <b>Theo Walsh · Your child</b>
        <span>Basis: parent of a minor · ends May 28, 2037</span>
      </div>
      <span className="pa-acc">Full access</span>
    </div>
    <span className="pa-btn">Manage family care</span>
  </div>
);
