export type EvidenceType = '개인카드' | '법인카드' | '현금영수증' | '간이영수증' | '기타';
export type PaymentStatus = '지급대기' | '지급완료' | '반려';
export type DuplicateStatus = '중복아님' | '중복의심';
export type OcrStatus = 'pending' | 'processing' | 'done' | 'error' | 'manual';

export interface ExpenseRow {
  id: string;
  /** 사용일시(초단위): YYYY-MM-DD HH:MM:SS */
  usedAt: string;
  /** 사용자 */
  userName: string;
  /** 업체명 */
  merchant: string;
  /** 사업자등록번호 (10자리 숫자 문자열, 없으면 빈 문자열) */
  businessNumber: string;
  /** 금액 */
  amount: number;
  /** 부가세 */
  vat: number;
  /** 분류 */
  category: string;
  /** 증빙구분 */
  evidenceType: string;
  /** 지급상태 */
  paymentStatus: string;
  /** 중복 */
  duplicateStatus: DuplicateStatus;
  /** 중복 상태를 사용자가 수동 고정했는지 여부 */
  duplicateManual?: boolean;
  /** 메모 */
  memo: string;

  // UI/OCR 메타데이터 (엑셀 내보내기에는 포함되지 않음)
  ocrStatus: OcrStatus;
  ocrProgress?: number;
  ocrError?: string;
  rawOcrText?: string;
  imagePreviewUrl?: string;
  fileName?: string;
  createdAt: number;
}

export interface UserSettings {
  userName: string;
  evidenceType: string;
  paymentStatus: string;
  claimMonth: string; // '' 이면 영수증 날짜에서 자동 추론, 아니면 '10' / '11' 등
  quickMemos: string[];
}

export interface ParsedReceipt {
  usedAt: string;
  merchant: string;
  businessNumber: string;
  amount: number;
  vat: number;
  rawText: string;
  warnings: string[];
}
