import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import { chooseResultsView } from '../src/filters.ts';
import { normalizeName, searchCompanies } from '../src/search.ts';
import { suggestCompany } from '../src/suggestion.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

const A = 'U96072WB1993PTC127811'; // Westbrooke Infra Private Limited
const B = 'U25671UP2001PTC181378'; // Westbrooke Infra India Private Limited

function search(query: string, data: readonly Company[] = companies): string[][] {
  return searchCompanies(data, query).map(({ company, matchType, closeness }) => [
    company.company_number,
    matchType,
    closeness,
  ]);
}

function current(...numbers: string[]): string[][] {
  return numbers.map((number) => [number, 'current_name', 'partial']);
}

describe('split and joined names in the generated data', () => {
  it.each([
    [
      'S1',
      'Blue Peak Infra',
      current('U86225WB2009PTC173706', 'U20298TN2003PTC150690', 'U26441RJ1988PLC100137'),
    ],
    [
      'S2',
      'Lotus Field Chemicals',
      current(
        'U41292RJ1989PTC105891',
        'U57465KA2014PTC144799',
        'U79601GJ1996PLC163431',
        'U37497DL2000PTC137949',
      ),
    ],
    ['S3', 'WestbrookeInfra', current(A, B)],
    ['S3', 'West Brooke Infra', current(A, B)],
    ['S3', 'West Brook Infra', current(A, B)],
    [
      'S4',
      'WestbrokeInfra',
      [
        [A, 'current_name', 'typo'],
        [B, 'current_name', 'typo'],
      ],
    ],
    ['S5', 'WestbrookeInfraIndia', current(B)],
    ['S6', 'RangoliyaInfra', [[B, 'former_name', 'partial']]],
    ['S7', 'Ever Line Foods Pvt Ltd', [['U91543WB1991PTC100411', 'former_name', 'partial']]],
    [
      'S8',
      'JaldharaHealthcare',
      [
        ...current('U44194RJ1995PTC142881', 'U68183UP1994PTC132058', 'U93293UP1990PTC158225'),
        ['U71702UP2017PLC170144', 'former_name', 'partial'],
        ['U18346GJ2013PTC126030', 'former_name', 'partial'],
      ],
    ],
  ])('%s: %j', (_, query, expected) => {
    expect(search(query)).toEqual(expected);
  });

  it.each([
    ['Blue Peak', 'Bluepeak', 25],
    ['Health Care', 'Healthcare', 65],
  ])('S9: %j finds exactly what %j finds', (split, joined, count) => {
    expect(search(split)).toHaveLength(count);
    expect(search(split)).toEqual(search(joined));
  });

  it.each([
    ['S10', 'PrivateLimited'],
    ['S10', 'IndiaPrivateLimited'],
    ['S10', 'Lim ited'],
    ['S10', 'In dia'],
    ['S10', 'Priv ate Limited'],
    ['S10', 'Pvt Ltd India'],
    ['S11', 'Textiles Infra'],
    ['S11', 'TextilesInfra'],
    ['S11', 'Blue Peak Motors'],
    ['S11', 'WestbrookeMotors'],
    ['S11', 'Westbrooke Motors'],
    ['S11', 'Himalaya Motors'],
  ])('%s: %j finds nothing', (_, query) => {
    expect(search(query)).toEqual([]);
  });

  it('S12: a mistyped company number with spaces is still only suggested', () => {
    const query = 'U96072 WB1993 PTC127812';

    expect(search(query)).toEqual([]);
    expect(
      suggestCompany(companies, query, chooseResultsView(query, 0, 0))?.company_number,
    ).toBe(A);
  });

  it('does not start matching two words that no company name has together', () => {
    // Each name is scored on its own, so searching every different name once is enough
    // to know whether anything matches, and is much faster than searching every company.
    const names = new Set(
      companies
        .flatMap(({ name, old_name }) => (old_name === null ? [name] : [name, old_name]))
        .map(normalizeName),
    );
    const data = [...names].map((name) => ({ ...companies[0], name, old_name: null }));
    const coreWords = new Set(
      [...names]
        .flatMap((name) => name.split(' '))
        .filter((word) => !['private', 'limited', 'india'].includes(word)),
    );

    let pairsWithoutMatch = 0;
    const joinedMatches: string[] = [];
    for (const first of coreWords) {
      for (const second of coreWords) {
        if (first === second || search(`${first} ${second}`, data).length > 0) continue;
        pairsWithoutMatch += 1;
        if (search(first + second, data).length > 0) joinedMatches.push(first + second);
      }
    }

    // 786 is the count from before spacing was ignored, so a lower count means a new match.
    expect(pairsWithoutMatch).toBe(786);
    expect(joinedMatches).toEqual([]);
  }, 60_000);
});

describe('spacing rules', () => {
  function makeCompany(id: number, name: string, old_name: string | null = null): Company {
    return { ...companies[0], company_number: `U00000DL2000PTC00000${id}`, name, old_name };
  }

  function closenessFor(query: string, name: string, oldName: string | null = null) {
    return search(query, [makeCompany(1, name, oldName)])[0]?.[2] ?? null;
  }

  it('is only used when nothing matches with the spaces as typed', () => {
    const data = [makeCompany(1, 'Moon Stone Limited'), makeCompany(2, 'Moonstone Limited')];

    expect(search('Moon Stone Limited', data)).toEqual([
      [data[0].company_number, 'current_name', 'exact'],
    ]);
    expect(search('Moon Stone', data)).toEqual([
      [data[0].company_number, 'current_name', 'partial'],
    ]);
    // Close enough to "moonstone" to be a typo already, so spacing is never considered.
    expect(closenessFor('MoonstoneFo', 'Moonstone Foods Limited')).toBe('typo');
  });

  it.each([
    // [query, name, closeness or null when it must not match]
    ['Moon Stone Foods', 'Moonstone Foods Limited', 'partial'],
    ['Foods Moon Stone', 'Moonstone Foods Limited', 'partial'],
    ['MoonstoneFoods', 'Moonstone Foods Limited', 'partial'],
    ['MoonstoneFood', 'Moonstone Foods Limited', 'partial'],
    ['MoonstoneFoodsIndia', 'Moonstone Foods India Limited', 'partial'],
    ['Moon Stane Foods', 'Moonstone Foods Limited', 'typo'],
    ['Mo on Stone', 'Moonstone Foods Limited', null], // only two query words can be joined
    ['Stone Moon', 'Moonstone Foods Limited', null], // joined words keep their order
    ['MoonstoneTextiles', 'Moonstone Foods Textiles Limited', null], // not neighbours
    ['MoonstoneFoods Foods', 'Moonstone Foods Limited', null], // a name word is used once
    ['MoonstoneTextiles Foods', 'Moonstone Foods Textiles Limited', null], // nor once "foods" is used
    ['TextilesInfra', 'Moonstone Textiles India Limited', null], // joined common words: no typos
    ['TextilesIndia', 'Moonstone Textiles India Limited', 'partial'],
    ['IndiaLimited', 'Moonstone Textiles India Limited', null], // common words alone
    ['Sector 22', 'Sector21 Foods Limited', null], // digits: no typos
    ['Sector 21', 'Sector21 Foods Limited', 'partial'],
  ])('%j against %j', (query, name, closeness) => {
    expect(closenessFor(query, name)).toBe(closeness);
  });

  it('does not join words from the registered and former names', () => {
    const names = ['Moonstone Foods Limited', 'Everest Textiles Limited'] as const;

    expect(closenessFor('MoonstoneTextiles', ...names)).toBeNull();
    expect(closenessFor('FoodsEverest', ...names)).toBeNull();
    expect(closenessFor('EverestTextiles', ...names)).toBe('partial');
  });

  it('stops at 10 distinctive words', () => {
    const words = ['am', 'be', 'co', 'da', 'el', 'fa', 'go', 'hi', 'ja', 'ko', 'lu', 'my'];
    const pairs = (count: number) =>
      Array.from({ length: count / 2 }, (_, i) => words[i * 2] + words[i * 2 + 1]).join(' ');

    expect(closenessFor(words.slice(0, 10).join(' '), `${pairs(10)} Limited`)).toBe('partial');
    expect(closenessFor(words.join(' '), `${pairs(12)} Limited`)).toBeNull();
  });
});
