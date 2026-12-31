// Erzeugt aus supabase/functions/_shared/findings.js, nicht von Hand ändern (scripts/web/dashboard-regeln.js).
'use strict';

const Regeln = (() => {
const NAMEN = { ios: 'iPhone', android: 'Android', web: 'Web-App' };
const PLATTFORMEN = ['ios', 'android', 'web'];
const FUNKTIONEN = {
  open: 'App geöffnet', view: 'Eintrag geöffnet', add: 'Eintrag angelegt', share_in: 'Teilen-Menü', search: 'Suche', filter: 'Filter', collection: 'Sammlungen',
  ask: 'Fragen', graph: 'Netz', remind: 'Erinnerungen', cleanup: 'Aufräumen', share_tag: 'Tag teilen', import: 'Import', offline: 'Ohne Internet',
};
const APP_FEHLER = { error_upload: 'Hochladen', error_load: 'Laden' };
const AUFGABEN = { tagging: 'Titel, Text und Tags', ocr: 'Bilder und Dokumente lesen', embedding: 'Suche nach Bedeutung', answer: 'Fragen beantworten', transcription: 'Video-Transkripte' };
const ARTEN = { text: 'Texte', link: 'Links', file: 'Dateien', photo: 'Fotos', voice: 'Sprachnotizen', reel: 'Videos' };
const GRUENDE = {
  AI_FAILED: 'KI hat nicht geantwortet', AI_INVALID: 'KI-Antwort war unbrauchbar', EMBED_FAILED: 'Suche nach Bedeutung fehlt', TIMEOUT: 'Hat zu lange gedauert',
  VIDEO_FAILED: 'Video ließ sich nicht auswerten', VIDEO_CONFIG: 'Videodienst nicht eingerichtet', VIDEO_NOT_CONFIGURED: 'Videodienst nicht eingerichtet',
  VIDEO_QUOTA: 'Video-Kontingent aufgebraucht', VIDEO_TOO_BIG: 'Video zu groß für die KI', AUDIO_LATER: 'Audio wird noch nicht ausgewertet',
  UNREADABLE: 'Datei nicht lesbar', UNREACHABLE: 'Webseite nicht erreichbar', NOTE_ONLY: 'Webseite nicht erreichbar, nur Notiz ausgewertet', NEEDS_BROWSER: 'Webseite verlangt eine Anmeldung',
  LIMIT: 'KI-Monatslimit erreicht',
};
const KEIN_FEHLER = ['TRANSCRIPT_SKIPPED', 'EMPTY', 'DEFERRED'];
const GRENZE_DATEIEN = 1024 ** 3;
const GRENZE_DATENBANK = 500 * 1024 ** 2;

const mehrzahl = (n, eins, viele) => `${zahl(n)} ${n === 1 ? eins : viele}`;
const zahl = (n) => Number(n).toLocaleString('de-DE');
const geld = (n) => `${Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const prozent = (teil, ganz) => (Number(ganz) > 0 ? Math.round((100 * Number(teil)) / Number(ganz)) : 0);
const groesse = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB` : `${zahl(Math.round(b / 1024 ** 2))} MB`);
const kurz = (email) => String(email ?? '').split('@')[0] || 'Ohne Adresse';
/** Wer nicht zugestimmt hat, kommt ohne Adresse vom Server und bekommt nur eine Nummer. */
const mitNamen = (konten) => {
  let n = 0;
  return konten.map((k) => ({ ...k, name: k.consent ? kurz(k.email) : `Anonym ${(n += 1)}` }));
};
const liste = (namen) => (namen.length < 3 ? namen.join(' und ') : `${namen.slice(0, 2).join(', ')} und ${mehrzahl(namen.length - 2, 'weiteres Konto', 'weitere Konten')}`);
const berlin = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
const tagDavor = (tag, n) => new Date(Date.parse(`${tag}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const datum = (tag) => new Date(`${tag}T00:00:00Z`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function vorTagen(iso, jetzt) {
  const n = Math.round((Date.parse(berlin(new Date(jetzt))) - Date.parse(berlin(new Date(iso)))) / 864e5);
  return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`;
}

function vergleich(jetzt, davor) {
  const d = jetzt - davor;
  return d === 0 ? 'so viele wie davor' : `${zahl(Math.abs(d))} ${d > 0 ? 'mehr' : 'weniger'} als davor`;
}

/** Fehler und Grenzen nach Grund. Gewolltes (kein Transkript, leerer Eintrag) zählt nicht. */
function fehler(d) {
  return d.jobs
    .map((j) => ({ ...j, code: j.status === 'limit' && !j.code ? 'LIMIT' : j.code }))
    .filter((j) => !KEIN_FEHLER.includes(j.code))
    .map((j) => ({ name: GRUENDE[j.code] ?? j.code ?? 'Unbekannter Grund', count: j.count, users: j.users, failed: j.status === 'failed' }));
}

const gesamt = (d, namen) => Object.keys(namen).map((event) => ({ event, name: namen[event], users: 0, count: 0, ...d.features.find((f) => f.event === event && f.platform === null) }));

/** Zu jedem Kürzel der angezeigte Name. Wer nicht in der Liste steht, ist der Betreiber selbst oder gelöscht. */
const namenZu = (d) => {
  const namen = new Map(mitNamen(d.testers).map((k) => [k.ref, k.name]));
  return (ref) => namen.get(ref) ?? (ref ? 'Eigenes Konto' : 'Gelöschtes Konto');
};

/** Eine Zeile je Plattform: Version und welches App-Update läuft. */
function staende(versionen, neueste) {
  return versionen.map((v) => {
    const stand = v.embedded ? ', ohne App-Update' : v.update_at ? `, Update vom ${datum(berlin(new Date(v.update_at)))}` : '';
    const alt = v.platform !== 'web' && neueste[v.platform] && (v.embedded || (v.update_at && Date.parse(v.update_at) < Date.parse(neueste[v.platform])));
    return `${NAMEN[v.platform]} ${v.version}${stand}${alt ? ' (nicht das neueste)' : ''}`;
  });
}

/** „Das fällt auf“: höchstens fünf Sätze aus festen Regeln, das Dringendste zuerst. */
function funde(d) {
  const f = [];
  const konten = mitNamen(d.testers);
  const mit = konten.filter((k) => k.consent);
  const gescheitert = d.jobs.filter((j) => j.status === 'failed').reduce((n, j) => n + j.count, 0);
  if (gescheitert) f.push({ ernst: true, bild: 'fehler', titel: `${mehrzahl(gescheitert, 'Eintrag wurde', 'Einträge wurden')} nicht aufbereitet.`, text: `Häufigster Grund: ${fehler(d).find((x) => x.failed)?.name ?? 'unbekannt'}.`, ziel: 'fehler' });
  const app = gesamt(d, APP_FEHLER).filter((x) => x.count > 0).sort((a, b) => b.count - a.count);
  if (app.length) f.push({ ernst: true, bild: 'fehler', titel: `In der App gab es ${mehrzahl(app.reduce((n, x) => n + x.count, 0), 'Fehler', 'Fehler')}.`, text: `Am häufigsten beim ${app[0].name}.`, ziel: 'fehler' });
  const knapp = konten.filter((k) => prozent(k.cost, k.cost_limit) >= 80);
  if (knapp.length) f.push({ ernst: true, bild: 'kosten', titel: `${liste(knapp.map((k) => k.name))} ${knapp.length === 1 ? 'hat' : 'haben'} das KI-Budget fast aufgebraucht.`, text: 'Danach bereitet die App bis Monatsende nichts mehr auf.', ziel: 'tester' });
  if (d.costs.files >= 0.8 * GRENZE_DATEIEN || d.costs.database >= 0.8 * GRENZE_DATENBANK) f.push({ ernst: true, bild: 'kosten', titel: 'Der Speicher bei Supabase wird knapp.', text: `Dateien ${groesse(d.costs.files)} von 1 GB, Datenbank ${groesse(d.costs.database)} von 500 MB.`, ziel: 'kosten' });
  if (d.accounts.waiting) f.push({ bild: 'tester', titel: `${mehrzahl(d.accounts.waiting, 'Konto wartet', 'Konten warten')} auf die Freischaltung.`, text: 'Freischalten kannst du unter „Tester“.', ziel: 'tester' });
  const neu = (d.feedback ?? []).filter((x) => !x.done).length;
  if (neu) f.push({ bild: 'suche', titel: `${mehrzahl(neu, 'Rückmeldung ist', 'Rückmeldungen sind')} noch offen.`, text: 'Hake ab, was erledigt ist.', ziel: 'fehler' });
  const nichts = mit.filter((k) => k.entries === 0);
  if (nichts.length) f.push({ bild: 'tester', titel: `${liste(nichts.map((k) => k.name))} ${nichts.length === 1 ? 'hat' : 'haben'} noch nichts Eigenes gespeichert.`, text: 'Frag nach, woran es liegt.', ziel: 'tester' });
  const still = mit.filter((k) => k.entries > 0 && k.last && Date.parse(d.as_of) - Date.parse(k.last) >= 14 * 864e5);
  if (still.length) f.push({ bild: 'tester', titel: `${liste(still.map((k) => k.name))} ${still.length === 1 ? 'war' : 'waren'} seit zwei Wochen nicht mehr da.`, text: 'Vorher wurden eigene Einträge gespeichert.', ziel: 'tester' });
  const k = d.kpi;
  if (k.questions >= 5 && k.questions_empty / k.questions >= 0.2) f.push({ bild: 'suche', titel: `${k.questions_empty} von ${k.questions} Fragen fanden keinen passenden Eintrag.`, text: `Davor waren es ${k.questions_empty_before} von ${k.questions_before}.`, ziel: 'fehler' });
  const ungenutzt = d.accounts.consented >= 3 ? gesamt(d, FUNKTIONEN).filter((x) => x.users === 0 && x.event !== 'offline').map((x) => x.name) : [];
  if (ungenutzt.length) f.push({ bild: 'funktionen', titel: `${ungenutzt.slice(0, 3).join(', ')}: von niemandem benutzt.`, text: 'Vielleicht sind sie schwer zu finden.', ziel: 'funktionen' });
  const ohne = d.accounts.total - d.accounts.consented;
  if (ohne) f.push({ bild: 'tester', titel: `${ohne} von ${mehrzahl(d.accounts.total, 'Konto hat', 'Konten haben')} der Auswertung nicht zugestimmt.`, text: 'Sie erscheinen anonym, nur mit Budget, Speicher und Fehlern.', ziel: 'tester' });
  return f.slice(0, 5);
}
return { NAMEN, PLATTFORMEN, FUNKTIONEN, APP_FEHLER, AUFGABEN, ARTEN, GRUENDE, KEIN_FEHLER, GRENZE_DATEIEN, GRENZE_DATENBANK, mehrzahl, zahl, geld, prozent, groesse, kurz, mitNamen, liste, berlin, tagDavor, datum, vorTagen, vergleich, fehler, gesamt, namenZu, staende, funde };
})();
if (typeof module !== 'undefined') module.exports = Regeln;
