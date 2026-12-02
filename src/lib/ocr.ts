import { createWorker, type Worker } from 'tesseract.js';
import type { ParsedReceipt } from '../types';
import { parseKoreanReceiptText } from './receiptParser';

let sharedWorkerPromise: Promise<Worker> | null = null;
let progressCallback: ((progress: number, status: string) => void) | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = createWorker('kor+eng', 1, {
      logger: (m) => {
        if (progressCallback) {
          const pct = Math.round((m.progress ?? 0) * 100);
          progressCallback(pct, m.status ?? '');
        }
      },
    }).catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

/**
 * Gently preprocesses mobile receipt screenshots on an offscreen canvas:
 * - Resizes oversized images for speed and tiny images for legibility
 * - Lightly brightens near-white watermark pixels (> 236) to pure white while keeping dark text sharp
 */
async function preprocessReceiptImage(file: File): Promise<Blob | File> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = Math.max(bitmap.width, bitmap.height);
    let scale = 1;
    if (maxDim > 2200) {
      scale = 2000 / maxDim;
    } else if (bitmap.width < 750) {
      scale = Math.min(2, 1000 / bitmap.width);
    }

    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      bitmap.close();
      return file;
    }

    // White background in case of transparent PNG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    // Gentle grayscale + watermark cleanup (only washes out very pale background noise)
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const out = lum > 232 ? 255 : Math.max(0, Math.min(255, Math.round((lum - 128) * 1.15 + 128)));
      data[i] = out;
      data[i + 1] = out;
      data[i + 2] = out;
    }
    ctx.putImageData(imageData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

// Serialize recognition calls because a single Tesseract worker handles one job at a time
let ocrQueue: Promise<unknown> = Promise.resolve();

export function recognizeReceiptImage(
  file: File,
  onProgress?: (percent: number, stage: string) => void
): Promise<ParsedReceipt> {
  const job = async (): Promise<ParsedReceipt> => {
    progressCallback = (pct, status) => {
      if (!onProgress) return;
      if (status.includes('loading') || status.includes('initializing')) {
        onProgress(Math.min(35, Math.round(pct * 0.35)), 'OCR 엔진 준비 중...');
      } else if (status === 'recognizing text') {
        onProgress(35 + Math.round(pct * 0.65), '영수증 글자 읽는 중...');
      }
    };

    try {
      onProgress?.(5, '이미지 최적화 중...');
      const processed = await preprocessReceiptImage(file);
      const worker = await getOcrWorker();
      const result = await worker.recognize(processed);
      onProgress?.(100, '완료');
      return parseKoreanReceiptText(result.data.text);
    } finally {
      progressCallback = null;
    }
  };

  const next = ocrQueue.then(job, job);
  ocrQueue = next.catch(() => undefined);
  return next;
}
