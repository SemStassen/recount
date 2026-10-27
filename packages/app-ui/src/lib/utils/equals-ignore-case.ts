/** Compares strings like a person would: "acme" equals "Acme", but not "Ácme". */
export function equalsIgnoreCase(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) === 0;
}
