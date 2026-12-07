// Distinct non-empty lines, compared lowercased with spaces collapsed.
export function countUses(text: string): number {
  return new Set(text.split("\n").map((l) => l.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean)).size;
}
