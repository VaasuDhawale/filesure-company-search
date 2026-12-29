# FileSure Company Search

Search 600 Indian company records by registered name, former name or company number. The search tolerates partial names and small typos.

**Site address:** https://vaasudhawale-company-search.vercel.app/

The site is hosted on Vercel. Each deployment is started manually and runs the tests and the build first. The copy on GitHub Pages is an earlier version, without the latest search changes.

## What it does

- **Company number:** finds the exact number, ignoring case, spaces, punctuation and a "CIN" label in front.
- **Names:** finds full names, partial names and close misspellings. A match on a former name is labelled "Matched on former name", and a typo match is labelled "Similar spelling".
- **Filters:** narrows results by state and status. If filters hide every match, the page says so and offers to clear them.
- **Suggestions:** if a company number finds nothing but is one typo away from exactly one real number, the page asks "Did you mean…?". It never treats the guess as a result.

## Try these

| Search | Result |
|---|---|
| `U96072WB1993PTC127811` | Westbrooke Infra Private Limited |
| `Westbroke Infra` | Two companies, both "Similar spelling" |
| `Rangolia Infra` | Westbrooke Infra India Private Limited, through a misspelled former name |
| `Jaldhara Healthcare Private Limited` | Four companies; three have this name now and one had it before |
| `U96072WB1993PTC127812` | No results, with a suggestion for the number ending in 811 |

## Run it locally

You need Node.js 24.

```sh
npm ci
npm run dev
```

Then open http://localhost:5173/filesure-company-search/.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Imports the data, checks types and builds into `dist/` |
| `npm run preview` | Serves the build at http://localhost:4173/filesure-company-search/ |
| `npm run import` | Validates the CSV and regenerates the JSON |

## How matching works

1. **Exact matches come first.** If the query equals a company number, registered name or former name, only exact matches are shown. Case and punctuation are ignored in names, and `Pvt` and `Ltd` count as `Private` and `Limited`.
2. **Otherwise, every important word must match** a different word in the same name, in any order. A word matches if it starts the name's word or is a close misspelling of it.
3. **Typo limits depend on the length of the word you type:** none for up to 3 letters, one edit for 4 to 7, and two for 8 or more. Swapping two neighbouring letters counts as one edit. Words containing digits get no typo tolerance.
4. **Spacing is ignored only if nothing matched as typed.** The search then tries joining neighbouring words, so `Blue Peak Infra` finds `Bluepeak Infra` and `WestbrookeInfra` finds `Westbrooke Infra`. A missing or extra space does not count as a typo.
5. **`Private`, `Limited` and `India` never exclude a company.** They only affect the order, because they appear in so many names.
6. **Results are ordered by** fewest typos, then current names before former names, then the closest use of those common words, then active companies, then company number.

Company numbers get no typo tolerance in the results, because a near miss could be a different company. That is why a close number is only offered as a suggestion.

## Data

`data/companies.csv` holds the 600 records supplied by FileSure for this project. The import checks the columns, required fields, dates, statuses, capital amounts and duplicate company numbers. If it finds an error, it writes nothing and the build fails.

The site has no server or database. All 600 records are included in the page's JavaScript, and searching happens in the browser.

## Known limits

- The data is a fixed snapshot, not a live register.
- A name split into three or more pieces may not match: `West bro oke` does not find `Westbrooke`.
- A search can have up to 100 characters. The longest name in the data has 45, and very long text made the page slow. Longer text is refused, not shortened, because searching only part of it could mislead.
- Loading every record in the browser suits 600 companies. A much larger register would need a search server.
- Windows Narrator has not been verified.
- The site has been tested on only one real phone.

## Code

- `src/search.ts`: matching and ranking
- `src/filters.ts`: filters and page messages
- `src/suggestion.ts`: company-number suggestion
- `src/CompanySearch.tsx`: search page
- `scripts/`: CSV import and validation
- `tests/`: automated tests

Built with React, TypeScript, Vite and Vitest.

## Use of AI

AI tools were used to build this project:

- **Claude:** planning, prompts and checkpoint reviews
- **Antigravity:** the initial scaffold and CSV import
- **Claude Code:** search, filters, tests and release work
