import { Eye, Loader2, Trash2, AlertCircle, Check } from 'lucide-react';
import type { ExpenseRow } from '../types';
import { EXCEL_HEADERS } from '../lib/excel';

interface ExpenseTableProps {
  rows: ExpenseRow[];
  onChange: (id: string, patch: Partial<ExpenseRow>) => void;
  onDelete: (id: string) => void;
  onInspect: (row: ExpenseRow) => void;
}

export function ExpenseTable({ rows, onChange, onDelete, onInspect }: ExpenseTableProps) {
  if (rows.length === 0) {
    return (
      <div className="dusk-empty-ledger">
        <p className="text-sm font-medium text-ink-2">아직 정리된 영수증 내역이 없습니다.</p>
        <p className="mt-1 text-xs text-muted">
          위에서 영수증 사진을 올리거나, 우측 상단에서 기존 엑셀 파일을 불러와 이어서 작성하세요.
        </p>
      </div>
    );
  }

  return (
    <div className="dusk-ledger-wrap">
      <table className="dusk-ledger">
        <thead>
          <tr>
            <th className="w-12 text-center">원본</th>
            {EXCEL_HEADERS.map((header) => (
              <th key={header}>{header}</th>
            ))}
            <th className="w-11 text-center">삭제</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isBusy = row.ocrStatus === 'processing' || row.ocrStatus === 'pending';
            const needsCheck =
              !isBusy &&
              (!row.usedAt || !row.merchant || row.amount <= 0 || row.ocrStatus === 'error');
            const isFlagged = needsCheck || row.duplicateStatus === '중복의심';

            return (
              <tr key={row.id} className={isFlagged ? 'dusk-row-flagged' : ''}>
                {/* Thumbnail & status */}
                <td className="text-center">
                  <div className="flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onInspect(row)}
                      title="영수증 원본 보기 및 상세 수정"
                      aria-label={`${row.merchant || '영수증'} 원본 보기`}
                      className="dusk-icon-btn overflow-hidden border border-rule bg-paper-2"
                    >
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 text-accent dusk-spin keep-motion" aria-hidden="true" />
                      ) : row.imagePreviewUrl ? (
                        <img
                          src={row.imagePreviewUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    {needsCheck ? (
                      <span
                        title={row.ocrError || '비어 있는 항목을 확인해 주세요'}
                        className="text-accent-2"
                        aria-label="확인 필요"
                      >
                        <AlertCircle className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : row.ocrStatus === 'done' ? (
                      <span className="text-accent" aria-label="인식 완료">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </div>
                </td>

                {/* A: 사용일시(초단위) */}
                <td>
                  <input
                    type="text"
                    aria-label="사용일시"
                    value={row.usedAt}
                    placeholder={isBusy ? '인식 중…' : 'YYYY-MM-DD HH:MM:SS'}
                    onChange={(e) => onChange(row.id, { usedAt: e.target.value })}
                    className={`dusk-cell-input num w-[146px] ${
                      !isBusy && !row.usedAt ? 'dusk-cell-warn' : ''
                    }`}
                  />
                </td>

                {/* B: 사용자 */}
                <td>
                  <input
                    type="text"
                    aria-label="사용자"
                    value={row.userName}
                    onChange={(e) => onChange(row.id, { userName: e.target.value })}
                    className="dusk-cell-input w-[68px]"
                  />
                </td>

                {/* C: 업체명 */}
                <td>
                  <input
                    type="text"
                    aria-label="업체명"
                    value={row.merchant}
                    placeholder={isBusy ? '인식 중…' : '업체명 입력'}
                    onChange={(e) => onChange(row.id, { merchant: e.target.value })}
                    className={`dusk-cell-input w-[172px] font-medium ${
                      !isBusy && !row.merchant ? 'dusk-cell-warn' : ''
                    }`}
                  />
                </td>

                {/* D: 사업자등록번호 */}
                <td>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="사업자등록번호"
                    value={row.businessNumber}
                    placeholder="-"
                    onChange={(e) =>
                      onChange(row.id, { businessNumber: e.target.value.replace(/\D/g, '') })
                    }
                    className="dusk-cell-input num w-[96px] text-muted"
                  />
                </td>

                {/* E: 금액 */}
                <td>
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="금액"
                    value={row.amount}
                    onChange={(e) =>
                      onChange(row.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className={`dusk-cell-input num w-[86px] text-right font-medium ${
                      !isBusy && row.amount <= 0 ? 'dusk-cell-warn' : ''
                    }`}
                  />
                </td>

                {/* F: 부가세 */}
                <td>
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="부가세"
                    value={row.vat}
                    onChange={(e) =>
                      onChange(row.id, { vat: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="dusk-cell-input num w-[72px] text-right text-muted"
                  />
                </td>

                {/* G: 분류 */}
                <td>
                  <input
                    type="text"
                    aria-label="분류"
                    value={row.category}
                    onChange={(e) => onChange(row.id, { category: e.target.value })}
                    className="dusk-cell-input w-[68px]"
                  />
                </td>

                {/* H: 증빙구분 */}
                <td>
                  <select
                    aria-label="증빙구분"
                    value={row.evidenceType}
                    onChange={(e) => onChange(row.id, { evidenceType: e.target.value })}
                    className="dusk-cell-select w-[84px]"
                  >
                    <option value="개인카드">개인카드</option>
                    <option value="법인카드">법인카드</option>
                    <option value="현금영수증">현금영수증</option>
                    <option value="간이영수증">간이영수증</option>
                    <option value="기타">기타</option>
                  </select>
                </td>

                {/* I: 지급상태 */}
                <td>
                  <select
                    aria-label="지급상태"
                    value={row.paymentStatus}
                    onChange={(e) => onChange(row.id, { paymentStatus: e.target.value })}
                    className="dusk-cell-select w-[82px]"
                  >
                    <option value="지급대기">지급대기</option>
                    <option value="지급완료">지급완료</option>
                    <option value="반려">반려</option>
                  </select>
                </td>

                {/* J: 중복 */}
                <td>
                  <select
                    aria-label="중복 여부"
                    value={row.duplicateStatus}
                    onChange={(e) =>
                      onChange(row.id, {
                        duplicateStatus: e.target.value as ExpenseRow['duplicateStatus'],
                        duplicateManual: true,
                      })
                    }
                    className={`dusk-cell-select w-[84px] ${
                      row.duplicateStatus === '중복의심' ? 'dusk-cell-dup-flagged' : 'text-muted'
                    }`}
                  >
                    <option value="중복아님">중복아님</option>
                    <option value="중복의심">중복의심</option>
                  </select>
                </td>

                {/* K: 메모 */}
                <td>
                  <input
                    type="text"
                    aria-label="메모"
                    value={row.memo}
                    placeholder="메모 입력"
                    onChange={(e) => onChange(row.id, { memo: e.target.value })}
                    className="dusk-cell-input dusk-cell-memo min-w-[200px]"
                  />
                </td>

                {/* Delete */}
                <td className="text-center">
                  <button
                    type="button"
                    onClick={() => onDelete(row.id)}
                    title="행 삭제"
                    aria-label={`${row.merchant || '항목'} 삭제`}
                    className="dusk-icon-btn dusk-icon-btn-danger mx-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
