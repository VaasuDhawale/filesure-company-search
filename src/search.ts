import type { Company } from './types.ts';

export type MatchType = 'company_number' | 'current_name' | 'former_name';

export interface SearchMatch {
  company: Company;
  matchType: MatchType;
}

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

function compareMatches(a: SearchMatch, b: SearchMatch): number {
  const formerOrder =
    Number(a.matchType === 'former_name') - Number(b.matchType === 'former_name');
  if (formerOrder !== 0) return formerOrder;

  const activeOrder =
    Number(a.company.status !== 'Active') - Number(b.company.status !== 'Active');
  if (activeOrder !== 0) return activeOrder;

  if (a.company.company_number < b.company.company_number) return -1;
  if (a.company.company_number > b.company.company_number) return 1;
  return 0;
}

/**
 * Exact search only. Returns every matching company once, with current-name
 * matches before former-name matches, then Active first, then by company number.
 */
export function searchCompanies(companies: readonly Company[], query: string): SearchMatch[] {
  if (isEmptyQuery(query)) return [];

  const queryNumber = normalizeCompanyNumber(query);
  const queryName = normalizeName(query);
  const matches: SearchMatch[] = [];

  for (const company of companies) {
    if (normalizeCompanyNumber(company.company_number) === queryNumber) {
      matches.push({ company, matchType: 'company_number' });
    } else if (normalizeName(company.name) === queryName) {
      matches.push({ company, matchType: 'current_name' });
    } else if (company.old_name !== null && normalizeName(company.old_name) === queryName) {
      matches.push({ company, matchType: 'former_name' });
    }
  }

  return matches.sort(compareMatches);
}
