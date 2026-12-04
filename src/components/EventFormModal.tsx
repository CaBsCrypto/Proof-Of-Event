import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Camera, Check, ClipboardList, Dices, Gift, Github, Globe, Loader2, MapPin, Shirt, ShoppingBag, X, Zap } from 'lucide-react';
import {
  createEvent,
  updateEvent,
  validateEventInput,
} from '@/src/lib/firestoreService';
import { formatQuotaOrPermissionError, slugifyEventTitle } from '@/src/lib/utils';
import type { EventItem, EventStatus } from '@/src/types';
import { VALIDATION } from '@/src/types';
import './event-editor.css';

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
  const [step, setStep] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const currentError = useRef<HTMLDivElement>(null);
  const steps = ['Evento', 'Entregable', 'Premios'];
  const evidence = [
    { label: 'Pantallazo', hint: 'Una captura del trabajo terminado', enabled: requireScreenshot, change: setRequireScreenshot, Icon: Camera },
    { label: 'GitHub', hint: 'Un perfil o repositorio', enabled: requireGithub, change: setRequireGithub, Icon: Github },
    { label: 'Demo en línea', hint: 'Un enlace al proyecto funcionando', enabled: requireDeploy, change: setRequireDeploy, Icon: Globe },
  ];
  const activeEvidence = evidence.filter((item) => item.enabled).map((item) => item.label);

  const parsedShirts = Math.max(0, Number.parseInt(shirtStock || '0', 10) || 0);
  const parsedBags = Math.max(0, Number.parseInt(bagStock || '0', 10) || 0);
  const computedTotalStock = parsedShirts + parsedBags;

  useEffect(() => {
    const previous = document.activeElement;
    const frame = requestAnimationFrame(() => stepTitle.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  const goTo = (next: number, message: string | null = null) => {
    setStep(next);
    setError(message);
    requestAnimationFrame(() => (message ? currentError.current : stepTitle.current)?.focus());
  };

  const problemAt = (index: number) => {
    if (index === 0) {
      if (title.trim().length < VALIDATION.EVENT_TITLE_MIN) return 'Escribe un nombre de al menos 3 caracteres.';
      if (slug.length < VALIDATION.SLUG_MIN || !VALIDATION.SLUG_PATTERN.test(slug)) return 'Revisa el enlace del evento: usa minúsculas, números y guiones.';
    }
    if (index === 1) {
      if (description.trim().length < VALIDATION.EVENT_DESC_MIN) return 'Escribe una consigna de al menos 10 caracteres.';
      if (!activeEvidence.length) return 'Marca al menos una evidencia que deban subir.';
    }
    if (index === 2) {
      if (merchName.trim().length < VALIDATION.MERCH_NAME_MIN) return 'Escribe un nombre para los premios.';
      const validCount = (value: string, max: number) => !value.trim() || (/^\d+$/.test(value.trim()) && Number(value) <= max);
      if (!validCount(shirtStock, VALIDATION.ITEM_STOCK_MAX) || !validCount(bagStock, VALIDATION.ITEM_STOCK_MAX)) return 'Revisa que las cantidades de poleras y bolsas sean números enteros dentro del límite.';
      if (!validCount(speedWinnersCount, VALIDATION.SPEED_WINNERS_MAX)) return 'Revisa la cantidad de premios por rapidez.';
    }
    return null;
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!isEditing && !slugTouched) {
      setSlug(val.trim().length >= 3 ? slugifyEventTitle(val) : '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (step < 2) {
      const issue = problemAt(step);
      goTo(issue ? step : step + 1, issue);
      return;
    }
    for (let index = 0; index <= 2; index += 1) {
      const issue = problemAt(index);
      if (issue) { goTo(index, issue); return; }
    }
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
    <div className="evt-scrim">
      <div role="dialog" aria-modal="true" aria-labelledby="evt-editor-title" ref={panel} className="evt-editor"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !saving) { event.stopPropagation(); onClose(); }
          if (event.key !== 'Tab') return;
          const controls = Array.from(panel.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),summary,a[href]'
          ) ?? []).filter((control) => control.getClientRects().length > 0);
          if (!controls.length) return;
          const first = controls[0], last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}>
        <header className="evt-header">
          <div><p>PROOF OF EVENT / ORGANIZACIÓN</p><h2 id="evt-editor-title">{isEditing ? 'Editar evento' : 'Nuevo evento'}</h2></div>
          <button className="evt-quiet" type="button" disabled={saving} onClick={onClose} aria-label="Cerrar"><X size={20} aria-hidden="true" /></button>
        </header>
        <nav className="evt-steps" aria-label="Secciones de configuración">
          {steps.map((label, index) => <button key={label} type="button" aria-current={step === index ? 'step' : undefined}
            disabled={saving} onClick={() => goTo(index)}><span>{index + 1}</span><b>{label}</b></button>)}
        </nav>
        <form noValidate onSubmit={handleSubmit} className="evt-form">
          <div className="evt-body">
            <div className="evt-content">
              <section hidden={step !== 0} aria-label="Datos del evento">
                <h3 ref={step === 0 ? stepTitle : undefined} tabIndex={-1}>Datos del evento</h3>
                <p className="evt-help">Así lo encontrarán las personas que abran su QR.</p>
                <label htmlFor="evt-title">Nombre del evento <span aria-hidden="true">*</span></label>
                <input id="evt-title" required value={title} onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Ej. Taller BNB · Crea tu agente" maxLength={VALIDATION.EVENT_TITLE_MAX} />
                <div className="evt-two">
                  <div><label htmlFor="evt-date">Fecha y horario</label><input id="evt-date" value={eventDate} onChange={(e) => setEventDate(e.target.value)}
                    placeholder="Ej. 4 dic · 14:30" maxLength={VALIDATION.EVENT_DATE_MAX} /></div>
                  <div><label htmlFor="evt-loc">Lugar o sala</label><input id="evt-loc" value={location} onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ej. OpenBeauchef · B112" maxLength={VALIDATION.LOCATION_MAX} /></div>
                </div>
                <details className="evt-advanced" open={Boolean(error && error.includes('enlace')) || undefined}>
                  <summary>Enlace del evento</summary>
                  <label htmlFor="evt-slug">Identificador del enlace</label>
                  <input id="evt-slug" required disabled={isEditing} value={slug} onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                  }} placeholder="taller-bnb" maxLength={VALIDATION.SLUG_MAX} />
                  <p className="evt-help">{isEditing ? 'Se mantiene para no romper los QR existentes.' : 'Se genera con el nombre. Puedes cambiarlo antes de crear el evento.'}</p>
                </details>
              </section>

              <section hidden={step !== 1} aria-label="Entregable">
                <h3 ref={step === 1 ? stepTitle : undefined} tabIndex={-1}>¿Qué tienen que entregar?</h3>
                <p className="evt-help">Escribe la consigna tal como debe aparecer en el celular.</p>
                <label htmlFor="evt-desc">Instrucciones del reto <span aria-hidden="true">*</span></label>
                <textarea id="evt-desc" rows={4} required value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ej. Abre la tarjeta A2A de tu agente y sube una captura donde se vea su nombre."
                  maxLength={VALIDATION.EVENT_DESC_MAX} />
                <fieldset className="evt-evidence">
                  <legend>Evidencia requerida</legend>
                  <p className="evt-help">Activa solo lo que revisará el staff.</p>
                  {evidence.map(({ label, hint, enabled, change, Icon }) =>
                    <label className="evt-evidence-option" key={label}>
                      <input type="checkbox" checked={enabled} onChange={(e) => change(e.target.checked)} />
                      <Icon size={18} aria-hidden="true" /><span><b>{label}</b><small>{hint}</small></span>
                    </label>)}
                </fieldset>
                <details className="evt-advanced">
                  <summary>Pregunta de feedback</summary>
                  <label htmlFor="evt-feedback">¿Qué quieres preguntar al cierre?</label>
                  <input id="evt-feedback" value={feedbackPrompt} onChange={(e) => setFeedbackPrompt(e.target.value)} maxLength={VALIDATION.FEEDBACK_PROMPT_MAX} />
                </details>
              </section>

              <section hidden={step !== 2} aria-label="Premios y publicación">
                <h3 ref={step === 2 ? stepTitle : undefined} tabIndex={-1}>Premios y publicación</h3>
                <p className="evt-help">Revisa el stock real antes de compartir el QR.</p>
                <label htmlFor="evt-merch">Nombre visible de los premios <span aria-hidden="true">*</span></label>
                <input id="evt-merch" required value={merchName} onChange={(e) => setMerchName(e.target.value)} maxLength={VALIDATION.MERCH_NAME_MAX} />
                <div className="evt-two">
                  <div><label htmlFor="evt-shirts"><Shirt size={16} aria-hidden="true" /> Poleras</label>
                    <input id="evt-shirts" type="number" inputMode="numeric" min={0} max={VALIDATION.ITEM_STOCK_MAX} value={shirtStock} onChange={(e) => setShirtStock(e.target.value)} /></div>
                  <div><label htmlFor="evt-bags"><ShoppingBag size={16} aria-hidden="true" /> Bolsas</label>
                    <input id="evt-bags" type="number" inputMode="numeric" min={0} max={VALIDATION.ITEM_STOCK_MAX} value={bagStock} onChange={(e) => setBagStock(e.target.value)} /></div>
                </div>
                <p className="evt-stock"><Gift size={17} aria-hidden="true" /> Inventario total: <strong>{computedTotalStock} unidades</strong></p>
                <label className="evt-evidence-option">
                  <input type="checkbox" checked={raffleEnabled} onChange={(e) => setRaffleEnabled(e.target.checked)} />
                  <Dices size={18} aria-hidden="true" /><span><b>Activar sorteo</b><small>Entre entregas aprobadas, con el stock restante.</small></span>
                </label>
                <details className="evt-advanced" open={Boolean(error && error.includes('rapidez')) || undefined}>
                  <summary><Zap size={16} aria-hidden="true" /> Premios por rapidez</summary>
                  <label htmlFor="evt-speed">Cantidad de premios directos</label>
                  <input id="evt-speed" type="number" min={0} max={VALIDATION.SPEED_WINNERS_MAX} value={speedWinnersCount} onChange={(e) => setSpeedWinnersCount(e.target.value)} />
                </details>
                <label htmlFor="evt-status">Recepción de entregas</label>
                <select id="evt-status" value={status} onChange={(e) => setStatus(e.target.value as EventStatus)}>
                  <option value="active">Activo · acepta entregas</option>
                  <option value="closed">Cerrado · no acepta entregas</option>
                </select>
              </section>
              {error && <div className="evt-error" role="alert" tabIndex={-1} ref={currentError}><AlertCircle size={18} aria-hidden="true" /> {error}</div>}
            </div>
            <aside className="evt-preview" aria-label="Vista previa de la información">
              <p>VISTA PREVIA</p>
              <h4>{title.trim() || 'Tu evento'}</h4>
              {(eventDate || location) && <div className="evt-meta"><MapPin size={16} aria-hidden="true" /><span>{[eventDate, location].filter(Boolean).join(' · ')}</span></div>}
              <p className="evt-preview-description">{description.trim() || 'La consigna aparecerá aquí.'}</p>
              <div className="evt-preview-evidence"><ClipboardList size={16} aria-hidden="true" /> <span>{activeEvidence.join(' · ') || 'Sin evidencia seleccionada'}</span></div>
              <div className="evt-preview-link">{slug ? `/?event=${slug}` : 'El enlace se genera con el nombre.'}</div>
            </aside>
          </div>
          <footer className="evt-actions">
            <button className="evt-quiet" type="button" disabled={saving} onClick={() => step > 0 ? goTo(step - 1) : onClose()}>
              {step > 0 && <ArrowLeft size={17} aria-hidden="true" />}{step > 0 ? 'Atrás' : 'Cancelar'}
            </button>
            <button className="evt-primary" type="submit" disabled={saving}>
              {saving ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : step === 2 ? <Check size={18} aria-hidden="true" /> : null}
              {step < 2 ? 'Continuar' : isEditing ? 'Guardar cambios' : 'Crear evento y generar QR'}
              {step < 2 && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
