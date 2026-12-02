import { Eye, Loader2, Trash2, AlertCircle, CheckCircle2, Image as ImageIcon } from 'lucide-react';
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
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <ImageIcon className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-slate-700">아직 정리된 영수증이 없습니다</p>
        <p className="mt-1 text-xs text-slate-500">
          위에서 영수증 사진을 올리거나, 기존 엑셀 파일을 불러와 이어서 작성할 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1160px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
              <th className="w-12 px-2.5 py-3 text-center">영수증</th>
              {EXCEL_HEADERS.map((header) => (
                <th key={header} className="px-2 py-3 whitespace-nowrap">
                  {header}
                </th>
              ))}
              <th className="w-10 px-2 py-3 text-center">삭제</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const isBusy = row.ocrStatus === 'processing' || row.ocrStatus === 'pending';
              const needsCheck =
                !isBusy && (!row.usedAt || !row.merchant || row.amount <= 0 || row.ocrStatus === 'error');

              return (
                <tr
                  key={row.id}
                  className={`group transition-colors hover:bg-blue-50/30 ${
                    needsCheck ? 'bg-amber-50/30' : ''
                  }`}
                >
                  {/* Thumbnail / Inspect */}
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => onInspect(row)}
                      title="영수증 원본 보기 및 상세 수정"
                      className="relative mx-auto flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-400 transition hover:border-blue-400 hover:text-blue-600"
                    >
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                      ) : row.imagePreviewUrl ? (
                        <>
                          <img
                            src={row.imagePreviewUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition group-hover:bg-slate-900/40 group-hover:opacity-100">
                            <Eye className="h-3.5 w-3.5" />
                          </span>
                        </>
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                    {needsCheck ? (
                      <span
                        title={row.ocrError || '일부 항목을 확인해 주세요'}
                        className="mt-0.5 inline-flex items-center text-[10px] font-medium text-amber-600"
                      >
                        <AlertCircle className="h-3 w-3" />
                      </span>
                    ) : row.ocrStatus === 'done' ? (
                      <span className="mt-0.5 inline-flex items-center text-[10px] text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" />
                      </span>
                    ) : null}
                  </td>

                  {/* A: 사용일시(초단위) */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      value={row.usedAt}
                      placeholder={isBusy ? '인식 중...' : 'YYYY-MM-DD HH:MM:SS'}
                      onChange={(e) => onChange(row.id, { usedAt: e.target.value })}
                      className={`w-[148px] rounded-md border px-2 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none ${
                        !isBusy && !row.usedAt
                          ? 'border-amber-300 bg-amber-50/50'
                          : 'border-transparent bg-transparent hover:border-slate-200 focus:border-blue-500'
                      }`}
                    />
                  </td>

                  {/* B: 사용자 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      value={row.userName}
                      onChange={(e) => onChange(row.id, { userName: e.target.value })}
                      className="w-[68px] rounded-md border border-transparent bg-transparent px-2 py-1.5 text-xs hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </td>

                  {/* C: 업체명 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      value={row.merchant}
                      placeholder={isBusy ? '인식 중...' : '업체명 입력'}
                      onChange={(e) => onChange(row.id, { merchant: e.target.value })}
                      className={`w-[170px] rounded-md border px-2 py-1.5 text-xs font-medium focus:border-blue-500 focus:bg-white focus:outline-none ${
                        !isBusy && !row.merchant
                          ? 'border-amber-300 bg-amber-50/50'
                          : 'border-transparent bg-transparent hover:border-slate-200'
                      }`}
                    />
                  </td>

                  {/* D: 사업자등록번호 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      value={row.businessNumber}
                      placeholder="-"
                      onChange={(e) =>
                        onChange(row.id, { businessNumber: e.target.value.replace(/\D/g, '') })
                      }
                      className="w-[96px] rounded-md border border-transparent bg-transparent px-2 py-1.5 text-xs text-slate-600 tabular-nums hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </td>

                  {/* E: 금액 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="number"
                      value={row.amount}
                      onChange={(e) =>
                        onChange(row.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className={`w-[86px] rounded-md border px-2 py-1.5 text-right text-xs font-semibold tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none ${
                        !isBusy && row.amount <= 0
                          ? 'border-amber-300 bg-amber-50/50'
                          : 'border-transparent bg-transparent hover:border-slate-200'
                      }`}
                    />
                  </td>

                  {/* F: 부가세 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="number"
                      value={row.vat}
                      onChange={(e) =>
                        onChange(row.id, { vat: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-[72px] rounded-md border border-transparent bg-transparent px-2 py-1.5 text-right text-xs text-slate-600 tabular-nums hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </td>

                  {/* G: 분류 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      value={row.category}
                      placeholder=""
                      onChange={(e) => onChange(row.id, { category: e.target.value })}
                      className="w-[68px] rounded-md border border-transparent bg-transparent px-2 py-1.5 text-xs hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </td>

                  {/* H: 증빙구분 */}
                  <td className="px-1.5 py-2">
                    <select
                      value={row.evidenceType}
                      onChange={(e) => onChange(row.id, { evidenceType: e.target.value })}
                      className="w-[84px] rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-xs hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
                    >
                      <option value="개인카드">개인카드</option>
                      <option value="법인카드">법인카드</option>
                      <option value="현금영수증">현금영수증</option>
                      <option value="간이영수증">간이영수증</option>
                      <option value="기타">기타</option>
                    </select>
                  </td>

                  {/* I: 지급상태 */}
                  <td className="px-1.5 py-2">
                    <select
                      value={row.paymentStatus}
                      onChange={(e) => onChange(row.id, { paymentStatus: e.target.value })}
                      className="w-[82px] rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-xs hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
                    >
                      <option value="지급대기">지급대기</option>
                      <option value="지급완료">지급완료</option>
                      <option value="반려">반려</option>
                    </select>
                  </td>

                  {/* J: 중복 */}
                  <td className="px-1.5 py-2">
                    <select
                      value={row.duplicateStatus}
                      onChange={(e) =>
                        onChange(row.id, {
                          duplicateStatus: e.target.value as ExpenseRow['duplicateStatus'],
                          duplicateManual: true,
                        })
                      }
                      className={`w-[82px] rounded-md border px-1.5 py-1.5 text-xs font-medium focus:border-blue-500 focus:bg-white focus:outline-none ${
                        row.duplicateStatus === '중복의심'
                          ? 'border-amber-200 bg-amber-50 text-amber-700'
                          : 'border-transparent bg-transparent text-slate-600 hover:border-slate-200'
                      }`}
                    >
                      <option value="중복아님">중복아님</option>
                      <option value="중복의심">중복의심</option>
                    </select>
                  </td>

                  {/* K: 메모 */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      value={row.memo}
                      placeholder="메모 입력..."
                      onChange={(e) => onChange(row.id, { memo: e.target.value })}
                      className="w-full min-w-[200px] rounded-md border border-slate-200/70 bg-blue-50/20 px-2.5 py-1.5 text-xs text-slate-800 hover:border-blue-300 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </td>

                  {/* Delete */}
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => onDelete(row.id)}
                      title="행 삭제"
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
