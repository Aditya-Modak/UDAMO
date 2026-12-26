import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Send,
  Users,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { ThemeToggle } from '../components/ThemeToggle';
import { UdamoLogo } from '../components/UdamoLogo';
import { TEAM_CONTACT, TEAM_MEMBERS } from '../config/team';
import { submitContactMessageRemote } from '../services/dbService';
import type { AppRoute, ThemeMode } from '../types/udamo';
import {
  CONTACT_LIMITS,
  CONTACT_REASONS,
  buildContactMailtoUrl,
  buildContactWhatsAppUrl,
  validateContactForm,
  type ContactFormInput,
} from '../utils/contact';

interface ContactPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  user: User | null;
}

interface SubmissionOutcome {
  data: ContactFormInput;
  savedToInbox: boolean;
  emailed: boolean;
  emailReason?: string;
}

export function ContactPage({
  theme,
  onToggleTheme,
  onNavigate,
  user,
}: ContactPageProps) {
  const [name, setName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState<string>(CONTACT_REASONS[0]);
  const [message, setMessage] = useState('');

  const [errors, setErrors] = useState<Partial<Record<keyof ContactFormInput, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<SubmissionOutcome | null>(null);

  const hasPublicEmail = Boolean(TEAM_CONTACT.email.trim());
  const hasPhoneDisplay = Boolean(TEAM_CONTACT.phoneDisplay.trim());
  const hasWhatsApp = Boolean(TEAM_CONTACT.whatsappDigits.replace(/\D/g, '').length >= 7);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const validation = validateContactForm({
      name,
      email,
      phone,
      reason,
      message,
    });

    if (!validation.ok || !validation.sanitized) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    const sanitized = validation.sanitized;

    try {
      const [dbResult, apiResult] = await Promise.allSettled([
        submitContactMessageRemote(sanitized, user?.uid),
        fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sanitized),
        }).then(async (res) => {
          const json = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            emailed?: boolean;
            reason?: string;
          };
          return { status: res.status, json };
        }),
      ]);

      const savedToInbox = dbResult.status === 'fulfilled';
      const emailed =
        apiResult.status === 'fulfilled' &&
        apiResult.value.status >= 200 &&
        apiResult.value.status < 300 &&
        Boolean(apiResult.value.json.emailed);
      const emailReason =
        apiResult.status === 'fulfilled' ? apiResult.value.json.reason : undefined;

      if (!savedToInbox && !emailed) {
        setOutcome({
          data: sanitized,
          savedToInbox: false,
          emailed: false,
          emailReason,
        });
        setSubmitError(
          hasPublicEmail || hasWhatsApp
            ? 'We could not save your message automatically right now. Please use the direct contact button below so it still reaches us.'
            : 'We could not save your message automatically right now. Please check your connection and try again.'
        );
        return;
      }

      setOutcome({
        data: sanitized,
        savedToInbox,
        emailed,
        emailReason,
      });
    } catch {
      setSubmitError(
        'Something went wrong while sending your message. Please try again in a moment.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setOutcome(null);
    setSubmitError(null);
    setErrors({});
    setMessage('');
    setPhone('');
    setReason(CONTACT_REASONS[0]);
  }

  const mailtoConfirmUrl =
    outcome && hasPublicEmail
      ? buildContactMailtoUrl(TEAM_CONTACT.email, outcome.data)
      : null;
  const whatsappConfirmUrl =
    outcome && hasWhatsApp
      ? buildContactWhatsAppUrl(TEAM_CONTACT.whatsappDigits, outcome.data)
      : null;

  return (
    <div className="min-h-screen bg-[var(--ud-bg)] text-[var(--ud-text)] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--ud-border)] bg-[var(--ud-bg)]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="UDAMO Home"
          >
            <UdamoLogo />
          </button>

          <nav
            aria-label="Public pages"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--ud-text-muted)]"
          >
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('makers')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Who Made It
            </button>
            <span
              aria-current="page"
              className="text-[var(--ud-text)] font-semibold whitespace-nowrap shrink-0"
            >
              Contact Us
            </span>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="ud-btn-primary px-4 py-2 text-xs sm:text-sm whitespace-nowrap cursor-pointer"
            >
              {user ? 'Open Workspace' : 'Start Learning Free'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-8 pb-16 sm:pt-10 sm:pb-20 space-y-7">
          <div className="space-y-3 max-w-2xl">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ud-text-muted)] hover:text-[var(--ud-text)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </button>

            <p className="text-sm font-medium text-[var(--ud-olive)] tracking-wide">
              Contact us
            </p>
            <h1
              className="font-bold tracking-[-0.025em] text-[var(--ud-text)] leading-[1.1]"
              style={{
                fontSize: 'clamp(2.1rem, 4vw, 3.1rem)',
                textWrap: 'balance',
              }}
            >
              Send a message directly to the creators.
            </h1>
            <p className="text-base leading-[1.68] text-[var(--ud-text-muted)]">
              Running into a bug, have an idea for UDAMO, or need help with your account? Fill in your details below and describe the reason or problem.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Contact Form / Confirmation */}
            <div className="lg:col-span-7 ud-card p-6 sm:p-8">
              {outcome && (outcome.savedToInbox || outcome.emailed) ? (
                <div className="space-y-6" role="status">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="w-6 h-6 text-[var(--ud-primary)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-[var(--ud-text)]">
                        {outcome.emailed
                          ? 'Message received and emailed'
                          : 'Message saved to our team inbox'}
                      </h2>
                      <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                        {outcome.emailed
                          ? `Thanks, ${outcome.data.name}. Your message has been saved and delivered privately to the UDAMO team.`
                          : `Thanks, ${outcome.data.name}. Your message has been saved securely to the UDAMO team inbox. Our team will review it and reach out using the contact details you shared.`}
                      </p>
                    </div>
                  </div>

                  <dl className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-4 space-y-2 text-xs sm:text-sm">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-[var(--ud-text)]">Reason:</dt>
                      <dd className="text-[var(--ud-text-muted)]">{outcome.data.reason}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-[var(--ud-text)]">Email:</dt>
                      <dd className="text-[var(--ud-text-muted)]">{outcome.data.email}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-[var(--ud-text)]">Phone:</dt>
                      <dd className="text-[var(--ud-text-muted)]">{outcome.data.phone}</dd>
                    </div>
                    <div className="pt-1 border-t border-[var(--ud-border)]">
                      <dt className="font-semibold text-[var(--ud-text)] mb-1">Message:</dt>
                      <dd className="text-[var(--ud-text-muted)] whitespace-pre-wrap break-words">
                        {outcome.data.message}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-3">
                    {mailtoConfirmUrl && (
                      <a
                        href={mailtoConfirmUrl}
                        className="ud-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                      >
                        <Mail className="w-4 h-4" aria-hidden="true" />
                        <span>Open in Email App</span>
                      </a>
                    )}
                    {whatsappConfirmUrl && (
                      <a
                        href={whatsappConfirmUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ud-btn-secondary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                      >
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Send via WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleReset}
                      className="ud-btn-ghost px-4 py-2.5 text-sm cursor-pointer"
                    >
                      Send another message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] p-4 space-y-3 text-sm text-[var(--ud-text)]"
                    >
                      <p className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--ud-danger-border)]" aria-hidden="true" />
                        <span>{submitError}</span>
                      </p>
                      {(mailtoConfirmUrl || whatsappConfirmUrl) && (
                        <div className="flex flex-wrap items-center gap-2.5 pl-6">
                          {mailtoConfirmUrl && (
                            <a
                              href={mailtoConfirmUrl}
                              className="ud-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                            >
                              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open in Email App</span>
                            </a>
                          )}
                          {whatsappConfirmUrl && (
                            <a
                              href={whatsappConfirmUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ud-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                            >
                              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Send via WhatsApp</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-name"
                      className="block text-sm font-medium text-[var(--ud-text)]"
                    >
                      Full name
                    </label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={CONTACT_LIMITS.nameMax}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      aria-invalid={Boolean(errors.name)}
                      className="ud-input w-full px-3.5 py-2.5 text-sm"
                    />
                    {errors.name && (
                      <p className="text-xs text-red-700 dark:text-red-300">{errors.name}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="contact-email"
                        className="block text-sm font-medium text-[var(--ud-text)]"
                      >
                        Email address
                      </label>
                      <input
                        id="contact-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={CONTACT_LIMITS.emailMax}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        aria-invalid={Boolean(errors.email)}
                        className="ud-input w-full px-3.5 py-2.5 text-sm"
                      />
                      {errors.email && (
                        <p className="text-xs text-red-700 dark:text-red-300">{errors.email}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="contact-phone"
                        className="block text-sm font-medium text-[var(--ud-text)]"
                      >
                        Phone number
                      </label>
                      <input
                        id="contact-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        required
                        maxLength={CONTACT_LIMITS.phoneMax}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        aria-invalid={Boolean(errors.phone)}
                        className="ud-input w-full px-3.5 py-2.5 text-sm"
                      />
                      {errors.phone && (
                        <p className="text-xs text-red-700 dark:text-red-300">{errors.phone}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-reason"
                      className="block text-sm font-medium text-[var(--ud-text)]"
                    >
                      Reason or problem
                    </label>
                    <select
                      id="contact-reason"
                      name="reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="ud-input w-full px-3.5 py-2.5 text-sm"
                    >
                      {CONTACT_REASONS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    {errors.reason && (
                      <p className="text-xs text-red-700 dark:text-red-300">{errors.reason}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="contact-message"
                        className="block text-sm font-medium text-[var(--ud-text)]"
                      >
                        Describe your problem or message
                      </label>
                      <span className="text-xs font-mono tabular-nums text-[var(--ud-text-muted)]">
                        {message.length}/{CONTACT_LIMITS.messageMax}
                      </span>
                    </div>
                    <textarea
                      id="contact-message"
                      name="message"
                      rows={5}
                      required
                      maxLength={CONTACT_LIMITS.messageMax}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us what happened, which tool you were using, or what you would like us to improve..."
                      aria-invalid={Boolean(errors.message)}
                      className="ud-input w-full px-3.5 py-2.5 text-sm resize-y"
                    />
                    {errors.message && (
                      <p className="text-xs text-red-700 dark:text-red-300">{errors.message}</p>
                    )}
                  </div>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[var(--ud-text-muted)]">
                      Only the UDAMO team can view submitted messages.
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="ud-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" aria-hidden="true" />
                          <span>Send Message</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Direct Contact & Creators Sidebar */}
            <aside className="lg:col-span-5 space-y-5">
              <div className="ud-card p-6 space-y-4">
                <h2 className="text-base font-bold text-[var(--ud-text)]">
                  Direct contact
                </h2>

                {hasPublicEmail && (
                  <a
                    href={`mailto:${encodeURIComponent(TEAM_CONTACT.email)}`}
                    className="flex items-start gap-3 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-3.5 hover:border-[var(--ud-primary)] transition-colors"
                  >
                    <Mail className="w-4 h-4 text-[var(--ud-olive)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--ud-text-muted)]">Email</p>
                      <p className="text-sm font-semibold text-[var(--ud-text)] break-all">
                        {TEAM_CONTACT.email}
                      </p>
                    </div>
                  </a>
                )}

                {hasPhoneDisplay && (
                  <a
                    href={`tel:${TEAM_CONTACT.phoneDisplay.replace(/[^+\d]/g, '')}`}
                    className="flex items-start gap-3 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-3.5 hover:border-[var(--ud-primary)] transition-colors"
                  >
                    <Phone className="w-4 h-4 text-[var(--ud-olive)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--ud-text-muted)]">Phone</p>
                      <p className="text-sm font-semibold text-[var(--ud-text)]">
                        {TEAM_CONTACT.phoneDisplay}
                      </p>
                    </div>
                  </a>
                )}

                {hasWhatsApp && (
                  <a
                    href={`https://wa.me/${TEAM_CONTACT.whatsappDigits.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-3 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-3.5 hover:border-[var(--ud-primary)] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[var(--ud-olive)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--ud-text-muted)]">WhatsApp</p>
                      <p className="text-sm font-semibold text-[var(--ud-text)]">
                        Message us directly
                      </p>
                    </div>
                  </a>
                )}

                <p className="text-xs leading-relaxed text-[var(--ud-text-muted)]">
                  {hasPublicEmail || hasPhoneDisplay || hasWhatsApp
                    ? 'Messages submitted here are saved securely to the UDAMO team inbox and stay private.'
                    : 'Our personal email and phone stay private. Send your message using the form and our team will reply using the details you provide.'}
                </p>
              </div>

              <div className="ud-card p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2.5 shrink-0">
                    {TEAM_MEMBERS.map((member) => (
                      <img
                        key={member.id}
                        src={member.photoUrl}
                        alt={member.photoAlt}
                        className="w-10 h-10 rounded-full object-cover object-top border-2 border-[var(--ud-surface)]"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--ud-olive)]">
                      Created by
                    </p>
                    <p className="text-sm font-semibold text-[var(--ud-text)] truncate">
                      {TEAM_MEMBERS.map((m) => m.name).join(' & ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('makers')}
                  className="w-full ud-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2 text-xs cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Meet the Creators</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </aside>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--ud-border)] bg-[var(--ud-bg)] py-8">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--ud-text-muted)]">
          <div className="flex items-center gap-3">
            <UdamoLogo size="sm" />
            <span>© {new Date().getFullYear()} UDAMO</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="hover:text-[var(--ud-text)] cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('makers')}
              className="hover:text-[var(--ud-text)] cursor-pointer"
            >
              Who Made It
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="text-[var(--ud-text)] cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
