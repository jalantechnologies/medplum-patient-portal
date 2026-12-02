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
import { ParagraphMedium } from "baseui/typography";
import type { FC } from "react";

import { HealthRecordNoteParagraph, RecordDetail } from "../../components";
import type { CarePlanSummary, Nullable } from "../../types";
import { omitRepeatedDetail } from "../../utilities";

interface CarePlanDialogProperties {
  carePlan: Nullable<CarePlanSummary>;
  onClose: () => void;
  patientName: string;
}

interface CarePlanDialogBodyProperties {
  carePlan: CarePlanSummary;
  patientName: string;
}

const CarePlanDialogBody: FC<CarePlanDialogBodyProperties> = ({
  carePlan,
  patientName,
}) => (
  <ModalBody>
    <Tag
      closeable={false}
      kind={TAG_KIND.neutral}
      size={TAG_SIZE.small}
      overrides={{
        Root: { props: { "data-testid": "care-plan-status" } },
      }}
    >
      {carePlan.status}
    </Tag>
    {carePlan.description ? (
      <ParagraphMedium whiteSpace="pre-line">
        {carePlan.description}
      </ParagraphMedium>
    ) : null}
    {carePlan.notes.map((note, index) => (
      <HealthRecordNoteParagraph key={index} note={note} />
    ))}
    <Block
      as="dl"
      display="grid"
      gridTemplateColumns="2fr 3fr"
      gridGap="scale600"
      marginTop="scale600"
      marginBottom="0"
      data-testid="care-plan-details"
    >
      <RecordDetail label="Patient" value={patientName} />
      <RecordDetail label="Source" value={carePlan.source} />
      <RecordDetail label="Plan dates" value={carePlan.period} />
      <RecordDetail label="Recorded" value={carePlan.recorded} />
      <RecordDetail label="Received" value={carePlan.received} />
      <RecordDetail
        label="Author"
        value={omitRepeatedDetail(carePlan.author, carePlan.source)}
      />
    </Block>
  </ModalBody>
);

const CarePlanDialog: FC<CarePlanDialogProperties> = ({
  carePlan,
  onClose,
  patientName,
}) => (
  <Modal
    isOpen={carePlan !== null}
    onClose={onClose}
    role={ROLE.dialog}
    size={MODAL_SIZE.default}
    overrides={{
      Dialog: {
        props: {
          "aria-label": carePlan?.title,
          "data-testid": "care-plan-dialog",
        },
      },
    }}
  >
    {carePlan ? (
      <>
        <ModalHeader>{carePlan.title}</ModalHeader>
        <CarePlanDialogBody carePlan={carePlan} patientName={patientName} />
        <ModalFooter>
          <ModalButton
            kind={BUTTON_KIND.tertiary}
            onClick={onClose}
            data-testid="care-plan-close"
          >
            Close
          </ModalButton>
        </ModalFooter>
      </>
    ) : null}
  </Modal>
);

export default CarePlanDialog;
