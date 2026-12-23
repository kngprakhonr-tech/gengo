export const MAX_LETTER_BREAKDOWN_GROUPS = 24;

export interface LetterBreakdownItem {
  ch: string;
  supported: boolean;
}

export interface LetterBreakdownAnalysis {
  items: LetterBreakdownItem[];
  unsupportedChars: string[];
  totalGroups: number;
  truncated: boolean;
  limit: number;
}

const SUPPORTED_GROUP_RE =
  /^(?:[A-Za-z0-9]|[ก-ฮะาำเ-ๅ๐-๙][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*)$/u;

/**
 * Text breakdown preview only (not a fingerspelling lesson).
 * Keeps Thai combining marks attached to their base character even on older phones.
 */
export function prepareLetters(input: string): LetterBreakdownItem[] {
  const groups =
    input
      .normalize('NFC')
      .trim()
      .replace(/\s+/gu, ' ')
      .match(/\s+|[^\s\p{M}]\p{M}*|\p{M}+/gu) ?? [];
  return groups.map((ch) => ({
    ch,
    supported: ch === ' ' || SUPPORTED_GROUP_RE.test(ch),
  }));
}

/**
 * Analyzes text for the Dictionary "แยกตัวอักษร" tool with deduplicated unknown
 * character feedback and an explicit group limit.
 */
export function analyzeLetterBreakdown(
  input: string,
  limit = MAX_LETTER_BREAKDOWN_GROUPS
): LetterBreakdownAnalysis {
  const all = prepareLetters(input);
  const safeLimit = Math.max(1, Math.floor(limit));
  const truncated = all.length > safeLimit;
  const items = truncated ? all.slice(0, safeLimit) : all;

  const seenUnsupported = new Set<string>();
  const unsupportedChars: string[] = [];
  for (const item of items) {
    if (!item.supported && !seenUnsupported.has(item.ch)) {
      seenUnsupported.add(item.ch);
      unsupportedChars.push(item.ch);
    }
  }

  return {
    items,
    unsupportedChars,
    totalGroups: all.length,
    truncated,
    limit: safeLimit,
  };
}
