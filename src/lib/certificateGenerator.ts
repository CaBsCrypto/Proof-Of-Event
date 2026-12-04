import QRCode from 'qrcode';
import type { Timestamp } from 'firebase/firestore';
import type { AttendeeProfile, AwardTier, EventItem, Submission } from '@/src/types';
import { buildCertificateVerifyUrl } from '@/src/lib/utils';

export interface CertificateData {
  participantName: string;
  eventTitle: string;
  eventSlug: string;
  passCode: string;
  eventDate?: string;
  location?: string;
  issuedAt?: Date | null;
  githubUsername?: string;
  githubRepoUrl?: string;
  merchName?: string;
  awardTier?: AwardTier;
  awardRank?: number;
}

const CANVAS_WIDTH = 1754; // A4 landscape @ 150 DPI
const CANVAS_HEIGHT = 1240;

export function isSubmissionCertificateEligible(submission: Submission | null | undefined): boolean {
  if (!submission) return false;
  return submission.status === 'approved' || submission.status === 'merch_claimed';
}

function toSafeDate(ts: Timestamp | null | undefined): Date | null {
  if (!ts || typeof ts.toDate !== 'function') return null;
  const d = ts.toDate();
  return Number.isNaN(d.getTime()) ? null : d;
}

export function buildCertificateData(
  submission: Submission,
  event?: EventItem | null,
  profile?: AttendeeProfile | null
): CertificateData {
  const issuedAt =
    toSafeDate(submission.reviewedAt) ??
    toSafeDate(submission.updatedAt) ??
    toSafeDate(submission.createdAt) ??
    new Date();

  return {
    participantName: submission.userName.trim() || 'Participante',
    eventTitle: event?.title || submission.eventTitle,
    eventSlug: submission.eventId,
    passCode: submission.passCode,
    eventDate: event?.eventDate || undefined,
    location: event?.location || undefined,
    issuedAt,
    githubUsername: profile?.githubUsername || undefined,
    githubRepoUrl: submission.githubUrl || undefined,
    merchName: submission.merchName || event?.merchName || undefined,
    awardTier: submission.awardTier,
    awardRank: submission.awardRank,
  };
}

function formatLongSpanishDate(date: Date): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatRepoShortPath(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const cleaned = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!cleaned) return null;
    return `github.com/${cleaned}`;
  } catch {
    return null;
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Pack remaining words into last line and ellipsize if needed
        const rest = [current, ...words.slice(i + 1)].join(' ');
        current = rest;
        break;
      }
    }
  }
  lines.push(current);

  const trimmed = lines.slice(0, maxLines);
  const lastIdx = trimmed.length - 1;
  if (lastIdx >= 0 && ctx.measureText(trimmed[lastIdx]).width > maxWidth) {
    let textLine = trimmed[lastIdx];
    while (textLine.length > 3 && ctx.measureText(`${textLine}…`).width > maxWidth) {
      textLine = textLine.slice(0, -1).trimEnd();
    }
    trimmed[lastIdx] = `${textLine}…`;
  }

  return trimmed;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function renderCertificateCanvas(data: CertificateData): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback to system sans/mono gracefully if webfont loading fails
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo del certificado.');
  }

  const displayFont = '"Bricolage Grotesque", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
  const bodyFont = '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

  // 1. Deep obsidian backdrop
  ctx.fillStyle = '#0B0E11';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle top-right ambient radial light (restrained, editorial dark surface)
  const ambient = ctx.createRadialGradient(
    CANVAS_WIDTH - 240,
    180,
    40,
    CANVAS_WIDTH - 240,
    180,
    780
  );
  ambient.addColorStop(0, 'rgba(240, 185, 11, 0.09)');
  ambient.addColorStop(0.5, 'rgba(240, 185, 11, 0.025)');
  ambient.addColorStop(1, 'rgba(9, 11, 14, 0)');
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // 2. Main architectural inner frame
  const pad = 64;
  const cardX = pad;
  const cardY = pad;
  const cardW = CANVAS_WIDTH - pad * 2;
  const cardH = CANVAS_HEIGHT - pad * 2;

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#181A20';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2B3139';
  ctx.stroke();

  // Subtle dot-matrix grid inside card
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.065)';
  for (let gx = cardX + 44; gx < cardX + cardW - 30; gx += 36) {
    for (let gy = cardY + 44; gy < cardY + cardH - 30; gy += 36) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp top lime edge bar (subtle 4px precision strip)
  ctx.fillStyle = '#F0B90B';
  ctx.fillRect(cardX, cardY, cardW, 5);
  ctx.restore();

  // Corner registration brackets inside frame
  const bracketInset = 32;
  const bracketLen = 28;
  ctx.strokeStyle = 'rgba(240, 185, 11, 0.55)';
  ctx.lineWidth = 2.5;
  const bx1 = cardX + bracketInset;
  const by1 = cardY + bracketInset;
  const bx2 = cardX + cardW - bracketInset;
  const by2 = cardY + cardH - bracketInset;

  // Top-left
  ctx.beginPath();
  ctx.moveTo(bx1, by1 + bracketLen);
  ctx.lineTo(bx1, by1);
  ctx.lineTo(bx1 + bracketLen, by1);
  ctx.stroke();
  // Top-right
  ctx.beginPath();
  ctx.moveTo(bx2 - bracketLen, by1);
  ctx.lineTo(bx2, by1);
  ctx.lineTo(bx2, by1 + bracketLen);
  ctx.stroke();
  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(bx1, by2 - bracketLen);
  ctx.lineTo(bx1, by2);
  ctx.lineTo(bx1 + bracketLen, by2);
  ctx.stroke();
  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(bx2 - bracketLen, by2);
  ctx.lineTo(bx2, by2);
  ctx.lineTo(bx2, by2 - bracketLen);
  ctx.stroke();

  const innerX = cardX + 96;
  const innerRight = cardX + cardW - 96;
  const contentWidth = innerRight - innerX;

  // 3. Header Band with BNB-style geometric diamond emblem
  const headerY = cardY + 116;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Geometric diamond emblem
  const emblemCx = innerX + 20;
  const emblemCy = headerY - 12;
  ctx.save();
  ctx.fillStyle = '#F0B90B';
  // Outer rotated diamond ring
  ctx.translate(emblemCx, emblemCy);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#F0B90B';
  ctx.lineWidth = 4;
  ctx.strokeRect(-12, -12, 24, 24);
  // Inner solid diamond core
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();

  const brandX = innerX + 52;
  ctx.font = `700 34px ${displayFont}`;
  ctx.fillStyle = '#EAECEF';
  const brandText = 'PoW Pass';
  ctx.fillText(brandText, brandX, headerY);

  const brandW = ctx.measureText(brandText).width;
  ctx.font = `500 22px ${bodyFont}`;
  ctx.fillStyle = '#5E6673';
  ctx.fillText('·', brandX + brandW + 18, headerY - 2);
  ctx.fillStyle = '#848E9C';
  ctx.fillText('Certificado oficial de participación', brandX + brandW + 42, headerY - 2);

  // Right side: Verification pass code & optional Speed Champion / Raffle badge
  ctx.textAlign = 'right';
  ctx.font = `600 22px ${monoFont}`;
  ctx.fillStyle = '#F0B90B';
  const tierSuffix =
    data.awardTier === 'speed_champion'
      ? ` · VELOCIDAD #${data.awardRank || 1}`
      : data.awardTier === 'raffle_winner'
        ? ' · GANADOR LOTERÍA'
        : '';
  ctx.fillText(`CÓDIGO · ${data.passCode}${tierSuffix}`, innerRight, headerY - 2);

  // Header divider
  ctx.strokeStyle = '#2B3139';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, headerY + 34);
  ctx.lineTo(innerRight, headerY + 34);
  ctx.stroke();

  // 4. Main Editorial Recognition Body
  ctx.textAlign = 'left';
  const bodyStartY = headerY + 128;

  ctx.font = `500 24px ${bodyFont}`;
  ctx.fillStyle = '#848E9C';
  ctx.fillText('Se certifica con mérito Proof of Work que', innerX, bodyStartY);

  // Participant Name (auto-fit between 52px and 78px)
  let nameFontSize = 76;
  ctx.font = `700 ${nameFontSize}px ${displayFont}`;
  while (nameFontSize > 48 && ctx.measureText(data.participantName).width > contentWidth) {
    nameFontSize -= 4;
    ctx.font = `700 ${nameFontSize}px ${displayFont}`;
  }
  const nameLines = wrapTextLines(ctx, data.participantName, contentWidth, 2);
  let cursorY = bodyStartY + 86;
  ctx.fillStyle = '#EAECEF';
  for (const line of nameLines) {
    ctx.fillText(line, innerX, cursorY);
    cursorY += nameFontSize + 10;
  }

  // Crisp lime accent rule under name
  const ruleY = cursorY - nameFontSize + 16;
  ctx.fillStyle = '#F0B90B';
  ctx.fillRect(innerX, ruleY, 132, 4);

  // Optional GitHub / repo identity line
  const repoShort = formatRepoShortPath(data.githubRepoUrl);
  const identityParts = [
    data.githubUsername ? `@${data.githubUsername}` : null,
    repoShort,
  ].filter(Boolean);

  let statementY = ruleY + 54;
  if (identityParts.length > 0) {
    ctx.font = `500 20px ${monoFont}`;
    ctx.fillStyle = '#848E9C';
    ctx.fillText(identityParts.join('  ·  '), innerX, ruleY + 38);
    statementY = ruleY + 96;
  }

  // Completion statement
  ctx.font = `400 24px ${bodyFont}`;
  ctx.fillStyle = '#B7BDC6';
  const statementLines = wrapTextLines(
    ctx,
    'completó y obtuvo la aprobación oficial de todas las tareas prácticas y evidencia técnica requeridas en el evento:',
    contentWidth - 60,
    2
  );
  for (const line of statementLines) {
    ctx.fillText(line, innerX, statementY);
    statementY += 36;
  }

  // Event Title (prominent, lime accent)
  let eventFontSize = 48;
  ctx.font = `700 ${eventFontSize}px ${displayFont}`;
  while (eventFontSize > 34 && ctx.measureText(data.eventTitle).width > contentWidth * 1.65) {
    eventFontSize -= 2;
    ctx.font = `700 ${eventFontSize}px ${displayFont}`;
  }
  const eventLines = wrapTextLines(ctx, data.eventTitle, contentWidth, 2);
  let eventY = statementY + 46;
  ctx.fillStyle = '#F0B90B';
  for (const line of eventLines) {
    ctx.fillText(line, innerX, eventY);
    eventY += eventFontSize + 10;
  }

  // 5. Footer Verification Bar
  const footerTopY = cardY + cardH - 252;
  ctx.strokeStyle = '#2B3139';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footerTopY);
  ctx.lineTo(innerRight, footerTopY);
  ctx.stroke();

  // QR Code block on bottom-right
  const qrBoxSize = 166;
  const qrBoxX = innerRight - qrBoxSize;
  const qrBoxY = footerTopY + 32;

  drawRoundedRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrCanvas = document.createElement('canvas');
  const qrPayload = buildCertificateVerifyUrl(data.passCode);
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: 146,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B0E11',
      light: '#FFFFFF',
    },
  });
  ctx.drawImage(qrCanvas, qrBoxX + 10, qrBoxY + 10, 146, 146);

  ctx.textAlign = 'center';
  ctx.font = `600 15px ${monoFont}`;
  ctx.fillStyle = '#848E9C';
  ctx.fillText(`VERIFICAR · ${data.passCode}`, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 24);

  // Left & Middle Footer Metadata Columns
  ctx.textAlign = 'left';
  const issuedDateText = formatLongSpanishDate(data.issuedAt ?? new Date());
  const eventDateDisplay = data.eventDate || issuedDateText;
  const locationDisplay = data.location || 'Edición verificada · PoW Pass';

  const metaCol1X = innerX;
  const metaCol2X = innerX + 420;
  const metaCol3X = innerX + 860;
  const labelY = footerTopY + 62;
  const valueY = footerTopY + 96;

  // Column 1: Fecha
  ctx.font = `500 17px ${bodyFont}`;
  ctx.fillStyle = '#5E6673';
  ctx.fillText('Fecha de emisión', metaCol1X, labelY);
  ctx.font = `600 22px ${bodyFont}`;
  ctx.fillStyle = '#EAECEF';
  ctx.fillText(issuedDateText, metaCol1X, valueY);

  if (data.eventDate && data.eventDate !== issuedDateText) {
    ctx.font = `400 17px ${bodyFont}`;
    ctx.fillStyle = '#848E9C';
    ctx.fillText(`Jornada: ${eventDateDisplay}`, metaCol1X, valueY + 30);
  }

  // Column 2: Sede / Evento
  ctx.font = `500 17px ${bodyFont}`;
  ctx.fillStyle = '#5E6673';
  ctx.fillText('Sede y referencia', metaCol2X, labelY);
  ctx.font = `600 22px ${bodyFont}`;
  ctx.fillStyle = '#EAECEF';
  const locLines = wrapTextLines(ctx, locationDisplay, 390, 1);
  ctx.fillText(locLines[0] || locationDisplay, metaCol2X, valueY);

  ctx.font = `400 17px ${monoFont}`;
  ctx.fillStyle = '#848E9C';
  ctx.fillText(`/${data.eventSlug}`, metaCol2X, valueY + 30);

  // Column 3: Verification Seal (left of QR)
  const sealX = metaCol3X;
  const sealCircleX = sealX + 22;
  const sealCircleY = footerTopY + 86;

  ctx.beginPath();
  ctx.arc(sealCircleX, sealCircleY, 22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(14, 203, 129, 0.14)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0ECB81';
  ctx.stroke();

  // Crisp checkmark inside seal
  ctx.beginPath();
  ctx.moveTo(sealCircleX - 9, sealCircleY + 1);
  ctx.lineTo(sealCircleX - 2, sealCircleY + 8);
  ctx.lineTo(sealCircleX + 10, sealCircleY - 7);
  ctx.strokeStyle = '#0ECB81';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.font = `600 20px ${displayFont}`;
  ctx.fillStyle = '#EAECEF';
  ctx.fillText('Aprobación verificada', sealX + 58, sealCircleY - 2);
  ctx.font = `400 16px ${bodyFont}`;
  ctx.fillStyle = '#848E9C';
  ctx.fillText('Validado por el equipo organizador', sealX + 58, sealCircleY + 22);

  // Subtle signature baseline
  ctx.font = `400 16px ${monoFont}`;
  ctx.fillStyle = '#5E6673';
  ctx.fillText(
    `VERIFICACIÓN DIGITAL POW PASS · ${data.passCode}`,
    innerX,
    cardY + cardH - 46
  );

  return canvas;
}

export async function renderCertificateToDataUrl(data: CertificateData): Promise<string> {
  const canvas = await renderCertificateCanvas(data);
  return canvas.toDataURL('image/png');
}

function buildSafeFilename(data: CertificateData, ext: 'png' | 'pdf'): string {
  const slugPart = data.eventSlug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const namePart = data.participantName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `certificado-${slugPart || 'evento'}-${namePart || data.passCode.toLowerCase()}.${ext}`;
}

export async function downloadCertificatePng(data: CertificateData): Promise<void> {
  const dataUrl = await renderCertificateToDataUrl(data);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = buildSafeFilename(data, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadCertificatePdf(data: CertificateData): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const dataUrl = await renderCertificateToDataUrl(data);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pdf.setProperties({
    title: `Certificado de participación — ${data.participantName}`,
    subject: `Participación verificada en ${data.eventTitle}`,
    author: 'PoW Pass',
    creator: 'PoW Pass',
  });

  // Edge-to-edge A4 landscape (297 × 210 mm)
  pdf.addImage(dataUrl, 'PNG', 0, 0, 297, 210, undefined, 'FAST');
  pdf.save(buildSafeFilename(data, 'pdf'));
}
