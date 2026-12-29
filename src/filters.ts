import { hasOnlyOptionalWords, isEmptyQuery, isTooLong, type SearchMatch } from './search.ts';
import type { Company } from './types.ts';

/** null means "All": no restriction. */
export interface Filters {
  state: string | null;
  status: string | null;
}

export const NO_FILTERS: Filters = { state: null, status: null };

export type ResultsView =
  | 'not_searched'
  | 'blank_query'
  | 'too_long'
  | 'common_words'
  | 'no_match'
  | 'hidden_by_filters'
  | 'results';

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function listFilterOptions(companies: readonly Company[]): {
  states: string[];
  statuses: string[];
} {
  return {
    states: sortedUnique(companies.map((company) => company.state)),
    statuses: sortedUnique(companies.map((company) => company.status)),
  };
}

export function hasActiveFilter(filters: Filters): boolean {
  return filters.state !== null || filters.status !== null;
}

/** Narrows finished search results. Order, match types and labels are left as they are. */
export function filterMatches(matches: readonly SearchMatch[], filters: Filters): SearchMatch[] {
  return matches.filter(
    ({ company }) =>
      (filters.state === null || company.state === filters.state) &&
      (filters.status === null || company.status === filters.status),
  );
}

/**
 * Chooses what to show for the submitted query. Filters are only blamed when
 * the search itself found something.
 */
export function chooseResultsView(
  query: string | null,
  foundCount: number,
  visibleCount: number,
): ResultsView {
  if (query === null) return 'not_searched';
  if (isTooLong(query)) return 'too_long';
  if (isEmptyQuery(query)) return 'blank_query';
  if (foundCount === 0) return hasOnlyOptionalWords(query) ? 'common_words' : 'no_match';
  return visibleCount === 0 ? 'hidden_by_filters' : 'results';
}

export function describeHiddenMatches(hiddenCount: number, filters: Filters): string {
  const activeFilters: string[] = [];
  if (filters.state !== null) activeFilters.push(`State: ${filters.state}`);
  if (filters.status !== null) activeFilters.push(`Status: ${filters.status}`);

  const hidden = hiddenCount === 1 ? '1 match is hidden' : `${hiddenCount} matches are hidden`;
  const filterWord = activeFilters.length === 1 ? 'filter' : 'filters';
  return `${hidden} by your ${filterWord} (${activeFilters.join(', ')}). Clear filters to show ${
    hiddenCount === 1 ? 'it' : 'them'
  }.`;
}
