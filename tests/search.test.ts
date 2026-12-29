import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import { isEmptyQuery, searchCompanies, type SearchMatch } from '../src/search.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

function numbersAndTypes(matches: SearchMatch[]): string[][] {
  return matches.map(({ company, matchType }) => [company.company_number, matchType]);
}

function search(query: string): string[][] {
  return numbersAndTypes(searchCompanies(companies, query));
}

function makeCompany(overrides: Partial<Company>): Company {
  return {
    company_number: 'U00000DL2000PTC000001',
    name: 'Fixture Private Limited',
    old_name: null,
    state: 'Delhi',
    incorporated: '2000-01-01',
    status: 'Active',
    paid_up_capital_inr: 100000,
    ...overrides,
  };
}

describe('acceptance cases against the generated data', () => {
  it.each(['U96072WB1993PTC127811', ' u96072wb1993ptc127811 '])(
    'case 1: company number %j',
    (query) => {
      expect(search(query)).toEqual([['U96072WB1993PTC127811', 'company_number']]);
    },
  );

  it('case 2: current name without "India"', () => {
    expect(search('Westbrooke Infra Private Limited')).toEqual([
      ['U96072WB1993PTC127811', 'current_name'],
    ]);
  });

  it('case 3: company number of the similarly named company', () => {
    expect(search('U25671UP2001PTC181378')).toEqual([['U25671UP2001PTC181378', 'company_number']]);
  });

  it('case 4: current name with "India"', () => {
    expect(search('Westbrooke Infra India Private Limited')).toEqual([
      ['U25671UP2001PTC181378', 'current_name'],
    ]);
  });

  it('case 5: former name', () => {
    expect(search('Rangoliya Infra Private Limited')).toEqual([
      ['U25671UP2001PTC181378', 'former_name'],
    ]);
  });

  it('case 6: shared name and current/former collision', () => {
    const matches = searchCompanies(companies, 'Jaldhara Healthcare Private Limited');

    expect(
      matches.map(({ company, matchType }) => [company.company_number, matchType, company.status]),
    ).toEqual([
      ['U44194RJ1995PTC142881', 'current_name', 'Active'],
      ['U68183UP1994PTC132058', 'current_name', 'Active'],
      ['U93293UP1990PTC158225', 'current_name', 'Strike Off'],
      ['U18346GJ2013PTC126030', 'former_name', 'Amalgamated'],
    ]);
    expect(matches.map(({ company }) => company.company_number)).not.toContain(
      'U71702UP2017PLC170144',
    );
  });

  it.each(['  everline   FOODS pvt. ltd.  ', 'Everline Foods Private Limited'])(
    'case 7: normalized former name %j',
    (query) => {
      expect(search(query)).toEqual([['U91543WB1991PTC100411', 'former_name']]);
    },
  );

  it.each(['U96072WB1993PTC127812'])('case 8: no match for %j', (query) => {
    expect(search(query)).toEqual([]);
    expect(isEmptyQuery(query)).toBe(false);
  });

  it.each(['Westbrooke Infra', 'Westbrook Infra Private Limited'])(
    'case 8: close matches for %j since Phase 3',
    (query) => {
      expect(search(query)).toEqual([
        ['U96072WB1993PTC127811', 'current_name'],
        ['U25671UP2001PTC181378', 'current_name'],
      ]);
    },
  );

  it.each(['', '   ', '...'])('case 9: empty query %j', (query) => {
    expect(search(query)).toEqual([]);
    expect(isEmptyQuery(query)).toBe(true);
  });
});

describe('fixtures', () => {
  it('returns the same order when the input order is reversed', () => {
    const fixtures = [
      makeCompany({ company_number: 'U00000DL2000PTC000006', old_name: 'Shared Pvt Ltd' }),
      makeCompany({
        company_number: 'U00000DL2000PTC000001',
        old_name: 'Shared Pvt Ltd',
        status: 'Strike Off',
      }),
      makeCompany({
        company_number: 'U00000DL2000PTC000003',
        name: 'Shared Private Limited',
        status: 'Under Liquidation',
      }),
      makeCompany({
        company_number: 'U00000DL2000PTC000002',
        name: 'Shared Private Limited',
        status: 'Strike Off',
      }),
      makeCompany({ company_number: 'U00000DL2000PTC000005', name: 'Shared Private Limited' }),
      makeCompany({ company_number: 'U00000DL2000PTC000004', name: 'Shared Private Limited' }),
    ];
    const expected = [
      ['U00000DL2000PTC000004', 'current_name'],
      ['U00000DL2000PTC000005', 'current_name'],
      ['U00000DL2000PTC000002', 'current_name'],
      ['U00000DL2000PTC000003', 'current_name'],
      ['U00000DL2000PTC000006', 'former_name'],
      ['U00000DL2000PTC000001', 'former_name'],
    ];

    expect(numbersAndTypes(searchCompanies(fixtures, 'Shared Private Limited'))).toEqual(expected);
    expect(
      numbersAndTypes(searchCompanies([...fixtures].reverse(), 'Shared Private Limited')),
    ).toEqual(expected);
  });

  it('returns a company once, as a current-name match, when both names match', () => {
    const fixtures = [makeCompany({ name: 'Same Private Limited', old_name: 'Same Pvt. Ltd.' })];

    expect(numbersAndTypes(searchCompanies(fixtures, 'same pvt ltd'))).toEqual([
      ['U00000DL2000PTC000001', 'current_name'],
    ]);
  });

  it('ignores spaces and hyphens in a company number', () => {
    const fixtures = [makeCompany({})];

    expect(numbersAndTypes(searchCompanies(fixtures, 'u00000-DL 2000-ptc-000001'))).toEqual([
      ['U00000DL2000PTC000001', 'company_number'],
    ]);
  });

  it('never matches a blank old_name', () => {
    const fixtures = [makeCompany({ old_name: null }), makeCompany({ old_name: '' })];

    for (const query of ['', '   ', '...', 'null']) {
      expect(searchCompanies(fixtures, query)).toEqual([]);
    }
  });
});

describe('company number pasted with a label or punctuation', () => {
  it.each([
    'CIN: U96072WB1993PTC127811',
    'cin u96072wb1993ptc127811',
    'CIN:- U96072-WB1993-PTC127811',
    'CIN No. U96072WB1993PTC127811',
    'CIN Number: U96072WB1993PTC127811',
    '(CIN: U96072WB1993PTC127811)',
    'U96072WB1993PTC127811.',
    '"U96072WB1993PTC127811",',
    'U96072/WB/1993/PTC/127811',
  ])('%j finds the company', (query) => {
    expect(search(query)).toEqual([['U96072WB1993PTC127811', 'company_number']]);
  });

  it.each([
    ['a wrong digit', 'CIN: U96072WB1993PTC127812'],
    ['part of a number', 'CIN: U96072WB1993'],
    ['only the label', 'CIN:'],
  ])('%s still finds nothing', (_, query) => {
    expect(search(query)).toEqual([]);
  });

  it('leaves names that start with the same letters alone', () => {
    const fixtures = [makeCompany({ name: 'Cinema House Private Limited' })];

    expect(numbersAndTypes(searchCompanies(fixtures, 'Cinema House'))).toEqual([
      ['U00000DL2000PTC000001', 'current_name'],
    ]);
  });
});
