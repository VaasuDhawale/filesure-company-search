import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import {
  chooseResultsView,
  describeHiddenMatches,
  filterMatches,
  hasActiveFilter,
  listFilterOptions,
  NO_FILTERS,
  type Filters,
} from '../src/filters.ts';
import { searchCompanies, type SearchMatch } from '../src/search.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

const A = 'U96072WB1993PTC127811'; // Westbrooke Infra Private Limited, West Bengal, Active
const B = 'U25671UP2001PTC181378'; // Westbrooke Infra India Private Limited, Uttar Pradesh, Active

const JALDHARA = 'Jaldhara Healthcare Private Limited';
const ALL_JALDHARA = [
  ['U44194RJ1995PTC142881', 'current_name', 'exact'],
  ['U68183UP1994PTC132058', 'current_name', 'exact'],
  ['U93293UP1990PTC158225', 'current_name', 'exact'],
  ['U18346GJ2013PTC126030', 'former_name', 'exact'],
];

function describeMatches(matches: SearchMatch[]): string[][] {
  return matches.map(({ company, matchType, closeness }) => [
    company.company_number,
    matchType,
    closeness,
  ]);
}

/** Searches every company first, then filters, as the page does. */
function run(query: string, state: string | null, status: string | null) {
  const found = searchCompanies(companies, query);
  const visible = filterMatches(found, { state, status });
  return {
    found: found.length,
    visible: describeMatches(visible),
    view: chooseResultsView(query, found.length, visible.length),
  };
}

describe('exact shared name with filters', () => {
  it.each([
    ['case 1', null, null, ALL_JALDHARA],
    ['case 2', 'Uttar Pradesh', null, [ALL_JALDHARA[1], ALL_JALDHARA[2]]],
    ['case 3', null, 'Active', [ALL_JALDHARA[0], ALL_JALDHARA[1]]],
    ['case 4', 'Uttar Pradesh', 'Active', [ALL_JALDHARA[1]]],
    ['case 5', null, 'Amalgamated', [ALL_JALDHARA[3]]],
  ])('%s: state %j, status %j', (_, state, status, visible) => {
    expect(run(JALDHARA, state, status)).toEqual({ found: 4, visible, view: 'results' });
  });

  it('case 6: filters hide every match', () => {
    expect(run(JALDHARA, 'Uttar Pradesh', 'Amalgamated')).toEqual({
      found: 4,
      visible: [],
      view: 'hidden_by_filters',
    });
  });

  it('case 20: resetting case 6 restores case 1', () => {
    expect(run(JALDHARA, NO_FILTERS.state, NO_FILTERS.status)).toEqual({
      found: 4,
      visible: ALL_JALDHARA,
      view: 'results',
    });
  });
});

describe('partial, typo and exact matches with filters', () => {
  it('case 7: partial match narrowed by state', () => {
    expect(run('Westbrooke Infra', 'Uttar Pradesh', null)).toEqual({
      found: 2,
      visible: [[B, 'current_name', 'partial']],
      view: 'results',
    });
  });

  it('case 8: a filter that hides nothing', () => {
    expect(run('Westbrooke Infra', null, 'Active')).toEqual({
      found: 2,
      visible: [
        [A, 'current_name', 'partial'],
        [B, 'current_name', 'partial'],
      ],
      view: 'results',
    });
  });

  it('case 9: partial matches all hidden', () => {
    expect(run('Westbrooke Infra', null, 'Strike Off')).toEqual({
      found: 2,
      visible: [],
      view: 'hidden_by_filters',
    });
  });

  it('case 10: typo match keeps its label', () => {
    expect(run('Westbroke Infra', 'Uttar Pradesh', null)).toEqual({
      found: 2,
      visible: [[B, 'current_name', 'typo']],
      view: 'results',
    });
  });

  it('case 11: typo in a former name keeps both labels', () => {
    expect(run('Rangolia Infra', 'Uttar Pradesh', 'Active')).toEqual({
      found: 1,
      visible: [[B, 'former_name', 'typo']],
      view: 'results',
    });
  });

  it('case 12: a hidden exact match does not fall back to close matches', () => {
    expect(run('Westbrooke Infra Private Limited', 'Uttar Pradesh', null)).toEqual({
      found: 1,
      visible: [],
      view: 'hidden_by_filters',
    });
  });

  it('case 13: companies sharing a name are told apart by state', () => {
    expect(run('Quillon Agro India Private Limited', 'Delhi', null)).toEqual({
      found: 2,
      visible: [['U63545DL2023PTC158499', 'current_name', 'exact']],
      view: 'results',
    });
  });

  it('case 14: many typo matches narrowed by state and status', () => {
    expect(run('Indryani', 'Rajasthan', 'Active')).toEqual({
      found: 33,
      visible: [
        ['U28295RJ2014PTC169596', 'current_name', 'typo'],
        ['U56674RJ1991PTC160417', 'current_name', 'typo'],
        ['U70674RJ1993PTC164253', 'current_name', 'typo'],
      ],
      view: 'results',
    });
  });
});

describe('company number with filters', () => {
  it('case 15: visible', () => {
    expect(run(A, 'West Bengal', 'Active')).toEqual({
      found: 1,
      visible: [[A, 'company_number', 'exact']],
      view: 'results',
    });
  });

  it('case 16: hidden', () => {
    expect(run(A, 'Kerala', null)).toEqual({ found: 1, visible: [], view: 'hidden_by_filters' });
  });
});

describe('messages when the search itself found nothing', () => {
  it.each([
    ['case 17', 'Himalaya Motors', 'Uttar Pradesh', 'Active', 'no_match'],
    ['case 18', 'Limi', 'Uttar Pradesh', null, 'common_words'],
    ['case 19', '', 'Uttar Pradesh', 'Active', 'blank_query'],
    ['case 19', '   ', 'Uttar Pradesh', 'Active', 'blank_query'],
  ])('%s: %j is not blamed on filters', (_, query, state, status, view) => {
    expect(run(query, state, status)).toEqual({ found: 0, visible: [], view });
    expect(run(query, null, null)).toEqual({ found: 0, visible: [], view });
  });

  it('shows no results before the first search, even with a filter set', () => {
    expect(chooseResultsView(null, 0, 0)).toBe('not_searched');
  });

  it('blames the filters when a short query did find companies', () => {
    // "Ind" could be short for "India", but it also finds the Indrayani companies.
    const { found, visible, view } = run('Ind', 'Kerala', 'Under Liquidation');

    expect(found).toBeGreaterThan(0);
    expect(visible).toEqual([]);
    expect(view).toBe('hidden_by_filters');
  });
});

describe('hidden matches message', () => {
  it.each<[number, Filters, string]>([
    [
      4,
      { state: 'Uttar Pradesh', status: 'Amalgamated' },
      '4 matches are hidden by your filters (State: Uttar Pradesh, Status: Amalgamated). Clear filters to show them.',
    ],
    [
      2,
      { state: null, status: 'Strike Off' },
      '2 matches are hidden by your filter (Status: Strike Off). Clear filters to show them.',
    ],
    [
      1,
      { state: 'Kerala', status: null },
      '1 match is hidden by your filter (State: Kerala). Clear filters to show it.',
    ],
  ])('%i hidden with %j', (hiddenCount, filters, message) => {
    expect(describeHiddenMatches(hiddenCount, filters)).toBe(message);
  });
});

describe('filter options and invariants', () => {
  it('case 21: options come from the data in alphabetical order', () => {
    expect(listFilterOptions(companies)).toEqual({
      states: [
        'Delhi',
        'Gujarat',
        'Karnataka',
        'Kerala',
        'Maharashtra',
        'Rajasthan',
        'Tamil Nadu',
        'Telangana',
        'Uttar Pradesh',
        'West Bengal',
      ],
      statuses: ['Active', 'Amalgamated', 'Strike Off', 'Under Liquidation'],
    });
  });

  it('knows when a filter is active', () => {
    expect(hasActiveFilter(NO_FILTERS)).toBe(false);
    expect(hasActiveFilter({ state: 'Delhi', status: null })).toBe(true);
    expect(hasActiveFilter({ state: null, status: 'Active' })).toBe(true);
  });

  it.each([
    JALDHARA,
    'Westbrooke Infra',
    'Westbroke Infra',
    'Rangolia Infra',
    'Westbrooke Infra Private Limited',
    'Quillon Agro India Private Limited',
    'Indryani',
    A,
    'Himalaya Motors',
    'Limi',
    '',
    '   ',
  ])('case 22: every filter combination only removes companies from %j', (query) => {
    const { states, statuses } = listFilterOptions(companies);
    const found = searchCompanies(companies, query);

    for (const state of [null, ...states]) {
      for (const status of [null, ...statuses]) {
        const expected: SearchMatch[] = [];
        for (const match of found) {
          const stateFits = state === null || match.company.state === state;
          const statusFits = status === null || match.company.status === status;
          if (stateFits && statusFits) expected.push(match);
        }
        expect(filterMatches(found, { state, status })).toEqual(expected);
      }
    }
    expect(found).toEqual(searchCompanies(companies, query));
  });
});
