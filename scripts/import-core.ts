import Papa from 'papaparse';
import { ALLOWED_STATUSES, type Company, type CompanyStatus } from '../src/types.ts';

export const EXPECTED_HEADER = [
  'company_number',
  'name',
  'old_name',
  'state',
  'incorporated',
  'status',
  'paid_up_capital_inr',
] as const;

export const COMPANY_NUMBER_PATTERN = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const NON_NEGATIVE_INTEGER_PATTERN = /^\d+$/;
const ALLOWED_STATUS_SET = new Set<string>(ALLOWED_STATUSES);

export interface ValidationIssue {
  row: number;
  column: string;
  reason: string;
}

export interface ImportSummary {
  totalRows: number;
  uniqueCompanyNumbers: number;
  withOldName: number;
  withoutOldName: number;
  byStatus: Record<string, number>;
  byState: Record<string, number>;
  errorCount: number;
  warningCount: number;
}

export interface ImportResult {
  companies: Company[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  summary: ImportSummary;
}

function isRealIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function isNonNegativeInteger(value: string): boolean {
  if (!NON_NEGATIVE_INTEGER_PATTERN.test(value)) {
    return false;
  }

  const numericValue = Number(value);
  return Number.isSafeInteger(numericValue) && numericValue >= 0;
}

function normalizeCompanyNumberForDedup(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

export function formatIssue(issue: ValidationIssue): string {
  return `Row ${issue.row}, column "${issue.column}": ${issue.reason}`;
}

export function parseAndValidateCompaniesCsv(csvText: string): ImportResult {
  const withoutBom = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  const trimmedTrailingNewline = withoutBom.replace(/\r?\n$/, '');

  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const companies: Company[] = [];
  const seenCompanyNumbers = new Map<string, number>();

  if (trimmedTrailingNewline.length === 0) {
    errors.push({
      row: 1,
      column: 'header',
      reason: `CSV is empty; expected header: ${EXPECTED_HEADER.join(',')}`,
    });

    return {
      companies,
      errors,
      warnings,
      summary: {
        totalRows: 0,
        uniqueCompanyNumbers: 0,
        withOldName: 0,
        withoutOldName: 0,
        byStatus: {},
        byState: {},
        errorCount: errors.length,
        warningCount: warnings.length,
      },
    };
  }

  const parsed = Papa.parse<string[]>(trimmedTrailingNewline, {
    header: false,
    skipEmptyLines: false,
  });

  for (const parseError of parsed.errors) {
    errors.push({
      row: typeof parseError.row === 'number' ? parseError.row + 1 : 0,
      column: '(csv)',
      reason: parseError.message,
    });
  }

  const rows = parsed.data;
  const headerRow = rows[0] ?? [];
  const headerMatches =
    headerRow.length === EXPECTED_HEADER.length &&
    EXPECTED_HEADER.every((col, index) => headerRow[index] === col);

  if (!headerMatches) {
    errors.push({
      row: 1,
      column: 'header',
      reason: `Expected header "${EXPECTED_HEADER.join(',')}", got "${headerRow.join(',')}"`,
    });

    return {
      companies,
      errors,
      warnings,
      summary: {
        totalRows: 0,
        uniqueCompanyNumbers: 0,
        withOldName: 0,
        withoutOldName: 0,
        byStatus: {},
        byState: {},
        errorCount: errors.length,
        warningCount: warnings.length,
      },
    };
  }

  for (let i = 1; i < rows.length; i += 1) {
    const rowNumber = i + 1;
    const row = rows[i];

    if (row.length !== EXPECTED_HEADER.length) {
      errors.push({
        row: rowNumber,
        column: '(row)',
        reason: `Expected ${EXPECTED_HEADER.length} fields, got ${row.length}`,
      });
      continue;
    }

    const [
      companyNumber,
      name,
      oldName,
      state,
      incorporated,
      status,
      paidUpCapitalRaw,
    ] = row;

    const rowStartErrors = errors.length;

    const requiredFields: Array<[string, string]> = [
      ['company_number', companyNumber],
      ['name', name],
      ['state', state],
      ['incorporated', incorporated],
      ['status', status],
      ['paid_up_capital_inr', paidUpCapitalRaw],
    ];

    for (const [column, value] of requiredFields) {
      if (value.trim() === '') {
        errors.push({
          row: rowNumber,
          column,
          reason: 'Field is blank',
        });
      }
    }

    if (companyNumber.trim() !== '') {
      const dedupKey = normalizeCompanyNumberForDedup(companyNumber);
      const firstRow = seenCompanyNumbers.get(dedupKey);
      if (firstRow !== undefined) {
        errors.push({
          row: rowNumber,
          column: 'company_number',
          reason: `Duplicate company_number "${companyNumber}" (first seen at row ${firstRow})`,
        });
      } else {
        seenCompanyNumbers.set(dedupKey, rowNumber);
      }

      if (!COMPANY_NUMBER_PATTERN.test(companyNumber)) {
        warnings.push({
          row: rowNumber,
          column: 'company_number',
          reason: `Does not match expected format ${COMPANY_NUMBER_PATTERN.source}: "${companyNumber}"`,
        });
      }
    }

    if (incorporated.trim() !== '' && !isRealIsoDate(incorporated)) {
      errors.push({
        row: rowNumber,
        column: 'incorporated',
        reason: `Invalid date "${incorporated}" (expected a real YYYY-MM-DD date)`,
      });
    }

    if (paidUpCapitalRaw.trim() !== '' && !isNonNegativeInteger(paidUpCapitalRaw)) {
      errors.push({
        row: rowNumber,
        column: 'paid_up_capital_inr',
        reason: `Invalid value "${paidUpCapitalRaw}" (expected a non-negative integer)`,
      });
    }

    if (status.trim() !== '' && !ALLOWED_STATUS_SET.has(status)) {
      errors.push({
        row: rowNumber,
        column: 'status',
        reason: `Invalid status "${status}" (expected one of: ${ALLOWED_STATUSES.join(', ')})`,
      });
    }

    if (errors.length === rowStartErrors) {
      companies.push({
        company_number: companyNumber,
        name,
        old_name: oldName.trim() === '' ? null : oldName,
        state,
        incorporated,
        status: status as CompanyStatus,
        paid_up_capital_inr: Number(paidUpCapitalRaw),
      });
    }
  }

  let withOldName = 0;
  let withoutOldName = 0;
  const statusCounts = new Map<string, number>();
  const stateCounts = new Map<string, number>();

  for (const company of companies) {
    if (company.old_name !== null) {
      withOldName += 1;
    } else {
      withoutOldName += 1;
    }

    statusCounts.set(company.status, (statusCounts.get(company.status) ?? 0) + 1);
    stateCounts.set(company.state, (stateCounts.get(company.state) ?? 0) + 1);
  }

  const byStatus: Record<string, number> = {};
  for (const allowedStatus of ALLOWED_STATUSES) {
    const count = statusCounts.get(allowedStatus) ?? 0;
    if (count > 0) {
      byStatus[allowedStatus] = count;
    }
  }

  const byState: Record<string, number> = {};
  for (const state of [...stateCounts.keys()].sort((a, b) => a.localeCompare(b))) {
    byState[state] = stateCounts.get(state) ?? 0;
  }

  return {
    companies,
    errors,
    warnings,
    summary: {
      totalRows: companies.length,
      uniqueCompanyNumbers: seenCompanyNumbers.size,
      withOldName,
      withoutOldName,
      byStatus,
      byState,
      errorCount: errors.length,
      warningCount: warnings.length,
    },
  };
}
