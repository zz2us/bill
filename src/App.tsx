import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Plus,
  Trash2,
  FolderUp,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Receipt,
  ClipboardPaste,
  X,
  Eye,
  Tag,
} from 'lucide-react';
import type { ExpenseRow, UserSettings } from './types';
import { recognizeReceiptImage } from './lib/ocr';
import {
  buildExportFileName,
  downloadExpenseExcel,
  importExpenseExcelFile,
} from './lib/excel';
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

  const imageInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  // Persist settings & rows automatically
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

      setRows((prev) =>
        sortExpenseRows(recomputeDuplicates([...createdEntries.map((e) => e.row), ...prev]))
      );

      // Process each receipt with Tesseract.js OCR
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
                  ocrStatus: parsed.warnings.length > 0 ? ('done' as const) : ('done' as const),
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

      showToast(
        `${files.length}장의 영수증을 분석 중입니다. 각 카드에서 메모를 바로 작성할 수 있어요.`,
        'info'
      );
    },
    [settings, uploadMemo, showToast]
  );

  // Support Ctrl+V image paste anywhere when not focused on text input with clipboard text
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
    setRows([]);
    setInspectedRowId(null);
    showToast('모든 내역을 초기화했습니다.', 'info');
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
      showToast('아직 인식 중인 영수증이 있습니다. 잠시 후 다시 다운로드해 주세요.', 'error');
      return;
    }
    downloadExpenseExcel(rows, settings, format);
    const name = buildExportFileName(rows, settings, format);
    showToast(`'${name}' 파일을 다운로드했습니다!`, 'success');
  };

  const handleApplyUserNameToAll = () => {
    const targetName = settings.userName.trim();
    if (!targetName || rows.length === 0) return;
    setRows((prev) => prev.map((r) => ({ ...r, userName: targetName })));
    showToast(`모든 행의 사용자를 '${targetName}'(으)로 일괄 변경했습니다.`, 'success');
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

  // Recent uploaded receipt cards (with image preview in current session)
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
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                경비청구 영수증 정리기
              </h1>
              <p className="text-xs text-slate-500">
                영수증 업로드 → 자동 인식 → <span className="font-medium text-slate-700">{exportPreviewName}</span>
              </p>
            </div>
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
            >
              <FolderUp className="h-4 w-4 text-slate-500" />
              기존 엑셀 불러오기
            </button>

            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              disabled={rows.length === 0 || stats.processingCount > 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FileSpreadsheet className="h-4 w-4" />
              .xlsx 다운로드
            </button>

            <button
              type="button"
              onClick={() => handleExport('xls')}
              disabled={rows.length === 0 || stats.processingCount > 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FileSpreadsheet className="h-4 w-4" />
              .xls 다운로드
            </button>
          </div>
        </div>
      </header>

      {/* Floating Toast */}
      {toast && (
        <div className="fixed right-4 bottom-5 z-50 max-w-sm animate-in fade-in slide-in-from-bottom-2">
          <div
            className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-medium shadow-lg ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white'
                : toast.type === 'error'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-900 text-white'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Sparkles className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pt-6 sm:px-6">
        {/* Settings Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-slate-500">기본 사용자명</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={settings.userName}
                  onChange={(e) => setSettings((s) => ({ ...s, userName: e.target.value }))}
                  placeholder="한지우"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
                {rows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplyUserNameToAll}
                    title="현재 표 전체에 사용자명 일괄 적용"
                    className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    전체적용
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-slate-500">청구 월 (파일명)</label>
              <select
                value={settings.claimMonth}
                onChange={(e) => setSettings((s) => ({ ...s, claimMonth: e.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              >
                <option value="">자동 감지 (영수증 날짜 기준)</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={String(m)}>
                    {m}월
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-slate-500">기본 증빙구분</label>
              <select
                value={settings.evidenceType}
                onChange={(e) => setSettings((s) => ({ ...s, evidenceType: e.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              >
                <option value="개인카드">개인카드</option>
                <option value="법인카드">법인카드</option>
                <option value="현금영수증">현금영수증</option>
                <option value="간이영수증">간이영수증</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-slate-500">기본 지급상태</label>
              <select
                value={settings.paymentStatus}
                onChange={(e) => setSettings((s) => ({ ...s, paymentStatus: e.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              >
                <option value="지급대기">지급대기</option>
                <option value="지급완료">지급완료</option>
              </select>
            </div>
          </div>
        </section>

        {/* Upload + Memo Composer Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="upload-memo-input"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-800"
              >
                <Tag className="h-4 w-4 text-blue-600" />
                1. 영수증 메모 작성 <span className="text-xs font-normal text-slate-400">(사진 올린 뒤 개별 수정도 가능)</span>
              </label>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <ClipboardPaste className="h-3 w-3" />
                Ctrl+V 캡처 붙여넣기 지원
              </span>
            </div>

            <div className="flex gap-2">
              <input
                id="upload-memo-input"
                type="text"
                value={uploadMemo}
                onChange={(e) => setUploadMemo(e.target.value)}
                placeholder="예: 국가보안기술연구소 외근 조식 (입력한 메모가 올리는 영수증에 자동 적용됩니다)"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-2.5 text-sm transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
              {uploadMemo && (
                <button
                  type="button"
                  onClick={() => setUploadMemo('')}
                  className="rounded-xl border border-slate-200 px-3 text-xs text-slate-500 hover:bg-slate-100"
                >
                  지우기
                </button>
              )}
            </div>

            {/* Quick Memo Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-slate-400">자주 쓰는 메모:</span>
              {settings.quickMemos.map((qm) => (
                <span
                  key={qm}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                    uploadMemo === qm
                      ? 'border-blue-500 bg-blue-50 font-semibold text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50/50'
                  }`}
                >
                  <button type="button" onClick={() => setUploadMemo(qm)}>
                    {qm}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuickMemo(qm)}
                    className="ml-0.5 text-slate-300 hover:text-slate-600"
                    title="자주 쓰는 메모 삭제"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              {showQuickMemoInput ? (
                <div className="inline-flex items-center gap-1">
                  <input
                    type="text"
                    value={newQuickMemo}
                    onChange={(e) => setNewQuickMemo(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddQuickMemo();
                      if (e.key === 'Escape') setShowQuickMemoInput(false);
                    }}
                    placeholder="새 프리셋 입력"
                    autoFocus
                    className="w-36 rounded-full border border-blue-400 px-2.5 py-0.5 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickMemo}
                    className="rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-semibold text-white"
                  >
                    추가
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowQuickMemoInput(true)}
                  className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs text-slate-500 hover:border-blue-400 hover:text-blue-600"
                >
                  <Plus className="h-3 w-3" />
                  추가
                </button>
              )}
            </div>
          </div>

          {/* Drop Zone */}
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
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-slate-800">
              2. 영수증 사진을 끌어다 놓거나 클릭해서 올리세요 (여러 장 동시 업로드 가능)
            </p>
            <p className="mt-1 text-xs text-slate-500">
              모바일 카드 영수증 캡처 지원 · 모든 인식은 내 브라우저에서만 처리되어 외부로 전송되지 않습니다
            </p>
          </div>

          {/* Session Uploaded Receipt Cards (for instant per-receipt memo editing & OCR progress) */}
          {sessionReceiptCards.length > 0 && (
            <div className="mt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">
                  이번에 올린 영수증 ({sessionReceiptCards.length}장) — 각 사진의 메모를 바로 입력·수정하세요
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {sessionReceiptCards.map((item) => {
                  const isBusy = item.ocrStatus === 'processing' || item.ocrStatus === 'pending';
                  const stageText = ocrStageMap[item.id] || '대기 중...';

                  return (
                    <div
                      key={item.id}
                      className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 transition hover:border-blue-200 hover:bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => setInspectedRowId(item.id)}
                        className="group relative h-24 w-18 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white"
                        title="원본 크게 보기"
                      >
                        <img
                          src={item.imagePreviewUrl}
                          alt={item.merchant || '영수증'}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition group-hover:bg-slate-900/45 group-hover:opacity-100">
                          <Eye className="h-4 w-4" />
                        </span>
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {isBusy ? (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                                <span className="truncate">
                                  {stageText} {item.ocrProgress ?? 0}%
                                </span>
                              </div>
                            ) : (
                              <>
                                <p className="truncate text-xs font-bold text-slate-800">
                                  {item.merchant || '(업체명 확인 필요)'}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  {item.usedAt || '일시 미인식'} ·{' '}
                                  <span className="font-semibold text-slate-800">
                                    {formatKRW(item.amount)}원
                                  </span>
                                  {item.vat > 0 && ` (부가세 ${formatKRW(item.vat)}원)`}
                                </p>
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteRow(item.id)}
                            className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                            title="삭제"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {isBusy && (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-blue-600 transition-all duration-300"
                              style={{ width: `${Math.max(8, item.ocrProgress ?? 8)}%` }}
                            />
                          </div>
                        )}

                        <input
                          type="text"
                          value={item.memo}
                          onChange={(e) => updateRow(item.id, { memo: e.target.value })}
                          placeholder="이 영수증의 메모 입력..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Summary & Table Toolbar */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h2 className="text-base font-bold text-slate-900">엑셀 정리 미리보기</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-slate-200/80 px-2.5 py-1 font-semibold text-slate-700 tabular-nums">
                  총 {stats.count}건
                </span>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 font-bold text-blue-700 tabular-nums">
                  합계 {formatKRW(stats.totalAmount)}원
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600 tabular-nums">
                  부가세 {formatKRW(stats.totalVat)}원
                </span>
                {stats.dupCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800 tabular-nums">
                    중복의심 {stats.dupCount}건
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddManualRow}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                행 직접 추가 (교통비 등)
              </button>
              {rows.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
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

          <p className="text-right text-[11px] text-slate-400">
            작업 중인 표는 브라우저에 자동 임시 저장됩니다 · 엑셀 내보내기 시 사용일시 최신순(내림차순)으로 정렬됩니다
          </p>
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
