const SHADE_COUNT = 6;

const SOURCE_SHADE_INDEXES: Record<string, number> = {
  "Oak Dermatology": 0,
  "Harbor Laboratory": 1,
  "Maple Dental": 2,
  "Pine Family Clinic": 3,
  "Westside Primary Care": 4,
  "Cedar Urgent Care": 5,
};

const sumCharacterCodes = (text: string) =>
  [...text].reduce((sum, character) => sum + character.charCodeAt(0), 0);

const findShadeIndex = (source: string) =>
  SOURCE_SHADE_INDEXES[source] ?? sumCharacterCodes(source) % SHADE_COUNT;

export default findShadeIndex;
