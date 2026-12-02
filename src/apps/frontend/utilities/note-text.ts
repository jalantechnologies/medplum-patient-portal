import type { Annotation } from "@medplum/fhirtypes";

import type { HealthRecordNote } from "../types";
import { formatRecordDate } from "./fhir-text";

export const summarizeNote = ({
  authorReference,
  authorString,
  text,
  time,
}: Annotation): HealthRecordNote => ({
  author: authorReference?.display ?? authorString ?? "",
  date: formatRecordDate(time),
  text,
});
