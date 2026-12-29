import CompanySearch from './CompanySearch.tsx';
import rawCompanies from './data/companies.json';
import type { Company } from './types.ts';

const companies = rawCompanies as Company[];

function App() {
  return (
    <main className="page">
      <header className="page-header">
        <h1>Company Search</h1>
        <p>Search by name, old name or number. Small spelling mistakes are fine.</p>
      </header>

      <CompanySearch companies={companies} />
    </main>
  );
}

export default App;
