/** Text preview only. Keep combining marks with their base even on older phones. */
export function prepareLetters(input: string) {
  const groups = input.normalize('NFC').trim().replace(/\s+/gu, ' ')
    .match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
  return groups.map(ch => ({
    ch,
    supported:
      ch === ' ' ||
      /^(?:[A-Za-z0-9]|[ก-ฮะาำเ-ๅ๐-๙][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*)$/u.test(ch),
  }));
}
