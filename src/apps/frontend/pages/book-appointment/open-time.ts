import type { Appointment } from "@medplum/fhirtypes";
import type { Value } from "baseui/select";

import constant from "../../constants";
import { DATE_FORMAT } from "../../constants/date-format";

export interface OpenTimeChoice {
  appointment: Appointment;
  identifier: string;
  label: string;
}

export interface OpenTimeDay {
  day: string;
  times: OpenTimeChoice[];
}

const TIME_ZONE_NAME_PART = "timeZoneName";

const formatWith = (start: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(constant.LOCALE, options).format(new Date(start));

export const nameTimeZone = (start: string): string =>
  new Intl.DateTimeFormat(constant.LOCALE, DATE_FORMAT.TIME)
    .formatToParts(new Date(start))
    .find(({ type }) => type === TIME_ZONE_NAME_PART)?.value ?? "";

export const groupOpenTimes = (appointments: Appointment[]): OpenTimeDay[] => {
  const timesByDay = new Map<string, OpenTimeChoice[]>();
  const datedAppointments = appointments
    .filter((appointment): appointment is Appointment & { start: string } =>
      Boolean(appointment.start),
    )
    .sort(
      (first, second) => Date.parse(first.start) - Date.parse(second.start),
    );
  for (const appointment of datedAppointments) {
    const day = formatWith(appointment.start, DATE_FORMAT.WEEKDAY);
    const times = timesByDay.get(day) ?? [];
    if (!times.some(({ identifier }) => identifier === appointment.start)) {
      times.push({
        appointment,
        identifier: appointment.start,
        label: formatWith(appointment.start, DATE_FORMAT.CLOCK_TIME),
      });
    }
    timesByDay.set(day, times);
  }
  return [...timesByDay].map(([day, times]) => ({ day, times }));
};

export const findChosenOption = (options: Value, identifier: string): Value =>
  options.filter(({ id }) => id === identifier);

export const readChosenIdentifier = (value: Value): string =>
  String(value[0]?.id ?? "");
