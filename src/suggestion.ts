import type { ResultsView } from './filters.ts';
import { editDistance, normalizeCompanyNumber } from './search.ts';
import type { Company } from './types.ts';

/** A company number has 21 characters, so one edit gives 20 to 22. */
const NEAR_COMPANY_NUMBER = /^[A-Z0-9]{20,22}$/;

/**
 * Finds the company whose number is one typo away from a query that found
 * nothing. Returns null if no number, or more than one, is that close.
 */
export function suggestCompany(
  companies: readonly Company[],
  query: string | null,
  view: ResultsView,
): Company | null {
  if (query === null || view !== 'no_match') return null;

  const queryNumber = normalizeCompanyNumber(query);
  if (!NEAR_COMPANY_NUMBER.test(queryNumber)) return null;

  const candidates = companies.filter(
    (company) => editDistance(queryNumber, normalizeCompanyNumber(company.company_number)) === 1,
  );
  return candidates.length === 1 ? candidates[0] : null;
}
