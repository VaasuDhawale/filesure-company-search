import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import {
  editDistance,
  hasOnlyOptionalWords,
  isEmptyQuery,
  searchCompanies,
  type SearchMatch,
} from '../src/search.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

const A = 'U96072WB1993PTC127811'; // Westbrooke Infra Private Limited
const B = 'U25671UP2001PTC181378'; // Westbrooke Infra India Private Limited

function describeMatches(matches: SearchMatch[]): string[][] {
  return matches.map(({ company, matchType, closeness }) => [
    company.company_number,
    matchType,
    closeness,
  ]);
}

function search(query: string): string[][] {
  return describeMatches(searchCompanies(companies, query));
}

describe('partial matches in the generated data', () => {
  it.each([
    ['case 1', 'Westbrooke Infra', [A, B]],
    ['case 2', 'Westbrook Infra India', [B, A]],
    ['case 3', 'Westbrook Infra', [A, B]],
    ['case 4', 'Westbrook Infra Private Limited', [A, B]],
  ])('%s: %j', (_, query, expected) => {
    expect(search(query)).toEqual(expected.map((number) => [number, 'current_name', 'partial']));
  });

  it('case 5: partial former name', () => {
    expect(search('Rangoliya Infra')).toEqual([[B, 'former_name', 'partial']]);
  });

  it('case 6: registered names before former names', () => {
    expect(search('Jaldhara Healthcare')).toEqual([
      ['U44194RJ1995PTC142881', 'current_name', 'partial'],
      ['U68183UP1994PTC132058', 'current_name', 'partial'],
      ['U93293UP1990PTC158225', 'current_name', 'partial'],
      ['U71702UP2017PLC170144', 'former_name', 'partial'],
      ['U18346GJ2013PTC126030', 'former_name', 'partial'],
    ]);
  });
});

describe('typo matches in the generated data', () => {
  it.each([
    ['case 7', 'Westbroke Infra', [A, B]],
    ['case 8', 'Westbroke Infra India', [B, A]],
    ['case 9', 'Wesbtrooke Infra', [A, B]],
  ])('%s: %j', (_, query, expected) => {
    expect(search(query)).toEqual(expected.map((number) => [number, 'current_name', 'typo']));
  });

  it('case 10: typo in a former name', () => {
    expect(search('Rangolia Infra')).toEqual([[B, 'former_name', 'typo']]);
  });
});

describe('no match and optional words in the generated data', () => {
  it.each(['Himalaya Motors', 'Westbrooke Motors', 'U96072WB1993PTC127812', 'U96072'])(
    'case 11: no match for %j',
    (query) => {
      expect(search(query)).toEqual([]);
      expect(isEmptyQuery(query)).toBe(false);
      expect(hasOnlyOptionalWords(query)).toBe(false);
    },
  );

  it.each(['Private Limited', 'India'])('case 12: only optional words in %j', (query) => {
    expect(search(query)).toEqual([]);
    expect(isEmptyQuery(query)).toBe(false);
    expect(hasOnlyOptionalWords(query)).toBe(true);
  });
});

describe('misspelled optional words in the generated data', () => {
  it.each(['Limted', 'Privat Limited', 'Indya', 'Privat Limted Indya'])(
    'returns nothing when %j has no other word',
    (query) => {
      expect(search(query)).toEqual([]);
    },
  );

  it.each(['Limi', 'Priv', 'Pvt Lim', 'Limted', 'Privat Limited', 'Indya'])(
    'asks for a more distinctive word when %j is only a short or misspelled optional word',
    (query) => {
      expect(search(query)).toEqual([]);
      expect(hasOnlyOptionalWords(query)).toBe(true);
    },
  );

  it('still accepts a shortened optional word alongside a distinctive word', () => {
    expect(search('Westbrooke Infra Priv')).toEqual([
      [A, 'current_name', 'partial'],
      [B, 'current_name', 'partial'],
    ]);
  });

  it('still finds every Indrayani company for "Indryani"', () => {
    const results = search('Indryani');
    const indrayaniNumbers = companies
      .filter(({ name, old_name }) => /\bIndrayani\b/.test(`${name} ${old_name ?? ''}`))
      .map(({ company_number }) => company_number);

    expect(results).toHaveLength(33);
    expect(results.map(([number]) => number).sort()).toEqual(indrayaniNumbers.sort());
    expect(results.every(([, , closeness]) => closeness === 'typo')).toBe(true);
    expect(results.slice(0, 3)).toEqual([
      ['U17727GJ1991PTC129455', 'current_name', 'typo'],
      ['U28295RJ2014PTC169596', 'current_name', 'typo'],
      ['U54287WB1991PTC139593', 'current_name', 'typo'],
    ]);
    expect(results.filter(([, matchType]) => matchType === 'former_name')).toEqual(
      results.slice(-5),
    );
    expect(results.slice(-5).map(([number]) => number)).toEqual([
      'U24017WB2005PTC127948',
      'U68183UP1994PTC132058',
      'U96644TG2011PLC145073',
      'U28050GJ2000PTC178227',
      'U52197KA2009PTC169048',
    ]);
  });

  it('still accepts them alongside a distinctive word', () => {
    expect(search('Westbrooke Infra Pvt Limted')).toEqual([
      [A, 'current_name', 'typo'],
      [B, 'current_name', 'typo'],
    ]);
  });
});

describe('Phase 2 regressions in the generated data', () => {
  it('case 13: exact shared name returns only exact matches', () => {
    expect(search('Jaldhara Healthcare Private Limited')).toEqual([
      ['U44194RJ1995PTC142881', 'current_name', 'exact'],
      ['U68183UP1994PTC132058', 'current_name', 'exact'],
      ['U93293UP1990PTC158225', 'current_name', 'exact'],
      ['U18346GJ2013PTC126030', 'former_name', 'exact'],
    ]);
  });

  it('case 14: exact former name', () => {
    expect(search('Rangoliya Infra Private Limited')).toEqual([[B, 'former_name', 'exact']]);
  });

  it('case 15: exact registered name', () => {
    expect(search('Westbrooke Infra Private Limited')).toEqual([[A, 'current_name', 'exact']]);
  });

  it.each([
    ['U96072WB1993PTC127811', A],
    [' u96072wb1993ptc127811 ', A],
    ['U25671UP2001PTC181378', B],
  ])('case 16: company number %j', (query, expected) => {
    expect(search(query)).toEqual([[expected, 'company_number', 'exact']]);
  });

  it('case 17: companies sharing a name stay separate', () => {
    expect(search('Quillon Agro India Private Limited')).toEqual([
      ['U91543WB1991PTC100411', 'current_name', 'exact'],
      ['U63545DL2023PTC158499', 'current_name', 'exact'],
    ]);
  });

  it('case 18: exact former name with abbreviations', () => {
    expect(search('Everline Foods Pvt Ltd')).toEqual([
      ['U91543WB1991PTC100411', 'former_name', 'exact'],
    ]);
  });

  it.each(['', '   ', '...'])('case 19: blank query %j', (query) => {
    expect(search(query)).toEqual([]);
    expect(isEmptyQuery(query)).toBe(true);
    expect(hasOnlyOptionalWords(query)).toBe(false);
  });
});

describe('fixtures', () => {
  function makeCompany(id: number, name: string, overrides: Partial<Company> = {}): Company {
    return {
      company_number: `U00000DL2000PTC00000${id}`,
      name,
      old_name: null,
      state: 'Delhi',
      incorporated: '2000-01-01',
      status: 'Active',
      paid_up_capital_inr: 100000,
      ...overrides,
    };
  }

  /** Results as [last digit of the company number, match type, closeness]. */
  function searchFixtures(fixtures: Company[], query: string): unknown[][] {
    return searchCompanies(fixtures, query).map(({ company, matchType, closeness }) => [
      Number(company.company_number.slice(-1)),
      matchType,
      closeness,
    ]);
  }

  it('puts exact registered names before exact former names and omits close matches', () => {
    const fixtures = [
      makeCompany(1, 'Other Private Limited', { old_name: 'Moonstone Foods Pvt Ltd' }),
      makeCompany(2, 'Moonstone Foods India Private Limited'),
      makeCompany(3, 'Moonstane Foods Private Limited'),
      makeCompany(4, 'Moonstone Foods Private Limited', { status: 'Strike Off' }),
    ];

    expect(searchFixtures(fixtures, 'Moonstone Foods Private Limited')).toEqual([
      [4, 'current_name', 'exact'],
      [1, 'former_name', 'exact'],
    ]);
  });

  it('puts a partial former-name match before a typo registered-name match', () => {
    const fixtures = [
      makeCompany(1, 'Moonstane Foods Private Limited'),
      makeCompany(2, 'Other Private Limited', {
        old_name: 'Moonstone Foods Private Limited',
        status: 'Strike Off',
      }),
    ];

    expect(searchFixtures(fixtures, 'Moonstone Foods')).toEqual([
      [2, 'former_name', 'partial'],
      [1, 'current_name', 'typo'],
    ]);
  });

  it('applies every ranking rule in order', () => {
    const fixtures = [
      makeCompany(1, 'Moonstane Foods Limited'),
      makeCompany(2, 'Other Limited', { old_name: 'Moonstone Foods Limited' }),
      makeCompany(3, 'Moonstone Foods India Private Limited'),
      makeCompany(4, 'Moonstone Foods India Limited'),
      makeCompany(5, 'Moonstone Foods Private Limited'),
      makeCompany(6, 'Moonstone Foods Group Limited', { status: 'Strike Off' }),
      makeCompany(8, 'Moonstone Foods Group Limited'),
      makeCompany(7, 'Moonstone Foods Group Limited'),
    ];

    expect(searchFixtures(fixtures, 'Moonston Foods Limited')).toEqual([
      [7, 'current_name', 'partial'],
      [8, 'current_name', 'partial'],
      [6, 'current_name', 'partial'],
      [4, 'current_name', 'partial'],
      [5, 'current_name', 'partial'],
      [3, 'current_name', 'partial'],
      [2, 'former_name', 'partial'],
      [1, 'current_name', 'typo'],
    ]);
  });

  it.each([
    // [query, name word, closeness or null when it must not match]
    ['sun', 'sunrise', 'partial'],
    ['sin', 'sun', null], // 3 letters: no edits allowed
    ['mon', 'moon', null],
    ['mxon', 'moon', 'typo'], // 4 letters: 1 edit
    ['mxxn', 'moon', null],
    ['evexest', 'everest', 'typo'], // 7 letters: 1 edit
    ['evxxest', 'everest', null],
    ['suxxhine', 'sunshine', 'typo'], // 8 letters: 2 edits
    ['sxxxhine', 'sunshine', null],
    ['sunshxe', 'sunshine', null], // the limit follows the query word (7), not the name (8)
  ])('edit limit: %j against %j', (query, nameWord, closeness) => {
    const fixtures = [makeCompany(1, `${nameWord} Private Limited`)];

    expect(searchFixtures(fixtures, query)).toEqual(
      closeness === null ? [] : [[1, 'current_name', closeness]],
    );
  });

  it('counts an insertion, deletion, substitution or adjacent swap as one edit', () => {
    expect(editDistance('moon', 'moon')).toBe(0);
    expect(editDistance('mooon', 'moon')).toBe(1);
    expect(editDistance('mon', 'moon')).toBe(1);
    expect(editDistance('mown', 'moon')).toBe(1);
    expect(editDistance('omon', 'moon')).toBe(1);
    expect(editDistance('ca', 'abc')).toBe(3); // optimal string alignment, not full Damerau
  });

  it('never matches words containing a digit by edit distance', () => {
    const fixtures = [makeCompany(1, 'Sector21 Foods Private Limited')];

    expect(searchFixtures(fixtures, 'Sector22 Foods')).toEqual([]);
    expect(searchFixtures(fixtures, 'Sectors Foods')).toEqual([]);
    expect(searchFixtures(fixtures, 'Sector2 Foods')).toEqual([[1, 'current_name', 'partial']]);
  });

  it('does not combine words from the registered and former names', () => {
    const fixtures = [
      makeCompany(1, 'Moonstone Foods Private Limited', {
        old_name: 'Everest Textiles Private Limited',
      }),
    ];

    expect(searchFixtures(fixtures, 'Moonstone Textiles')).toEqual([]);
    expect(searchFixtures(fixtures, 'Everest Foods')).toEqual([]);
  });

  it('matches words in any order, each to a different name word', () => {
    const fixtures = [makeCompany(1, 'Moonstone Foods Private Limited')];

    expect(searchFixtures(fixtures, 'Foods Moonstone')).toEqual([[1, 'current_name', 'partial']]);
    expect(searchFixtures(fixtures, 'Moonstone Moonstone')).toEqual([]);
  });

  it('uses the word pairing with the lowest total edits', () => {
    const fixtures = [makeCompany(1, 'Moonstone Moon Private Limited')];

    // "moon" also begins "moonstone", which must be left free for the second word.
    expect(searchFixtures(fixtures, 'Moon Moonst')).toEqual([[1, 'current_name', 'partial']]);
  });

  it('needs at least one match outside the optional words', () => {
    const fixtures = [
      makeCompany(1, 'Moonstone Foods India Private Limited'),
      makeCompany(2, 'Indigo Foods Private Limited'),
    ];

    // "indi" begins both "india" and "indigo", but only "indigo" identifies a company.
    expect(searchFixtures(fixtures, 'Indi')).toEqual([[2, 'current_name', 'partial']]);
  });

  it('returns a company once, on its better name, when both names match', () => {
    const bothPartial = [
      makeCompany(1, 'Moonstone Foods Private Limited', { old_name: 'Moonstone Foods Limited' }),
    ];
    const formerIsCloser = [
      makeCompany(1, 'Moonstane Foods Private Limited', { old_name: 'Moonstone Foods Limited' }),
    ];

    expect(searchFixtures(bothPartial, 'Moonstone')).toEqual([[1, 'current_name', 'partial']]);
    expect(searchFixtures(formerIsCloser, 'Moonstone')).toEqual([[1, 'former_name', 'partial']]);
  });

  it('returns the same order when the input order is reversed', () => {
    const reversed = [...companies].reverse();

    for (const query of ['Westbrook Infra India', 'Jaldhara Healthcare', 'Rangolia Infra', 'Infra']) {
      const matches = describeMatches(searchCompanies(companies, query));
      expect(matches.length).toBeGreaterThan(0);
      expect(describeMatches(searchCompanies(reversed, query))).toEqual(matches);
    }
  });
});
