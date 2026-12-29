import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  chooseResultsView,
  describeHiddenMatches,
  filterMatches,
  hasActiveFilter,
  listFilterOptions,
  NO_FILTERS,
} from './filters.ts';
import { MAX_QUERY_LENGTH, searchCompanies, type SearchMatch } from './search.ts';
import { suggestCompany } from './suggestion.ts';
import type { Company } from './types.ts';

const EXAMPLES = [
  { query: 'Westbroke Infra', note: 'misspelled name' },
  { query: 'Rangoliya Infra', note: 'old name' },
];

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function ResultCard({ company, matchType, closeness }: SearchMatch) {
  return (
    <li className="result-card">
      <div className="result-heading">
        <h2>{company.name}</h2>
        {matchType === 'former_name' && <span className="match-label">Matched on former name</span>}
        {closeness === 'typo' && (
          <span className="match-label match-label-typo">Similar spelling</span>
        )}
      </div>
      <dl className="result-details">
        {company.old_name !== null && (
          <div>
            <dt>Former name</dt>
            <dd>{company.old_name}</dd>
          </div>
        )}
        <div>
          <dt>Company number</dt>
          <dd className="mono">{company.company_number}</dd>
        </div>
        <div>
          <dt>State</dt>
          <dd>{company.state}</dd>
        </div>
        <div>
          <dt>Incorporated</dt>
          <dd>{company.incorporated}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{company.status}</dd>
        </div>
        <div>
          <dt>Paid-up capital (INR)</dt>
          <dd>{inrFormatter.format(company.paid_up_capital_inr)}</dd>
        </div>
      </dl>
    </li>
  );
}

function CompanySearch({ companies }: { companies: readonly Company[] }) {
  const [input, setInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const stateSelectRef = useRef<HTMLSelectElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedQuery(input);
  }

  function clearFilters() {
    setFilters(NO_FILTERS);
    // The button is about to disappear, so move focus to the nearest control that stays.
    stateSelectRef.current?.focus();
  }

  function searchFor(query: string) {
    setInput(query);
    setSubmittedQuery(query);
    // The example or suggestion is about to disappear too; the search box now holds its text.
    queryInputRef.current?.focus();
  }

  const options = useMemo(() => listFilterOptions(companies), [companies]);
  const matches = useMemo(
    () => (submittedQuery === null ? [] : searchCompanies(companies, submittedQuery)),
    [companies, submittedQuery],
  );
  const visibleMatches = filterMatches(matches, filters);
  const view = chooseResultsView(submittedQuery, matches.length, visibleMatches.length);
  const suggestion = useMemo(
    () => suggestCompany(companies, submittedQuery, view),
    [companies, submittedQuery, view],
  );

  const isFiltered = hasActiveFilter(filters);
  const isTooLong = view === 'too_long';
  const showsExamples = view === 'not_searched' || view === 'blank_query';
  const showsCount = !showsExamples && !isTooLong;
  const showsCloseMatches = matches.length > 0 && matches[0].closeness !== 'exact';
  const matchWord = matches.length === 1 ? 'match' : 'matches';

  return (
    <section aria-label="Company search">
      <div className="panel">
        <form onSubmit={handleSubmit}>
          <label className="search-label" htmlFor="company-query">
            Registered name, former name or company number
          </label>
          <div className="search-row">
            <input
              id="company-query"
              ref={queryInputRef}
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              aria-describedby={isTooLong ? 'query-too-long' : undefined}
              aria-invalid={isTooLong}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit">Search</button>
          </div>
        </form>

        {/* Outside the form, so using a filter never submits the text in the search box. */}
        <div className="search-filters" role="group" aria-label="Filter results">
          <div className="filter-field">
            <label htmlFor="filter-state">State</label>
            <select
              id="filter-state"
              ref={stateSelectRef}
              value={filters.state ?? ''}
              onChange={(event) => setFilters({ ...filters, state: event.target.value || null })}
            >
              <option value="">All states</option>
              {options.states.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              value={filters.status ?? ''}
              onChange={(event) => setFilters({ ...filters, status: event.target.value || null })}
            >
              <option value="">All statuses</option>
              {options.statuses.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </div>
          {isFiltered && (
            <button type="button" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className="search-status" aria-live="polite" aria-atomic="true">
        {view === 'not_searched' && isFiltered && (
          <p>Filters apply once you search for a name or company number.</p>
        )}
        {view === 'blank_query' && <p>Enter a registered name, former name or company number</p>}
        {isTooLong && (
          <p id="query-too-long">
            That search is too long. Use up to {MAX_QUERY_LENGTH} characters. A company name or number
            is enough.
          </p>
        )}
        {showsCount && !showsCloseMatches && (
          <p>
            {isFiltered && matches.length > 0
              ? `Showing ${visibleMatches.length} of ${matches.length} ${matchWord}`
              : `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`}{' '}
            for <strong className="search-query">“{submittedQuery}”</strong>
          </p>
        )}
        {showsCount && showsCloseMatches && (
          <p>
            No exact match for <strong className="search-query">“{submittedQuery}”</strong>. Showing{' '}
            {isFiltered && `${visibleMatches.length} of `}
            {matches.length} close {matchWord}.
          </p>
        )}
        {view === 'common_words' && <p>Enter a more distinctive word from the company name.</p>}
        {view === 'no_match' && (
          <p>Check the spelling, use fewer words or enter the full company number.</p>
        )}
        {suggestion !== null && (
          <p>
            <button
              type="button"
              className="suggestion"
              aria-label={`Did you mean ${suggestion.company_number}, ${suggestion.name}? Search for this company number`}
              onClick={() => searchFor(suggestion.company_number)}
            >
              Did you mean {suggestion.company_number}, {suggestion.name}?
            </button>
          </p>
        )}
        {view === 'hidden_by_filters' && <p>{describeHiddenMatches(matches.length, filters)}</p>}
      </div>

      {showsExamples && (
        <div className="examples" role="group" aria-labelledby="examples-label">
          <p id="examples-label">Try an example</p>
          {EXAMPLES.map(({ query, note }) => (
            <button key={query} type="button" onClick={() => searchFor(query)}>
              {query} <span>{note}</span>
            </button>
          ))}
        </div>
      )}

      {visibleMatches.length > 0 && (
        <ol className="results">
          {visibleMatches.map((match) => (
            <ResultCard key={match.company.company_number} {...match} />
          ))}
        </ol>
      )}
    </section>
  );
}

export default CompanySearch;
