import JSZip from 'jszip';
import type { ExpenseRow, UserSettings } from '../types';
import { sortExpenseRows } from './duplicates';
import { inferClaimMonth } from './excel';

function sanitizeFileSegment(raw: string, maxLen = 60): string {
  return raw
    .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/g, '')
    .slice(0, maxLen)
    .trim();
}

function extractDatePart(usedAt: string): string {
  const m = usedAt.trim().match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (!m) return '날짜미상';
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function resolveExtension(file: File): string {
  const nameMatch = file.name?.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (nameMatch) {
    const ext = nameMatch[1].toLowerCase();
    if (ext === 'jpeg') return 'jpg';
    return ext;
  }
  const mimeMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/heic': 'heic',
    'image/heif': 'heif',
  };
  return mimeMap[file.type] || 'jpg';
}

/**
 * Format: {날짜}_{메모}_{금액}원.{ext}
 * Example: 2026-11-18_국가보안기술연구소 외근 조식_11200원.jpg
 */
export function buildReceiptImageBaseName(row: ExpenseRow): string {
  const datePart = extractDatePart(row.usedAt);
  const labelRaw = row.memo.trim() || row.merchant.trim() || '영수증';
  const labelPart = sanitizeFileSegment(labelRaw) || '영수증';
  const amountNum = Number.isFinite(row.amount) ? Math.max(0, Math.round(row.amount)) : 0;
  return `${datePart}_${labelPart}_${amountNum}원`;
}

export function buildZipArchiveName(rows: ExpenseRow[], settings: UserSettings): string {
  const month = inferClaimMonth(rows, settings.claimMonth);
  const name = sanitizeFileSegment(settings.userName.trim() || '사용자', 30) || '사용자';
  return `${month}월 영수증 - ${name}.zip`;
}

export async function createReceiptsZipBlob(
  rows: ExpenseRow[],
  fileMap: Map<string, File>
): Promise<{ blob: Blob; fileNames: string[] }> {
  const zip = new JSZip();
  const sorted = sortExpenseRows(rows);
  const usedCounts = new Map<string, number>();
  const fileNames: string[] = [];

  for (const row of sorted) {
    const file = fileMap.get(row.id);
    if (!file) continue;

    const baseName = buildReceiptImageBaseName(row);
    const ext = resolveExtension(file);
    const key = `${baseName}.${ext}`.toLowerCase();
    const count = (usedCounts.get(key) ?? 0) + 1;
    usedCounts.set(key, count);

    const finalName = count === 1 ? `${baseName}.${ext}` : `${baseName}_${count}.${ext}`;
    zip.file(finalName, file);
    fileNames.push(finalName);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileNames };
}

export async function downloadReceiptsZip(
  rows: ExpenseRow[],
  fileMap: Map<string, File>,
  settings: UserSettings
): Promise<{ archiveName: string; count: number }> {
  const { blob, fileNames } = await createReceiptsZipBlob(rows, fileMap);
  const archiveName = buildZipArchiveName(rows, settings);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = archiveName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { archiveName, count: fileNames.length };
}
