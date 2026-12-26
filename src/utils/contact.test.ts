import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContactMailtoUrl,
  buildContactWhatsAppUrl,
  validateContactForm,
} from './contact.ts';

test('validateContactForm accepts valid input and trims whitespace', () => {
  const res = validateContactForm({
    name: '  Riya Sharma  ',
    email: ' riya@example.com ',
    phone: ' +91 98765-43210 ',
    reason: 'Bug or technical issue',
    message: 'My quiz diagram did not render properly on mobile.',
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.sanitized, {
    name: 'Riya Sharma',
    email: 'riya@example.com',
    phone: '+91 98765-43210',
    reason: 'Bug or technical issue',
    message: 'My quiz diagram did not render properly on mobile.',
  });
});

test('validateContactForm rejects invalid email, short phone, and short message', () => {
  const res = validateContactForm({
    name: 'A',
    email: 'not-an-email',
    phone: '123',
    reason: 'General feedback',
    message: 'hi',
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.name);
  assert.ok(res.errors.email);
  assert.ok(res.errors.phone);
  assert.ok(res.errors.message);
});

test('buildContactMailtoUrl strips newlines from subject and encodes body', () => {
  const url = buildContactMailtoUrl('adimodak2023@gmail.com', {
    name: 'Riya\r\nBcc:evil@x.com',
    email: 'riya@example.com',
    phone: '+919876543210',
    reason: 'General feedback',
    message: 'Great app, thanks!',
  });
  assert.ok(url.startsWith('mailto:adimodak2023%40gmail.com?subject='));
  assert.ok(!url.includes('\r'));
  assert.ok(!url.includes('\n'));
  assert.ok(url.includes('body='));
});

test('buildContactWhatsAppUrl returns null when phone digits missing or builds valid wa.me link', () => {
  const sample = {
    name: 'Riya',
    email: 'riya@example.com',
    phone: '9876543210',
    reason: 'General feedback',
    message: 'Hello team!',
  };
  assert.equal(buildContactWhatsAppUrl('', sample), null);
  const link = buildContactWhatsAppUrl('+91 98765 43210', sample);
  assert.ok(link?.startsWith('https://wa.me/919876543210?text='));
});
