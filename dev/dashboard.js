// Dashboard für den Betreiber (Teil 89). Anmeldung mit Code per E-Mail; welche Zahlen es gibt, entscheidet der Server.
// Alles aus der Datenbank kommt über textContent in die Seite, nie als HTML.
'use strict';

/* global Regeln */
const { NAMEN, PLATTFORMEN, FUNKTIONEN, APP_FEHLER, AUFGABEN, ARTEN, GRENZE_DATEIEN, GRENZE_DATENBANK, mehrzahl, zahl, geld, prozent, groesse, mitNamen, namenZu, staende, berlin, tagDavor, datum, vorTagen, vergleich, fehler, gesamt, funde } = typeof module !== 'undefined' ? require('./dashboard-regeln.js') : Regeln;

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
  async function rufen(name, angaben) {
    const s = lesen();
    if (!s?.refresh) throw fehlt('ABGEMELDET');
    let r = await senden(`/rest/v1/rpc/${name}`, angaben, s.access);
    if (r.status === 401) {
      const neu = await senden('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh });
      if (neu.status >= 500 || neu.status === 429) throw fehlt('FEHLER');
      if (neu.status !== 200 || !neu.daten?.access_token) {
        speicher.removeItem('dashboard');
        throw fehlt('ABGEMELDET');
      }
      merken(neu.daten);
      r = await senden(`/rest/v1/rpc/${name}`, angaben, neu.daten.access_token);
    }
    if (r.status === 403) throw fehlt('KEIN_ZUGRIFF');
    if (r.status !== 200 && r.status !== 204) throw fehlt(r.status === 400 ? 'UNGUELTIG' : 'FEHLER');
    if (name === 'admin_dashboard' && !r.daten) throw fehlt('FEHLER');
    return r.daten;
  }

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
    laden: (tage, mitMir) => rufen('admin_dashboard', { p_days: tage, p_with_me: mitMir }),
    tun: (name, angaben) => rufen(name, angaben),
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
  const BEREICHE = { ueberblick: 'Überblick', tester: 'Tester', funktionen: 'Funktionen', fehler: 'Qualität', kosten: 'Kosten' };

  const seite = document.getElementById('seite');
  const wurzel = document.documentElement.dataset;
  const konto = zugang({ projekt: wurzel.projekt, schluessel: wurzel.schluessel, speicher: fenster.localStorage, holen: (...a) => fenster.fetch(...a) });
  let tage = 30;
  let mitMir = false;
  let daten = null;
  let lauf = 0;
  let problem = false;
  let erledigt = '';

  const FEHLERTEXT = { ZU_OFT: 'Zu viele Versuche. Warte bitte eine Minute.', UNGUELTIG: 'Das ließ sich nicht speichern. Prüfe deine Angaben.', FALSCH: 'Der Code stimmt nicht oder ist abgelaufen.', FEHLER: 'Das hat nicht geklappt. Prüfe deine Verbindung und versuch es noch einmal.' };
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

  /** Schickt eine Änderung, lädt neu und sagt, dass es geklappt hat. */
  async function tun(knopf, name, angaben) {
    knopf.disabled = true;
    knopf.parentElement.querySelector('.meldung')?.remove();
    try {
      await konto.tun(name, angaben);
      erledigt = 'Gespeichert. ';
      await laden();
      seite.querySelector('h1')?.focus({ preventScroll: true });
    } catch (e) {
      if (e.code === 'ABGEMELDET') return abmelden();
      knopf.disabled = false;
      knopf.after(h('p', { class: 'meldung', role: 'alert' }, fehlertext(e)));
    } finally {
      erledigt = '';
    }
  }
  /** Mit `sicher` fragt der erste Klick nach, erst der zweite handelt. */
  const aktion = (text, name, angaben, sicher) => {
    let bereit = !sicher;
    const knopf = h('button', {
      class: 'klein', type: 'button',
      onclick: () => {
        if (bereit) return void tun(knopf, name, angaben);
        bereit = true;
        knopf.classList.add('gefahr');
        knopf.textContent = sicher;
      },
    }, text);
    return knopf;
  };
  const formular = (senden, ...inhalt) => h('form', { class: 'formular', novalidate: true, onsubmit: (e) => { e.preventDefault(); senden(e.target.querySelector('[type=submit]'), e.target.elements); } }, inhalt);
  const feld = (text, eigenschaften) => h('label', null, text, h('input', eigenschaften));
  const abschicken = (text) => h('button', { class: 'knopf', type: 'submit' }, text);
  const schalter = (text, an, wechsel) => h('label', { class: 'schalter' }, text, h('input', { type: 'checkbox', checked: an, onchange: wechsel }));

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
    const neues = (tag) => d.releases.filter((x) => x.day === tag);
    const text = (t) => [datum(t.day), ...neues(t.day).map((x) => `Veröffentlicht: ${x.title}`), ...PLATTFORMEN.filter((p) => t[p]).map((p) => `${NAMEN[p]}: ${t[p]}`), ...(summe(t) ? [] : ['Niemand aktiv'])].join('\n');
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
        neues(t.day).length ? s('line', { class: 'neues', x1: links + i * fach, x2: links + i * fach, y1: 0, y2: H - unten }) : null,
        vomEnde % alle === 0 ? s('text', { x: vomEnde ? x + dick / 2 : B, y: H - 4, 'text-anchor': vomEnde ? 'middle' : 'end' }, vomEnde ? datum(t.day) : 'heute') : null,
        s('rect', { class: 'treffer', x: links + i * fach, y: 0, width: fach, height: H - unten, onpointerenter: zeigenBlase, onpointerdown: zeigenBlase, onpointerleave: weg })];
    });
    return [
      h('div', { class: 'legende' }, PLATTFORMEN.map((p) => h('span', null, h('i', { class: `f-${p}` }), NAMEN[p])), d.releases.length ? h('span', null, h('i', { class: 'neues' }), 'Veröffentlichung') : null),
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

  const zeit = (iso) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const HANDLUNG = {
    approve: (wer) => `${wer} freigeschaltet`, revoke: (wer) => `Freischaltung zurückgenommen: ${wer}`,
    budget: (wer, was) => `Budget geändert: ${wer}, ${was}`, budget_reset: (wer, was) => `Budget wieder nach Tarif: ${wer}, ${was}`,
  };

  function veroeffentlichungen(d) {
    const paar = (x, name) => (x.after ? `${zahl(x.before[name])}, danach ${zahl(x.after[name])}` : `${zahl(x.before[name])}, danach noch offen`);
    const heute = berlin(new Date(d.as_of));
    return karte('', 'Vor und nach einer Veröffentlichung', 'Je 7 Tage. Ein Unterschied kann auch andere Gründe haben.',
      d.releases.length
        ? tabelle(['Veröffentlichung', 'Aktive Tester', 'Einträge', 'Fragen', 'Gescheitert', ''], d.releases.map((x) => [
          [h('b', null, x.title), h('small', null, `${datum(x.day)}, ${x.platforms.map((p) => NAMEN[p]).join(', ')}`)],
          ...['active', 'entries', 'questions', 'failed'].map((n) => paar(x, n)),
          aktion('Löschen', 'admin_delete_release', { p_id: x.id }, 'Wirklich löschen?'),
        ]), 'liste')
        : leer('In diesem Zeitraum gab es keine.'),
      h('details', null, h('summary', null, 'Veröffentlichung eintragen'), formular((knopf, f) => {
        const platforms = PLATTFORMEN.filter((p) => f[p].checked);
        void tun(knopf, 'admin_add_release', { p_title: f.titel.value.trim(), p_platforms: platforms, ...(f.tag.value && f.tag.value !== heute ? { p_at: `${f.tag.value}T11:00:00Z` } : {}) });
      },
      feld('Was ist neu?', { name: 'titel', maxlength: 80, autocomplete: 'off' }), feld('Tag', { name: 'tag', type: 'date', value: heute, max: heute }),
      PLATTFORMEN.map((p) => h('label', { class: 'schalter' }, NAMEN[p], h('input', { type: 'checkbox', name: p, checked: true }))), abschicken('Eintragen'))));
  }

  const wartende = (d) => (d.waiting.length
    ? karte('', `${mehrzahl(d.waiting.length, 'Konto wartet', 'Konten warten')} auf die Freischaltung`, 'Nach dem Freischalten bekommt die Person eine E-Mail.', h('ul', { class: 'liste-schlicht' }, d.waiting.map((w) =>
      h('li', { class: 'mit-knopf' }, h('div', null, h('b', null, w.email ?? 'Anonym'), h('small', null, w.revoked ? 'Du hast die Freischaltung zurückgenommen' : `Registriert ${vorTagen(w.registered, d.as_of)}`)),
        aktion('Freischalten', 'admin_set_access', { p_ref: w.ref, p_allow: true })))))
    : null);

  function verwalten(d) {
    const konten = mitNamen(d.testers);
    if (!konten.length) return null;
    const platz = h('div');
    const waehlen = (ref) => {
      const k = konten.find((x) => x.ref === ref);
      platz.replaceChildren(formular((knopf, f) => {
        const [usd, credits] = [Number(f.usd.value.replace(',', '.')), Number(f.credits.value)];
        void tun(knopf, 'admin_set_budget', { p_ref: ref, p_cost: f.usd.value.trim() ? usd : -1, p_credits: f.credits.value.trim() ? credits : -1 });
      },
      feld('KI-Budget im Monat, 0 bis 10 Dollar', { name: 'usd', inputmode: 'decimal', value: String(Number(k.cost_limit)).replace('.', ','), autocomplete: 'off' }),
      feld('Video-Credits im Monat, 0 bis 1000', { name: 'credits', inputmode: 'numeric', value: k.credit_limit, autocomplete: 'off' }), abschicken('Budget speichern')),
      ...[k.own_budget ? aktion('Zurück zum Tarif', 'admin_set_budget', { p_ref: ref, p_cost: null, p_credits: null }) : null,
        k.approved ? aktion('Freischaltung zurücknehmen', 'admin_set_access', { p_ref: ref, p_allow: false }, 'Wirklich? Speichern und KI sind dann gesperrt') : null].filter(Boolean));
    };
    waehlen(konten[0].ref);
    return karte('halb', 'Konto verwalten', null, h('label', { class: 'auswahl' }, 'Konto', h('select', { onchange: (e) => waehlen(e.target.value) }, konten.map((k) => h('option', { value: k.ref }, k.consent ? (k.email ?? k.name) : k.name)))), platz);
  }

  const ART = { question: 'Frage', feedback: 'Feedback', bug: 'Fehler' };
  const rueckmeldungen = (d) => {
    const offen = d.feedback.filter((x) => !x.done);
    const zeile = (x) => h('li', { class: 'mit-knopf' }, h('div', null, h('b', null, `${ART[x.kind]} von ${namenZu(d)(x.ref)}`), h('p', { class: 'nachricht' }, x.message), h('small', null, [zeit(x.at), x.info].filter(Boolean).join(', '))),
      aktion(x.done ? 'Wieder öffnen' : 'Erledigt', 'admin_feedback_done', { p_id: x.id, p_done: !x.done }));
    return karte('', offen.length ? `${mehrzahl(offen.length, 'offene Rückmeldung', 'offene Rückmeldungen')}` : 'Keine offenen Rückmeldungen', 'Aus dem Formular in der App. Anhänge stehen nur in der E-Mail an support@smartmemory.app.',
      offen.length ? h('ul', { class: 'liste-schlicht' }, offen.map(zeile)) : null,
      offen.length < d.feedback.length ? h('details', null, h('summary', null, 'Erledigte, noch 30 Tage'), h('ul', { class: 'liste-schlicht' }, d.feedback.filter((x) => x.done).map(zeile))) : null);
  };
  const umfrage = (d) => {
    const laufend = d.surveys.find((x) => x.open);
    return karte('', 'Umfrage in der App', 'Eine Frage an Tester, die zugestimmt haben. Jeder wird höchstens einmal in 30 Tagen gefragt.',
      d.surveys.map((x) => {
        const n = x.answers.length;
        return h('div', { class: 'umfrage' }, h('h3', null, x.question), h('p', { class: 'unter' }, `${x.open ? 'Läuft' : 'Beendet'}, ${mehrzahl(n, 'Antwort', 'Antworten')}${n ? `, im Schnitt ${(x.answers.reduce((s, a) => s + a.score, 0) / n).toLocaleString('de-DE', { maximumFractionDigits: 1 })} von 5` : ''}${x.skipped ? `, ${x.skipped} übersprungen` : ''}`),
          n ? h('ul', { class: 'liste-schlicht' }, x.answers.map((a) => h('li', null, h('b', null, `${namenZu(d)(a.ref)}: ${a.score} von 5`), a.comment ? h('p', { class: 'nachricht' }, a.comment) : null))) : null,
          x.open ? aktion('Umfrage beenden', 'admin_set_survey', { p_question: null }, 'Wirklich beenden?') : null);
      }),
      h('details', null, h('summary', null, 'Neue Frage stellen'), formular((knopf, f) => void tun(knopf, 'admin_set_survey', { p_question: f.frage.value.trim(), p_question_en: f.englisch.value.trim() }),
        h('p', { class: 'unter' }, `Geantwortet wird mit 1 (gar nicht) bis 5 (sehr) und freiem Text.${laufend ? ' Die laufende Umfrage endet damit.' : ''}`),
        feld('Frage', { name: 'frage', maxlength: 200, autocomplete: 'off', placeholder: 'Wie gut findest du Einträge wieder?' }), feld('Auf Englisch (freiwillig)', { name: 'englisch', maxlength: 200, autocomplete: 'off' }), abschicken('Frage stellen'))));
  };
  const testflight = (d) => {
    const t = d.testflight?.[d.days];
    return karte('halb', 'iPhone-App laut TestFlight', t ? `Letzte ${d.days} Tage, alle Tester zusammen, geholt ${vorTagen(d.testflight.fetched, d.as_of)}` : null,
      t ? tabelle(['Sitzungen', 'Abstürze', 'Rückmeldungen'], [[zahl(t.sessions), zahl(t.crashes), zahl(t.feedback)]]) : leer('Noch nicht eingerichtet: Dafür fehlt ein Schlüssel aus App Store Connect.'));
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
        veroeffentlichungen(d),
        karte('halb', 'Weg neuer Konten', 'Wie weit Tester kommen', weg(d)),
        karte('halb', 'Wiederkehr nach Startwoche', `So viele waren in Woche 0 bis 8 nach dem Start da, ${zustimmung(d)}`, d.cohorts.length
          ? tabelle(['Start', 'Konten', ...Array.from({ length: 9 }, (_, i) => String(i))], d.cohorts.map((c) => [datum(c.week), zahl(c.size), ...c.active.map((n) => (n === null ? '' : zahl(n)))]))
          : leer('Gezählt wird ab der Zustimmung eines Testers.')),
      ];
    },
    tester(d) {
      const heute = berlin(new Date(d.as_of));
      const letzte = Array.from({ length: 14 }, (_, i) => tagDavor(heute, 13 - i));
      return [
        wartende(d),
        karte('', mehrzahl(d.accounts.total, 'Konto', 'Konten'), 'Aktivität der letzten 14 Tage, Budget im laufenden Monat', d.testers.length ? tabelle(['Konto', 'Aktiv', 'Einträge', 'Fragen', 'KI-Budget', 'Video-Credits', 'Speicher', 'Zuletzt'], mitNamen(d.testers).map((t) => {
          return [
            [h('b', null, t.consent ? (t.email ?? t.name) : t.name), h('small', null, t.consent ? staende(t.versions, d.newest).join(', ') || t.platforms.map((p) => NAMEN[p]).join(', ') || 'Plattform noch unbekannt' : t.approved ? 'Keine Zustimmung zur Auswertung' : 'Wartet auf die Freischaltung')],
            t.consent ? h('div', { class: 'tage', role: 'img', 'aria-label': `An ${t.days.length} von 14 Tagen aktiv` }, letzte.map((x) => h('i', { class: t.days.includes(x) ? 'an' : null, title: datum(x) }))) : '–',
            t.consent ? zahl(t.entries) : '–', t.consent ? zahl(t.questions) : '–',
            `${prozent(t.cost, t.cost_limit)} % von ${geld(t.cost_limit)}`.replaceAll(' ', '\u00a0'), `${zahl(t.credits)} von ${zahl(t.credit_limit)}`, groesse(t.storage).replace(' ', '\u00a0'),
            t.consent && t.last ? vorTagen(t.last, d.as_of) : '–',
          ];
        }), 'liste') : leer('Noch keine Tester.')),
        verwalten(d),
        karte('halb', 'Protokoll', 'Was du geändert hast, zwölf Monate lang', d.log.length ? h('ul', { class: 'liste-schlicht' }, d.log.map((l) => h('li', null, h('b', null, HANDLUNG[l.action](namenZu(d)(l.ref), l.detail?.replace('.', ','))), h('small', null, zeit(l.at))))) : leer('Noch keine Änderungen.')),
        karte('', 'Einstellungen', d.reports.last ? `Letzte E-Mail am ${zeit(d.reports.last)}` : 'E-Mails gehen an contact@smartmemory.app',
          schalter('Wochenbericht, montags um 7 Uhr', d.reports.weekly, (e) => void tun(e.target, 'admin_set_reports', { p_weekly: e.target.checked, p_alerts: d.reports.alerts })),
          schalter('Warnung bei Fehlern und knappem Budget', d.reports.alerts, (e) => void tun(e.target, 'admin_set_reports', { p_weekly: d.reports.weekly, p_alerts: e.target.checked })),
          schalter('Mein eigenes Konto mitzählen', mitMir, (e) => { mitMir = e.target.checked; void laden(); })),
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
        rueckmeldungen(d),
        umfrage(d),
        karte('', f.length ? 'Einträge mit Problemen' : 'Alle Einträge wurden aufbereitet', 'Alle Konten, nach Grund', f.length ? tabelle(['Grund', 'Einträge', 'Konten'], f.map((x) => [x.name, zahl(x.count), zahl(x.users)])) : null),
        karte('halb', 'Fehler in der App', zustimmung(d), app.length ? balken(app.map((x) => ({ name: x.name, anteil: x.count / Math.max(...app.map((y) => y.count)), wert: zahl(x.count) }))) : leer('Keine gemeldet.')),
        karte('halb', 'Qualität der KI', null, nutzung(d) ? leer(nutzung(d)) : balken([
          { name: 'Fragen ohne Treffer', anteil: k.questions ? k.questions_empty / k.questions : 0, wert: `${k.questions_empty} von ${k.questions}` },
          { name: 'Tags entfernt', anteil: k.tags_removed / Math.max(1, k.tags_removed, k.tags_added), wert: zahl(k.tags_removed) },
          { name: 'Tags ergänzt', anteil: k.tags_added / Math.max(1, k.tags_removed, k.tags_added), wert: zahl(k.tags_added) },
        ])),
        testflight(d),
        karte('halb', 'Benutzte Versionen', zustimmung(d), versionen.length ? tabelle(['Plattform', 'Version', 'Tester', 'Zuletzt'], versionen) : leer('Noch nichts gezählt.')),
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
            h('p', { class: 'stand', role: 'status' }, problem ? 'Aktualisieren hat nicht geklappt. ' : erledigt, `Stand ${uhr} Uhr`, h('button', { type: 'button', onclick: () => void laden() }, 'Aktualisieren'))),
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

if (typeof module !== 'undefined') module.exports = { zugang, start };
else start(document, window);
