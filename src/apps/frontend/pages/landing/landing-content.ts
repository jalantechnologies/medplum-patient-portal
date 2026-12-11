export const REPOSITORY_ADDRESS =
  "https://github.com/jalantechnologies/medplum-patient-portal";

export const EXAMPLE_SOURCES = [
  "Oak Dermatology",
  "Harbor Laboratory",
  "Maple Dental",
  "Pine Family Clinic",
];

export const EXAMPLE_RECORDS = [
  { kind: "Care plan", source: "Oak Dermatology" },
  { kind: "Test result", source: "Harbor Laboratory" },
  { kind: "Dental visit", source: "Maple Dental" },
  { kind: "Immunization", source: "Pine Family Clinic" },
];

export const DEVELOPER_STEPS = [
  { command: "npm install", purpose: "Install dependencies" },
  {
    command: "cp .env.example .env.local",
    purpose: "Point it at your Medplum project",
  },
  { command: "npm run serve", purpose: "Open the portal" },
];

export const DEVELOPER_LINKS = [
  { title: "The code", address: REPOSITORY_ADDRESS },
  {
    title: "The README's steps",
    address: `${REPOSITORY_ADDRESS}#getting-started`,
  },
  {
    title: "Apache License 2.0",
    address: `${REPOSITORY_ADDRESS}/blob/main/LICENSE`,
  },
  { title: "Medplum", address: "https://github.com/medplum/medplum" },
];

export const TOUR_INTERVAL_MILLISECONDS = 4200;

export const COPIED_STATUS_MILLISECONDS = 1600;

export const readInitials = (name: string) =>
  name
    .split(" ")
    .map((word) => word[0])
    .join("");
