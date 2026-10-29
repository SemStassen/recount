import * as uuid from "uuid";

export const generateUuid = uuid.v7;

const englishPluralRules = new Intl.PluralRules("en-US");

export const plural = (
  count: number,
  forms: { readonly one: string; readonly other: string }
) => (englishPluralRules.select(count) === "one" ? forms.one : forms.other);
