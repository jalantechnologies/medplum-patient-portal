import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC, ReactNode } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { useRecordOwner } from "../../hooks";
import CarePlanDialog from "./care-plan-dialog";
import CarePlanList from "./care-plan-list";
import useCarePlans from "./care-plans.hook";
import CareTeamList from "./care-team-list";
import GoalList from "./goal-list";
import ServiceRequestList from "./service-request-list";

type CarePlanTabContentsSource = Pick<
  ReturnType<typeof useCarePlans>,
  "carePlanTabs" | "careTeamTab" | "goalTab" | "openPlan" | "serviceRequestTab"
>;

const listTabContents = ({
  carePlanTabs,
  careTeamTab,
  goalTab,
  openPlan,
  serviceRequestTab,
}: CarePlanTabContentsSource): Record<string, ReactNode> => ({
  ...Object.fromEntries(
    carePlanTabs.map((tab) => [
      tab.key,
      <CarePlanList key={tab.key} tab={tab} onViewPlan={openPlan} />,
    ]),
  ),
  [goalTab.key]: <GoalList tab={goalTab} />,
  [serviceRequestTab.key]: <ServiceRequestList tab={serviceRequestTab} />,
  [careTeamTab.key]: <CareTeamList tab={careTeamTab} />,
});

const CarePlans: FC = () => {
  const { fullName, possessivePronoun, recordOwner } = useRecordOwner();
  const carePlans = useCarePlans();
  const {
    activeTabKey,
    closePlan,
    openTab,
    openedPlan,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  } = carePlans;
  const tabContents = listTabContents(carePlans);

  return (
    <Block data-testid="care-plans">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="care-plans-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="care-plans-title"
      >
        Care plans & referrals
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
        data-testid="care-plans-description"
      >
        What {possessivePronoun} care teams recorded, the next steps, and the
        status of earlier care.
      </ParagraphSmall>
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Care plans error"
        errorTestIdentifier="care-plans-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        onTabChange={openTab}
        otherRequests={[recordSourceRequest]}
        tabs={tabs}
      >
        {(tab) => tabContents[tab.key]}
      </RecordListTabs>
      <CarePlanDialog
        carePlan={openedPlan}
        patientName={fullName}
        onClose={closePlan}
      />
    </Block>
  );
};

export default CarePlans;
