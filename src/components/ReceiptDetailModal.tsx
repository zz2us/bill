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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">영수증 상세 확인 및 수정</h2>
              <p className="text-xs text-slate-500">
                {row.fileName || '직접 입력 항목'} · 수정 내용은 엑셀 표에 즉시 반영됩니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-2">
          {/* Left: Receipt Image */}
          <div className="flex flex-col gap-3">
            <div className="flex min-h-[320px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-3">
              {row.imagePreviewUrl ? (
                <img
                  src={row.imagePreviewUrl}
                  alt={row.merchant || '영수증 이미지'}
                  className="max-h-[540px] w-auto rounded-lg object-contain shadow-xs"
                />
              ) : (
                <div className="text-center text-sm text-slate-400">
                  <ImageIcon className="mx-auto mb-2 h-8 w-8 opacity-50" />
                  <p>현재 세션에 연결된 영수증 이미지가 없습니다.</p>
                  <p className="mt-1 text-xs">(새로고침 후에는 데이터만 임시저장됩니다)</p>
                </div>
              )}
            </div>

            {row.rawOcrText && (
              <div className="rounded-xl border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setShowRawOcr((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    OCR 원본 인식 텍스트 보기
                  </span>
                  {showRawOcr ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showRawOcr && (
                  <pre className="max-h-56 overflow-auto border-t border-slate-200 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-700">
                    {row.rawOcrText}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* Right: Editable Fields */}
          <div className="flex flex-col gap-4">
            {row.ocrError && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{row.ocrError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">사용일시(초단위)</span>
                <input
                  type="text"
                  value={row.usedAt}
                  placeholder="2026-11-18 06:26:24"
                  onChange={(e) => onChange(row.id, { usedAt: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">사용자</span>
                <input
                  type="text"
                  value={row.userName}
                  onChange={(e) => onChange(row.id, { userName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">사업자등록번호</span>
                <input
                  type="text"
                  value={row.businessNumber}
                  placeholder="숫자 10자리 (선택)"
                  onChange={(e) =>
                    onChange(row.id, { businessNumber: e.target.value.replace(/\D/g, '') })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">업체명</span>
                <input
                  type="text"
                  value={row.merchant}
                  placeholder="가맹점명"
                  onChange={(e) => onChange(row.id, { merchant: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">금액 (원)</span>
                <input
                  type="number"
                  value={row.amount}
                  onChange={(e) =>
                    onChange(row.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold tabular-nums focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">부가세 (원)</span>
                <input
                  type="number"
                  value={row.vat}
                  onChange={(e) =>
                    onChange(row.id, { vat: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">분류</span>
                <input
                  type="text"
                  value={row.category}
                  placeholder="비워두기 가능"
                  onChange={(e) => onChange(row.id, { category: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">증빙구분</span>
                <select
                  value={row.evidenceType}
                  onChange={(e) => onChange(row.id, { evidenceType: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                >
                  <option value="개인카드">개인카드</option>
                  <option value="법인카드">법인카드</option>
                  <option value="현금영수증">현금영수증</option>
                  <option value="간이영수증">간이영수증</option>
                  <option value="기타">기타</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">지급상태</span>
                <select
                  value={row.paymentStatus}
                  onChange={(e) => onChange(row.id, { paymentStatus: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                >
                  <option value="지급대기">지급대기</option>
                  <option value="지급완료">지급완료</option>
                  <option value="반려">반려</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">중복</span>
                <select
                  value={row.duplicateStatus}
                  onChange={(e) =>
                    onChange(row.id, {
                      duplicateStatus: e.target.value as ExpenseRow['duplicateStatus'],
                      duplicateManual: true,
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                >
                  <option value="중복아님">중복아님</option>
                  <option value="중복의심">중복의심</option>
                </select>
              </label>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">메모</span>
                <input
                  type="text"
                  value={row.memo}
                  placeholder="예: 국가보안기술연구소 외근 조식"
                  onChange={(e) => onChange(row.id, { memo: e.target.value })}
                  className="rounded-lg border border-blue-300 bg-blue-50/30 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
                {quickMemos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {quickMemos.map((qm) => (
                      <button
                        key={qm}
                        type="button"
                        onClick={() => onChange(row.id, { memo: qm })}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        {qm}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-auto flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
              >
                확인 완료
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
