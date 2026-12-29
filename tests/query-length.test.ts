import { describe, expect, it } from 'vitest';
import rawCompanies from '../src/data/companies.json';
import { chooseResultsView } from '../src/filters.ts';
import { isTooLong, MAX_QUERY_LENGTH, searchCompanies } from '../src/search.ts';
import { suggestCompany } from '../src/suggestion.ts';
import type { Company } from '../src/types.ts';

const companies = rawCompanies as Company[];

/** Stands in for the company list and fails the test if anything reads it. */
const unreadable = new Proxy([] as Company[], {
  get() {
    throw new Error('the matcher ran');
  },
});

describe('query length limit', () => {
  it('is 100 characters and leaves room for every name in the data', () => {
    const names = companies.flatMap(({ name, old_name }) => [name, old_name ?? '']);

    expect(MAX_QUERY_LENGTH).toBe(100);
    expect(Math.max(...names.map((name) => name.length))).toBe(45);
  });

  it('accepts 100 characters', () => {
    const query = 'a'.repeat(100);

    expect(isTooLong(query)).toBe(false);
    expect(chooseResultsView(query, 0, 0)).toBe('no_match');
    expect(() => searchCompanies(unreadable, query)).toThrow('the matcher ran');
  });

  it.each([101, 5000])('rejects %i characters without running the matcher', (length) => {
    const query = 'a'.repeat(length);
    const view = chooseResultsView(query, 0, 0);

    expect(isTooLong(query)).toBe(true);
    expect(view).toBe('too_long');
    expect(searchCompanies(unreadable, query)).toEqual([]);
    expect(suggestCompany(unreadable, query, view)).toBeNull();
  });

  it('does not count spaces at either end', () => {
    expect(isTooLong(`   ${'a'.repeat(100)}   `)).toBe(false);
    expect(isTooLong(`   ${'a'.repeat(101)}   `)).toBe(true);
    expect(isTooLong(`a${' '.repeat(100)}a`)).toBe(true);
  });

  it('treats 5,000 spaces as a blank search', () => {
    const query = ' '.repeat(5000);

    expect(isTooLong(query)).toBe(false);
    expect(chooseResultsView(query, 0, 0)).toBe('blank_query');
    expect(searchCompanies(companies, query)).toEqual([]);
  });

  it.each([
    ['many one-letter words', 'i '.repeat(50)],
    ['10 words that nearly match', 'healthcar '.repeat(10)],
    ['one long word', 'w'.repeat(100)],
  ])('searches %s quickly', (_, query) => {
    expect(isTooLong(query)).toBe(false);

    const start = performance.now();
    searchCompanies(companies, query);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
