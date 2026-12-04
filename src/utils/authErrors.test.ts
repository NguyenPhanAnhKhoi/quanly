import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAuthError } from './authErrors';

test('formatAuthError handles Firebase auth/unauthorized-domain by code', () => {
  const detail = formatAuthError(
    { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
    'ai-project-hub-1051401875701.asia-southeast1.run.app',
    'integrated-flag-2v0ns',
  );

  assert.equal(detail.code, 'auth/unauthorized-domain');
  assert.equal(detail.domainToAuthorize, 'ai-project-hub-1051401875701.asia-southeast1.run.app');
  assert.equal(
    detail.consoleUrl,
    'https://console.firebase.google.com/project/integrated-flag-2v0ns/authentication/settings',
  );
  assert.match(detail.title, /Tên miền chưa được cấp quyền/);
});

test('formatAuthError extracts auth/unauthorized-domain from plain Error message', () => {
  const detail = formatAuthError(
    new Error('Firebase: Error (auth/unauthorized-domain).'),
    'example.run.app',
    'demo-proj',
  );

  assert.equal(detail.code, 'auth/unauthorized-domain');
  assert.equal(detail.domainToAuthorize, 'example.run.app');
});

test('formatAuthError translates popup-blocked and popup-closed errors into Vietnamese', () => {
  const blocked = formatAuthError({ code: 'auth/popup-blocked' }, 'localhost', 'demo');
  assert.equal(blocked.code, 'auth/popup-blocked');
  assert.match(blocked.message, /pop-up/i);

  const closed = formatAuthError({ code: 'auth/popup-closed-by-user' }, 'localhost', 'demo');
  assert.equal(closed.code, 'auth/popup-closed-by-user');
  assert.match(closed.title, /Đã hủy/);

  const unconfigured = formatAuthError({ code: 'auth/firebase-not-configured' }, 'demo.vercel.app', '');
  assert.equal(unconfigured.code, 'auth/firebase-not-configured');
  assert.match(unconfigured.message, /VITE_FIREBASE_API_KEY/);
});
