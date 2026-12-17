// Match source lines, not visible DOM order. Both Obsidian views virtualize long notes.
export function tableIds(source: string): Map<number, string> {
  const lines = source.split(/\r?\n/);
  const counts = new Map<string, number>();
  const result = new Map<number, string>();
  for (let line = 0; line + 1 < lines.length; line++) {
    if (!lines[line].includes("|") || !/^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[line + 1])) continue;
    const header = lines[line].trim().replace(/^\||\|$/g, "").replace(/\s*\|\s*/g, "|").trim();
    let hash = 2166136261;
    for (let i = 0; i < header.length; i++) hash = Math.imul(hash ^ header.charCodeAt(i), 16777619);
    const key = (hash >>> 0).toString(36);
    const nth = counts.get(key) ?? 0;
    counts.set(key, nth + 1);
    result.set(line, key + "-" + nth);
  }
  return result;
}
