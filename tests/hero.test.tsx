import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hero } from '../src/components/Hero';
import type { EventItem } from '../src/types';

const event: EventItem = {
  id: 'ensayo', slug: 'ensayo', title: 'Ensayo de taller', description: 'Demuestra que funciona.',
  status: 'active', merchName: '', merchStock: 0, shirtStock: 0, bagStock: 0,
  speedWinnersCount: 0, raffleEnabled: false, requireScreenshot: false, requireGithub: true,
  requireDeploy: false, eventDate: '', location: '', feedbackPrompt: '', createdBy: '',
  createdAt: null, updatedAt: null,
};

test('the event header shows only required evidence and does not promise a prize', () => {
  const html = renderToStaticMarkup(<Hero variant="event" event={event} hasSubmission={false} onStartSubmission={() => {}} />);
  assert.match(html, /Ensayo de taller/);
  assert.match(html, /Demuestra que funciona/);
  assert.match(html, /Repositorio de GitHub/);
  assert.match(html, /Entregar mi trabajo/);
  assert.doesNotMatch(html, /Captura de pantalla|Enlace de la demo|garantizada/);
});

test('closed events do not invite a new submission but let existing participants check their pass', () => {
  const closed = { ...event, status: 'closed' as const };
  const firstVisit = renderToStaticMarkup(<Hero variant="event" event={closed} hasSubmission={false} onStartSubmission={() => {}} />);
  const returningVisit = renderToStaticMarkup(<Hero variant="event" event={closed} hasSubmission onStartSubmission={() => {}} />);
  assert.match(firstVisit, /Envíos cerrados/);
  assert.doesNotMatch(firstVisit, /Entregar mi trabajo/);
  assert.match(returningVisit, /Ver mi entrega y pase/);
});


test('the event header puts instructions before the primary action', () => {
  const html = renderToStaticMarkup(<Hero variant="event" event={event} hasSubmission={false} onStartSubmission={() => {}} />);
  assert.match(html, /<ul[^>]*>.*<li[^>]*>Repositorio de GitHub<\/li>.*<\/ul>/);
  assert.match(html, /Qué tienes que hacer.*Entregar mi trabajo/);
});
