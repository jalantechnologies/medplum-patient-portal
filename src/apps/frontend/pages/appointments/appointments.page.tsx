import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { useRecordOwner } from "../../hooks";
import AppointmentDialog from "./appointment-dialog";
import AppointmentList from "./appointment-list";
import useAppointments from "./appointments.hook";

const Appointments: FC = () => {
  const { fullName, recordOwner } = useRecordOwner();
  const {
    activeTabKey,
    closeVisit,
    openTab,
    openVisit,
    openedVisit,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  } = useAppointments();

  return (
    <Block data-testid="appointments">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="appointments-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="appointments-title"
      >
        Appointments
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
      >
        Upcoming visits and past visits.
      </ParagraphSmall>
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Appointments error"
        errorTestIdentifier="appointments-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        onTabChange={openTab}
        otherRequests={[recordSourceRequest]}
        tabs={tabs}
      >
        {(tab) => <AppointmentList tab={tab} onViewVisit={openVisit} />}
      </RecordListTabs>
      <AppointmentDialog
        appointment={openedVisit}
        patientName={fullName}
        onClose={closeVisit}
      />
    </Block>
  );
};

export default Appointments;
