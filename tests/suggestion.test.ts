import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import { chooseResultsView, filterMatches } from '../src/filters.ts';
import { editDistance, searchCompanies } from '../src/search.ts';
import { suggestCompany } from '../src/suggestion.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

const A = 'U96072WB1993PTC127811'; // Westbrooke Infra Private Limited, West Bengal, Active
const B = 'U25671UP2001PTC181378'; // Westbrooke Infra India Private Limited

/** Searches, filters, chooses the message and looks for a suggestion, as the page does. */
function run(
  query: string,
  state: string | null = null,
  status: string | null = null,
  data: readonly Company[] = companies,
) {
  const found = searchCompanies(data, query);
  const visible = filterMatches(found, { state, status });
  const view = chooseResultsView(query, found.length, visible.length);
  return {
    found: found.length,
    visible: visible.map(({ company }) => company.company_number),
    view,
    suggestion: suggestCompany(data, query, view)?.company_number ?? null,
  };
}

function withNumbers(...numbers: string[]): Company[] {
  return numbers.map((company_number) => ({ ...companies[0], company_number }));
}

const NO_MATCH = { found: 0, visible: [], view: 'no_match' };

describe('a number one typo away is suggested, never returned as a result', () => {
  it.each([
    ['case 1: wrong character', 'U96072WB1993PTC127812', A],
    ['case 2: letter O for zero', 'U96O72WB1993PTC127811', A],
    ['case 3: swapped characters', 'U96072WB1993PTC127181', A],
    ['case 4: missing character', 'U96072WB1993PTC12781', A],
    ['case 5: extra character', 'U96072WB1993PTC1278111', A],
    ['case 6: lowercase, spaces and hyphens', ' u96072-wb1993-ptc127812 ', A],
    ['case 7: another company', 'U25671UP2001PTC181379', B],
  ])('%s', (_, query, suggestion) => {
    expect(run(query)).toEqual({ ...NO_MATCH, suggestion });
  });

  it('suggests the registered name along with the number', () => {
    expect(suggestCompany(companies, 'U96072WB1993PTC127812', 'no_match')).toMatchObject({
      company_number: A,
      name: 'Westbrooke Infra Private Limited',
    });
  });

  it('does not depend on the filters', () => {
    expect(run('U96072WB1993PTC127812', 'Kerala', 'Strike Off').suggestion).toBe(A);
  });
});

describe('no suggestion', () => {
  it.each([
    ['case 8: two errors', 'U96072WB1993PTC127822'],
    ['case 9: first part only', 'U96072'],
    ['case 9: last part only', '127811'],
    ['case 10: a name that matches nothing', 'Himalaya Motors'],
  ])('%s', (_, query) => {
    expect(run(query)).toEqual({ ...NO_MATCH, suggestion: null });
  });

  it('case 11: an exact number returns the company', () => {
    expect(run(A)).toEqual({ found: 1, visible: [A], view: 'results', suggestion: null });
  });

  it.each([
    ['', 'blank_query'],
    ['   ', 'blank_query'],
    ['Limi', 'common_words'],
  ])('case 12: %j keeps its existing message', (query, view) => {
    expect(run(query)).toEqual({ found: 0, visible: [], view, suggestion: null });
  });

  it('before the first search', () => {
    expect(suggestCompany(companies, null, 'not_searched')).toBeNull();
  });
});

describe('case 13: selecting the suggestion runs the exact search', () => {
  it.each([
    [null, null, [A], 'results'],
    ['West Bengal', 'Active', [A], 'results'],
    ['Kerala', null, [], 'hidden_by_filters'],
  ])('state %j, status %j', (state, status, visible, view) => {
    const { suggestion } = run('U96072WB1993PTC127812', state, status);

    expect(suggestion).toBe(A);
    expect(run(suggestion ?? '', state, status)).toEqual({
      found: 1,
      visible,
      view,
      suggestion: null,
    });
  });
});

describe('rules that the real data does not exercise', () => {
  const near = 'U11111MH2000PTC100003';

  it('case 14: two numbers one edit away give no suggestion', () => {
    const both = withNumbers('U11111MH2000PTC100001', 'U11111MH2000PTC100002');

    expect(run(near, null, null, both)).toEqual({ ...NO_MATCH, suggestion: null });
    expect(run(near, null, null, both.slice(0, 1)).suggestion).toBe('U11111MH2000PTC100001');
  });

  it('an exact match is not replaced by a neighbouring number', () => {
    const both = withNumbers('U11111MH2000PTC100001', 'U11111MH2000PTC100002');

    expect(run('U11111MH2000PTC100001', null, null, both)).toEqual({
      found: 1,
      visible: ['U11111MH2000PTC100001'],
      view: 'results',
      suggestion: null,
    });
  });

  it.each([
    ['19 characters', 'U96072WB1993PTC1278', 'U96072WB1993PTC12781'],
    ['23 characters', 'U96072WB1993PTC12781111', 'U96072WB1993PTC1278111'],
    ['a symbol', 'U96072WB1993PTC12781!', A],
  ])('case 15: %s gives no suggestion, even one edit away', (_, query, number) => {
    expect(editDistance(query, number)).toBe(1);
    expect(run(query, null, null, withNumbers(number)).suggestion).toBeNull();
    expect(run(query)).toEqual({ ...NO_MATCH, suggestion: null });
  });

  it('case 16: company numbers in the real data are at least 5 edits apart', () => {
    let smallest = Infinity;
    companies.forEach((company, index) => {
      for (const other of companies.slice(index + 1)) {
        smallest = Math.min(smallest, editDistance(company.company_number, other.company_number));
      }
    });
    expect(smallest).toBe(5);
  }, 60_000);
});

describe('a label in front of a mistyped number', () => {
  it.each(['CIN: U96072WB1993PTC127812', 'CIN No. u96072-wb1993-ptc127812'])(
    '%j still gets a suggestion',
    (query) => {
      expect(run(query)).toEqual({ ...NO_MATCH, suggestion: A });
    },
  );

  it('still gives no suggestion when the number has a symbol in it', () => {
    expect(run('CIN: U96072WB1993PTC12781!')).toEqual({ ...NO_MATCH, suggestion: null });
  });
});
