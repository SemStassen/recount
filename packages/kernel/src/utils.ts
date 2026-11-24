import * as uuid from "uuid";

export const generateUuid = uuid.v7;

// Preserves the 48-bit timestamp of `namespaceUuid` and fills the 74 random bits of UUIDv7 from a SHA-1 digest.
export const deriveUuid = (namespaceUuid: string, name: string): string => {
  const prefix = uuid.parse(namespaceUuid);
  const digest = uuid.parse(uuid.v5(name, namespaceUuid));
  const derived = new Uint8Array(16);

  derived.set(prefix.subarray(0, 6), 0);
  derived[6] = ((digest[6] ?? 0) % 16) + 0x70;
  derived[7] = digest[7] ?? 0;
  derived[8] = ((digest[8] ?? 0) % 64) + 0x80;
  derived.set(digest.subarray(9, 16), 9);

  return uuid.stringify(derived);
};

const englishPluralRules = new Intl.PluralRules("en-US");

export const plural = (
  count: number,
  forms: { readonly one: string; readonly other: string }
) => (englishPluralRules.select(count) === "one" ? forms.one : forms.other);
