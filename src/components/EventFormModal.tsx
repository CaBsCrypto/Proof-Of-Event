import React, { useEffect, useState } from 'react';
import { AlertCircle, Camera, Dices, Github, Globe, Loader2, Shirt, ShoppingBag, X, Zap } from 'lucide-react';
import {
  createEvent,
  updateEvent,
  validateEventInput,
} from '@/src/lib/firestoreService';
import { formatQuotaOrPermissionError, slugifyEventTitle } from '@/src/lib/utils';
import type { EventItem, EventStatus } from '@/src/types';
import { VALIDATION } from '@/src/types';

interface EventFormModalProps {
  existingEvent: EventItem | null;
  onClose: () => void;
  onSaved: (slug: string, isNew: boolean) => void;
}

export function EventFormModal({
  existingEvent,
  onClose,
  onSaved,
}: EventFormModalProps) {
  const isEditing = Boolean(existingEvent);

  const [title, setTitle] = useState(existingEvent?.title ?? '');
  const [slug, setSlug] = useState(existingEvent?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [description, setDescription] = useState(existingEvent?.description ?? '');
  const [merchName, setMerchName] = useState(
    existingEvent?.merchName ?? 'Polera o Bolsa edición oficial'
  );
  const [shirtStock, setShirtStock] = useState<string>(
    existingEvent ? String(existingEvent.shirtStock) : '9'
  );
  const [bagStock, setBagStock] = useState<string>(
    existingEvent ? String(existingEvent.bagStock) : '3'
  );
  const [speedWinnersCount, setSpeedWinnersCount] = useState<string>(
    existingEvent ? String(existingEvent.speedWinnersCount) : '1'
  );
  const [raffleEnabled, setRaffleEnabled] = useState<boolean>(
    existingEvent ? existingEvent.raffleEnabled : true
  );
  const [requireScreenshot, setRequireScreenshot] = useState<boolean>(
    existingEvent ? existingEvent.requireScreenshot : true
  );
  const [requireGithub, setRequireGithub] = useState<boolean>(
    existingEvent ? existingEvent.requireGithub : true
  );
  const [requireDeploy, setRequireDeploy] = useState<boolean>(
    existingEvent ? existingEvent.requireDeploy : false
  );
  const [eventDate, setEventDate] = useState(existingEvent?.eventDate ?? '');
  const [location, setLocation] = useState(existingEvent?.location ?? '');
  const [feedbackPrompt, setFeedbackPrompt] = useState(
    existingEvent?.feedbackPrompt ??
      '¿Qué fue lo más valioso de la jornada y qué mejorarías para la próxima?'
  );
  const [status, setStatus] = useState<EventStatus>(existingEvent?.status ?? 'active');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedShirts = Math.max(0, Number.parseInt(shirtStock || '0', 10) || 0);
  const parsedBags = Math.max(0, Number.parseInt(bagStock || '0', 10) || 0);
  const computedTotalStock = parsedShirts + parsedBags;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!isEditing && !slugTouched) {
      setSlug(val.trim().length >= 3 ? slugifyEventTitle(val) : '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = (isEditing ? existingEvent!.slug : slug).trim().toLowerCase();
    const parsedSpeed = Math.max(0, Number.parseInt(speedWinnersCount || '0', 10) || 0);

    const payload = {
      slug: cleanSlug,
      title,
      description,
      merchName,
      merchStock: computedTotalStock,
      shirtStock: parsedShirts,
      bagStock: parsedBags,
      speedWinnersCount: parsedSpeed,
      raffleEnabled,
      requireScreenshot,
      requireGithub,
      requireDeploy,
      eventDate,
      location,
      feedbackPrompt,
      status,
    };

    const validationError = validateEventInput(payload);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      if (isEditing && existingEvent) {
        await updateEvent(existingEvent.slug, {
          title,
          description,
          merchName,
          merchStock: computedTotalStock,
          shirtStock: parsedShirts,
          bagStock: parsedBags,
          speedWinnersCount: parsedSpeed,
          raffleEnabled,
          requireScreenshot,
          requireGithub,
          requireDeploy,
          eventDate,
          location,
          feedbackPrompt,
          status,
        });
        onSaved(existingEvent.slug, false);
      } else {
        const createdSlug = await createEvent(payload);
        onSaved(createdSlug, true);
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('Ya existe un evento')
          ? err.message
          : formatQuotaOrPermissionError(err)
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Editar evento' : 'Crear nuevo evento'}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#2B3139] flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-[#EAECEF]">
            {isEditing ? 'Editar configuración del evento' : 'Crear nuevo evento y enlace QR'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-title" className="block text-sm font-medium text-[#EAECEF]">
                Nombre del evento <span className="text-[#F0B90B]">*</span>
              </label>
              <input
                id="evt-title"
                type="text"
                required
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Ej. Build Day · Desafío GitHub Proof of Work"
                maxLength={VALIDATION.EVENT_TITLE_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-slug" className="block text-sm font-medium text-[#EAECEF]">
                Identificador del enlace (slug) <span className="text-[#F0B90B]">*</span>
              </label>
              <div className="flex items-center rounded-xl bg-[#0B0E11] border border-[#2B3139] focus-within:border-[#F0B90B] overflow-hidden">
                <span className="px-3 text-xs font-mono text-[#5E6673] border-r border-[#2B3139] py-3 shrink-0">
                  /?event=
                </span>
                <input
                  id="evt-slug"
                  type="text"
                  required
                  disabled={isEditing}
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                  }}
                  placeholder="build-day-2026"
                  maxLength={VALIDATION.SLUG_MAX}
                  className="w-full px-3 py-2.5 min-h-[44px] bg-transparent text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:outline-none disabled:opacity-60"
                />
              </div>
              {isEditing && (
                <p className="text-xs text-[#5E6673]">
                  El slug no cambia después de crear el evento para no romper códigos QR ya compartidos.
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-desc" className="block text-sm font-medium text-[#EAECEF]">
                Consigna de la tarea (Proof of Work) <span className="text-[#F0B90B]">*</span>
              </label>
              <textarea
                id="evt-desc"
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Sube un pantallazo de tu perfil o repositorio de GitHub y pega tu enlace para validar tu Proof of Work."
                maxLength={VALIDATION.EVENT_DESC_MAX}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none resize-y"
              />
            </div>

            {/* Required Evidence Configuration */}
            <div className="sm:col-span-2 p-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] space-y-3">
              <div>
                <p className="text-sm font-medium text-[#EAECEF]">
                  Evidencia que debe subir cada asistente
                </p>
                <p className="text-xs text-[#848E9C] mt-0.5">
                  Activa solo los campos necesarios para la tarea de este evento.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRequireScreenshot((v) => !v)}
                  className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                    requireScreenshot
                      ? 'bg-[#F0B90B]/10 border-[#F0B90B] text-[#EAECEF]'
                      : 'bg-[#181A20] border-[#2B3139] text-[#848E9C] hover:border-[#474D57]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Camera className={`w-4 h-4 ${requireScreenshot ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`} />
                    <span className={`font-mono text-[11px] ${requireScreenshot ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`}>
                      {requireScreenshot ? 'Requerido' : 'Opcional'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold">Pantallazo / captura</p>
                </button>

                <button
                  type="button"
                  onClick={() => setRequireGithub((v) => !v)}
                  className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                    requireGithub
                      ? 'bg-[#F0B90B]/10 border-[#F0B90B] text-[#EAECEF]'
                      : 'bg-[#181A20] border-[#2B3139] text-[#848E9C] hover:border-[#474D57]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Github className={`w-4 h-4 ${requireGithub ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`} />
                    <span className={`font-mono text-[11px] ${requireGithub ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`}>
                      {requireGithub ? 'Requerido' : 'Opcional'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold">Enlace de GitHub</p>
                </button>

                <button
                  type="button"
                  onClick={() => setRequireDeploy((v) => !v)}
                  className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                    requireDeploy
                      ? 'bg-[#F0B90B]/10 border-[#F0B90B] text-[#EAECEF]'
                      : 'bg-[#181A20] border-[#2B3139] text-[#848E9C] hover:border-[#474D57]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Globe className={`w-4 h-4 ${requireDeploy ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`} />
                    <span className={`font-mono text-[11px] ${requireDeploy ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`}>
                      {requireDeploy ? 'Requerido' : 'Oculto'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold">Enlace de Deploy</p>
                </button>
              </div>
            </div>

            {/* Merch Inventory + Speed & Raffle Mechanics */}
            <div className="sm:col-span-2 p-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-[#EAECEF]">
                    Inventario de merch y dinámica (Velocidad + Lotería)
                  </p>
                  <p className="text-xs text-[#848E9C] mt-0.5">
                    Define tus poleras y bolsas disponibles para controlar el stock real.
                  </p>
                </div>
                <span className="font-mono text-xs text-[#F0B90B] tabular-nums shrink-0">
                  Total: {computedTotalStock} uds
                </span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="evt-merch" className="block text-xs font-medium text-[#B7BDC6]">
                  Nombre visible de la merch <span className="text-[#F0B90B]">*</span>
                </label>
                <input
                  id="evt-merch"
                  type="text"
                  required
                  value={merchName}
                  onChange={(e) => setMerchName(e.target.value)}
                  placeholder="Ej. Polera o Bolsa edición oficial"
                  maxLength={VALIDATION.MERCH_NAME_MAX}
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#181A20] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="evt-shirts" className="flex items-center gap-1.5 text-xs font-medium text-[#B7BDC6]">
                    <Shirt className="w-3.5 h-3.5 text-[#F0B90B]" />
                    Poleras (stock)
                  </label>
                  <input
                    id="evt-shirts"
                    type="number"
                    min={0}
                    max={VALIDATION.ITEM_STOCK_MAX}
                    value={shirtStock}
                    onChange={(e) => setShirtStock(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#181A20] border border-[#2B3139] text-sm font-mono tabular-nums text-[#EAECEF] focus:border-[#F0B90B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="evt-bags" className="flex items-center gap-1.5 text-xs font-medium text-[#B7BDC6]">
                    <ShoppingBag className="w-3.5 h-3.5 text-[#F0B90B]" />
                    Bolsas (stock)
                  </label>
                  <input
                    id="evt-bags"
                    type="number"
                    min={0}
                    max={VALIDATION.ITEM_STOCK_MAX}
                    value={bagStock}
                    onChange={(e) => setBagStock(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#181A20] border border-[#2B3139] text-sm font-mono tabular-nums text-[#EAECEF] focus:border-[#F0B90B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="evt-speed" className="flex items-center gap-1.5 text-xs font-medium text-[#B7BDC6]">
                    <Zap className="w-3.5 h-3.5 text-[#F0B90B]" />
                    Premio velocidad
                  </label>
                  <input
                    id="evt-speed"
                    type="number"
                    min={0}
                    max={VALIDATION.SPEED_WINNERS_MAX}
                    value={speedWinnersCount}
                    onChange={(e) => setSpeedWinnersCount(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#181A20] border border-[#2B3139] text-sm font-mono tabular-nums text-[#EAECEF] focus:border-[#F0B90B] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRaffleEnabled((v) => !v)}
                className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                  raffleEnabled
                    ? 'bg-[#F0B90B]/10 border-[#F0B90B]/60'
                    : 'bg-[#181A20] border-[#2B3139]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Dices className={`w-4 h-4 shrink-0 mt-0.5 ${raffleEnabled ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#EAECEF]">
                      Lotería Interna para el resto de entregas aprobadas
                    </p>
                    <p className="text-[11px] text-[#848E9C] mt-0.5 leading-relaxed">
                      El más rápido elige premio directo; todos los demás aprobados entran al sorteo
                      interno por el stock restante.
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono text-xs font-semibold shrink-0 ${
                    raffleEnabled ? 'text-[#F0B90B]' : 'text-[#5E6673]'
                  }`}
                >
                  {raffleEnabled ? 'Activa' : 'Off'}
                </span>
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evt-date" className="block text-sm font-medium text-[#EAECEF]">
                Fecha y horario
              </label>
              <input
                id="evt-date"
                type="text"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                placeholder="Ej. 29 Nov 2026 · 18:00"
                maxLength={VALIDATION.EVENT_DATE_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evt-loc" className="block text-sm font-medium text-[#EAECEF]">
                Sede o ubicación
              </label>
              <input
                id="evt-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Auditorio Principal · Presencial"
                maxLength={VALIDATION.LOCATION_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-feedback" className="block text-sm font-medium text-[#EAECEF]">
                Pregunta de feedback de la jornada
              </label>
              <input
                id="evt-feedback"
                type="text"
                value={feedbackPrompt}
                onChange={(e) => setFeedbackPrompt(e.target.value)}
                maxLength={VALIDATION.FEEDBACK_PROMPT_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] focus:border-[#F0B90B] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <span className="block text-sm font-medium text-[#EAECEF]">
                Estado de recepción
              </span>
              <div className="inline-flex p-1 rounded-xl bg-[#0B0E11] border border-[#2B3139]">
                <button
                  type="button"
                  onClick={() => setStatus('active')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    status === 'active'
                      ? 'bg-[#1E2329] text-[#F0B90B]'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  Activo (acepta envíos)
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('closed')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    status === 'closed'
                      ? 'bg-[#1E2329] text-[#F6465D]'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  Cerrado
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-3 border-t border-[#2B3139] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#2B3139] text-sm font-medium text-[#848E9C] hover:text-[#EAECEF] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEditing ? 'Guardar cambios' : 'Crear evento y generar QR'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
