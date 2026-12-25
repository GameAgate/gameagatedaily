import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeId,
  sanitizeDiagnosticMessage,
  sanitizeHexColor,
  sanitizeHttpsUrl,
  validateAttachmentFile,
} from './security.ts';
import { validateBackupPayload } from './backup.ts';

test('sanitizeHttpsUrl blocks javascript:, data:, http:, and credentialed URLs', () => {
  assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpsUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpsUrl('http://example.com/file.pdf'), null);
  assert.equal(sanitizeHttpsUrl('https://user:pass@example.com/file.pdf'), null);
  assert.equal(
    sanitizeHttpsUrl('https://firebasestorage.googleapis.com/v0/b/app/o/handout.pdf'),
    'https://firebasestorage.googleapis.com/v0/b/app/o/handout.pdf'
  );
});

test('validateAttachmentFile blocks executable, HTML, SVG, and oversized uploads', () => {
  assert.equal(validateAttachmentFile({ name: 'xss.html', type: 'text/html', size: 100 }).valid, false);
  assert.equal(validateAttachmentFile({ name: 'icon.svg', type: 'image/svg+xml', size: 100 }).valid, false);
  assert.equal(validateAttachmentFile({ name: 'app.js', type: 'application/javascript', size: 100 }).valid, false);
  assert.equal(validateAttachmentFile({ name: 'big.pdf', type: 'application/pdf', size: 30 * 1024 * 1024 }).valid, false);
  const ok = validateAttachmentFile({ name: '../../講義 Ch1.pdf', type: 'application/pdf', size: 2048 });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.safeName.includes('..'), false);
    assert.equal(ok.safeName.includes('/'), false);
  }
});

test('isSafeId blocks path traversal and invalid characters', () => {
  assert.equal(isSafeId('../otherUser'), false);
  assert.equal(isSafeId('sem/123'), false);
  assert.equal(isSafeId(''), false);
  assert.equal(isSafeId('a'.repeat(129)), false);
  assert.equal(isSafeId('crs_abc123_XYZ-9'), true);
});

test('sanitizeHexColor rejects CSS injection strings', () => {
  assert.equal(sanitizeHexColor('red; background:url(x)'), '#2563EB');
  assert.equal(sanitizeHexColor('#7C3AED'), '#7C3AED');
});

test('sanitizeDiagnosticMessage redacts emails, API keys, and bearer tokens', () => {
  const cleaned = sanitizeDiagnosticMessage(
    'Failed for student@example.edu with Bearer ya29.abc_123_XYZ and key AIzaSyB066PkqXngJCRFawUnaE3KU3GyyH1_goc'
  );
  assert.equal(cleaned.includes('student@example.edu'), false);
  assert.equal(cleaned.includes('ya29.'), false);
  assert.equal(cleaned.includes('AIza'), false);
});

test('validateBackupPayload blocks path traversal IDs and strips unexpected fields', () => {
  const bad = validateBackupPayload({
    academicYears: [],
    semesters: [{ id: '../victim', name: 'Evil' }],
    courses: [],
    assessments: [],
    tags: [],
    tasks: [],
    events: [],
    notes: [],
    studySessions: [],
  });
  assert.equal(bad.valid, false);

  const protoAttempt = JSON.parse(
    '{"__proto__":{"polluted":true},"academicYears":[],"semesters":[],"courses":[],"assessments":[],"tags":[],"tasks":[],"events":[],"notes":[],"studySessions":[]}'
  );
  assert.equal(validateBackupPayload(protoAttempt).valid, false);

  const valid = validateBackupPayload({
    academicYears: [],
    semesters: [
      { id: 'sem_1', name: '115-1', termType: 'first', startDate: '2026-09-01', endDate: '2027-01-15', isCurrent: true, extraEvil: 'drop-me' },
    ],
    courses: [
      { id: 'crs_1', semesterId: 'sem_1', name: '語言學', color: 'url(evil)', passScore: 150 },
    ],
    assessments: [],
    tags: [],
    tasks: [],
    events: [],
    notes: [],
    studySessions: [],
  });
  assert.equal(valid.valid, true);
  if (valid.valid && valid.data) {
    assert.equal(valid.data.courses[0].color, '#2563EB');
    assert.equal(valid.data.courses[0].passScore, 100);
    assert.equal('extraEvil' in (valid.data.semesters[0] as unknown as Record<string, unknown>), false);
  }
});
