/**
 * Pure security & sanitization utilities for StudyFlow.
 * Kept free of Firebase/DOM imports so they can be unit-tested directly with node:test.
 */

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM_REGEX = /^\d{2}:\d{2}$/;

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_BACKUP_ITEMS_PER_COLLECTION = 500;

export const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.txt',
  '.csv',
]);

export const BLOCKED_ATTACHMENT_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
  'application/x-msdownload',
  'application/x-sh',
  'application/x-httpd-php',
]);

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/octet-stream',
]);

export function isSafeId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_REGEX.test(value);
}

export function isSafeOptionalId(value: unknown): boolean {
  return value === undefined || value === '' || isSafeId(value);
}

export function sanitizeHexColor(value: unknown, fallback = '#2563EB'): string {
  if (typeof value === 'string' && SAFE_HEX_COLOR_REGEX.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

/**
 * Strictly allows HTTPS URLs without embedded credentials to prevent
 * javascript:, data:, vbscript:, or downgraded http: link/image injection.
 */
export function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function hasDangerousKeys(obj: Record<string, unknown>): boolean {
  const forbidden = ['__proto__', 'constructor', 'prototype'];
  for (const key of forbidden) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      return true;
    }
  }
  return false;
}

export function sanitizeFileName(rawName: string): string {
  // Strip directory components and unsafe characters
  const base = rawName.split(/[\\/]/).pop() || 'file';
  const cleaned = base
    .replace(/\.\.+/g, '.')
    .replace(/[^\w.\-\u4e00-\u9fa5]/g, '_')
    .slice(0, 160);
  return cleaned || 'file';
}

export function validateAttachmentFile(file: {
  name: string;
  type: string;
  size: number;
}): { valid: true; safeName: string; safeMime: string } | { valid: false; error: string } {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: '檔案為空或無法讀取。' };
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { valid: false, error: '檔案大小不可超過 25MB。' };
  }

  const safeName = sanitizeFileName(file.name);
  const dotIdx = safeName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? safeName.slice(dotIdx).toLowerCase() : '';
  if (!ext || !ALLOWED_ATTACHMENT_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: '僅支援上傳 PDF、圖片（PNG/JPG/WebP）、Word、PowerPoint、TXT 或 CSV 檔案。',
    };
  }

  const normalizedMime = (file.type || '').trim().toLowerCase();
  if (normalizedMime && BLOCKED_ATTACHMENT_MIME_TYPES.has(normalizedMime)) {
    return { valid: false, error: '不允許上傳可能包含腳本或可執行內容的檔案類型。' };
  }

  const safeMime =
    normalizedMime && ALLOWED_ATTACHMENT_MIME_TYPES.has(normalizedMime)
      ? normalizedMime
      : 'application/octet-stream';

  return { valid: true, safeName, safeMime };
}

/**
 * Redacts emails, OAuth bearer tokens, and Google API key patterns
 * before messages are logged or shown to users.
 */
export function sanitizeDiagnosticMessage(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/ya29\.[A-Za-z0-9\-_]+/g, '[REDACTED_TOKEN]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, 300);
}
