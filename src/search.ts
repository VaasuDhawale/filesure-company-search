import type { Company } from './types.ts';

export type MatchType = 'company_number' | 'current_name' | 'former_name';

/** "partial" matches need no edits; "typo" matches need at least one. */
export type Closeness = 'exact' | 'partial' | 'typo';

export interface SearchMatch {
  company: Company;
  matchType: MatchType;
  closeness: Closeness;
}

interface NameScore {
  matchType: 'current_name' | 'former_name';
  edits: number;
  optionalDifferences: number;
}

/** Query words that never exclude a company and only affect ranking. */
const OPTIONAL_WORDS = new Set(['private', 'limited', 'india']);

export function normalizeCompanyNumber(value: string): string {
  return value.toUpperCase().replace(/[\s-]+/g, '');
}

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((word) => {
      if (word === 'pvt') return 'private';
      if (word === 'ltd') return 'limited';
      return word;
    })
    .join(' ');
}

/** True when the query has no letters or digits: empty, spaces only or punctuation only. */
export function isEmptyQuery(query: string): boolean {
  return normalizeName(query) === '';
}

function isCoreWord(word: string): boolean {
  return !OPTIONAL_WORDS.has(word);
}

/**
 * True when the query has words, but each one is an optional word or a short or
 * misspelled form of one, so none can tell companies apart.
 */
export function hasOnlyOptionalWords(query: string): boolean {
  if (isEmptyQuery(query)) return false;

  return normalizeName(query)
    .split(' ')
    .every((word) =>
      [...OPTIONAL_WORDS].some((optionalWord) => Number.isFinite(wordEdits(word, optionalWord))),
    );
}

function compareCompanies(a: Company, b: Company): number {
  const activeOrder = Number(a.status !== 'Active') - Number(b.status !== 'Active');
  if (activeOrder !== 0) return activeOrder;

  if (a.company_number < b.company_number) return -1;
  if (a.company_number > b.company_number) return 1;
  return 0;
}

function compareNameTypes(a: MatchType, b: MatchType): number {
  return Number(a === 'former_name') - Number(b === 'former_name');
}

function findExactMatches(companies: readonly Company[], query: string): SearchMatch[] {
  const queryNumber = normalizeCompanyNumber(query);
  const queryName = normalizeName(query);
  const matches: SearchMatch[] = [];

  for (const company of companies) {
    if (normalizeCompanyNumber(company.company_number) === queryNumber) {
      matches.push({ company, matchType: 'company_number', closeness: 'exact' });
    } else if (normalizeName(company.name) === queryName) {
      matches.push({ company, matchType: 'current_name', closeness: 'exact' });
    } else if (company.old_name !== null && normalizeName(company.old_name) === queryName) {
      matches.push({ company, matchType: 'former_name', closeness: 'exact' });
    }
  }

  return matches.sort(
    (a, b) =>
      compareNameTypes(a.matchType, b.matchType) || compareCompanies(a.company, b.company),
  );
}

/**
 * Optimal string alignment distance: an insertion, deletion, substitution or
 * swap of two adjacent letters each counts as one edit.
 */
export function editDistance(a: string, b: string): number {
  const from = [...a];
  const to = [...b];
  const rows = from.map((_, i) => [i + 1]);
  rows.unshift([0, ...to.map((_, j) => j + 1)]);

  for (let i = 1; i <= from.length; i += 1) {
    for (let j = 1; j <= to.length; j += 1) {
      const substitution = from[i - 1] === to[j - 1] ? 0 : 1;
      let edits = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + substitution,
      );
      if (i > 1 && j > 1 && from[i - 1] === to[j - 2] && from[i - 2] === to[j - 1]) {
        edits = Math.min(edits, rows[i - 2][j - 2] + 1);
      }
      rows[i][j] = edits;
    }
  }

  return rows[from.length][to.length];
}

function editLimit(queryWord: string): number {
  const { length } = [...queryWord];
  if (length <= 3) return 0;
  if (length <= 7) return 1;
  return 2;
}

/** Edits needed to match one query word to one name word, or Infinity if they do not match. */
function wordEdits(queryWord: string, nameWord: string): number {
  if (nameWord.startsWith(queryWord)) return 0;
  if (/\p{N}/u.test(queryWord) || /\p{N}/u.test(nameWord)) return Infinity;

  const limit = editLimit(queryWord);
  if (limit === 0) return Infinity;
  const edits = editDistance(queryWord, nameWord);
  return edits <= limit ? edits : Infinity;
}

/**
 * Lowest total edits that pairs every core word with a different name word, or
 * Infinity. At least one pair must use a core name word, so a misspelled
 * "limited" on its own does not match every company.
 */
function fewestEdits(
  coreWords: readonly string[],
  nameWords: readonly string[],
  hasCorePair = false,
): number {
  if (coreWords.length > nameWords.length) return Infinity;

  const [coreWord, ...otherCoreWords] = coreWords;
  if (coreWord === undefined) return hasCorePair ? 0 : Infinity;

  let fewest = Infinity;
  nameWords.forEach((nameWord, index) => {
    const edits = wordEdits(coreWord, nameWord);
    if (edits < fewest) {
      const otherNameWords = nameWords.filter((_, otherIndex) => otherIndex !== index);
      const nextHasCorePair = hasCorePair || isCoreWord(nameWord);
      fewest = Math.min(
        fewest,
        edits + fewestEdits(otherCoreWords, otherNameWords, nextHasCorePair),
      );
    }
  });
  return fewest;
}

function countOptionalDifferences(
  queryWords: readonly string[],
  nameWords: readonly string[],
): number {
  let differences = 0;
  if (queryWords.includes('india') !== nameWords.includes('india')) {
    differences += 1;
  }
  if (
    (queryWords.includes('private') || queryWords.includes('limited')) &&
    queryWords.includes('private') !== nameWords.includes('private')
  ) {
    differences += 1;
  }
  return differences;
}

function compareScores(a: NameScore, b: NameScore): number {
  return (
    a.edits - b.edits ||
    compareNameTypes(a.matchType, b.matchType) ||
    a.optionalDifferences - b.optionalDifferences
  );
}

function findCloseMatches(companies: readonly Company[], query: string): SearchMatch[] {
  const queryWords = normalizeName(query).split(' ');
  const coreWords = queryWords.filter(isCoreWord);
  if (coreWords.length === 0) return [];

  function scoreName(name: string, matchType: NameScore['matchType']): NameScore {
    const nameWords = normalizeName(name).split(' ');
    return {
      matchType,
      edits: fewestEdits(coreWords, nameWords),
      optionalDifferences: countOptionalDifferences(queryWords, nameWords),
    };
  }

  const scored: Array<{ company: Company; score: NameScore }> = [];
  for (const company of companies) {
    // Each name is scored on its own, so words are never combined across the two names.
    const scores = [scoreName(company.name, 'current_name')];
    if (company.old_name !== null) {
      scores.push(scoreName(company.old_name, 'former_name'));
    }
    const [score] = scores.sort(compareScores);
    if (Number.isFinite(score.edits)) {
      scored.push({ company, score });
    }
  }

  return scored
    .sort((a, b) => compareScores(a.score, b.score) || compareCompanies(a.company, b.company))
    .map(({ company, score }) => ({
      company,
      matchType: score.matchType,
      closeness: score.edits === 0 ? 'partial' : 'typo',
    }));
}

/**
 * Returns exact matches if there are any, otherwise partial and typo-tolerant
 * name matches. Each company appears once, and input order never matters.
 */
export function searchCompanies(companies: readonly Company[], query: string): SearchMatch[] {
  if (isEmptyQuery(query)) return [];

  const exactMatches = findExactMatches(companies, query);
  return exactMatches.length > 0 ? exactMatches : findCloseMatches(companies, query);
}
