// Dashboard für den Betreiber (Teil 89). Anmeldung mit Code per E-Mail; welche Zahlen es gibt, entscheidet der Server.
// Alles aus der Datenbank kommt über textContent in die Seite, nie als HTML.
'use strict';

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
// Vom Nutzer so gewollt, kein Fehler
const KEIN_FEHLER = ['TRANSCRIPT_SKIPPED', 'EMPTY', 'DEFERRED'];
// Free-Tarif von Supabase (docs/LIMITS.md)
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
  if (d.accounts.waiting) f.push({ bild: 'tester', titel: `${mehrzahl(d.accounts.waiting, 'Konto wartet', 'Konten warten')} auf die Freischaltung.`, text: 'Der Link dafür steht in der E-Mail an contact@smartmemory.app.', ziel: 'tester' });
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

/** Schreibt die Sitzung fort: Ein abgelaufener Zugang wird einmal erneuert, danach heißt es neu anmelden. */
function zugang({ projekt, schluessel, speicher, holen }) {
  const lesen = () => {
    try {
      return JSON.parse(speicher.getItem('dashboard'));
    } catch {
      return null;
    }
  };
  const merken = (s) => speicher.setItem('dashboard', JSON.stringify({ access: s.access_token, refresh: s.refresh_token }));
  const senden = async (weg, inhalt, token) => {
    const r = await holen(projekt + weg, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: schluessel, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(inhalt),
    });
    return { status: r.status, daten: await r.json().catch(() => null) };
  };
  const fehlt = (code) => Object.assign(new Error(code), { code });
  const zahlen = (token, tage, mitMir) => senden('/rest/v1/rpc/admin_dashboard', { p_days: tage, p_with_me: mitMir }, token);

  return {
    angemeldet: () => !!lesen()?.refresh,
    abmelden() {
      const s = lesen();
      speicher.removeItem('dashboard');
      if (s?.access) void senden('/auth/v1/logout?scope=local', {}, s.access).catch(() => {});
    },
    async codeSchicken(email) {
      const r = await senden('/auth/v1/otp', { email, create_user: false });
      if (r.status === 429) throw fehlt('ZU_OFT');
      // Unbekannte Adressen verrät die Seite nicht, sie bekommen nur keine E-Mail
      if (r.status >= 500) throw fehlt('FEHLER');
    },
    async codeEinloesen(email, code) {
      const r = await senden('/auth/v1/verify', { type: 'email', email, token: code });
      if (r.status === 429) throw fehlt('ZU_OFT');
      if (r.status !== 200 || !r.daten?.access_token) throw fehlt(r.status >= 500 ? 'FEHLER' : 'FALSCH');
      merken(r.daten);
    },
    async laden(tage, mitMir) {
      const s = lesen();
      if (!s?.refresh) throw fehlt('ABGEMELDET');
      let r = await zahlen(s.access, tage, mitMir);
      if (r.status === 401) {
        const neu = await senden('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh });
        if (neu.status >= 500 || neu.status === 429) throw fehlt('FEHLER');
        if (neu.status !== 200 || !neu.daten?.access_token) {
          speicher.removeItem('dashboard');
          throw fehlt('ABGEMELDET');
        }
        merken(neu.daten);
        r = await zahlen(neu.daten.access_token, tage, mitMir);
      }
      if (r.status === 403) throw fehlt('KEIN_ZUGRIFF');
      if (r.status !== 200 || !r.daten) throw fehlt('FEHLER');
      return r.daten;
    },
  };
}

function start(document, fenster) {
  const SVG = 'http://www.w3.org/2000/svg';
  const bauen = (el, eigenschaften, kinder) => {
    for (const [name, wert] of Object.entries(eigenschaften ?? {})) {
      if (wert === null || wert === undefined || (wert === false && !name.startsWith('aria-'))) continue;
      if (name.startsWith('on')) el.addEventListener(name.slice(2), wert);
      else el.setAttribute(name, wert === true && !name.startsWith('aria-') ? '' : String(wert));
    }
    el.append(...kinder.flat(3).filter((k) => k !== null && k !== undefined && k !== false).map((k) => (typeof k === 'object' ? k : String(k))));
    return el;
  };
  const h = (name, eigenschaften, ...kinder) => bauen(document.createElement(name), eigenschaften, kinder);
  const s = (name, eigenschaften, ...kinder) => bauen(document.createElementNS(SVG, name), eigenschaften, kinder);

  const WEGE = {
    ueberblick: ['M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z'],
    tester: ['M12.500 8a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0M3 19c.6-3.400 3-5 6-5s5.400 1.600 6 5M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c1.700.8 2.700 2.300 3 4.500'],
    funktionen: ['M4 6h16M4 12h11M4 18h6'],
    fehler: ['M12 4 3 20h18zM12 10v4M12 17v.1'],
    kosten: ['M20.500 12a8.500 8.500 0 1 1-17 0 8.500 8.500 0 0 1 17 0M14.500 9.200c-.6-.8-1.500-1.200-2.500-1.200-1.400 0-2.500.8-2.500 2s1 1.700 2.500 2 2.500.9 2.500 2-1.100 2-2.500 2c-1 0-2-.4-2.500-1.200M12 6.500V8M12 16v1.500'],
    suche: ['M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0M20 20l-4.500-4.500'],
  };
  const bild = (name) => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, WEGE[name].map((d) => s('path', { d })));
  const BEREICHE = { ueberblick: 'Überblick', tester: 'Tester', funktionen: 'Funktionen', fehler: 'Fehler', kosten: 'Kosten' };

  const seite = document.getElementById('seite');
  const wurzel = document.documentElement.dataset;
  const konto = zugang({ projekt: wurzel.projekt, schluessel: wurzel.schluessel, speicher: fenster.localStorage, holen: (...a) => fenster.fetch(...a) });
  let tage = 30;
  let mitMir = false;
  let daten = null;
  let lauf = 0;
  let problem = false;

  const FEHLERTEXT = { ZU_OFT: 'Zu viele Versuche. Warte bitte eine Minute.', FALSCH: 'Der Code stimmt nicht oder ist abgelaufen.', FEHLER: 'Das hat nicht geklappt. Prüfe deine Verbindung und versuch es noch einmal.' };
  const fehlertext = (e) => FEHLERTEXT[e?.code] ?? FEHLERTEXT.FEHLER;

  function anmelden(email = '', schritt = 'email') {
    const meldung = h('p', { class: 'meldung', role: 'alert' });
    const knopf = h('button', { class: 'knopf', type: 'submit' }, schritt === 'email' ? 'Code anfordern' : 'Anmelden');
    const feld = schritt === 'email'
      ? h('input', { type: 'email', autocomplete: 'email', required: true, maxlength: 254, value: email })
      : h('input', { class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', required: true, pattern: '[0-9]{6}', maxlength: 6 });
    const formular = h('form', {
      class: 'anmelden', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const wert = feld.value.trim();
        if (schritt === 'email' ? !/^\S+@\S+\.\S+$/.test(wert) : !/^\d{6}$/.test(wert)) {
          meldung.textContent = schritt === 'email' ? 'Bitte gib deine E-Mail-Adresse ein.' : 'Der Code hat sechs Ziffern.';
          feld.focus();
          return;
        }
        knopf.disabled = true;
        meldung.textContent = '';
        try {
          if (schritt === 'email') {
            await konto.codeSchicken(wert);
            anmelden(wert, 'code');
          } else {
            await konto.codeEinloesen(email, wert);
            void laden();
          }
        } catch (x) {
          meldung.textContent = fehlertext(x);
          knopf.disabled = false;
        }
      },
    },
    h('img', { src: 'assets/zeichen-petrol.svg', alt: '', width: 56, height: 50 }),
    h('h1', null, 'Dashboard'),
    schritt === 'code' ? h('p', { class: 'hinweis' }, `Gibt es ein Konto zu ${email}, ist jetzt eine E-Mail mit einem Code unterwegs. Gib den Code hier ein, der Link in der E-Mail führt in die App.`) : null,
    h('label', null, schritt === 'email' ? 'E-Mail-Adresse' : 'Code aus der E-Mail', feld),
    knopf, meldung,
    schritt === 'code' ? h('button', { class: 'schlicht', type: 'button', onclick: () => anmelden(email) }, 'Andere Adresse oder neuer Code') : null);
    seite.replaceChildren(h('main', { class: 'mitte' }, formular));
    feld.focus();
  }

  const abmelden = () => {
    lauf += 1;
    konto.abmelden();
    daten = null;
    anmelden();
  };

  const meldungsseite = (titel, text, ...knoepfe) => seite.replaceChildren(h('main', { class: 'mitte' }, h('h1', null, titel), h('p', { class: 'hinweis', role: 'status' }, text), knoepfe));

  async function laden() {
    const meiner = (lauf += 1);
    problem = false;
    if (daten) zeigen();
    else meldungsseite('Dashboard', 'Wird geladen …');
    try {
      const neu = await konto.laden(tage, mitMir);
      if (meiner !== lauf) return; // inzwischen anderer Zeitraum oder abgemeldet
      daten = neu;
      zeigen();
    } catch (e) {
      if (meiner !== lauf) return;
      if (e.code === 'ABGEMELDET') {
        daten = null;
        anmelden();
      } else if (e.code === 'KEIN_ZUGRIFF') {
        daten = null;
        meldungsseite('Kein Zugriff', 'Dieses Konto darf das Dashboard nicht sehen.', h('button', { class: 'knopf', type: 'button', onclick: abmelden }, 'Mit anderem Konto anmelden'));
      } else if (daten) {
        problem = true;
        zeigen();
      } else {
        meldungsseite('Keine Verbindung', fehlertext(e), h('button', { class: 'knopf', type: 'button', onclick: () => void laden() }, 'Erneut versuchen'), h('button', { class: 'schlicht', type: 'button', onclick: abmelden }, 'Abmelden'));
      }
    }
  }

  // Bausteine
  const karte = (breite, titel, unter, ...inhalt) => h('section', { class: `karte ${breite}` }, h('h2', null, titel), unter ? h('p', { class: 'unter' }, unter) : null, inhalt);
  const leer = (text) => h('p', { class: 'leer' }, text);
  const kennzahl = (titel, wert, klein, dazu) => h('section', { class: 'karte viertel' }, h('h2', null, titel), h('p', { class: 'zahl' }, wert, klein ? h('small', null, ` ${klein}`) : null), h('p', { class: 'dazu' }, dazu));
  const spur = (anteil) => {
    const w = Math.max(0, Math.min(1, anteil)) * 100;
    return s('svg', { class: 'spur', viewBox: '0 0 100 14', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('rect', { width: w, height: 14 }));
  };
  const balken = (zeilen) => h('ul', { class: 'balken' }, zeilen.map((z) => h('li', null, h('span', null, z.name), spur(z.anteil), h('span', { class: 'wert' }, z.wert))));
  const tabelle = (kopf, zeilen, klasse) => h('div', { class: 'rollen' }, h('table', { class: klasse }, h('thead', null, h('tr', null, kopf.map((k) => h('th', { scope: 'col' }, k)))), h('tbody', null, zeilen.map((z) => h('tr', null, z.map((x, i) => h('td', { 'data-titel': kopf[i] }, x)))))));

  function diagramm(d) {
    const breit = fenster.innerWidth >= 900;
    const [B, H, links, unten] = [breit ? 640 : 340, breit ? 270 : 210, 24, 24];
    const n = d.daily.length;
    const summe = (t) => PLATTFORMEN.reduce((x, p) => x + t[p], 0);
    const spitze = Math.max(...d.daily.map(summe));
    const schritt = Math.max(1, Math.ceil(spitze / 4));
    const oben = Math.max(2, Math.ceil(spitze / schritt)) * schritt;
    const y = (v) => H - unten - (v * (H - unten - 14)) / oben;
    const fach = (B - links) / n;
    const dick = Math.min(24, Math.max(2, fach - (fach < 8 ? 1 : 3)));
    const blase = h('div', { class: 'blase', hidden: true });
    const text = (t) => [datum(t.day), ...PLATTFORMEN.filter((p) => t[p]).map((p) => `${NAMEN[p]}: ${t[p]}`), ...(summe(t) ? [] : ['Niemand aktiv'])].join('\n');
    const linien = [];
    for (let v = 0; v <= oben; v += schritt) linien.push(s('line', { x1: links, x2: B, y1: y(v), y2: y(v) }), s('text', { x: 0, y: y(v) + 4 }, v));
    const alle = Math.ceil(n / (breit ? 6 : 4));
    const saeulen = d.daily.map((t, i) => {
      const x = links + i * fach + (fach - dick) / 2;
      let u = 0;
      const teile = PLATTFORMEN.filter((p) => t[p]).map((p) => {
        const auf = y(u + t[p]);
        const hoch = y(u) - auf - 2;
        u += t[p];
        return s('rect', { class: `f-${p}`, x, y: auf, width: dick, height: Math.max(1, hoch), rx: Math.min(3, dick / 3) });
      });
      const zeigenBlase = () => {
        blase.textContent = text(t);
        blase.hidden = false;
        blase.style.left = `${Math.min(84, Math.max(16, ((x + dick / 2) / B) * 100))}%`;
        blase.style.top = `${(y(summe(t)) / H) * 100}%`;
      };
      const weg = () => (blase.hidden = true);
      const vomEnde = n - 1 - i;
      return [teile,
        vomEnde % alle === 0 ? s('text', { x: vomEnde ? x + dick / 2 : B, y: H - 4, 'text-anchor': vomEnde ? 'middle' : 'end' }, vomEnde ? datum(t.day) : 'heute') : null,
        s('rect', { class: 'treffer', x: links + i * fach, y: 0, width: fach, height: H - unten, onpointerenter: zeigenBlase, onpointerdown: zeigenBlase, onpointerleave: weg })];
    });
    return [
      h('div', { class: 'legende' }, PLATTFORMEN.map((p) => h('span', null, h('i', { class: `f-${p}` }), NAMEN[p]))),
      h('figure', { class: 'diagramm' }, s('svg', { viewBox: `0 0 ${B} ${H}`, role: 'img', 'aria-label': 'Säulen je Tag, Zahlen in der Tabelle darunter' }, linien, saeulen), blase),
      h('details', null, h('summary', null, 'Als Tabelle'), tabelle(['Tag', ...PLATTFORMEN.map((p) => NAMEN[p])], [...d.daily].reverse().filter(summe).map((t) => [datum(t.day), ...PLATTFORMEN.map((p) => zahl(t[p]))]))),
    ];
  }

  // Bereiche
  const nutzung = (d) => (d.accounts.counted ? null : 'Noch keine Zahlen: Dafür müssen Tester der Auswertung zustimmen.');
  const zustimmung = (d) => `${d.accounts.consented} von ${mehrzahl(d.accounts.total, 'Konto', 'Konten')} mit Zustimmung`;

  function plattformTitel(d) {
    const summen = PLATTFORMEN.map((p) => [p, d.daily.reduce((x, t) => x + t[p], 0)]).sort((a, b) => b[1] - a[1]);
    if (!summen[0][1]) return 'Aktive Geräte je Tag';
    if (summen[0][1] === summen[1][1]) return 'Kein Gerät liegt vorn';
    return `Am häufigsten genutzt: ${NAMEN[summen[0][0]]}`;
  }
  const aktivitaet = (d) => {
    const etwas = d.daily.some((t) => PLATTFORMEN.some((p) => t[p]));
    return karte('breit', plattformTitel(d), `Aktive Geräte je Tag, ${zustimmung(d)}`, etwas ? diagramm(d) : leer('Noch keine aktiven Tage. Gezählt wird ab der Zustimmung eines Testers.'));
  };
  const funktionen = (d, alle) => {
    const zeilen = gesamt(d, FUNKTIONEN).filter((x) => alle || !['open', 'view', 'offline', 'import'].includes(x.event)).sort((a, b) => b.users - a.users || b.count - a.count);
    return !d.accounts.consented ? leer('Gezählt wird ab der Zustimmung eines Testers.') : balken((alle ? zeilen : zeilen.slice(0, 8)).map((x) => ({ name: x.name, anteil: x.users / d.accounts.consented, wert: `${x.users} von ${d.accounts.consented}` })));
  };
  const weg = (d) => {
    const w = d.funnel;
    const z = [['Registriert', w.registered], ['Freigeschaltet', w.approved], ['Eigener Eintrag gespeichert', w.first_entry], ['Nach 7 Tagen wieder da', w.returned], ['Diese Woche aktiv', w.active_week]];
    return nutzung(d) ? leer(nutzung(d)) : balken(z.map(([name, n]) => ({ name, anteil: w.registered ? n / w.registered : 0, wert: zahl(n) })));
  };

  const ANSICHTEN = {
    ueberblick(d) {
      const k = d.kpi;
      const f = funde(d);
      const strich = !d.accounts.counted;
      return [
        karte('', 'Das fällt auf', null, f.length
          ? h('ul', { class: 'funde' }, f.map((x) => h('li', { class: x.ernst ? 'ernst' : null }, bild(x.bild), h('p', null, h('b', null, x.titel), h('span', null, x.text)), h('a', { href: `#${x.ziel}` }, `${BEREICHE[x.ziel]} ansehen`))))
          : leer('Nichts Auffälliges.')),
        kennzahl('Aktive Tester', strich ? '–' : zahl(k.active), strich ? null : `von ${d.accounts.counted}`, strich ? 'Noch keine Zustimmung' : vergleich(k.active, k.active_before)),
        kennzahl('Neue Einträge', strich ? '–' : zahl(k.entries), null, strich ? 'Noch keine Zustimmung' : vergleich(k.entries, k.entries_before)),
        kennzahl('Fragen an die KI', strich ? '–' : zahl(k.questions), null, strich ? 'Noch keine Zustimmung' : k.questions ? `${k.questions_empty} ohne passenden Eintrag` : vergleich(k.questions, k.questions_before)),
        kennzahl('KI-Kosten im Monat', geld(d.costs.month), null, `Alle Konten, Prognose ${geld(prognose(d))}`),
        aktivitaet(d),
        karte('schmal', 'Benutzte Funktionen', `Wie viele Tester sie benutzt haben, ${zustimmung(d)}`, funktionen(d, false)),
        karte('', 'Weg neuer Konten', 'Wie weit Tester kommen', weg(d)),
      ];
    },
    tester(d) {
      const heute = berlin(new Date(d.as_of));
      const letzte = Array.from({ length: 14 }, (_, i) => tagDavor(heute, 13 - i));
      return [
        karte('', mehrzahl(d.accounts.total, 'Konto', 'Konten'), 'Aktivität der letzten 14 Tage, Budget im laufenden Monat', d.testers.length ? tabelle(['Konto', 'Aktiv', 'Einträge', 'Fragen', 'KI-Budget', 'Video-Credits', 'Speicher', 'Zuletzt'], mitNamen(d.testers).map((t) => {
          return [
            [h('b', null, t.consent ? (t.email ?? t.name) : t.name), h('small', null, t.consent ? t.platforms.map((p) => NAMEN[p]).join(', ') || 'Plattform noch unbekannt' : t.approved ? 'Keine Zustimmung zur Auswertung' : 'Wartet auf die Freischaltung')],
            t.consent ? h('div', { class: 'tage', role: 'img', 'aria-label': `An ${t.days.length} von 14 Tagen aktiv` }, letzte.map((x) => h('i', { class: t.days.includes(x) ? 'an' : null, title: datum(x) }))) : '–',
            t.consent ? zahl(t.entries) : '–', t.consent ? zahl(t.questions) : '–',
            `${prozent(t.cost, t.cost_limit)} % von ${geld(t.cost_limit)}`.replaceAll(' ', '\u00a0'), `${zahl(t.credits)} von ${zahl(t.credit_limit)}`, groesse(t.storage).replace(' ', '\u00a0'),
            t.consent && t.last ? vorTagen(t.last, d.as_of) : '–',
          ];
        }), 'liste') : leer('Noch keine Tester.')),
        karte('', 'Weg neuer Konten', 'Wie weit Tester kommen', weg(d)),
        karte('', 'Ansicht', null, h('label', { class: 'schalter' }, 'Mein eigenes Konto mitzählen', h('input', { type: 'checkbox', checked: mitMir, onchange: (e) => { mitMir = e.target.checked; void laden(); } }))),
      ];
    },
    funktionen(d) {
      const jePlattform = gesamt(d, FUNKTIONEN).filter((x) => x.count).map((x) => [x.name, ...PLATTFORMEN.map((p) => zahl(d.features.find((f) => f.event === x.event && f.platform === p)?.count ?? 0)), zahl(x.count)]);
      const arten = Object.entries(d.kinds).sort((a, b) => b[1] - a[1]);
      return [
        karte('halb', 'Wie viele Tester', `So viele haben es benutzt, ${zustimmung(d)}`, funktionen(d, true)),
        karte('halb', 'Neue Einträge nach Art', 'Ohne mitgelieferte Beispiele', arten.length ? balken(arten.map(([a, n]) => ({ name: ARTEN[a] ?? a, anteil: n / arten[0][1], wert: zahl(n) }))) : leer(nutzung(d) ?? 'In diesem Zeitraum kamen keine Einträge dazu.')),
        karte('', 'Wie oft', 'Alle Aufrufe je Plattform', jePlattform.length ? tabelle(['Funktion', ...PLATTFORMEN.map((p) => NAMEN[p]), 'Gesamt'], jePlattform) : leer('Noch nichts gezählt.')),
      ];
    },
    fehler(d) {
      const f = fehler(d);
      const app = gesamt(d, APP_FEHLER).filter((x) => x.count);
      const versionen = d.versions.map((v) => [NAMEN[v.platform], v.version, zahl(v.users), datum(v.last)]);
      const k = d.kpi;
      return [
        karte('', f.length ? 'Einträge mit Problemen' : 'Alle Einträge wurden aufbereitet', 'Alle Konten, nach Grund', f.length ? tabelle(['Grund', 'Einträge', 'Konten'], f.map((x) => [x.name, zahl(x.count), zahl(x.users)])) : null),
        karte('halb', 'Fehler in der App', zustimmung(d), app.length ? balken(app.map((x) => ({ name: x.name, anteil: x.count / Math.max(...app.map((y) => y.count)), wert: zahl(x.count) }))) : leer('Keine gemeldet.')),
        karte('halb', 'Qualität der KI', null, nutzung(d) ? leer(nutzung(d)) : balken([
          { name: 'Fragen ohne Treffer', anteil: k.questions ? k.questions_empty / k.questions : 0, wert: `${k.questions_empty} von ${k.questions}` },
          { name: 'Tags entfernt', anteil: k.tags_removed / Math.max(1, k.tags_removed, k.tags_added), wert: zahl(k.tags_removed) },
          { name: 'Tags ergänzt', anteil: k.tags_added / Math.max(1, k.tags_removed, k.tags_added), wert: zahl(k.tags_added) },
        ])),
        karte('', 'Benutzte Versionen', zustimmung(d), versionen.length ? tabelle(['Plattform', 'Version', 'Tester', 'Zuletzt'], versionen) : leer('Noch nichts gezählt.')),
      ];
    },
    kosten(d) {
      const c = d.costs;
      const spitze = Math.max(0.0001, ...c.tasks.map((t) => Number(t.cost)));
      return [
        kennzahl('KI-Kosten im Monat', geld(c.month), null, 'Alle Konten, auch deins'),
        kennzahl('Prognose', geld(prognose(d)), null, 'Bei gleichem Tempo bis Monatsende'),
        kennzahl('Video-Credits', zahl(c.credits), null, 'Im laufenden Monat'),
        kennzahl('Aufrufe', zahl(c.tasks.reduce((n, t) => n + t.count, 0)), null, 'Im laufenden Monat'),
        karte('halb', 'Wofür das Geld ausgegeben wird', 'Laufender Monat', c.tasks.length ? balken(c.tasks.map((t) => ({ name: AUFGABEN[t.task] ?? t.task, anteil: t.cost / spitze, wert: t.task === 'transcription' ? mehrzahl(t.credits, 'Credit', 'Credits') : geld(t.cost) }))) : leer('Noch keine KI-Aufrufe in diesem Monat.')),
        karte('halb', 'Speicher bei Supabase', 'Gemessen am Free-Tarif', balken([
          { name: 'Dateien', anteil: c.files / GRENZE_DATEIEN, wert: `${groesse(c.files)} von 1 GB` },
          { name: 'Datenbank', anteil: c.database / GRENZE_DATENBANK, wert: `${groesse(c.database)} von 500 MB` },
        ])),
      ];
    },
  };
  // Am Monatsanfang ist eine Hochrechnung sinnlos: erst ab dem zweiten Tag
  const prognose = (d) => Number(d.costs.month) / Math.max(1 / 15, d.costs.month_done);

  const bereich = () => (Object.hasOwn(BEREICHE, fenster.location.hash.slice(1)) ? fenster.location.hash.slice(1) : 'ueberblick');

  function zeigen() {
    const hier = bereich();
    const reiter = () => Object.entries(BEREICHE).map(([id, name]) => h('a', { class: 'reiter', href: `#${id}`, 'aria-current': id === hier ? 'page' : null }, bild(id), name));
    const uhr = new Date(daten.as_of).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    document.title = `${BEREICHE[hier]} – Dashboard – SmartMemory`;
    seite.replaceChildren(h('div', { class: 'rahmen' },
      h('nav', { class: 'leiste', 'aria-label': 'Bereiche' }, h('p', { class: 'marke' }, 'SmartMemory'), reiter(), h('button', { class: 'reiter unten', type: 'button', onclick: abmelden }, 'Abmelden')),
      h('main', null,
        h('header', { class: 'kopf' },
          h('div', null, h('h1', { tabindex: -1 }, BEREICHE[hier]),
            h('p', { class: 'stand', role: 'status' }, problem ? 'Aktualisieren hat nicht geklappt. ' : '', `Stand ${uhr} Uhr`, h('button', { type: 'button', onclick: () => void laden() }, 'Aktualisieren'))),
          h('div', { class: 'wahl', role: 'group', 'aria-label': 'Zeitraum' }, [7, 30, 90].map((n) => h('button', { type: 'button', 'aria-pressed': n === tage, onclick: () => { tage = n; void laden(); } }, `${n} Tage`)))),
        h('div', { class: 'raster' }, ANSICHTEN[hier](daten)),
        h('p', { class: 'nur-schmal' }, h('button', { class: 'schlicht', type: 'button', onclick: abmelden }, 'Abmelden'))),
      h('nav', { class: 'tabs', 'aria-label': 'Bereiche' }, reiter())));
  }

  fenster.addEventListener('hashchange', () => {
    if (!daten) return;
    zeigen();
    fenster.scrollTo(0, 0);
    seite.querySelector('h1').focus({ preventScroll: true });
  });
  let breit = fenster.innerWidth >= 900;
  fenster.addEventListener('resize', () => {
    if (daten && breit !== fenster.innerWidth >= 900) {
      breit = !breit;
      zeigen();
    }
  });
  if (konto.angemeldet()) void laden();
  else anmelden();
}

if (typeof module !== 'undefined') module.exports = { funde, fehler, zugang, vorTagen, vergleich, start };
else start(document, window);
