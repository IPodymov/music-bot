export function normalizeTrackText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\b(feat|ft)\.?\b/gu, "featuring")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

export function normalizeIsrc(value: string): string {
  return value.replace(/[^a-z\d]/giu, "").toUpperCase();
}

const versionPatterns: ReadonlyArray<readonly [string, RegExp]> = [
  ["remaster", /\bremaster(?:ed)?\b/iu],
  ["live", /\blive\b/iu],
  ["acoustic", /\bacoustic\b/iu],
  ["remix", /\bremix\b/iu],
  ["radio_edit", /\bradio\s+edit\b/iu],
  ["sped_up", /\bsped\s+up\b/iu],
  ["slowed", /\bslowed\b/iu],
  ["instrumental", /\binstrumental\b/iu],
];

export function trackVersionSignature(title: string): string {
  const normalized = normalizeTrackText(title);
  return versionPatterns
    .filter(([, pattern]) => pattern.test(normalized))
    .map(([name]) => name)
    .sort()
    .join("+");
}
