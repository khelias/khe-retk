import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { otherTripProse, photoPicksIn } from '../scripts/site-check';
import { paperWords } from '../src/data/papers';
import tripsDocument from './fixtures/atlas';
import type { StoredTrip, StoredTripsDocument } from '../src/data/types';

const dirs: string[] = [];
const PICKS = pathToFileURL(`${resolve('tests/fixtures/photo-picks')}/`);

async function site(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'site-check-'));
  dirs.push(dir);
  for (const [path, body] of Object.entries(files)) {
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), body);
  }
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('photoPicksIn', () => {
  it('passes a site with no pick in it', async () => {
    const dir = await site({ 'index.html': '<p>retk</p>', 'assets/app.js': 'console.log(1)' });
    expect(await photoPicksIn(dir, PICKS)).toEqual([]);
  });

  it('refuses a pick id in the bundle and a file under photos/', async () => {
    const id = '0a1b2c3d-0001-4000-8000-000000000001';
    const dir = await site({
      'index.html': '<p>retk</p>',
      'assets/app.js': `const hero = "${id}";`,
      'photos/x.jpg': 'jpeg',
    });
    expect(await photoPicksIn(dir, PICKS)).toEqual([`photo pick: ${id}`, 'photo file: photos/x.jpg']);
  });

  it('refuses the second photo of a day too', async () => {
    const picks = await site({
      'trip.json': JSON.stringify({ days: { '2026-05-15': ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'] } }),
    });
    const dir = await site({ 'index.html': '<p>retk</p>', 'assets/app.js': 'const b = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";' });
    expect(await photoPicksIn(dir, pathToFileURL(`${picks}/`))).toEqual(['photo pick: bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']);
  });
});

describe('otherTripProse, a share build\'s check', () => {
  const trip = (id: string, title: string, summary: string) => ({ id, title, summary }) as unknown as StoredTrip;
  const city = trip('city', 'Turku', 'A weekend by the sea.');
  const south = trip('south', 'South', 'We fly from Turku Airport.');
  const source = { schemaVersion: 1, trips: [city, south] } as StoredTripsDocument;

  it('looks for the other trips, not for a title the shared trip says itself', () => {
    expect(otherTripProse(source, south)).toEqual(['A weekend by the sea.']);
    expect(otherTripProse(source, city)).toEqual(['We fly from Turku Airport.']);
  });

  it('looks for another trip\u2019s summary even where the shared trip says it', () => {
    const copied = { ...south, summary: city.summary };
    expect(otherTripProse(source, copied)).toContain('A weekend by the sea.');
  });
});

describe('paperWords', () => {
  const trip = (note: string, url?: string): StoredTrip => ({
    ...(tripsDocument.trips[0] as unknown as StoredTrip),
    notes: [{ id: 'n', title: { et: 'Kaart', en: 'Card' }, body: { et: note, en: note } }],
    resources: url ? [{ id: 'r', kind: 'official', label: { et: 'Leht', en: 'Page' }, url }] : [],
  });

  it('finds the papers a shared trip must not name, in either language', () => {
    expect(paperWords(trip('ESTA ja passi number, viisa ja Poliis'))).toEqual(['esta', 'passi', 'viisa', 'poliis']);
    expect(paperWords(trip('Visa, passport and the policy'))).toEqual(['visa', 'passport', 'policy']);
    expect(paperWords(trip('Passinumber, kindlustuspoliis, poliisi, viisat; passports, visas, policies'))).toEqual([
      'passinumber', 'poliis', 'poliisi', 'viisat', 'passports', 'visas', 'policies',
    ]);
  });

  it('finds the Estonian compounds that hold what is written in the papers', () => {
    expect(paperWords(trip('Passiandmed, passikoopia, passinumbrid, passis, viisanumber, viisataotlus, poliisinumber'))).toEqual([
      'passiandmed', 'passikoopia', 'passinumbrid', 'passis', 'viisanumber', 'viisataotlus', 'poliisinumber',
    ]);
    expect(paperWords(trip('Kindlustuspoliisinumber, reisipass, reisipassi'))).toEqual(['kindlustuspoliisinumber', 'reisipass', 'reisipassi']);
    expect(paperWords(trip('Passinr, passipilt, viisanr, poliisinr'))).toEqual(['passinr', 'passipilt', 'viisanr', 'poliisinr']);
    expect(paperWords(trip('Pass: K0000000 ja Pass nr KA000000 ja pass nr 123456789'))).toEqual(['pass: k0000000', 'pass nr ka000000', 'pass nr 123456789']);
    expect(paperWords(trip('Annual pass: 50 €, day pass 2031, Ski pass: A1234567, Day pass AB123456, Le Passe-Muraille'))).toEqual([]);
    expect(paperWords(trip('Passikontroll lennujaamas'))).toEqual([]);
  });

  it('finds one at the start of a line', () => {
    expect(paperWords(trip('Kaart\nPassi number\nESTA ok'))).toEqual(['passi', 'esta']);
  });

  it('leaves ordinary words, a park pass, a link and the checklist alone', () => {
    expect(paperWords(trip('Pargi pargid ja visaalne vaade, viisakas teenindus, esta ilm, passiivne, annual pass'))).toEqual([]);
    expect(paperWords(trip('ok', 'https://hotel.example/policies/cancel'))).toEqual([]);
  });

  it('reads the words around an address written in a note, and not the address', () => {
    expect(paperWords(trip('https://hotel.example/book Passi number X0000000'))).toEqual(['passi']);
    expect(paperWords(trip('Broneering: https://hotel.example/policies/cancel'))).toEqual([]);
  });

  it('names an address of the papers or of the reader in the trip’s data', () => {
    expect(paperWords(trip('ok', 'https://esta.cbp.dhs.gov/'))).toEqual(['address']);
    expect(paperWords({ ...trip('ok'), heroImageKey: '/api/trek/uploads/x.jpg' })).toEqual(['address']);
    expect(paperWords({ ...trip('ok'), heroImageKey: '/api/trek?file=x.jpg' })).toEqual(['address']);
  });
});
