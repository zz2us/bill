import type { ParsedReceipt } from '../types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function cleanLine(line: string): string {
  return line
    .replace(/\u00a0/g, ' ')
    .replace(/[|｜]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract integer amount in KRW from a string fragment.
 * Handles formats like "11,200원", "11,200 원", "11.200원", "1,018원", "0원", "11200"
 */
function parseAmountFromText(text: string): number | null {
  // Prefer numbers with commas or explicit 원 suffix
  const cleaned = text.replace(/\s+/g, ' ').trim();

  // Pattern 1: explicit '원' suffix (e.g., 11,200원 or 11,200 원 or 0원)
  const wonMatches = [...cleaned.matchAll(/(\d{1,3}(?:[,.]\d{3})+|\d+)\s*원/g)];
  if (wonMatches.length > 0) {
    const raw = wonMatches[wonMatches.length - 1][1].replace(/[,.]/g, '');
    const num = Number.parseInt(raw, 10);
    if (!Number.isNaN(num) && num >= 0 && num < 100_000_000) {
      return num;
    }
  }

  // Pattern 2: comma-formatted number (e.g., 11,200)
  const commaMatches = [...cleaned.matchAll(/(\d{1,3}(?:,\d{3})+)/g)];
  if (commaMatches.length > 0) {
    const raw = commaMatches[commaMatches.length - 1][1].replace(/,/g, '');
    const num = Number.parseInt(raw, 10);
    if (!Number.isNaN(num) && num >= 0 && num < 100_000_000) {
      return num;
    }
  }

  // Pattern 3: plain integer at end of labeled value
  const plainMatches = [...cleaned.matchAll(/\b(\d{1,8})\b/g)];
  if (plainMatches.length > 0) {
    const raw = plainMatches[plainMatches.length - 1][1];
    const num = Number.parseInt(raw, 10);
    if (!Number.isNaN(num) && num >= 0 && num < 100_000_000) {
      return num;
    }
  }

  return null;
}

function buildValidDateTime(
  yearRaw: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ampm?: string
): string | null {
  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
  if (year < 2000 || year > 2099) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  let h = hour;
  if (ampm) {
    if ((ampm === '오후' || ampm.toUpperCase() === 'PM') && h < 12) {
      h += 12;
    } else if ((ampm === '오전' || ampm.toUpperCase() === 'AM') && h === 12) {
      h = 0;
    }
  }

  if (h < 0 || h > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  return `${year}-${pad2(month)}-${pad2(day)} ${pad2(h)}:${pad2(minute)}:${pad2(second)}`;
}

function extractDateTimeFromSegment(segment: string): string | null {
  // Normalize common OCR quirks in timestamps
  const s = segment.replace(/[：;]/g, ':').replace(/\s+/g, ' ');

  // 1. YYYY.MM.DD (optional weekday) (optional 오전/오후) HH:MM(:SS)
  const fullRegex =
    /(20\d{2}|\d{2})\s*[./\-년]\s*(\d{1,2})\s*[./\-월]\s*(\d{1,2})\s*일?(?:\s*\([월화수목금토일]\))?[\s,T]+(오전|오후|AM|PM)?\s*(\d{1,2})\s*:\s*(\d{1,2})(?:\s*:\s*(\d{1,2}))?/i;
  const m1 = s.match(fullRegex);
  if (m1) {
    const dt = buildValidDateTime(
      Number(m1[1]),
      Number(m1[2]),
      Number(m1[3]),
      Number(m1[5]),
      Number(m1[6]),
      m1[7] ? Number(m1[7]) : 0,
      m1[4]
    );
    if (dt) return dt;
  }

  return null;
}

function extractDateTime(lines: string[], fullText: string): string {
  const dateLabelRegex =
    /(결제\s*일시|승인\s*일시|거래\s*일시|이용\s*일시|매출\s*일시|사용\s*일시|결제\s*일|승인\s*일|거래\s*일)/;

  // 1. Look at labeled lines (and pair with next line if split)
  for (let i = 0; i < lines.length; i++) {
    if (dateLabelRegex.test(lines[i])) {
      const direct = extractDateTimeFromSegment(lines[i]);
      if (direct) return direct;
      if (i + 1 < lines.length) {
        const combined = extractDateTimeFromSegment(`${lines[i]} ${lines[i + 1]}`);
        if (combined) return combined;
      }
    }
  }

  // 2. Search anywhere in lines
  for (const line of lines) {
    const found = extractDateTimeFromSegment(line);
    if (found) return found;
  }

  // 3. Search across full text
  const foundFull = extractDateTimeFromSegment(fullText);
  if (foundFull) return foundFull;

  // 4. Separate date-only + time-only lines fallback
  const dateOnly = fullText.match(/(20\d{2})\s*[./\-년]\s*(\d{1,2})\s*[./\-월]\s*(\d{1,2})/);
  if (dateOnly) {
    const timeOnly = fullText.match(/\b(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?\b/);
    const dt = buildValidDateTime(
      Number(dateOnly[1]),
      Number(dateOnly[2]),
      Number(dateOnly[3]),
      timeOnly ? Number(timeOnly[1]) : 0,
      timeOnly ? Number(timeOnly[2]) : 0,
      timeOnly && timeOnly[3] ? Number(timeOnly[3]) : 0
    );
    if (dt) return dt;
  }

  return '';
}

function extractBusinessNumber(lines: string[], fullText: string): string {
  // Prioritize lines explicitly mentioning 사업자 (exclude 가맹점번호)
  const bizLabelRegex = /(사업자\s*등록\s*번호|사업자\s*번호|사업자\s*No|사업자)/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (bizLabelRegex.test(line)) {
      const m = line.match(/(\d{3})[\s\-–—.]?(\d{2})[\s\-–—.]?(\d{5})/);
      if (m) return `${m[1]}${m[2]}${m[3]}`;
      if (i + 1 < lines.length) {
        const mNext = lines[i + 1].match(/(\d{3})[\s\-–—.]?(\d{2})[\s\-–—.]?(\d{5})/);
        if (mNext) return `${mNext[1]}${mNext[2]}${mNext[3]}`;
      }
    }
  }

  // Fallback: strictly hyphenated 3-2-5 pattern anywhere in text
  const hyphenMatch = fullText.match(/\b(\d{3})-(\d{2})-(\d{5})\b/);
  if (hyphenMatch) {
    return `${hyphenMatch[1]}${hyphenMatch[2]}${hyphenMatch[3]}`;
  }

  return '';
}

const NOISE_MERCHANT_PATTERNS = [
  /^[<>◀▶×✕xX□■ㅁ○●•·\-_=+\s/\\.,:;!?()]+$/,
  /^(영수증|전자영수증|매출전표|카드영수증|신용카드|체크카드|결제내역|이용내역|상세내역|승인내역|결제완료|승인완료|완료|확인|닫기|홈|공유|저장|인쇄|신한카드|삼성카드|현대카드|국민카드|KB국민카드|우리카드|하나카드|롯데카드|농협카드|NH농협카드|비씨카드|BC카드|카카오페이|네이버페이|토스페이)$/i,
];

function isValidMerchantCandidate(text: string): boolean {
  const s = text.trim();
  if (s.length < 2 || s.length > 60) return false;
  if (/^\d[\d,.\s원₩%-]*$/.test(s)) return false;
  if (/^\d{4}[./-]\d{1,2}[./-]\d{1,2}/.test(s)) return false;
  for (const pat of NOISE_MERCHANT_PATTERNS) {
    if (pat.test(s)) return false;
  }
  return /[가-힣A-Za-z]/.test(s);
}

function cleanMerchantName(raw: string): string {
  return raw
    .replace(/^[:：\-–—_|•·\s]+/, '')
    .replace(/[\s]+/g, ' ')
    .trim();
}

function extractMerchant(lines: string[], topAmountLineIdx: number): string {
  // 1. Explicit merchant label (avoid 가맹점번호, 가맹점주소, 가맹점전화)
  const merchantLabelRegex =
    /^(?:가맹점\s*명|이용\s*가맹점|가맹점(?![\s]*(?:번호|주소|전화|연락|대표|업종|코드))|상호\s*명|상호|업체\s*명|매장\s*명|거래처\s*명?|판매자\s*명?)\s*[:：\-]?\s*(.*)$/;

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(merchantLabelRegex);
    if (m) {
      const value = cleanMerchantName(m[1] || '');
      if (isValidMerchantCandidate(value)) {
        return value;
      }
      if (i + 1 < lines.length) {
        const nextVal = cleanMerchantName(lines[i + 1]);
        if (isValidMerchantCandidate(nextVal)) {
          return nextVal;
        }
      }
    }
  }

  // 2. Line immediately above the prominent top amount (very common in Shinhan/KB/Kakao/Toss card screens)
  if (topAmountLineIdx > 0) {
    for (let j = topAmountLineIdx - 1; j >= Math.max(0, topAmountLineIdx - 2); j--) {
      const candidate = cleanMerchantName(lines[j]);
      if (isValidMerchantCandidate(candidate)) {
        return candidate;
      }
    }
  }

  // 3. First meaningful line near top
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const candidate = cleanMerchantName(lines[i]);
    if (isValidMerchantCandidate(candidate)) {
      return candidate;
    }
  }

  return '';
}

function extractAmounts(lines: string[]): {
  amount: number;
  vat: number;
  topAmountLineIdx: number;
} {
  let labeledTotal: number | null = null;
  let supply: number | null = null;
  let vat: number | null = null;
  let topProminentAmount: number | null = null;
  let topAmountLineIdx = -1;

  // Detect prominent standalone amount near the top (e.g. "11,200원" on line 1-5)
  for (let i = 0; i < Math.min(lines.length, 8); i++) {
    const m = lines[i].match(/^[\-+]?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*원$/);
    if (m) {
      const val = Number.parseInt(m[1].replace(/,/g, ''), 10);
      if (!Number.isNaN(val) && val > 0) {
        topProminentAmount = val;
        topAmountLineIdx = i;
        break;
      }
    }
  }

  const totalLabelRegex =
    /(총\s*결제\s*금액|실\s*결제\s*금액|결제\s*금액|승인\s*금액|이용\s*금액|거래\s*금액|합계\s*금액|총\s*금액|청구\s*금액|합계|총액|카드\s*결제)/;
  const supplyLabelRegex = /(공급\s*가액|공급\s*금액|물품\s*가액|과세\s*금액|과세\s*물품)/;
  const vatLabelRegex = /(부가\s*가치세|부가\s*세|세액|\bVAT\b)/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check supply
    if (supplyLabelRegex.test(line)) {
      const rest = line.replace(supplyLabelRegex, '');
      const val = parseAmountFromText(rest) ?? (i + 1 < lines.length ? parseAmountFromText(lines[i + 1]) : null);
      if (val !== null) supply = val;
      continue;
    }

    // Check VAT
    if (vatLabelRegex.test(line) && !/면세/.test(line)) {
      const rest = line.replace(vatLabelRegex, '');
      const val = parseAmountFromText(rest) ?? (i + 1 < lines.length ? parseAmountFromText(lines[i + 1]) : null);
      if (val !== null) vat = val;
      continue;
    }

    // Check labeled total
    if (totalLabelRegex.test(line)) {
      const rest = line.replace(totalLabelRegex, '');
      const val = parseAmountFromText(rest) ?? (i + 1 < lines.length ? parseAmountFromText(lines[i + 1]) : null);
      if (val !== null && val > 0) {
        labeledTotal = val;
      }
    }
  }

  // Decide final total amount with cross-checking
  let amount = 0;
  if (labeledTotal !== null) {
    amount = labeledTotal;
  } else if (topProminentAmount !== null) {
    amount = topProminentAmount;
  } else if (supply !== null) {
    amount = supply + (vat ?? 0);
  } else {
    // Last resort: largest reasonable '원' amount in the receipt
    let maxVal = 0;
    for (const line of lines) {
      if (/(사업자|가맹점번호|승인번호|전화|카드번호)/.test(line)) continue;
      const matches = [...line.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/g)];
      for (const m of matches) {
        const val = Number.parseInt(m[1].replace(/,/g, ''), 10);
        if (!Number.isNaN(val) && val > maxVal && val < 50_000_000) {
          maxVal = val;
        }
      }
    }
    amount = maxVal;
  }

  // Cross-validate VAT
  let finalVat = vat ?? 0;
  if (finalVat === 0 && amount > 0 && supply !== null && supply > 0 && amount > supply) {
    const diff = amount - supply;
    if (diff <= Math.ceil(supply * 0.15)) {
      finalVat = diff;
    }
  }

  // Guard against OCR misread making VAT larger than total
  if (amount > 0 && finalVat > amount) {
    finalVat = 0;
  }

  return { amount, vat: finalVat, topAmountLineIdx };
}

export function parseKoreanReceiptText(rawText: string): ParsedReceipt {
  const lines = rawText
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => l.length > 0);

  const { amount, vat, topAmountLineIdx } = extractAmounts(lines);
  const usedAt = extractDateTime(lines, rawText);
  const businessNumber = extractBusinessNumber(lines, rawText);
  const merchant = extractMerchant(lines, topAmountLineIdx);

  const warnings: string[] = [];
  if (!usedAt) warnings.push('사용일시를 찾지 못했습니다.');
  if (!merchant) warnings.push('업체명을 찾지 못했습니다.');
  if (amount === 0) warnings.push('결제 금액을 찾지 못했습니다.');

  return {
    usedAt,
    merchant,
    businessNumber,
    amount,
    vat,
    rawText,
    warnings,
  };
}
