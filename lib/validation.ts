export const MAX_PG_INT = 2_147_483_647;

const POSITIVE_INT_RE = /^[1-9]\d*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a positive 32-bit PostgreSQL integer ID strictly.
 * Rejects partial numeric strings (e.g. "12abc"), <= 0, and > INT4 max.
 */
export function parsePositiveIntId(value: unknown): number | null {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 1 || value > MAX_PG_INT) {
      return null;
    }
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!POSITIVE_INT_RE.test(trimmed)) {
      return null;
    }
    const num = Number(trimmed);
    if (!Number.isSafeInteger(num) || num < 1 || num > MAX_PG_INT) {
      return null;
    }
    return num;
  }

  return null;
}

/**
 * Validates YYYY-MM-DD syntax and real calendar existence (e.g. rejects 2026-02-31)
 * without imposing any past/future or time-slot restrictions.
 */
export function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Checks whether an unknown thrown error carries a specific PostgreSQL SQLSTATE code.
 */
export function hasPgErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === code
  );
}

const IMAGE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Validates an optional base64 data URL image (JPG, PNG, or WebP) against size caps.
 */
export function validateOptionalImageDataUrl(
  raw: unknown,
  maxLength: number,
  fieldLabel = 'Image'
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: `Invalid ${fieldLabel.toLowerCase()} format.` };
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: true, value: null };
  }
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `${fieldLabel} is too large. Please choose a smaller file.`,
    };
  }
  if (!IMAGE_DATA_URL_RE.test(trimmed)) {
    return {
      ok: false,
      error: `Unsupported ${fieldLabel.toLowerCase()} format. Use JPG, PNG, or WebP.`,
    };
  }
  return { ok: true, value: trimmed };
}

/**
 * Converts unknown values (including PostgreSQL `Date` objects passed across RSC)
 * safely into ISO-8601 strings without throwing `.slice is not a function`.
 */
export function toIsoStringSafe(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  return typeof value === 'string' ? value : '';
}

export function toNullableIsoString(value: unknown): string | null {
  const iso = toIsoStringSafe(value);
  return iso !== '' ? iso : null;
}

export function toDatePart(value: unknown): string {
  return toIsoStringSafe(value).slice(0, 10);
}

export function toTimePart(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 5) : '';
}
