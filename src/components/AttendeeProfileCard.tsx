import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Github,
  Globe,
  Loader2,
  Pencil,
  Save,
  X,
} from 'lucide-react';
import { useToast } from '@/src/components/Toast';
import { useAuth } from '@/src/context/AuthContext';
import {
  saveAttendeeProfile,
  subscribeOwnProfile,
  validateProfileInput,
} from '@/src/lib/firestoreService';
import {
  buildGithubProfileUrl,
  formatPortfolioHost,
  formatQuotaOrPermissionError,
  normalizeGithubUsername,
  normalizeUrlInput,
} from '@/src/lib/utils';
import type { AttendeeProfile } from '@/src/types';
import { VALIDATION } from '@/src/types';

interface AttendeeProfileCardProps {
  compact?: boolean;
  onProfileChange?: (profile: AttendeeProfile | null) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AttendeeProfileCard({
  compact = false,
  onProfileChange,
}: AttendeeProfileCardProps) {
  const { user, authReady } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<AttendeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(!compact);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [headline, setHeadline] = useState('');
  const [githubInput, setGithubInput] = useState('');
  const [portfolioInput, setPortfolioInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !user) {
      setProfile(null);
      setLoading(false);
      onProfileChange?.(null);
      return;
    }

    setLoading(true);
    const unsub = subscribeOwnProfile(
      user.uid,
      (loaded) => {
        setProfile(loaded);
        onProfileChange?.(loaded);
        setHeadline(loaded?.headline ?? '');
        setGithubInput(loaded?.githubUsername ?? '');
        setPortfolioInput(loaded?.portfolioUrl ?? '');
        setLoading(false);
      },
      (err) => {
        showToast(formatQuotaOrPermissionError(err), 'error');
        setLoading(false);
      }
    );
    return unsub;
  }, [authReady, user, onProfileChange, showToast]);

  if (!user) return null;

  const displayName = user.displayName || user.email?.split('@')[0] || 'Builder';
  const normalizedHandle = normalizeGithubUsername(githubInput);
  const normalizedPortfolio = normalizeUrlInput(portfolioInput);
  const hasLinkedIdentity = Boolean(profile?.githubUsername || profile?.portfolioUrl);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      headline,
      githubUsername: githubInput,
      portfolioUrl: portfolioInput,
    };

    const validationError = validateProfileInput(payload);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError(null);
    setSaving(true);
    try {
      await saveAttendeeProfile(payload);
      showToast(
        'Perfil profesional guardado. Tus envíos mostrarán tu identidad en el panel.',
        'success'
      );
      if (compact) {
        setExpanded(false);
      }
    } catch (err) {
      setFormError(formatQuotaOrPermissionError(err));
    } finally {
      setSaving(false);
    }
  };

  if (compact) {
    return (
      <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover border border-[#2B3139] shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#1E2329] border border-[#2B3139] flex items-center justify-center font-display text-xs font-bold text-[#F0B90B] shrink-0">
                {getInitials(displayName)}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#848E9C]">
                <span className="text-sm font-semibold text-[#EAECEF] truncate">
                  {displayName}
                </span>
                {profile?.headline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{profile.headline}</span>
                  </>
                )}
              </div>

              {loading ? (
                <p className="text-xs text-[#5E6673] mt-0.5">Cargando identidad profesional...</p>
              ) : hasLinkedIdentity ? (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mt-1">
                  {profile?.githubUsername && (
                    <a
                      href={buildGithubProfileUrl(profile.githubUsername)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[#F0B90B] hover:underline"
                    >
                      <Github className="w-3.5 h-3.5" />@{profile.githubUsername}
                    </a>
                  )}
                  {profile?.githubUsername && profile?.portfolioUrl && (
                    <span className="text-[#474D57]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  {profile?.portfolioUrl && (
                    <a
                      href={profile.portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#B7BDC6] hover:text-[#F0B90B] transition-colors truncate max-w-[220px]"
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{formatPortfolioHost(profile.portfolioUrl)}</span>
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#848E9C] mt-0.5">
                  Vincula tu usuario de GitHub o portafolio para destacar tu perfil ante los organizadores.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setExpanded((prev) => !prev);
              setFormError(null);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            {expanded ? (
              <>
                <X className="w-3.5 h-3.5" />
                Cerrar
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" />
                {hasLinkedIdentity ? 'Editar perfil' : 'Vincular perfil'}
              </>
            )}
          </button>
        </div>

        {expanded && (
          <form
            onSubmit={handleSave}
            noValidate
            className="pt-4 border-t border-[#2B3139] space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="compact-profile-github"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#B7BDC6]"
                >
                  <Github className="w-3.5 h-3.5 text-[#848E9C]" />
                  Usuario de GitHub
                </label>
                <input
                  id="compact-profile-github"
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  placeholder="ej. @octocat"
                  maxLength={120}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="compact-profile-portfolio"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#B7BDC6]"
                >
                  <Globe className="w-3.5 h-3.5 text-[#848E9C]" />
                  Portafolio personal o web
                </label>
                <input
                  id="compact-profile-portfolio"
                  type="url"
                  value={portfolioInput}
                  onChange={(e) => setPortfolioInput(e.target.value)}
                  placeholder="https://tu-portafolio.dev"
                  maxLength={VALIDATION.PORTFOLIO_URL_MAX}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="compact-profile-headline"
                className="flex items-center gap-1.5 text-xs font-medium text-[#B7BDC6]"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#848E9C]" />
                Rol o especialidad{' '}
                <span className="text-[#5E6673] font-normal">(opcional)</span>
              </label>
              <input
                id="compact-profile-headline"
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Ej. Frontend Developer · Full-Stack Builder · Product Designer"
                maxLength={VALIDATION.PROFILE_HEADLINE_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
              />
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2 text-xs text-[#FCA5A5]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Guardar identidad
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
      {/* Left Column: Live Professional Identity Preview */}
      <div className="lg:col-span-5 flex flex-col justify-between gap-5 lg:pr-6 lg:border-r border-[#2B3139]">
        <div className="space-y-4">
          <div className="flex items-center gap-3.5">
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-12 h-12 rounded-full object-cover border border-[#2B3139] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#1E2329] border border-[#2B3139] flex items-center justify-center font-display text-sm font-bold text-[#F0B90B] shrink-0">
                {getInitials(displayName)}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-lg font-bold text-[#EAECEF] truncate">
                {displayName}
              </p>
              <p className="text-xs text-[#848E9C] truncate">
                {headline.trim() || user.email}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#2B3139] space-y-2.5">
            <p className="text-xs font-medium text-[#848E9C]">
              Vista previa en el panel del organizador
            </p>

            {loading ? (
              <div className="h-12 rounded-xl bg-[#1E2329] animate-pulse" />
            ) : normalizedHandle || normalizedPortfolio ? (
              <div className="space-y-2 text-xs">
                {normalizedHandle && (
                  <a
                    href={buildGithubProfileUrl(normalizedHandle)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] hover:border-[#F0B90B] transition-colors group"
                  >
                    <span className="inline-flex items-center gap-2 font-mono text-[#EAECEF] truncate">
                      <Github className="w-4 h-4 text-[#F0B90B] shrink-0" />
                      github.com/{normalizedHandle}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#5E6673] group-hover:text-[#F0B90B] shrink-0" />
                  </a>
                )}
                {normalizedPortfolio && (
                  <a
                    href={normalizedPortfolio}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] hover:border-[#F0B90B] transition-colors group"
                  >
                    <span className="inline-flex items-center gap-2 font-mono text-[#B7BDC6] truncate">
                      <Globe className="w-4 h-4 text-[#F0B90B] shrink-0" />
                      {formatPortfolioHost(normalizedPortfolio)}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#5E6673] group-hover:text-[#F0B90B] shrink-0" />
                  </a>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#5E6673] leading-relaxed">
                Agrega tu usuario de GitHub o enlace a tu portafolio para que los organizadores
                vean tu perfil profesional junto a cada tarea enviada.
              </p>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-[#2B3139] flex items-center gap-2 text-xs text-[#848E9C]">
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              hasLinkedIdentity ? 'text-[#F0B90B]' : 'text-[#474D57]'
            }`}
          />
          <span>
            {hasLinkedIdentity
              ? 'Identidad profesional activa en todas tus entregas'
              : 'Sin enlaces profesionales vinculados todavía'}
          </span>
        </div>
      </div>

      {/* Right Column: Editable Form */}
      <form onSubmit={handleSave} noValidate className="lg:col-span-7 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-github"
              className="flex items-center gap-1.5 text-sm font-medium text-[#EAECEF]"
            >
              <Github className="w-4 h-4 text-[#848E9C]" />
              Usuario de GitHub
            </label>
            <input
              id="profile-github"
              type="text"
              value={githubInput}
              onChange={(e) => setGithubInput(e.target.value)}
              placeholder="ej. octocat o github.com/octocat"
              maxLength={120}
              className="w-full px-3.5 py-2.5 min-h-[46px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-portfolio"
              className="flex items-center gap-1.5 text-sm font-medium text-[#EAECEF]"
            >
              <Globe className="w-4 h-4 text-[#848E9C]" />
              Portafolio personal
            </label>
            <input
              id="profile-portfolio"
              type="url"
              value={portfolioInput}
              onChange={(e) => setPortfolioInput(e.target.value)}
              placeholder="https://tu-portafolio.dev"
              maxLength={VALIDATION.PORTFOLIO_URL_MAX}
              className="w-full px-3.5 py-2.5 min-h-[46px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-headline"
            className="flex items-center gap-1.5 text-sm font-medium text-[#EAECEF]"
          >
            <Briefcase className="w-4 h-4 text-[#848E9C]" />
            Rol o especialidad{' '}
            <span className="text-xs font-normal text-[#848E9C]">(opcional)</span>
          </label>
          <input
            id="profile-headline"
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Ej. Full-Stack Developer · AI Engineer · Product Designer"
            maxLength={VALIDATION.PROFILE_HEADLINE_MAX}
            className="w-full px-3.5 py-2.5 min-h-[46px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors"
          />
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#848E9C]">
            Se sincroniza al instante con tus envíos actuales y futuros.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Guardar perfil profesional
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
