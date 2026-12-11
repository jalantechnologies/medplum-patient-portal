const SOURCE_SHADES = [
  "#000000",
  "#3A3A3A",
  "#A6A6A6",
  "#6B6B6B",
  "#D4D4D4",
  "#FFFFFF",
];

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

export const findShadeIndex = (source: string) =>
  SOURCE_SHADE_INDEXES[source] ??
  sumCharacterCodes(source) % SOURCE_SHADES.length;

const shadeSource = (source: string) => SOURCE_SHADES[findShadeIndex(source)];

export default shadeSource;
