import { useState } from 'react';
import { X, FileText, ChevronDown, ChevronUp, AlertTriangle, Image as ImageIcon } from 'lucide-react';
import type { ExpenseRow } from '../types';

interface ReceiptDetailModalProps {
  row: ExpenseRow;
  quickMemos: string[];
  onChange: (id: string, patch: Partial<ExpenseRow>) => void;
  onClose: () => void;
}

export function ReceiptDetailModal({
  row,
  quickMemos,
  onChange,
  onClose,
}: ReceiptDetailModalProps) {
  const [showRawOcr, setShowRawOcr] = useState(false);

  return (
    <div className="dusk-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="영수증 상세 확인 및 수정">
      <div className="dusk-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-rule px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-medium text-ink">영수증 원본 대조 및 수정</h2>
            <p className="mt-1 text-xs text-muted">
              {row.fileName || '직접 입력 항목'} (수정하면 표에 바로 반영됩니다)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="dusk-icon-btn"
            aria-label="닫기"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Left: Dusk Bone Well holding the receipt photograph */}
          <div className="flex flex-col gap-3 min-w-0">
            <div className="dusk-bone-well">
              {row.imagePreviewUrl ? (
                <img
                  src={row.imagePreviewUrl}
                  alt={row.merchant || '영수증 원본 이미지'}
                  className="object-contain"
                />
              ) : (
                <div className="text-center text-sm text-well-muted">
                  <ImageIcon className="mx-auto mb-2 h-7 w-7 opacity-60" aria-hidden="true" />
                  <p>연결된 영수증 이미지가 없습니다.</p>
                  <p className="mt-1 text-xs">새로고침 후에는 표 데이터만 브라우저에 저장됩니다.</p>
                </div>
              )}
            </div>

            {row.rawOcrText && (
              <div className="border-t border-rule pt-3">
                <button
                  type="button"
                  onClick={() => setShowRawOcr((v) => !v)}
                  className="flex w-full items-center justify-between py-1 text-left text-xs font-medium text-muted hover:text-ink"
                >
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    OCR 원본 인식 텍스트
                  </span>
                  {showRawOcr ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {showRawOcr && (
                  <pre className="mt-2 max-h-52 overflow-auto rounded-inner bg-paper p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink-2">
                    {row.rawOcrText}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* Right: Editable Ledger Fields */}
          <div className="flex flex-col gap-4 min-w-0">
            {row.ocrError && (
              <div className="flex items-start gap-2 rounded-inner border border-accent-2/40 bg-accent-2/10 p-3 text-xs text-accent-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{row.ocrError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="dusk-field sm:col-span-2">
                <span className="dusk-label">사용일시(초단위)</span>
                <input
                  type="text"
                  value={row.usedAt}
                  placeholder="2026-11-18 06:26:24"
                  onChange={(e) => onChange(row.id, { usedAt: e.target.value })}
                  className="dusk-input num"
                />
              </label>

              <label className="dusk-field">
                <span className="dusk-label">사용자</span>
                <input
                  type="text"
                  value={row.userName}
                  onChange={(e) => onChange(row.id, { userName: e.target.value })}
                  className="dusk-input"
                />
              </label>

              <label className="dusk-field">
                <span className="dusk-label">사업자등록번호</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={row.businessNumber}
                  placeholder="숫자 10자리"
                  onChange={(e) =>
                    onChange(row.id, { businessNumber: e.target.value.replace(/\D/g, '') })
                  }
                  className="dusk-input num"
                />
              </label>

              <label className="dusk-field sm:col-span-2">
                <span className="dusk-label">업체명</span>
                <input
                  type="text"
                  value={row.merchant}
                  placeholder="가맹점명"
                  onChange={(e) => onChange(row.id, { merchant: e.target.value })}
                  className="dusk-input"
                />
              </label>

              <label className="dusk-field">
                <span className="dusk-label">금액 (원)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={row.amount}
                  onChange={(e) =>
                    onChange(row.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="dusk-input num font-medium"
                />
              </label>

              <label className="dusk-field">
                <span className="dusk-label">부가세 (원)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={row.vat}
                  onChange={(e) =>
                    onChange(row.id, { vat: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="dusk-input num"
                />
              </label>

              <label className="dusk-field">
                <span className="dusk-label">분류</span>
                <input
                  type="text"
                  value={row.category}
                  placeholder="비워두기 가능"
                  onChange={(e) => onChange(row.id, { category: e.target.value })}
                  className="dusk-input"
                />
              </label>

              <label className="dusk-field">
                <span className="dusk-label">증빙구분</span>
                <select
                  value={row.evidenceType}
                  onChange={(e) => onChange(row.id, { evidenceType: e.target.value })}
                  className="dusk-select"
                >
                  <option value="개인카드">개인카드</option>
                  <option value="법인카드">법인카드</option>
                  <option value="현금영수증">현금영수증</option>
                  <option value="간이영수증">간이영수증</option>
                  <option value="기타">기타</option>
                </select>
              </label>

              <label className="dusk-field">
                <span className="dusk-label">지급상태</span>
                <select
                  value={row.paymentStatus}
                  onChange={(e) => onChange(row.id, { paymentStatus: e.target.value })}
                  className="dusk-select"
                >
                  <option value="지급대기">지급대기</option>
                  <option value="지급완료">지급완료</option>
                  <option value="반려">반려</option>
                </select>
              </label>

              <label className="dusk-field">
                <span className="dusk-label">중복</span>
                <select
                  value={row.duplicateStatus}
                  onChange={(e) =>
                    onChange(row.id, {
                      duplicateStatus: e.target.value as ExpenseRow['duplicateStatus'],
                      duplicateManual: true,
                    })
                  }
                  className="dusk-select"
                >
                  <option value="중복아님">중복아님</option>
                  <option value="중복의심">중복의심</option>
                </select>
              </label>

              <div className="dusk-field sm:col-span-2">
                <label htmlFor="modal-memo-input" className="dusk-label">
                  메모
                </label>
                <input
                  id="modal-memo-input"
                  type="text"
                  value={row.memo}
                  placeholder="예: 국가보안기술연구소 외근 조식"
                  onChange={(e) => onChange(row.id, { memo: e.target.value })}
                  className="dusk-input"
                />
                {quickMemos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {quickMemos.map((qm) => (
                      <button
                        key={qm}
                        type="button"
                        onClick={() => onChange(row.id, { memo: qm })}
                        className={`dusk-chip ${row.memo === qm ? 'dusk-chip-active' : ''}`}
                      >
                        {qm}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-auto flex justify-end pt-3">
              <button type="button" onClick={onClose} className="dusk-btn dusk-btn-primary">
                확인 완료
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
