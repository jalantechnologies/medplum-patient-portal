import { Banner, KIND } from "baseui/banner";
import { FormControl } from "baseui/form-control";
import { Select, type ImperativeMethods } from "baseui/select";
import { ParagraphSmall } from "baseui/typography";
import type { FC, RefObject } from "react";

import {
  findChosenOption,
  nameTimeZone,
  readChosenIdentifier,
  type OpenTimeDay,
} from "./open-time";

interface OpenTimeFieldProperties {
  hasOpenTimesFailed: boolean;
  onChooseOpenTime: (identifier: string) => void;
  onRetryOpenTimes: () => void;
  openTimeDays: OpenTimeDay[] | null;
  openTimeIdentifier: string;
  timeError: string;
  timeInputReference: RefObject<ImperativeMethods | null>;
}

const toOpenTimeOptions = (openTimeDays: OpenTimeDay[]) =>
  Object.fromEntries(
    openTimeDays.map(({ day, times }) => [
      day,
      times.map(({ identifier, label }) => ({
        id: identifier,
        label: `${day} · ${label}`,
      })),
    ]),
  );

const nameTimeField = (openTimeDays: OpenTimeDay[] | null): string => {
  const firstOpenTime = openTimeDays?.[0]?.times[0];
  return firstOpenTime
    ? `Time (${nameTimeZone(firstOpenTime.identifier)})`
    : "Time";
};

interface OpenTimesErrorProperties {
  onRetry: () => void;
}

const OpenTimesError: FC<OpenTimesErrorProperties> = ({ onRetry }) => (
  <Banner
    kind={KIND.negative}
    action={{ label: "Try again", onClick: onRetry }}
    overrides={{
      Root: {
        props: {
          role: "alert",
          "aria-label": "Open times error",
          "data-testid": "booking-open-times-error",
        },
      },
    }}
  >
    Could not load the open times.
  </Banner>
);

const OpenTimeField: FC<OpenTimeFieldProperties> = ({
  hasOpenTimesFailed,
  onChooseOpenTime,
  onRetryOpenTimes,
  openTimeDays,
  openTimeIdentifier,
  timeError,
  timeInputReference,
}) => {
  const openTimeOptions = toOpenTimeOptions(openTimeDays ?? []);
  const timeLabel = nameTimeField(openTimeDays);

  return (
    <>
      {hasOpenTimesFailed ? (
        <OpenTimesError onRetry={onRetryOpenTimes} />
      ) : null}
      <FormControl
        label={timeLabel}
        htmlFor="booking-time"
        caption={timeError}
        error={Boolean(timeError)}
        overrides={{
          Caption: { props: { "data-testid": "booking-time-error" } },
        }}
      >
        <Select
          id="booking-time"
          aria-label={timeLabel}
          options={openTimeOptions}
          value={findChosenOption(
            Object.values(openTimeOptions).flat(),
            openTimeIdentifier,
          )}
          clearable={false}
          controlRef={timeInputReference}
          error={Boolean(timeError)}
          isLoading={openTimeDays === null && !hasOpenTimesFailed}
          placeholder="Choose a time"
          onChange={({ value }) =>
            onChooseOpenTime(readChosenIdentifier(value))
          }
          overrides={{
            ControlContainer: { props: { "data-testid": "booking-time" } },
            Input: { props: { "aria-invalid": Boolean(timeError) } },
          }}
        />
      </FormControl>
      {openTimeDays?.length === 0 ? (
        <ParagraphSmall data-testid="booking-no-open-times">
          No open times in the next two weeks. Choose another kind of visit, or
          another clinician.
        </ParagraphSmall>
      ) : null}
    </>
  );
};

export default OpenTimeField;
