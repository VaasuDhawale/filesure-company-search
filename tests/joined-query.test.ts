import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import { chooseResultsView } from '../src/filters.ts';
import { searchCompanies } from '../src/search.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

const A = 'U96072WB1993PTC127811'; // Westbrooke Infra Private Limited
const B = 'U25671UP2001PTC181378'; // Westbrooke Infra India Private Limited
const BLUEPEAK_INFRA = ['U86225WB2009PTC173706', 'U20298TN2003PTC150690', 'U26441RJ1988PLC100137'];

function search(query: string, data: readonly Company[] = companies): string[][] {
  return searchCompanies(data, query).map(({ company, matchType, closeness }) => [
    company.company_number,
    matchType,
    closeness,
  ]);
}

function matches(matchType: string, closeness: string, numbers: string[]): string[][] {
  return numbers.map((number) => [number, matchType, closeness]);
}

describe('two query words joined into one, in the generated data', () => {
  it.each([
    ['F1', 'devgi gro'],
    ['F3', 'West Brok'],
    ['F12', 'West bro oke Infra'],
  ])('%s: %j finds nothing and gets the normal guidance', (_, query) => {
    expect(search(query)).toEqual([]);
    expect(chooseResultsView(query, 0, 0)).toBe('no_match');
  });

  it.each([
    ['F2', 'girna gro', matches('current_name', 'typo', ['U12898WB2018PTC135209'])],
    ['F4', 'West Brok Infra', matches('current_name', 'typo', [A, B])],
    ['F5', 'Blue Pekk Infra', matches('current_name', 'typo', BLUEPEAK_INFRA)],
    [
      'F6',
      'yashodeep gro india',
      matches('current_name', 'typo', [
        'U43645GJ2005PLC112878',
        'U58233WB1995PTC123153',
        'U20269DL1985PTC126715',
        'U49764DL2015PTC170829',
        'U54185TN2012PLC152745',
        'U80156RJ2000PTC102055',
        'U88446RJ1997PTC180419',
      ]),
    ],
    ['F7', 'Blue Peak Infra', matches('current_name', 'partial', BLUEPEAK_INFRA)],
    [
      'F8',
      'Lotus Field Chemicals',
      matches('current_name', 'partial', [
        'U41292RJ1989PTC105891',
        'U57465KA2014PTC144799',
        'U79601GJ1996PLC163431',
        'U37497DL2000PTC137949',
      ]),
    ],
    ['F9', 'WestbrookeInfra', matches('current_name', 'partial', [A, B])],
    ['F10', 'RangoliyaInfra', matches('former_name', 'partial', [B])],
  ])('%s: %j', (_, query, expected) => {
    expect(search(query)).toEqual(expected);
  });

  it.each([
    ['F11', 'devgi ro', 'Devgiri', 32], // one edit, so still allowed
    ['BluepeakFo', 'BluepeakFo', 'Bluepeak', 25], // one typed word, so not affected
  ])('%s: %j finds every company that %j finds, as typos', (_, query, word, count) => {
    const expected = search(word).map(([number, matchType]) => [number, matchType, 'typo']);

    expect(expected).toHaveLength(count);
    expect(search(query)).toEqual(expected);
  });
});

describe('typo limit for two joined query words', () => {
  function makeCompany(id: number, name: string): Company {
    return { ...companies[0], company_number: `U00000DL2000PTC00000${id}`, name, old_name: null };
  }

  it.each([
    // [query, name, closeness or null when it must not match]
    ['Moon Stane', 'Moonstone Foods Limited', 'typo'], // 1 edit from one name word
    ['Moon Stan', 'Moonstone Foods Limited', null], // 2 edits from one name word
    ['Moon Stan India Pvt Ltd', 'Moonstone India Private Limited', null], // common words do not count
    ['Moon Stan Foods', 'Moonstone Foods Limited', 'typo'], // another word must match too
    ['Foods Moon Stan', 'Moonstone Foods Limited', 'typo'],
    ['Moonstne Gro', 'Moonstone Agro Limited', 'typo'], // 2 edits from two joined name words
    ['MonstoneFods', 'Moonstone Foods Limited', 'typo'], // typed as one word
  ])('%j against %j', (query, name, closeness) => {
    expect(search(query, [makeCompany(1, name)])[0]?.[2] ?? null).toBe(closeness);
  });

  it('leaves "MoonstoneFo" to the ordinary typo search', () => {
    const data = [
      makeCompany(1, 'Moonstone Foods Private Limited'),
      makeCompany(2, 'Moonstone Steels Private Limited'),
    ];

    // Ignoring spaces, "moonstonefo" begins "moonstonefoods" and would not be a typo for the first.
    expect(search('MoonstoneFo', data)).toEqual([
      [data[0].company_number, 'current_name', 'typo'],
      [data[1].company_number, 'current_name', 'typo'],
    ]);
    expect(search('MoonstoneFo')).toEqual([]);
  });
});
