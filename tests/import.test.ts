import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseAndValidateCompaniesCsv } from '../scripts/import-core.ts';

const HEADER = 'company_number,name,old_name,state,incorporated,status,paid_up_capital_inr';

const tempDirs: string[] = [];

function createTempFixture(name: string, content: string): { dir: string; csvPath: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'filesure-import-test-'));
  tempDirs.push(dir);
  const csvPath = path.join(dir, name);
  writeFileSync(csvPath, content, 'utf8');
  return { dir, csvPath };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('parseAndValidateCompaniesCsv', () => {
  it('parses a valid fixture with exact field types and null blank old_name', () => {
    const csv = [
      HEADER,
      'U25671UP2001PTC181378,Westbrooke Infra India Private Limited,Rangoliya Infra Private Limited,Uttar Pradesh,2001-02-23,Active,4400000',
      'L96072WB1993PTC127811,"Alpha, Beta (India) Pvt Ltd",,West Bengal,2024-02-29,Strike Off,0',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.companies).toEqual([
      {
        company_number: 'U25671UP2001PTC181378',
        name: 'Westbrooke Infra India Private Limited',
        old_name: 'Rangoliya Infra Private Limited',
        state: 'Uttar Pradesh',
        incorporated: '2001-02-23',
        status: 'Active',
        paid_up_capital_inr: 4400000,
      },
      {
        company_number: 'L96072WB1993PTC127811',
        name: 'Alpha, Beta (India) Pvt Ltd',
        old_name: null,
        state: 'West Bengal',
        incorporated: '2024-02-29',
        status: 'Strike Off',
        paid_up_capital_inr: 0,
      },
    ]);
    expect(typeof result.companies[0].company_number).toBe('string');
    expect(typeof result.companies[0].incorporated).toBe('string');
    expect(typeof result.companies[0].paid_up_capital_inr).toBe('number');
    expect(result.summary.totalRows).toBe(2);
    expect(result.summary.uniqueCompanyNumbers).toBe(2);
    expect(result.summary.withOldName).toBe(1);
    expect(result.summary.withoutOldName).toBe(1);
  });

  it('fails when company_number is duplicated ignoring case and spaces', () => {
    const csv = [
      HEADER,
      'U63241UP2023PTC100000,First Company Private Limited,,Uttar Pradesh,2023-07-22,Active,100000',
      'u63241up2023 ptc100000,Second Company Private Limited,,Rajasthan,2020-01-10,Active,200000',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors.some((e) => e.row === 3 && e.column === 'company_number' && /duplicate/i.test(e.reason))).toBe(true);
  });

  it('fails when the header is missing a column', () => {
    const csv = [
      'company_number,name,old_name,state,incorporated,status',
      'U63241UP2023PTC100000,First Company Private Limited,,Uttar Pradesh,2023-07-22,Active',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].row).toBe(1);
    expect(result.errors[0].column).toBe('header');
  });

  it('fails when a data row is missing a column (does not have 7 fields)', () => {
    const csv = [
      HEADER,
      'U63241UP2023PTC100000,First Company Private Limited,,Uttar Pradesh,2023-07-22,Active',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].row).toBe(2);
    expect(result.errors[0].reason).toMatch(/expected 7 fields, got 6/i);
  });

  it('fails when name is blank', () => {
    const csv = [
      HEADER,
      'U63241UP2023PTC100000,   ,,Uttar Pradesh,2023-07-22,Active,100000',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].row).toBe(2);
    expect(result.errors[0].column).toBe('name');
    expect(result.errors[0].reason).toMatch(/blank/i);
  });

  it('fails when incorporated is not a real YYYY-MM-DD date', () => {
    const csv = [
      HEADER,
      'U63241UP2023PTC100000,First Company Private Limited,,Uttar Pradesh,2023-02-29,Active,100000',
      'U26441RJ1988PLC100137,Second Company Limited,,Rajasthan,2023-13-01,Active,200000',
      'U63583TN2003PTC100274,Third Company Private Limited,,Tamil Nadu,22-07-2023,Active,300000',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toHaveLength(3);
    expect(result.errors[0]).toMatchObject({ row: 2, column: 'incorporated' });
    expect(result.errors[1]).toMatchObject({ row: 3, column: 'incorporated' });
    expect(result.errors[2]).toMatchObject({ row: 4, column: 'incorporated' });
  });

  it('fails for invalid paid_up_capital_inr and invalid status', () => {
    const csv = [
      HEADER,
      'U63241UP2023PTC100000,First Company Private Limited,,Uttar Pradesh,2023-07-22,Unknown,-50',
      'U26441RJ1988PLC100137,Second Company Limited,,Rajasthan,2020-01-10,Active,12.5',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ row: 2, column: 'status' }),
        expect.objectContaining({ row: 2, column: 'paid_up_capital_inr' }),
        expect.objectContaining({ row: 3, column: 'paid_up_capital_inr' }),
      ]),
    );
  });

  it('warns without failing when company_number does not match the format regex', () => {
    const csv = [
      HEADER,
      'BAD-NUMBER-123,Valid Company Private Limited,,Delhi,2020-01-10,Active,50000',
    ].join('\n');

    const result = parseAndValidateCompaniesCsv(csv);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatchObject({ row: 2, column: 'company_number' });
    expect(result.companies).toHaveLength(1);
  });

  it('CLI exits non-zero and does not write output when CSV has an error', () => {
    const { dir, csvPath } = createTempFixture(
      'invalid.csv',
      [
        HEADER,
        'U63241UP2023PTC100000,,Old Co,Uttar Pradesh,2023-07-22,Active,100000',
      ].join('\n'),
    );
    const outPath = path.join(dir, 'out.json');

    const run = spawnSync(
      process.execPath,
      [path.resolve('scripts/import-companies.ts'), '--input', csvPath, '--output', outPath],
      { encoding: 'utf8' },
    );

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/Row 2, column "name"/);
    expect(existsSync(outPath)).toBe(false);
  });
});
