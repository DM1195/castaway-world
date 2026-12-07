// Distinct lines of four words or more, compared lowercased with spaces collapsed.
export function countEffects(text: string): number {
  return new Set(text.split("\n").map((l) => l.trim().toLowerCase().replace(/\s+/g, " ")).filter((l) => l.split(" ").length >= 4)).size;
}
