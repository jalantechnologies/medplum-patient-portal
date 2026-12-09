import { Block } from "baseui/block";
import { Button, KIND, SIZE as BUTTON_SIZE } from "baseui/button";
import { Select, SIZE as SELECT_SIZE, type Option } from "baseui/select";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import usePatientSwitcher from "./patient-switcher.hook";

const SWITCHER_WIDTH = ["100%", "100%", "17.5rem"];

const labelPatientOption = ({ option }: { option: Option }) => (
  <Block as="span" data-testid={`patient-option-${option.id}`}>
    {option.label}
  </Block>
);

const PatientSwitcher: FC = () => {
  const {
    choosePatient,
    hasPatientListFailed,
    isPatientListLoading,
    isRetrying,
    options,
    retryButtonReference,
    retryPatientList,
    selectedOption,
    switcherControlReference,
    trackSwitcherBlur,
    trackSwitcherFocus,
  } = usePatientSwitcher();

  if (hasPatientListFailed || isRetrying) {
    return (
      <Block
        role="alert"
        display="flex"
        alignItems="center"
        gridColumnGap="scale300"
        data-testid="patient-switcher-error"
      >
        <ParagraphSmall margin="0" color="contentSecondary">
          Could not load the records you can open.
        </ParagraphSmall>
        <Button
          ref={retryButtonReference}
          kind={KIND.tertiary}
          size={BUTTON_SIZE.compact}
          isLoading={isRetrying}
          onClick={() => void retryPatientList()}
          data-testid="patient-switcher-retry"
        >
          Try again
        </Button>
      </Block>
    );
  }
  if (options.length === 0) {
    return null;
  }
  return (
    <Block
      width={SWITCHER_WIDTH}
      onFocus={trackSwitcherFocus}
      onBlur={trackSwitcherBlur}
    >
      <Select
        aria-label="Patient record"
        options={options}
        value={selectedOption ? [selectedOption] : []}
        getOptionLabel={labelPatientOption}
        size={SELECT_SIZE.compact}
        clearable={false}
        controlRef={switcherControlReference}
        isLoading={isPatientListLoading}
        onChange={({ option }) => option && choosePatient(String(option.id))}
        overrides={{
          Input: { props: { "data-testid": "patient-switcher" } },
          LoadingIndicator: {
            props: { "data-testid": "patient-switcher-loading" },
          },
        }}
      />
    </Block>
  );
};

export default PatientSwitcher;
