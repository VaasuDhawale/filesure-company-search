import CompanySearch from './CompanySearch.tsx';
import rawCompanies from './data/companies.json';
import type { Company } from './types.ts';

const companies = rawCompanies as Company[];

function computeCounts(values: string[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function App() {
  const totalRows = companies.length;
  const withOldName = companies.filter((company) => company.old_name !== null).length;
  const withoutOldName = totalRows - withOldName;
  const statusCounts = computeCounts(companies.map((company) => company.status));
  const stateCounts = computeCounts(companies.map((company) => company.state));
  const stateSum = stateCounts.reduce((sum, [, count]) => sum + count, 0);
  const firstTen = companies.slice(0, 10);

  return (
    <main className="page">
      <header className="page-header">
        <h1>Company Search</h1>
      </header>

      <CompanySearch companies={companies} />

      <header className="page-header report-header">
        <p className="eyebrow">Phase 1 · Data Verification</p>
        <h2>Company Import Report</h2>
        <p className="subtitle">
          Generated from <code>data/companies.csv</code> into <code>src/data/companies.json</code>.
        </p>
      </header>

      <section className="stats-grid" aria-label="Import summary">
        <div className="stat-card">
          <span className="stat-label">Total Rows</span>
          <strong className="stat-value">{totalRows}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Rows With Old Name</span>
          <strong className="stat-value">{withOldName}</strong>
          <span className="stat-note">{withoutOldName} null</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Distinct States</span>
          <strong className="stat-value">{stateCounts.length}</strong>
          <span className="stat-note">sum: {stateSum}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Distinct Statuses</span>
          <strong className="stat-value">{statusCounts.length}</strong>
        </div>
      </section>

      <section className="counts-grid">
        <div className="panel">
          <h3>Counts by Status</h3>
          <table>
            <thead>
              <tr>
                <th>Status</th>
                <th className="num">Count</th>
              </tr>
            </thead>
            <tbody>
              {statusCounts.map(([status, count]) => (
                <tr key={status}>
                  <td>{status}</td>
                  <td className="num">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <h3>Counts by State</h3>
          <table>
            <thead>
              <tr>
                <th>State</th>
                <th className="num">Count</th>
              </tr>
            </thead>
            <tbody>
              {stateCounts.map(([state, count]) => (
                <tr key={state}>
                  <td>{state}</td>
                  <td className="num">{count}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                <th className="num">{stateSum}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="panel">
        <h3>First 10 Rows</h3>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>company_number</th>
                <th>name</th>
                <th>old_name</th>
                <th>state</th>
                <th>incorporated</th>
                <th>status</th>
                <th className="num">paid_up_capital_inr</th>
              </tr>
            </thead>
            <tbody>
              {firstTen.map((company) => (
                <tr key={company.company_number}>
                  <td className="mono">{company.company_number}</td>
                  <td>{company.name}</td>
                  <td>{company.old_name ?? <span className="muted">null</span>}</td>
                  <td>{company.state}</td>
                  <td className="mono">{company.incorporated}</td>
                  <td>{company.status}</td>
                  <td className="num mono">{company.paid_up_capital_inr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

export default App;
