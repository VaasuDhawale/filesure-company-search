import { useMemo, useState, type FormEvent } from 'react';
import {
  hasOnlyOptionalWords,
  isEmptyQuery,
  searchCompanies,
  type SearchMatch,
} from './search.ts';
import type { Company } from './types.ts';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function ResultCard({ company, matchType, closeness }: SearchMatch) {
  return (
    <li className="result-card">
      <div className="result-heading">
        <h3>{company.name}</h3>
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedQuery(input);
  }

  const showEmptyMessage = submittedQuery !== null && isEmptyQuery(submittedQuery);
  const hasQuery = submittedQuery !== null && !showEmptyMessage;
  const matches = useMemo(
    () => (submittedQuery === null ? [] : searchCompanies(companies, submittedQuery)),
    [companies, submittedQuery],
  );
  const showsCloseMatches = matches.length > 0 && matches[0].closeness !== 'exact';

  return (
    <section className="search" aria-label="Company search">
      <form className="panel" onSubmit={handleSubmit}>
        <label className="search-label" htmlFor="company-query">
          Registered name, former name or company number
        </label>
        <div className="search-row">
          <input
            id="company-query"
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit">Search</button>
        </div>
      </form>

      <div className="search-status" aria-live="polite">
        {showEmptyMessage && <p>Enter a registered name, former name or company number</p>}
        {hasQuery && !showsCloseMatches && (
          <p>
            {matches.length} {matches.length === 1 ? 'result' : 'results'} for{' '}
            <strong className="search-query">“{submittedQuery}”</strong>
          </p>
        )}
        {hasQuery && showsCloseMatches && (
          <p>
            No exact match for <strong className="search-query">“{submittedQuery}”</strong>. Showing{' '}
            {matches.length} close {matches.length === 1 ? 'match' : 'matches'}.
          </p>
        )}
        {hasQuery && matches.length === 0 && (
          <p>
            {hasOnlyOptionalWords(submittedQuery)
              ? 'Enter a more distinctive word from the company name.'
              : 'Check the spelling, use fewer words or enter the full company number.'}
          </p>
        )}
      </div>

      {matches.length > 0 && (
        <ol className="results">
          {matches.map((match) => (
            <ResultCard key={match.company.company_number} {...match} />
          ))}
        </ol>
      )}
    </section>
  );
}

export default CompanySearch;
