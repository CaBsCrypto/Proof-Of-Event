import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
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
  const [merchName, setMerchName] = useState(existingEvent?.merchName ?? '');
  const [merchStock, setMerchStock] = useState<string>(
    existingEvent ? String(existingEvent.merchStock) : '50'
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
    const parsedStock = Math.max(0, Number.parseInt(merchStock || '0', 10) || 0);

    const payload = {
      slug: cleanSlug,
      title,
      description,
      merchName,
      merchStock: parsedStock,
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
          merchStock: parsedStock,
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
      <div className="w-full max-w-2xl bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#242B35] flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-[#F3F5F7]">
            {isEditing ? 'Editar configuración del evento' : 'Crear nuevo evento y enlace QR'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F3F5F7] hover:bg-[#161B22] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-title" className="block text-sm font-medium text-[#F3F5F7]">
                Nombre del evento <span className="text-[#A3E635]">*</span>
              </label>
              <input
                id="evt-title"
                type="text"
                required
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Ej. Build Day Buenos Aires · Workshop Web3 & AI"
                maxLength={VALIDATION.EVENT_TITLE_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-slug" className="block text-sm font-medium text-[#F3F5F7]">
                Identificador del enlace (slug) <span className="text-[#A3E635]">*</span>
              </label>
              <div className="flex items-center rounded-xl bg-[#090B0E] border border-[#242B35] focus-within:border-[#A3E635] overflow-hidden">
                <span className="px-3 text-xs font-mono text-[#64748B] border-r border-[#242B35] py-3 shrink-0">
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
                  className="w-full px-3 py-2.5 min-h-[44px] bg-transparent text-sm font-mono text-[#F3F5F7] placeholder:text-[#64748B] focus:outline-none disabled:opacity-60"
                />
              </div>
              {isEditing && (
                <p className="text-xs text-[#64748B]">
                  El slug no cambia después de crear el evento para no romper códigos QR ya compartidos.
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-desc" className="block text-sm font-medium text-[#F3F5F7]">
                Consigna de la tarea (Proof of Work) <span className="text-[#A3E635]">*</span>
              </label>
              <textarea
                id="evt-desc"
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explica qué deben construir, subir a GitHub y desplegar en Vercel/Netlify para desbloquear la merch."
                maxLength={VALIDATION.EVENT_DESC_MAX}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evt-merch" className="block text-sm font-medium text-[#F3F5F7]">
                Merch a entregar <span className="text-[#A3E635]">*</span>
              </label>
              <input
                id="evt-merch"
                type="text"
                required
                value={merchName}
                onChange={(e) => setMerchName(e.target.value)}
                placeholder="Ej. Remera Builder + Pack de Stickers"
                maxLength={VALIDATION.MERCH_NAME_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evt-stock" className="block text-sm font-medium text-[#F3F5F7]">
                Cupo de merch <span className="text-xs text-[#94A3B8]">(0 = sin límite)</span>
              </label>
              <input
                id="evt-stock"
                type="number"
                min={0}
                max={VALIDATION.MERCH_STOCK_MAX}
                value={merchStock}
                onChange={(e) => setMerchStock(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm font-mono tabular-nums text-[#F3F5F7] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evt-date" className="block text-sm font-medium text-[#F3F5F7]">
                Fecha y horario
              </label>
              <input
                id="evt-date"
                type="text"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                placeholder="Ej. 29 Nov 2026 · 18:00"
                maxLength={VALIDATION.EVENT_DATE_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evt-loc" className="block text-sm font-medium text-[#F3F5F7]">
                Sede o ubicación
              </label>
              <input
                id="evt-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Auditorio Principal · Presencial"
                maxLength={VALIDATION.LOCATION_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="evt-feedback" className="block text-sm font-medium text-[#F3F5F7]">
                Pregunta de feedback de la jornada
              </label>
              <input
                id="evt-feedback"
                type="text"
                value={feedbackPrompt}
                onChange={(e) => setFeedbackPrompt(e.target.value)}
                maxLength={VALIDATION.FEEDBACK_PROMPT_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <span className="block text-sm font-medium text-[#F3F5F7]">
                Estado de recepción
              </span>
              <div className="inline-flex p-1 rounded-xl bg-[#090B0E] border border-[#242B35]">
                <button
                  type="button"
                  onClick={() => setStatus('active')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    status === 'active'
                      ? 'bg-[#161B22] text-[#A3E635]'
                      : 'text-[#94A3B8] hover:text-[#F3F5F7]'
                  }`}
                >
                  Activo (acepta envíos)
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('closed')}
                  className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    status === 'closed'
                      ? 'bg-[#161B22] text-[#EF4444]'
                      : 'text-[#94A3B8] hover:text-[#F3F5F7]'
                  }`}
                >
                  Cerrado
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-3 border-t border-[#242B35] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#242B35] text-sm font-medium text-[#9CA3AF] hover:text-[#F3F5F7] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors disabled:opacity-60"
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
