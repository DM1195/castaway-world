// What the owner typed as a chance: "3/28", "1 in 6", "10.7%" or "0.107". Null when it is not one, or above 1.
// A bare number above 1 ("50") is null: the View asks for a % sign.
export function parseOdds(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/,/g, "");
  const ratio = t.match(/^(\d+(?:\.\d+)?)\s*(?:\/|in|out of)\s*(\d+(?:\.\d+)?)$/);
  if (ratio) {
    const a = Number(ratio[1]);
    const b = Number(ratio[2]);
    return b === 0 || a > b ? null : a / b;
  }
  const percent = t.match(/^(\d*\.?\d+)\s*%$/);
  if (percent) {
    const n = Number(percent[1]) / 100;
    return n > 1 ? null : n;
  }
  const bare = t.match(/^(\d*\.?\d+)$/);
  if (bare) {
    const n = Number(bare[1]);
    return n > 1 ? null : n;
  }
  return null;
}

// 0.1667 -> "16.7%"; under 1%: two significant digits, 0.000495 -> "0.050%".
export function percent(x: number): string {
  const v = x * 100;
  return v >= 1 ? `${v.toFixed(1)}%` : `${v.toPrecision(2)}%`;
}
