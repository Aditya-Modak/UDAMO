export const CONTACT_REASONS = [
  'Bug or technical issue',
  'Study feature request',
  'Account or sync help',
  'General feedback',
  'Collaboration or other',
] as const;

export type ContactReason = (typeof CONTACT_REASONS)[number];

export interface ContactFormInput {
  name: string;
  email: string;
  phone: string;
  reason: string;
  message: string;
}

export interface ContactValidationResult {
  ok: boolean;
  sanitized?: ContactFormInput;
  errors: Partial<Record<keyof ContactFormInput, string>>;
}

export const CONTACT_LIMITS = {
  nameMin: 2,
  nameMax: 120,
  emailMax: 254,
  phoneMinDigits: 7,
  phoneMax: 24,
  reasonMax: 80,
  messageMin: 10,
  messageMax: 2000,
} as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CHARS_RE = /^[+\d\s\-()]+$/;

export function validateContactForm(input: Partial<ContactFormInput>): ContactValidationResult {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const reason =
    typeof input.reason === 'string' && input.reason.trim()
      ? input.reason.trim()
      : CONTACT_REASONS[0];
  const message = typeof input.message === 'string' ? input.message.trim() : '';

  const errors: Partial<Record<keyof ContactFormInput, string>> = {};

  if (name.length < CONTACT_LIMITS.nameMin) {
    errors.name = 'Please enter your name (at least 2 characters).';
  } else if (name.length > CONTACT_LIMITS.nameMax) {
    errors.name = `Name must be ${CONTACT_LIMITS.nameMax} characters or fewer.`;
  }

  if (!email || email.length > CONTACT_LIMITS.emailMax || !EMAIL_RE.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  const phoneDigits = phone.replace(/\D/g, '');
  if (
    !phone ||
    phone.length > CONTACT_LIMITS.phoneMax ||
    !PHONE_CHARS_RE.test(phone) ||
    phoneDigits.length < CONTACT_LIMITS.phoneMinDigits ||
    phoneDigits.length > 15
  ) {
    errors.phone = 'Please enter a valid phone number (7–15 digits).';
  }

  if (reason.length > CONTACT_LIMITS.reasonMax) {
    errors.reason = `Reason must be ${CONTACT_LIMITS.reasonMax} characters or fewer.`;
  }

  if (message.length < CONTACT_LIMITS.messageMin) {
    errors.message = 'Please describe your question or problem (at least 10 characters).';
  } else if (message.length > CONTACT_LIMITS.messageMax) {
    errors.message = `Message must be ${CONTACT_LIMITS.messageMax} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: {},
    sanitized: { name, email, phone, reason, message },
  };
}

export function buildContactMailtoUrl(toEmail: string, data: ContactFormInput): string {
  const safeSubject = `[UDAMO] ${data.reason.replace(/[\r\n]+/g, ' ')} — ${data.name.replace(/[\r\n]+/g, ' ')}`;
  const body = [
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Phone: ${data.phone}`,
    `Reason: ${data.reason}`,
    '',
    'Message:',
    data.message,
  ].join('\n');
  return `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(safeSubject)}&body=${encodeURIComponent(body)}`;
}

export function buildContactWhatsAppUrl(
  whatsappDigits: string,
  data: ContactFormInput
): string | null {
  const digits = whatsappDigits.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  const text = [
    `UDAMO Contact (${data.reason})`,
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Phone: ${data.phone}`,
    '',
    data.message,
  ].join('\n');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
