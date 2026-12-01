import { Block } from "baseui/block";
import { KIND as BUTTON_KIND } from "baseui/button";
import {
  Modal,
  ModalBody,
  ModalButton,
  ModalFooter,
  ModalHeader,
  ROLE,
  SIZE as MODAL_SIZE,
} from "baseui/modal";
import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import type { FC } from "react";

import { RecordDetail } from "../../components";
import type { Nullable } from "../../types";
import { omitRepeatedDetail } from "../../utilities";
import type { AppointmentSummary } from "./appointment-summary";

interface AppointmentDialogProperties {
  appointment: Nullable<AppointmentSummary>;
  onClose: () => void;
  patientName: string;
}

const AppointmentDialog: FC<AppointmentDialogProperties> = ({
  appointment,
  onClose,
  patientName,
}) => (
  <Modal
    isOpen={appointment !== null}
    onClose={onClose}
    role={ROLE.dialog}
    size={MODAL_SIZE.default}
    overrides={{
      Dialog: {
        props: {
          "aria-label": "Appointment details",
          "data-testid": "appointment-dialog",
        },
      },
    }}
  >
    {appointment ? (
      <>
        <ModalHeader>Appointment details</ModalHeader>
        <ModalBody>
          <Tag
            closeable={false}
            kind={TAG_KIND.neutral}
            size={TAG_SIZE.small}
            overrides={{
              Root: { props: { "data-testid": "appointment-status" } },
            }}
          >
            {appointment.status}
          </Tag>
          <Block
            as="dl"
            display="grid"
            gridTemplateColumns="2fr 3fr"
            gridGap="scale600"
            marginTop="scale600"
            marginBottom="0"
            data-testid="appointment-details"
          >
            <RecordDetail label="Patient" value={patientName} />
            <RecordDetail label="Visit" value={appointment.title} />
            <RecordDetail label="When" value={appointment.when} />
            <RecordDetail label="Provider" value={appointment.clinician} />
            <RecordDetail label="Clinic" value={appointment.clinic} />
            <RecordDetail
              label="Location"
              value={omitRepeatedDetail(
                appointment.address,
                appointment.clinic,
              )}
            />
            <RecordDetail label="Preparation" value={appointment.preparation} />
          </Block>
        </ModalBody>
        <ModalFooter>
          <ModalButton
            kind={BUTTON_KIND.tertiary}
            onClick={onClose}
            data-testid="appointment-close"
          >
            Close
          </ModalButton>
        </ModalFooter>
      </>
    ) : null}
  </Modal>
);

export default AppointmentDialog;
