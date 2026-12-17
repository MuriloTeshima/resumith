/** Text comparison helpers for the fact checks. All of them are deterministic. */

const SYNONYMS: [RegExp, string][] = [
  [/\bjs\b/g, "javascript"],
  [/\bts\b/g, "typescript"],
  [/\bk8s\b/g, "kubernetes"],
  [/\bpostgres\b/g, "postgresql"],
  [/\bnode(?:\.?js)?\b/g, "nodejs"],
  [/\breact\.?js\b/g, "react"],
  [/\bvue\.?js\b/g, "vue"],
  [/\bnext\.?js\b/g, "nextjs"],
  [/\bgolang\b/g, "go"],
  [/\bamazon web services\b/g, "aws"],
  [/\bgoogle cloud(?: platform)?\b/g, "gcp"],
  [/\bfront[ -]end\b/g, "frontend"],
  [/\bback[ -]end\b/g, "backend"],
];

/** Lowercases, removes accents, and replaces known synonyms. */
export function canon(text: string): string {
  let t = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  // A dot before "js" would otherwise match twice, as in "node.js".
  for (const [re, to] of SYNONYMS) if (to !== "javascript") t = t.replace(re, to);
  return t.replace(/(?<!\.)\bjs\b/g, "javascript");
}

export function tokens(text: string): string[] {
  const raw = canon(text).match(/[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu) ?? [];
  return raw
    .map((t) => t.replace(/\.+$/, ""))
    .map((t) => (t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word search. Very short names such as "Go" and "R" must match case. */
export function containsTerm(text: string, term: string): boolean {
  if (term.length <= 2 && canon(term).length <= 2) {
    return new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?![\\p{L}\\p{N}+#])`, "u").test(text);
  }
  const t = tokens(term);
  return t.length > 0 && ` ${tokens(text).join(" ")} `.includes(` ${t.join(" ")} `);
}

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50,
};
const MULTIPLIERS: [RegExp, number][] = [
  [/^(k|mil|thousand)$/, 1e3],
  [/^(m|mi|mm|million|milhao|milhoes)$/, 1e6],
  [/^(b|bi|billion|bilhao|bilhoes)$/, 1e9],
];

export type Quantity = { value: number; unit: "" | "%" | "x"; currency: string; plus: boolean; raw: string };

/** Finds quantities. Digits inside names such as "S3" or "B2B" are not quantities. */
export function quantities(text: string): Quantity[] {
  const t = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[a-z]+/g, (w) => (Object.hasOwn(NUMBER_WORDS, w) ? String(NUMBER_WORDS[w]) : w));
  const re =
    /(?<![a-z0-9.,])(r\$|us\$|\$|€|£)?\s?(\d+(?:[.,]\d+)*)(?:\s?(%|(?:percent|por cento|thousand|million|billion|milhao|milhoes|bilhao|bilhoes|mil|mm|mi|bi|k|m|b|x)(?![a-z0-9])))?(\+)?/g;
  return [...t.matchAll(re)].map((m) => {
    const digits = m[2]!;
    const suffix = m[3] ?? "";
    const plain = /^\d{1,3}([.,]\d{3})+$/.test(digits) ? digits.replace(/[.,]/g, "") : digits.replace(",", ".");
    const mult = MULTIPLIERS.find(([r]) => r.test(suffix))?.[1] ?? 1;
    return {
      value: Number((Number.parseFloat(plain) * mult).toPrecision(12)),
      unit: /^(%|percent|por cento)$/.test(suffix) ? "%" : suffix === "x" ? "x" : "",
      currency: (m[1] ?? "").replace("us$", "$"),
      plus: m[4] === "+",
      raw: m[0].trim(),
    };
  });
}

export function unsupportedQuantities(claim: string, sources: string): string[] {
  const known = quantities(sources);
  return quantities(claim)
    .filter(
      (q) =>
        !known.some(
          (k) =>
            k.value === q.value &&
            k.unit === q.unit &&
            (!q.currency || q.currency === k.currency) &&
            (!q.plus || k.plus),
        ),
    )
    .map((q) => q.raw);
}

/**
 * Words that look like proper names. The first word of a sentence counts only
 * when it has an inner capital or a digit, because every sentence is capitalized.
 */
export function nameLike(text: string, strictOnly: boolean): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu)) {
    const word = m[0].replace(/\.+$/, "");
    if (!/\p{L}/u.test(word) || word.length < 2) continue;
    const strict = /.\p{Lu}/u.test(word) || (/\p{Lu}/u.test(word) && /\d/.test(word));
    const startsSentence = /(^|[.!?:•]\s+)$/.test(text.slice(0, m.index));
    if (strict || (!strictOnly && !startsSentence && /^\p{Lu}/u.test(word))) found.push(word);
  }
  return found;
}

/** Letters and digits only, for comparisons that must ignore layout. */
export const squash = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
