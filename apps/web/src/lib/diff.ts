export type Part = { text: string; added: boolean };

/** Marks the words of `after` that are not in `before`, using the longest common subsequence. */
export function addedWords(before: string, after: string): Part[] {
  const split = (s: string) => s.split(/(\s+)/).filter(Boolean);
  const key = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%+#]+$/gu, "");
  const a = split(before).map(key).filter(Boolean);
  const words = split(after);
  const b = words.map(key);
  const length = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      length[i]![j] = a[i] === b[j] ? length[i + 1]![j + 1]! + 1 : Math.max(length[i + 1]![j]!, length[i]![j + 1]!);
    }
  }
  const parts: Part[] = [];
  let i = 0;
  words.forEach((text, j) => {
    while (i < a.length && a[i] !== b[j] && length[i + 1]![j]! >= length[i]![j + 1]! && length[i + 1]![j]! > 0) i++;
    const kept = i < a.length && a[i] === b[j];
    if (kept) i++;
    // Spaces and lone punctuation follow the word before them.
    const added = b[j] ? !kept : (parts.at(-1)?.added ?? false);
    const last = parts.at(-1);
    if (last?.added === added) last.text += text;
    else parts.push({ text, added });
  });
  return parts;
}
