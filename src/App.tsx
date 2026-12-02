import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  FileArchive,
  Plus,
  Trash2,
  FolderUp,
  Loader2,
  Check,
  AlertCircle,
  X,
} from 'lucide-react';
import type { ExpenseRow, UserSettings } from './types';
import { recognizeReceiptImage } from './lib/ocr';
import {
  buildExportFileName,
  downloadExpenseExcel,
  importExpenseExcelFile,
} from './lib/excel';
import { downloadReceiptsZip } from './lib/zip';
import { recomputeDuplicates, sortExpenseRows } from './lib/duplicates';
import { loadRows, loadSettings, saveRows, saveSettings } from './lib/storage';
import { ExpenseTable } from './components/ExpenseTable';
import { ReceiptDetailModal } from './components/ReceiptDetailModal';

function formatKRW(n: number): string {
  return n.toLocaleString('ko-KR');
}

function nowFormatted(): string {
  const d = new Date();
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes()
  )}:00`;
}

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [rows, setRows] = useState<ExpenseRow[]>(() =>
    sortExpenseRows(recomputeDuplicates(loadRows()))
  );
  const [uploadMemo, setUploadMemo] = useState('');
  const [newQuickMemo, setNewQuickMemo] = useState('');
  const [showQuickMemoInput, setShowQuickMemoInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [inspectedRowId, setInspectedRowId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(
    null
  );
  const [ocrStageMap, setOcrStageMap] = useState<Record<string, string>>({});
  const [isZipping, setIsZipping] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const fileMapRef = useRef<Map<string, File>>(new Map());

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveRows(rows);
  }, [rows]);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateRow = useCallback((id: string, patch: Partial<ExpenseRow>) => {
    setRows((prev) => {
      const updated = prev.map((r) => (r.id === id ? { ...r, ...patch } : r));
      return sortExpenseRows(recomputeDuplicates(updated));
    });
  }, []);

  const deleteRow = useCallback((id: string) => {
    fileMapRef.current.delete(id);
    setRows((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target?.imagePreviewUrl) {
        URL.revokeObjectURL(target.imagePreviewUrl);
      }
      const next = prev.filter((r) => r.id !== id);
      return sortExpenseRows(recomputeDuplicates(next));
    });
    setInspectedRowId((cur) => (cur === id ? null : cur));
  }, []);

  const handleFilesSelected = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) {
        showToast('이미지 파일(JPG, PNG 등)만 올릴 수 있습니다.', 'error');
        return;
      }

      const initialMemo = uploadMemo.trim();
      const now = Date.now();

      const createdEntries: { file: File; row: ExpenseRow }[] = files.map((file, idx) => {
        const previewUrl = URL.createObjectURL(file);
        const row: ExpenseRow = {
          id: `rcpt-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          usedAt: '',
          userName: settings.userName.trim() || '한지우',
          merchant: '',
          businessNumber: '',
          amount: 0,
          vat: 0,
          category: '',
          evidenceType: settings.evidenceType || '개인카드',
          paymentStatus: settings.paymentStatus || '지급대기',
          duplicateStatus: '중복아님',
          memo: initialMemo,
          ocrStatus: 'pending',
          ocrProgress: 0,
          imagePreviewUrl: previewUrl,
          fileName: file.name || `붙여넣은 이미지 ${idx + 1}`,
          createdAt: now + idx,
        };
        return { file, row };
      });

      for (const { file, row } of createdEntries) {
        fileMapRef.current.set(row.id, file);
      }

      setRows((prev) =>
        sortExpenseRows(recomputeDuplicates([...createdEntries.map((e) => e.row), ...prev]))
      );

      for (const { file, row } of createdEntries) {
        setRows((prev) =>
          prev.map((r) => (r.id === row.id ? { ...r, ocrStatus: 'processing', ocrProgress: 5 } : r))
        );

        recognizeReceiptImage(file, (pct, stage) => {
          setOcrStageMap((prev) => ({ ...prev, [row.id]: stage }));
          setRows((prev) =>
            prev.map((r) => (r.id === row.id ? { ...r, ocrProgress: pct } : r))
          );
        })
          .then((parsed) => {
            setOcrStageMap((prev) => {
              const copy = { ...prev };
              delete copy[row.id];
              return copy;
            });

            setRows((prev) => {
              const updated = prev.map((r) => {
                if (r.id !== row.id) return r;
                return {
                  ...r,
                  usedAt: parsed.usedAt || r.usedAt,
                  merchant: parsed.merchant || r.merchant,
                  businessNumber: parsed.businessNumber || r.businessNumber,
                  amount: parsed.amount || r.amount,
                  vat: parsed.vat,
                  rawOcrText: parsed.rawText,
                  ocrStatus: 'done' as const,
                  ocrProgress: 100,
                  ocrError: parsed.warnings.length > 0 ? parsed.warnings.join(' ') : undefined,
                };
              });
              return sortExpenseRows(recomputeDuplicates(updated));
            });
          })
          .catch((err) => {
            setOcrStageMap((prev) => {
              const copy = { ...prev };
              delete copy[row.id];
              return copy;
            });
            setRows((prev) =>
              prev.map((r) =>
                r.id === row.id
                  ? {
                      ...r,
                      ocrStatus: 'error',
                      ocrError:
                        err instanceof Error
                          ? `인식 오류: ${err.message}`
                          : '영수증 인식 중 오류가 발생했습니다. 직접 입력해 주세요.',
                    }
                  : r
              )
            );
          });
      }
    },
    [settings, uploadMemo, showToast]
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleFilesSelected(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFilesSelected]);

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const imported = await importExpenseExcelFile(file, settings);
      if (imported.length === 0) {
        showToast('불러올 경비 내역이 엑셀 파일에 없습니다.', 'error');
        return;
      }
      setRows((prev) => sortExpenseRows(recomputeDuplicates([...imported, ...prev])));
      showToast(`기존 엑셀에서 ${imported.length}건의 내역을 불러왔습니다.`, 'success');
    } catch {
      showToast('엑셀 파일을 읽는 중 오류가 발생했습니다.', 'error');
    }
  };

  const handleAddManualRow = () => {
    const now = Date.now();
    const newRow: ExpenseRow = {
      id: `manual-${now}-${Math.random().toString(36).slice(2, 6)}`,
      usedAt: nowFormatted(),
      userName: settings.userName.trim() || '한지우',
      merchant: '',
      businessNumber: '',
      amount: 0,
      vat: 0,
      category: '',
      evidenceType: settings.evidenceType || '개인카드',
      paymentStatus: settings.paymentStatus || '지급대기',
      duplicateStatus: '중복아님',
      memo: uploadMemo.trim(),
      ocrStatus: 'manual',
      createdAt: now,
    };
    setRows((prev) => sortExpenseRows(recomputeDuplicates([newRow, ...prev])));
  };

  const handleClearAll = () => {
    if (rows.length === 0) return;
    if (!window.confirm(`정리된 ${rows.length}건의 내역을 모두 삭제할까요?`)) return;
    rows.forEach((r) => {
      if (r.imagePreviewUrl) URL.revokeObjectURL(r.imagePreviewUrl);
    });
    fileMapRef.current.clear();
    setRows([]);
    setInspectedRowId(null);
  };

  const handleDownloadZip = async () => {
    const attachedCount = rows.filter((r) => fileMapRef.current.has(r.id)).length;
    if (attachedCount === 0) {
      showToast('ZIP으로 묶을 영수증 사진이 없습니다. 먼저 사진을 올려 주세요.', 'error');
      return;
    }
    const stillRunning = rows.some(
      (r) => r.ocrStatus === 'processing' || r.ocrStatus === 'pending'
    );
    if (stillRunning) {
      showToast('아직 인식 중인 영수증이 있습니다. 완료 후 다시 눌러 주세요.', 'error');
      return;
    }
    try {
      setIsZipping(true);
      const { archiveName, count } = await downloadReceiptsZip(rows, fileMapRef.current, settings);
      showToast(`‘${archiveName}’ (${count}장) 파일을 저장했습니다.`, 'success');
    } catch {
      showToast('ZIP 파일을 만드는 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsZipping(false);
    }
  };

  const handleExport = (format: 'xls' | 'xlsx') => {
    if (rows.length === 0) {
      showToast('먼저 영수증을 올리거나 내역을 추가해 주세요.', 'error');
      return;
    }
    const stillRunning = rows.some(
      (r) => r.ocrStatus === 'processing' || r.ocrStatus === 'pending'
    );
    if (stillRunning) {
      showToast('아직 인식 중인 영수증이 있습니다. 잠시 후 다시 시도해 주세요.', 'error');
      return;
    }
    downloadExpenseExcel(rows, settings, format);
    const name = buildExportFileName(rows, settings, format);
    showToast(`‘${name}’ 파일을 저장했습니다.`, 'success');
  };

  const handleApplyUserNameToAll = () => {
    const targetName = settings.userName.trim();
    if (!targetName || rows.length === 0) return;
    setRows((prev) => prev.map((r) => ({ ...r, userName: targetName })));
  };

  const handleAddQuickMemo = () => {
    const trimmed = newQuickMemo.trim();
    if (!trimmed) return;
    if (!settings.quickMemos.includes(trimmed)) {
      setSettings((prev) => ({ ...prev, quickMemos: [...prev.quickMemos, trimmed] }));
    }
    setUploadMemo(trimmed);
    setNewQuickMemo('');
    setShowQuickMemoInput(false);
  };

  const handleRemoveQuickMemo = (memo: string) => {
    setSettings((prev) => ({
      ...prev,
      quickMemos: prev.quickMemos.filter((m) => m !== memo),
    }));
  };

  const sessionReceiptCards = useMemo(
    () =>
      rows
        .filter((r) => Boolean(r.imagePreviewUrl))
        .sort((a, b) => b.createdAt - a.createdAt),
    [rows]
  );

  const stats = useMemo(() => {
    let totalAmount = 0;
    let totalVat = 0;
    let dupCount = 0;
    let processingCount = 0;

    for (const r of rows) {
      totalAmount += r.amount || 0;
      totalVat += r.vat || 0;
      if (r.duplicateStatus === '중복의심') dupCount += 1;
      if (r.ocrStatus === 'processing' || r.ocrStatus === 'pending') processingCount += 1;
    }

    return { count: rows.length, totalAmount, totalVat, dupCount, processingCount };
  }, [rows]);

  const exportPreviewName = useMemo(
    () => buildExportFileName(rows, settings, 'xls'),
    [rows, settings]
  );

  const inspectedRow = useMemo(
    () => rows.find((r) => r.id === inspectedRowId) ?? null,
    [rows, inspectedRowId]
  );

  return (
    <div className="dusk-shell">
      {/* Top Sticky Bar */}
      <header className="dusk-nav">
        <div className="dusk-container dusk-nav-inner">
          <div className="dusk-brand">
            <h1 className="dusk-brand-title">경비청구 영수증 정리기</h1>
            <span className="dusk-file-tag">{exportPreviewName}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={excelInputRef}
              type="file"
              accept=".xls,.xlsx"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="dusk-btn dusk-btn-ghost"
            >
              <FolderUp className="h-4 w-4" aria-hidden="true" />
              기존 엑셀 불러오기
            </button>

            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={sessionReceiptCards.length === 0 || stats.processingCount > 0 || isZipping}
              title="올린 영수증 사진을 날짜_메모_금액원 형식으로 묶어 다운로드"
              className="dusk-btn dusk-btn-ghost"
            >
              {isZipping ? (
                <Loader2 className="h-4 w-4 dusk-spin keep-motion" aria-hidden="true" />
              ) : (
                <FileArchive className="h-4 w-4" aria-hidden="true" />
              )}
              사진 ZIP{sessionReceiptCards.length > 0 ? ` (${sessionReceiptCards.length})` : ''}
            </button>

            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              disabled={rows.length === 0 || stats.processingCount > 0}
              className="dusk-btn dusk-btn-ghost"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              .xlsx 저장
            </button>

            <button
              type="button"
              onClick={() => handleExport('xls')}
              disabled={rows.length === 0 || stats.processingCount > 0}
              className="dusk-btn dusk-btn-primary"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              .xls 다운로드
            </button>
          </div>
        </div>
      </header>

      {/* Status toast (errors and download feedback) */}
      {toast && (
        <div
          role="status"
          className={`dusk-toast ${
            toast.type === 'error'
              ? 'dusk-toast-error'
              : toast.type === 'success'
                ? 'dusk-toast-success'
                : 'dusk-toast-info'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-error" aria-hidden="true" />
          ) : (
            <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <main className="dusk-container flex flex-col gap-8">
        {/* Band 1: Ruled Ledger Tally + Inline Settings */}
        <section className="dusk-overview" aria-label="청구 요약 및 기본 설정">
          <div className="dusk-tally">
            <div className="dusk-tally-item">
              <span className="dusk-tally-label">총 청구 금액</span>
              <span className="dusk-tally-value">
                {formatKRW(stats.totalAmount)}
                <span className="dusk-unit">원</span>
              </span>
            </div>

            <div className="dusk-tally-item">
              <span className="dusk-tally-label">부가세 합계</span>
              <span className="dusk-tally-value dusk-tally-value-sub">
                {formatKRW(stats.totalVat)}
                <span className="dusk-unit">원</span>
              </span>
            </div>

            <div className="dusk-tally-item">
              <span className="dusk-tally-label">정리된 내역</span>
              <span className="dusk-tally-value dusk-tally-value-sub">
                {stats.count}
                <span className="dusk-unit">건</span>
              </span>
            </div>

            {stats.dupCount > 0 && (
              <div className="dusk-tally-item">
                <span className="dusk-tally-label">중복 확인 필요</span>
                <span className="dusk-tally-value dusk-tally-value-apricot">
                  {stats.dupCount}
                  <span className="dusk-unit">건</span>
                </span>
              </div>
            )}
          </div>

          <div className="dusk-settings-grid">
            <div className="dusk-field">
              <label htmlFor="setting-user" className="dusk-label">
                사용자
              </label>
              <div className="flex gap-1.5">
                <input
                  id="setting-user"
                  type="text"
                  value={settings.userName}
                  onChange={(e) => setSettings((s) => ({ ...s, userName: e.target.value }))}
                  placeholder="한지우"
                  className="dusk-input"
                />
                {rows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplyUserNameToAll}
                    title="표 전체에 사용자명 일괄 적용"
                    className="dusk-btn dusk-btn-ghost px-2.5 text-xs"
                  >
                    일괄
                  </button>
                )}
              </div>
            </div>

            <div className="dusk-field">
              <label htmlFor="setting-month" className="dusk-label">
                청구 월
              </label>
              <select
                id="setting-month"
                value={settings.claimMonth}
                onChange={(e) => setSettings((s) => ({ ...s, claimMonth: e.target.value }))}
                className="dusk-select"
              >
                <option value="">자동 감지</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={String(m)}>
                    {m}월
                  </option>
                ))}
              </select>
            </div>

            <div className="dusk-field">
              <label htmlFor="setting-evidence" className="dusk-label">
                증빙구분
              </label>
              <select
                id="setting-evidence"
                value={settings.evidenceType}
                onChange={(e) => setSettings((s) => ({ ...s, evidenceType: e.target.value }))}
                className="dusk-select"
              >
                <option value="개인카드">개인카드</option>
                <option value="법인카드">법인카드</option>
                <option value="현금영수증">현금영수증</option>
                <option value="간이영수증">간이영수증</option>
              </select>
            </div>

            <div className="dusk-field">
              <label htmlFor="setting-status" className="dusk-label">
                지급상태
              </label>
              <select
                id="setting-status"
                value={settings.paymentStatus}
                onChange={(e) => setSettings((s) => ({ ...s, paymentStatus: e.target.value }))}
                className="dusk-select"
              >
                <option value="지급대기">지급대기</option>
                <option value="지급완료">지급완료</option>
              </select>
            </div>
          </div>
        </section>

        {/* Band 2: Lit-edge Smoked Slate Intake Dock (Memo + Receipt Upload + Ruled Queue) */}
        <section className="dusk-surface" aria-label="영수증 업로드 및 메모 작성">
          <div className="dusk-intake-grid">
            {/* Left: Memo Composer */}
            <div className="flex flex-col justify-between gap-4 min-w-0">
              <div className="flex flex-col gap-2">
                <label htmlFor="upload-memo-input" className="text-sm font-medium text-ink">
                  영수증 메모
                </label>
                <div className="flex gap-2">
                  <input
                    id="upload-memo-input"
                    type="text"
                    value={uploadMemo}
                    onChange={(e) => setUploadMemo(e.target.value)}
                    placeholder="예: 국가보안기술연구소 외근 조식"
                    className="dusk-input"
                  />
                  {uploadMemo && (
                    <button
                      type="button"
                      onClick={() => setUploadMemo('')}
                      className="dusk-btn dusk-btn-ghost px-3 text-xs"
                    >
                      지우기
                    </button>
                  )}
                </div>
                <p className="text-xs text-muted">
                  먼저 메모를 적고 사진을 올리거나, 여러 장을 올린 뒤 아래 목록에서 사진마다 따로 적을 수 있습니다.
                </p>
              </div>

              {/* Quick Memo Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {settings.quickMemos.map((qm) => (
                  <span
                    key={qm}
                    className={`dusk-chip ${uploadMemo === qm ? 'dusk-chip-active' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => setUploadMemo(qm)}
                      className="dusk-chip-btn"
                    >
                      {qm}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuickMemo(qm)}
                      className="dusk-chip-remove"
                      aria-label={`${qm} 프리셋 삭제`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}

                {showQuickMemoInput ? (
                  <div className="inline-flex items-center gap-1.5">
                    <input
                      type="text"
                      aria-label="새 메모 프리셋"
                      value={newQuickMemo}
                      onChange={(e) => setNewQuickMemo(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddQuickMemo();
                        if (e.key === 'Escape') setShowQuickMemoInput(false);
                      }}
                      placeholder="새 메모 추가"
                      autoFocus
                      className="dusk-input min-h-[30px] w-40 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddQuickMemo}
                      className="dusk-btn dusk-btn-ghost min-h-[30px] px-3 text-xs"
                    >
                      저장
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowQuickMemoInput(true)}
                    className="dusk-chip cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    자주 쓰는 메모 추가
                  </button>
                )}
              </div>
            </div>

            {/* Right: Receipt Dropzone */}
            <div className="flex flex-col min-w-0">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  if (e.target.files) handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <div
                role="button"
                tabIndex={0}
                onClick={() => imageInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') imageInputRef.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files) handleFilesSelected(e.dataTransfer.files);
                }}
                className={`dusk-dropzone ${isDragging ? 'dusk-dropzone-active' : ''}`}
              >
                <Upload className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="text-sm font-medium text-ink">
                  영수증 사진 올리기 (드래그, 클릭, Ctrl+V 붙여넣기)
                </span>
                <span className="text-xs text-muted">
                  여러 장을 한꺼번에 올려도 브라우저 내에서만 안전하게 인식됩니다.
                </span>
              </div>
            </div>
          </div>

          {/* Ruled Queue of Uploaded Receipts in Current Session */}
          {sessionReceiptCards.length > 0 && (
            <div className="dusk-queue">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-ink-2">
                  방금 올린 영수증 ({sessionReceiptCards.length}장)
                </h2>
                <span className="text-xs text-muted">
                  사진을 누르면 원본 영수증과 나란히 대조할 수 있습니다.
                </span>
              </div>

              <div>
                {sessionReceiptCards.map((item) => {
                  const isBusy = item.ocrStatus === 'processing' || item.ocrStatus === 'pending';
                  const stageText = ocrStageMap[item.id] || '대기 중…';
                  const scale = Math.max(0.08, (item.ocrProgress ?? 8) / 100);

                  return (
                    <div key={item.id} className="dusk-queue-row">
                      <button
                        type="button"
                        onClick={() => setInspectedRowId(item.id)}
                        className="dusk-thumb"
                        title="원본 크게 보기"
                        aria-label={`${item.merchant || '영수증'} 원본 크게 보기`}
                      >
                        <img src={item.imagePreviewUrl} alt="" />
                      </button>

                      <div className="min-w-0">
                        {isBusy ? (
                          <div>
                            <div className="flex items-center gap-2 text-xs font-medium text-accent">
                              <Loader2
                                className="h-3.5 w-3.5 shrink-0 dusk-spin keep-motion"
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {stageText} {item.ocrProgress ?? 0}%
                              </span>
                            </div>
                            <div className="dusk-progress-track">
                              <div
                                className="dusk-progress-fill"
                                style={{ transform: `scaleX(${scale})` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            <span className="truncate text-sm font-medium text-ink">
                              {item.merchant || '업체명 확인 필요'}
                            </span>
                            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted num">
                              <span>{item.usedAt || '일시 미인식'}</span>
                              <span className="font-medium text-ink-2">
                                {formatKRW(item.amount)}원
                              </span>
                              {item.vat > 0 && <span>부가세 {formatKRW(item.vat)}원</span>}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="dusk-queue-memo min-w-0">
                        <input
                          type="text"
                          aria-label={`${item.merchant || '영수증'} 메모`}
                          value={item.memo}
                          onChange={(e) => updateRow(item.id, { memo: e.target.value })}
                          placeholder="이 영수증의 메모를 입력하세요"
                          className="dusk-input"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteRow(item.id)}
                        className="dusk-icon-btn dusk-icon-btn-danger"
                        title="삭제"
                        aria-label={`${item.merchant || '영수증'} 삭제`}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Band 3: The Signature — Full-Width Borderless Expense Reconciliation Ledger */}
        <section className="flex flex-col gap-3" aria-label="경비청구 엑셀 미리보기 표">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-ink">경비청구 장부</h2>
              <p className="mt-0.5 text-xs text-muted">
                엑셀 시트(Worksheet)와 동일한 11개 열입니다. 셀을 눌러 바로 고칠 수 있습니다.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddManualRow}
                className="dusk-btn dusk-btn-ghost"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                행 직접 추가
              </button>
              {rows.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="dusk-btn dusk-btn-danger-quiet"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  전체 삭제
                </button>
              )}
            </div>
          </div>

          <ExpenseTable
            rows={rows}
            onChange={updateRow}
            onDelete={deleteRow}
            onInspect={(row) => setInspectedRowId(row.id)}
          />
        </section>
      </main>

      {inspectedRow && (
        <ReceiptDetailModal
          row={inspectedRow}
          quickMemos={settings.quickMemos}
          onChange={updateRow}
          onClose={() => setInspectedRowId(null)}
        />
      )}
    </div>
  );
}
