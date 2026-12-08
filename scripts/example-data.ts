import {
  crawlTypedValue,
  formatFamilyName,
  formatGivenName,
  formatHumanName,
  indexStructureDefinitionBundle,
  type InviteRequest,
  isOk,
  isResource,
  isResourceWithId,
  normalizeErrorString,
  PropertyType,
  toTypedValue,
  type TypedValue,
  type TypedValueWithPath,
  type WithId,
} from "@medplum/core";
import { readJson } from "@medplum/definitions";
import type { Bundle, Patient } from "@medplum/fhirtypes";
import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";

import {
  CONTACT_POINT_SYSTEM,
  RESOURCE_TYPE,
  STRUCTURE_DEFINITION_FILES,
} from "../src/apps/frontend/constants/fhir.ts";

export type PatientName = Pick<InviteRequest, "firstName" | "lastName">;

export interface ExampleBundle {
  bundle: Bundle;
  filePath: string;
}

const PROJECT_FOLDER = join(import.meta.dirname, "..");
const EXAMPLE_FOLDER = "data/example";
const DEPENDENT_FOLDER = "data/example/dependents";
const BUNDLE_FILE_EXTENSION = ".json";
const DATE_TYPES = new Set<string>([
  PropertyType.date,
  PropertyType.dateTime,
  PropertyType.instant,
]);
const SOURCES_TIME_ZONE = "America/Chicago";
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export const indexFhirDefinitions = (): void => {
  for (const fileName of STRUCTURE_DEFINITION_FILES) {
    indexStructureDefinitionBundle(readJson(fileName) as Bundle);
  }
};

export const parseExampleBundle = (
  filePath: string,
  content: string,
): ExampleBundle => {
  try {
    return { bundle: JSON.parse(content) as Bundle, filePath };
  } catch (error) {
    throw new Error(
      `${filePath} is not valid JSON: ${normalizeErrorString(error)}`,
      { cause: error },
    );
  }
};

const readExampleBundle = async (
  folder: string,
  fileName: string,
): Promise<ExampleBundle> => {
  const filePath = join(folder, fileName);
  const content = await readFile(join(PROJECT_FOLDER, filePath), "utf8");
  return parseExampleBundle(filePath, content);
};

const readBundlesIn = async (folder: string): Promise<ExampleBundle[]> => {
  const fileNames = (await readdir(join(PROJECT_FOLDER, folder)))
    .filter((fileName) => extname(fileName) === BUNDLE_FILE_EXTENSION)
    .sort();
  return Promise.all(
    fileNames.map((fileName) => readExampleBundle(folder, fileName)),
  );
};

export const readExampleBundles = (): Promise<ExampleBundle[]> =>
  readBundlesIn(EXAMPLE_FOLDER);

export const readDependentBundles = (): Promise<ExampleBundle[]> =>
  readBundlesIn(DEPENDENT_FOLDER);

const moveDate = (value: string, days: number): string => {
  if (DAY_PATTERN.test(value)) {
    return Temporal.PlainDate.from(value).add({ days }).toString();
  }
  if (CLOCK_TIME_PATTERN.test(value)) {
    return Temporal.Instant.from(value)
      .toZonedDateTimeISO(SOURCES_TIME_ZONE)
      .add({ days })
      .toString({ timeZoneName: "never" });
  }
  throw new Error(
    `${value} cannot move by days: it needs a year, a month and a day, and a time needs its seconds and its offset from UTC.`,
  );
};

const countDaysTo = (timestamp: string, day: Temporal.PlainDate): number =>
  Temporal.Instant.from(timestamp)
    .toZonedDateTimeISO(SOURCES_TIME_ZONE)
    .toPlainDate()
    .until(day).days;

export const isDate = ({ type, value }: TypedValue): boolean =>
  DATE_TYPES.has(type) &&
  (typeof value === "string" || value instanceof String);

const moveDatesOfProperty = (
  parent: TypedValueWithPath,
  key: string,
  propertyValues: (TypedValueWithPath | TypedValueWithPath[])[],
  days: number,
): void => {
  for (const propertyValue of propertyValues) {
    if (Array.isArray(propertyValue)) {
      propertyValue.forEach((element, index) => {
        if (isDate(element)) {
          parent.value[key][index] = moveDate(String(element.value), days);
        }
      });
    } else if (isDate(propertyValue)) {
      parent.value[key] = moveDate(String(propertyValue.value), days);
    }
  }
};

export const moveDatesToDay = (
  bundle: Bundle,
  day: Temporal.PlainDate,
): Bundle => {
  if (!bundle.timestamp) {
    throw new Error("The example bundle needs a timestamp to move dates from.");
  }
  const days = countDaysTo(bundle.timestamp, day);
  const movedBundle = structuredClone(bundle);
  crawlTypedValue(
    toTypedValue(movedBundle),
    {
      visitProperty: (parent, key, _path, propertyValues) =>
        moveDatesOfProperty(parent, key, propertyValues, days),
    },
    { skipMissingProperties: true },
  );
  return movedBundle;
};

const findBundlePatient = (bundle: Bundle): Patient | undefined =>
  bundle.entry
    ?.map(({ resource }) => resource)
    .find((resource) => isResource<Patient>(resource, RESOURCE_TYPE.PATIENT));

export const readPatientName = (bundle: Bundle): PatientName => {
  const [name] = findBundlePatient(bundle)?.name ?? [];
  if (!name?.given?.length || !name.family) {
    throw new Error(
      "The example patient needs a given and a family name: Medplum's invite asks for both.",
    );
  }
  return { firstName: formatGivenName(name), lastName: formatFamilyName(name) };
};

const describePatient = (patient: Patient | undefined): string => {
  const [name] = patient?.name ?? [];
  return name
    ? `Example patient ${formatHumanName(name)}`
    : "The example patient";
};

export const readPatientEmail = (bundle: Bundle): string => {
  const patient = findBundlePatient(bundle);
  const emails = (patient?.telecom ?? []).filter(
    ({ system }) => system === CONTACT_POINT_SYSTEM.EMAIL,
  );
  if (emails.length > 1) {
    throw new Error(
      `${describePatient(patient)} has ${emails.length} emails in the telecom of their record, so the loader cannot tell which one their account signs in with. Keep only that one.`,
    );
  }
  const [email] = emails;
  if (!email?.value) {
    throw new Error(
      `${describePatient(patient)} needs an email in the telecom of their record: their account signs in with it.`,
    );
  }
  return email.value;
};

export const readContactEmail = (bundle: Bundle): string => {
  const patient = findBundlePatient(bundle);
  const emails = (patient?.contact ?? [])
    .flatMap(({ telecom = [] }) => telecom)
    .filter(({ system }) => system === CONTACT_POINT_SYSTEM.EMAIL);
  const [email] = emails;
  if (emails.length !== 1 || !email.value) {
    throw new Error(
      `${describePatient(patient)} needs one email among the contacts of their record: the account with that email opens their record.`,
    );
  }
  return email.value;
};

export const assertEveryEntrySucceeded = (response: Bundle): void => {
  const failures = (response.entry ?? [])
    .map(({ response: entryResponse }) => entryResponse?.outcome)
    .filter((outcome) => outcome !== undefined && !isOk(outcome))
    .map((outcome) => normalizeErrorString(outcome));
  if (failures.length > 0) {
    throw new Error(
      `Medplum refused part of the example data: ${failures.join("; ")}`,
    );
  }
};

export const findPatient = (response: Bundle): WithId<Patient> => {
  const patient = response.entry
    ?.map(({ resource }) => resource)
    .find((resource) =>
      isResourceWithId<Patient>(resource, RESOURCE_TYPE.PATIENT),
    );
  if (!patient) {
    throw new Error("Medplum's response holds no patient.");
  }
  return patient;
};
