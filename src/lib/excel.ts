import * as XLSX from 'xlsx';
import type { ExpenseRow, UserSettings } from '../types';
import { recomputeDuplicates, sortExpenseRows } from './duplicates';

export const EXCEL_SHEET_NAME = 'Worksheet';

export const EXCEL_HEADERS = [
  '사용일시(초단위)',
  '사용자',
  '업체명',
  '사업자등록번호',
  '금액',
  '부가세',
  '분류',
  '증빙구분',
  '지급상태',
  '중복',
  '메모',
] as const;

export function inferClaimMonth(rows: ExpenseRow[], manualMonth: string): string {
  const trimmed = manualMonth.replace(/[^0-9]/g, '');
  if (trimmed) {
    const m = Number.parseInt(trimmed, 10);
    if (m >= 1 && m <= 12) return String(m);
  }

  const monthCounts = new Map<number, number>();
  for (const row of rows) {
    const match = row.usedAt.match(/^\d{4}-(\d{2})-\d{2}/);
    if (match) {
      const m = Number.parseInt(match[1], 10);
      if (m >= 1 && m <= 12) {
        monthCounts.set(m, (monthCounts.get(m) ?? 0) + 1);
      }
    }
  }

  if (monthCounts.size > 0) {
    let bestMonth = 1;
    let bestCount = -1;
    for (const [m, c] of monthCounts.entries()) {
      if (c > bestCount) {
        bestCount = c;
        bestMonth = m;
      }
    }
    return String(bestMonth);
  }

  return String(new Date().getMonth() + 1);
}

export function buildExportFileName(
  rows: ExpenseRow[],
  settings: UserSettings,
  format: 'xls' | 'xlsx'
): string {
  const month = inferClaimMonth(rows, settings.claimMonth);
  const name = settings.userName.trim() || '사용자';
  return `${month}월 경비청구 - ${name}.${format}`;
}

export function createExpenseWorkbook(rows: ExpenseRow[]): XLSX.WorkBook {
  const sorted = sortExpenseRows(recomputeDuplicates(rows));

  const aoa: (string | number)[][] = [
    [...EXCEL_HEADERS],
    ...sorted.map((r) => [
      r.usedAt || '',
      r.userName || '',
      r.merchant || '',
      r.businessNumber ? r.businessNumber.replace(/\D/g, '') : '',
      Number.isFinite(r.amount) ? r.amount : 0,
      Number.isFinite(r.vat) ? r.vat : 0,
      r.category || '',
      r.evidenceType || '개인카드',
      r.paymentStatus || '지급대기',
      r.duplicateStatus || '중복아님',
      r.memo || '',
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Set column widths cleanly (wider businessNumber col avoids Excel E+09 notation)
  ws['!cols'] = [
    { wch: 20 }, // 사용일시(초단위)
    { wch: 10 }, // 사용자
    { wch: 29 }, // 업체명
    { wch: 15 }, // 사업자등록번호
    { wch: 11 }, // 금액
    { wch: 10 }, // 부가세
    { wch: 10 }, // 분류
    { wch: 11 }, // 증빙구분
    { wch: 11 }, // 지급상태
    { wch: 11 }, // 중복
    { wch: 42 }, // 메모
  ];

  // Ensure 사업자등록번호 cells stay string so Excel never converts them to 5.33E+09
  for (let i = 1; i < aoa.length; i++) {
    const ref = XLSX.utils.encode_cell({ r: i, c: 3 });
    const cell = ws[ref];
    if (cell && cell.v !== '') {
      cell.t = 's';
      cell.v = String(cell.v);
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, EXCEL_SHEET_NAME);
  return wb;
}

export function downloadExpenseExcel(
  rows: ExpenseRow[],
  settings: UserSettings,
  format: 'xls' | 'xlsx'
): void {
  const wb = createExpenseWorkbook(rows);
  const fileName = buildExportFileName(rows, settings, format);
  XLSX.writeFile(wb, fileName, {
    bookType: format === 'xls' ? 'biff8' : 'xlsx',
  });
}

function normalizeBizNum(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    return String(Math.round(val)).padStart(10, '0');
  }
  return String(val).replace(/\D/g, '');
}

function normalizeNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val) : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9-]/g, '');
    const parsed = Number.parseInt(cleaned, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export async function importExpenseExcelFile(
  file: File,
  defaultSettings: UserSettings
): Promise<ExpenseRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];

  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: true,
  });

  const now = Date.now();
  const imported: ExpenseRow[] = [];

  rawRows.forEach((r, idx) => {
    const usedAt = String(r['사용일시(초단위)'] ?? r['사용일시'] ?? '').trim();
    const merchant = String(r['업체명'] ?? r['가맹점명'] ?? '').trim();
    const amount = normalizeNumber(r['금액']);
    const memo = String(r['메모'] ?? '').trim();

    // Skip completely empty rows
    if (!usedAt && !merchant && amount === 0 && !memo) return;

    const dupRaw = String(r['중복'] ?? '').trim();
    const duplicateStatus = dupRaw === '중복의심' ? '중복의심' : '중복아님';

    imported.push({
      id: `imp-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      usedAt,
      userName: String(r['사용자'] ?? defaultSettings.userName).trim() || defaultSettings.userName,
      merchant,
      businessNumber: normalizeBizNum(r['사업자등록번호']),
      amount,
      vat: normalizeNumber(r['부가세']),
      category: String(r['분류'] ?? '').trim(),
      evidenceType:
        String(r['증빙구분'] ?? defaultSettings.evidenceType).trim() || defaultSettings.evidenceType,
      paymentStatus:
        String(r['지급상태'] ?? defaultSettings.paymentStatus).trim() ||
        defaultSettings.paymentStatus,
      duplicateStatus,
      memo,
      ocrStatus: 'manual',
      createdAt: now - idx,
    });
  });

  return imported;
}
