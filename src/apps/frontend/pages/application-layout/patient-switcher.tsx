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
      <PatientListError
        isRetrying={isRetrying}
        onRetry={() => void retryPatientList()}
        retryButtonReference={retryButtonReference}
      />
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
