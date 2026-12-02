import type { ExpenseRow, UserSettings } from '../types';

const ROWS_KEY = 'expense_receipt_rows_v1';
const SETTINGS_KEY = 'expense_receipt_settings_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  userName: '한지우',
  evidenceType: '개인카드',
  paymentStatus: '지급대기',
  claimMonth: '',
  quickMemos: [
    '국가보안기술연구소 외근 조식',
    '국가보안기술연구소 외근 중식',
    '국가보안기술연구소 외근',
    '원자력기술원 외근',
    '외근 교통비',
  ],
};

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      quickMemos:
        Array.isArray(parsed.quickMemos) && parsed.quickMemos.length > 0
          ? parsed.quickMemos
          : DEFAULT_SETTINGS.quickMemos,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadRows(): ExpenseRow[] {
  try {
    const raw = localStorage.getItem(ROWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ExpenseRow[];
    if (!Array.isArray(parsed)) return [];
    // Blob URLs don't survive page reloads; clear stale object URLs and reset stuck processing statuses
    return parsed.map((r) => ({
      ...r,
      imagePreviewUrl: undefined,
      ocrStatus: r.ocrStatus === 'processing' || r.ocrStatus === 'pending' ? 'manual' : r.ocrStatus,
    }));
  } catch {
    return [];
  }
}

export function saveRows(rows: ExpenseRow[]): void {
  try {
    const serializable = rows.map(({ imagePreviewUrl: _ignore, ...rest }) => rest);
    localStorage.setItem(ROWS_KEY, JSON.stringify(serializable));
  } catch {
    // ignore quota errors
  }
}
