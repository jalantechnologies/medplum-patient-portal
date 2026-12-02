import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { usePatientName } from "../../hooks";
import CarePlanDialog from "./care-plan-dialog";
import CarePlanList from "./care-plan-list";
import useCarePlans from "./care-plans.hook";

const CarePlans: FC = () => {
  const { fullName, recordOwner } = usePatientName();
  const {
    activeTabKey,
    closePlan,
    openPlan,
    openTab,
    openedPlan,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  } = useCarePlans();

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
      >
        What your care teams recorded, the next steps, and the status of earlier
        care.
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
        {(tab) => <CarePlanList tab={tab} onViewPlan={openPlan} />}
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
