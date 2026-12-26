import {
  ArrowLeft,
  ArrowRight,
  Github,
  Globe,
  GraduationCap,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
} from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { UdamoLogo } from '../components/UdamoLogo';
import { TEAM_MEMBERS, type TeamMember } from '../config/team';
import type { AppRoute, ThemeMode } from '../types/udamo';

interface MakersPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  isSignedIn: boolean;
}

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function CreatorCard({ member }: { member: TeamMember }) {
  const githubUrl = safeExternalUrl(member.github);
  const linkedinUrl = safeExternalUrl(member.linkedin);
  const instagramUrl = safeExternalUrl(member.instagram);
  const whatsappDigits = member.whatsapp ? member.whatsapp.replace(/\D/g, '') : '';
  const whatsappUrl =
    whatsappDigits.length >= 7 && whatsappDigits.length <= 15
      ? `https://wa.me/${whatsappDigits}`
      : null;

  const hasContactDetails = Boolean(
    member.email || member.phone || whatsappUrl || githubUrl || linkedinUrl || instagramUrl
  );

  return (
    <article className="ud-card overflow-hidden flex flex-col">
      <div className="aspect-square w-full overflow-hidden bg-[var(--ud-surface-muted)] border-b border-[var(--ud-border)]">
        <img
          src={member.photoUrl}
          alt={member.photoAlt}
          className="w-full h-full object-cover object-top"
        />
      </div>

      <div className="p-6 sm:p-7 flex-1 flex flex-col gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--ud-olive)] tracking-wide">
            {member.role}
          </p>
          <h2 className="text-2xl font-bold tracking-[-0.015em] text-[var(--ud-text)]">
            {member.name}
          </h2>
        </div>

        {member.bio && (
          <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
            {member.bio}
          </p>
        )}

        {(member.education || member.location) && (
          <div className="space-y-2 text-xs sm:text-sm text-[var(--ud-text-muted)]">
            {member.education && (
              <p className="inline-flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[var(--ud-olive)] shrink-0" aria-hidden="true" />
                <span>{member.education}</span>
              </p>
            )}
            {member.location && (
              <p className="inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[var(--ud-olive)] shrink-0" aria-hidden="true" />
                <span>{member.location}</span>
              </p>
            )}
          </div>
        )}

        {hasContactDetails && (
          <div className="mt-auto pt-4 border-t border-[var(--ud-border)] flex flex-wrap items-center gap-2.5">
            {member.email && (
              <a
                href={`mailto:${encodeURIComponent(member.email)}`}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{member.email}</span>
              </a>
            )}
            {member.phone && (
              <a
                href={`tel:${member.phone.replace(/[^+\d]/g, '')}`}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{member.phone}</span>
              </a>
            )}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
            {githubUrl && (
              <a
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${member.name} on GitHub`}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Github className="w-3.5 h-3.5" aria-hidden="true" />
                <span>GitHub</span>
              </a>
            )}
            {linkedinUrl && (
              <a
                href={linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${member.name} on LinkedIn`}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Linkedin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>LinkedIn</span>
              </a>
            )}
            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${member.name} on Instagram`}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Instagram className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Instagram</span>
              </a>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function MakersPage({
  theme,
  onToggleTheme,
  onNavigate,
  isSignedIn,
}: MakersPageProps) {
  return (
    <div className="min-h-screen bg-[var(--ud-bg)] text-[var(--ud-text)] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--ud-border)] bg-[var(--ud-bg)]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="UDAMO Home"
            >
              <UdamoLogo />
            </button>
          </div>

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
            <span
              aria-current="page"
              className="text-[var(--ud-text)] font-semibold whitespace-nowrap shrink-0"
            >
              Who Made It
            </span>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact Us
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="ud-btn-primary px-4 py-2 text-xs sm:text-sm whitespace-nowrap cursor-pointer"
            >
              {isSignedIn ? 'Open Workspace' : 'Start Learning Free'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-8 pb-16 sm:pt-10 sm:pb-20 space-y-9">
          <div className="space-y-3.5 max-w-2xl">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ud-text-muted)] hover:text-[var(--ud-text)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </button>

            <p className="text-sm font-medium text-[var(--ud-olive)] tracking-wide">
              Who made UDAMO
            </p>
            <h1
              className="font-bold tracking-[-0.025em] text-[var(--ud-text)] leading-[1.1]"
              style={{
                fontSize: 'clamp(2.1rem, 4vw, 3.25rem)',
                textWrap: 'balance',
              }}
            >
              Built with clarity, patience, and genuine curiosity.
            </h1>
            <p className="text-base sm:text-lg leading-[1.68] text-[var(--ud-text-muted)]">
              UDAMO is created by <strong className="font-semibold text-[var(--ud-text)]">Aditya Modak</strong> and <strong className="font-semibold text-[var(--ud-text)]">Udit Jaiswal</strong> with one simple goal: helping students genuinely understand what they study instead of memorizing final answers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {TEAM_MEMBERS.map((member) => (
              <CreatorCard key={member.id} member={member} />
            ))}
          </div>

          <section className="ud-card p-7 sm:p-9 bg-[var(--ud-surface)] grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-4 space-y-2">
              <div className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--ud-radius-sm)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-bold text-[var(--ud-text)]">
                Why we built UDAMO
              </h2>
            </div>
            <div className="md:col-span-8 space-y-3 text-sm sm:text-[15px] leading-relaxed text-[var(--ud-text-muted)]">
              <p>
                Most study tools race straight to the answer. When an exam question changes slightly, copied steps fall apart. We wanted a calmer learning space that walks through the reasoning, builds visual intuition, lets you ask follow-ups freely, and helps you stay focused on the topic in front of you.
              </p>
              <p>
                Have feedback, spotted an issue, or want to share an idea for what we should build next? We read every message sent through our contact page.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="ud-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
                >
                  <span>Contact Us</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="ud-btn-secondary inline-flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
                >
                  <Globe className="w-4 h-4" aria-hidden="true" />
                  <span>{isSignedIn ? 'Return to Dashboard' : 'Try UDAMO Free'}</span>
                </button>
              </div>
            </div>
          </section>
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
              className="text-[var(--ud-text)] cursor-pointer"
            >
              Who Made It
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="hover:text-[var(--ud-text)] cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
