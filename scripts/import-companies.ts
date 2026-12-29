import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { formatIssue, parseAndValidateCompaniesCsv } from './import-core.ts';

function readArgValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return undefined;
  }
  return process.argv[index + 1];
}

const inputPath = path.resolve(readArgValue('--input') ?? 'data/companies.csv');
const outputPath = path.resolve(readArgValue('--output') ?? 'src/data/companies.json');

const csvText = readFileSync(inputPath, 'utf8');
const result = parseAndValidateCompaniesCsv(csvText);

for (const warning of result.warnings) {
  console.warn(`WARN: ${formatIssue(warning)}`);
}

if (result.errors.length > 0) {
  for (const error of result.errors) {
    console.error(`ERROR: ${formatIssue(error)}`);
  }
  console.error(
    `Import failed: ${result.errors.length} error(s), ${result.warnings.length} warning(s). Output was not written.`,
  );
  process.exit(1);
}

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(result.companies, null, 2)}\n`, 'utf8');

const { summary } = result;
console.log(`Imported ${summary.totalRows} rows from ${inputPath} -> ${outputPath}`);
console.log(`Errors: ${summary.errorCount}`);
console.log(`Warnings: ${summary.warningCount}`);
console.log(`Unique company numbers: ${summary.uniqueCompanyNumbers}`);
console.log(`With old_name: ${summary.withOldName} (null: ${summary.withoutOldName})`);
console.log('By status:');
for (const [status, count] of Object.entries(summary.byStatus)) {
  console.log(`  ${status}: ${count}`);
}
const stateEntries = Object.entries(summary.byState);
const stateTotal = stateEntries.reduce((sum, [, count]) => sum + count, 0);
console.log(`By state (${stateEntries.length} states, sum ${stateTotal}):`);
for (const [state, count] of stateEntries) {
  console.log(`  ${state}: ${count}`);
}
