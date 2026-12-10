import { Block } from "baseui/block";
import { Select, SIZE as SELECT_SIZE, type Option } from "baseui/select";
import type { FC } from "react";

import PatientListError from "./patient-list-error";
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
    hasPatientList,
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

  const patientListError =
    hasPatientListFailed || isRetrying ? (
      <PatientListError
        isRetrying={isRetrying}
        onRetry={() => void retryPatientList()}
        retryButtonReference={retryButtonReference}
      />
    ) : null;

  if (!hasPatientList && patientListError) {
    return patientListError;
  }
  if (options.length === 0) {
    return null;
  }
  return (
    <Block
      display="flex"
      flexWrap
      alignItems="center"
      gridColumnGap="scale300"
      gridRowGap="scale300"
    >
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
      {patientListError}
    </Block>
  );
};

export default PatientSwitcher;
