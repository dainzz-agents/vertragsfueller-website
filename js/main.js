// Vertragsfüller – Werbeseite. Keine Bibliotheken, keine Netzzugriffe.
(function () {
  'use strict';

  const $ = (sel, wurzel) => (wurzel || document).querySelector(sel);
  const $$ = (sel, wurzel) => Array.from((wurzel || document).querySelectorAll(sel));
  const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hatIO = 'IntersectionObserver' in window;

  // ───────── Erfundene Beispieldaten ─────────
  const KUNDEN = [
    { anrede: 'Frau', vorname: 'Anna', nachname: 'Beispiel', strasse: 'Lindenweg 5', plz: '12345', ort: 'Beispielstadt',
      kundennummer: '200001', vertragsnummer: 'V-2026-0101', zaehler: '1ESY1160999999', tarif: 'Öko Plus',
      lieferbeginn: '01.03.2027', abschlag: '88,50', iban: 'DE02120300000000202051', bank: 'Beispielbank',
      lastschrift: true, papier: false },
    { anrede: 'Herr', vorname: 'Jonas', nachname: 'Probe', strasse: 'Am Markt 2b', plz: '12345', ort: 'Beispielstadt',
      kundennummer: '200002', vertragsnummer: 'V-2026-0102', zaehler: '1EMH0011111111', tarif: 'Öko Basis',
      lieferbeginn: '01.04.2027', abschlag: '61,00', iban: 'DE89370400440532013000', bank: 'Musterbank',
      lastschrift: true, papier: true },
    { anrede: 'Frau', vorname: 'Maria', nachname: 'Muster', strasse: 'Mühlenstraße 18', plz: '12349', ort: 'Musterdorf',
      kundennummer: '200003', vertragsnummer: 'V-2026-0103', zaehler: '1ITR0098765432', tarif: 'Gewerbe',
      lieferbeginn: '15.04.2027', abschlag: '240,00', iban: 'DE75512108001245126199', bank: 'Beispielbank',
      lastschrift: true, papier: false }
  ];

  const EINFUEGE_BEISPIEL = [
    'Anrede: Herr', 'Vorname: Paul', 'Nachname: Sommer', 'Straße: Gartenstraße 12', 'PLZ: 12345',
    'Ort: Beispielstadt', 'Kundennummer: 200004', 'Vertragsnummer: V-2026-0104', 'Zählernummer: 1EMH0022222222',
    'Tarif: Öko Basis', 'Lieferbeginn: 2027-05-01', 'Abschlag: 72,00', 'IBAN: DE02500105170137075030',
    'Bank: Musterbank', 'Lastschrift: ja'
  ].join('\n');

  const NAMEN = {
    anrede: 'Anrede', vorname: 'Vorname', nachname: 'Nachname', strasse: 'Straße', plz: 'PLZ', ort: 'Ort',
    kundennummer: 'Kundennummer', vertragsnummer: 'Vertragsnummer', zaehler: 'Zählernummer', tarif: 'Tarif',
    lieferbeginn: 'Lieferbeginn', abschlag: 'Abschlag', kontoinhaber: 'Kontoinhaber', iban: 'IBAN', bank: 'Bank',
    plz_ort: 'PLZ und Ort'
  };

  // ───────── Kleine Helfer ─────────
  function ibanRoh(wert) { return String(wert || '').replace(/\s+/g, '').toUpperCase(); }
  function ibanLesbar(wert) { return ibanRoh(wert).replace(/(.{4})/g, '$1 ').trim(); }
  function ibanGueltig(wert) {
    const s = ibanRoh(wert);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
    if (s.slice(0, 2) === 'DE' && s.length !== 22) return false;
    const umgestellt = s.slice(4) + s.slice(0, 4);
    let rest = 0;
    for (const zeichen of umgestellt) {
      const teil = /\d/.test(zeichen) ? zeichen : String(zeichen.charCodeAt(0) - 55);
      for (const ziffer of teil) rest = (rest * 10 + Number(ziffer)) % 97;
    }
    return rest === 1;
  }
  function datumDeutsch(wert) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(wert || '').trim());
    return m ? m[3] + '.' + m[2] + '.' + m[1] : String(wert || '').trim();
  }
  function heute() {
    return new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  function zahlText(wert, stellen) {
    return wert.toLocaleString('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: 0 });
  }

  // Aus einem Datensatz die Werte für alle Felder beider Dokumente ableiten
  function werte(k) {
    const tag = heute();
    const name = [k.vorname, k.nachname].filter(Boolean).join(' ');
    return {
      anrede: k.anrede, vorname: k.vorname, nachname: k.nachname, strasse: k.strasse, plz: k.plz, ort: k.ort,
      kundennummer: k.kundennummer, vertragsnummer: k.vertragsnummer, zaehler: k.zaehler, tarif: k.tarif,
      lieferbeginn: datumDeutsch(k.lieferbeginn), abschlag: k.abschlag, lastschrift: !!k.lastschrift,
      papier: !!k.papier, kontoinhaber: name, iban: ibanLesbar(k.iban), bank: k.bank,
      plz_ort: [k.plz, k.ort].filter(Boolean).join(' '), datum: tag, ort_datum: 'Beispielstadt, ' + tag
    };
  }

  // ───────── Dokument-Nachbildungen ─────────
  function blattBauen(platz) {
    const vorlage = document.getElementById('tpl-' + platz.dataset.doc);
    const papier = vorlage.content.firstElementChild.cloneNode(true);
    if (platz.hasAttribute('data-kurz')) {
      papier.classList.add('seite--kurz');
      $$('[data-lang]', papier).forEach((el) => el.remove());
    }
    platz.appendChild(papier);
    const felder = $$('.f', papier);
    felder.forEach(feldLeeren);
    return { platz, papier, felder };
  }
  const istHaken = (f) => f.dataset.art === 'haken';
  function feldLeeren(f) {
    f.classList.remove('blitz');
    f.dataset.zustand = 'leer';
    if (istHaken(f)) { f.dataset.wert = 'nein'; return; }
    f.textContent = f.dataset.ph || '';
  }
  function blitzen(f) {
    f.classList.remove('blitz');
    void f.offsetWidth; // Animation neu starten
    f.classList.add('blitz');
  }
  function feldSetzen(f, wert, mitBlitz) {
    if (istHaken(f)) {
      f.dataset.wert = wert ? 'ja' : 'nein';
      f.dataset.zustand = 'voll';
    } else {
      const text = String(wert == null ? '' : wert);
      f.textContent = text;
      f.dataset.zustand = text ? 'voll' : 'fehlt';
    }
    if (mitBlitz) blitzen(f);
  }

  // Abläufe, die sich anhalten und abbrechen lassen
  function ablauf() {
    let lauf = 0;
    const a = {
      angehalten: false,
      ausserSicht: false,
      neu() { lauf += 1; return lauf; },
      gilt(id) { return id === lauf; },
      async warte(ms, id) {
        if (!ruhig && ms > 0) await new Promise((fertig) => setTimeout(fertig, ms));
        while ((a.angehalten || a.ausserSicht) && id === lauf) await new Promise((fertig) => setTimeout(fertig, 150));
        return id === lauf;
      }
    };
    return a;
  }
  // Mehrere Felder gleichzeitig Zeichen für Zeichen füllen
  async function tippen(felder, text, ms, a, id, jeZeichen) {
    text = String(text == null ? '' : text);
    if (ruhig || !text) {
      felder.forEach((f) => feldSetzen(f, text, false));
      if (jeZeichen) for (let i = 0; i < text.length; i += 1) jeZeichen();
      return a.gilt(id);
    }
    felder.forEach((f) => { f.dataset.zustand = 'tippt'; f.textContent = ''; });
    for (let i = 1; i <= text.length; i += 1) {
      felder.forEach((f) => { f.textContent = text.slice(0, i); });
      if (jeZeichen) jeZeichen();
      if (!(await a.warte(ms, id))) return false;
    }
    felder.forEach((f) => { f.dataset.zustand = 'voll'; blitzen(f); });
    return true;
  }
  function beiSicht(element, anteil, rueckruf, einmal) {
    if (!hatIO) { rueckruf(true); return; }
    const io = new IntersectionObserver((eintraege) => {
      eintraege.forEach((e) => {
        rueckruf(e.isIntersecting);
        if (e.isIntersecting && einmal) io.disconnect();
      });
    }, { threshold: anteil });
    io.observe(element);
  }

  // ───────── Ansicht hell / dunkel ─────────
  (function thema() {
    const knopf = $('#thema');
    if (!knopf) return;
    knopf.addEventListener('click', () => {
      const wurzel = document.documentElement;
      const jetztDunkel = wurzel.dataset.thema
        ? wurzel.dataset.thema === 'dunkel'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      const neu = jetztDunkel ? 'hell' : 'dunkel';
      wurzel.dataset.thema = neu;
      try { localStorage.setItem('vf-thema', neu); } catch (e) { /* dann eben nur für diesen Besuch */ }
    });
  })();

  // ───────── Start: das Formular, das sich selbst ausfüllt ─────────
  (function buehne() {
    const feld = $('#buehne');
    if (!feld) return;
    const blaetter = $$('.blatt', feld).map(blattBauen);
    const alleFelder = blaetter.flatMap((b) => b.felder);
    const stempel = $('#stempel-start');
    const zeilen = {};
    $$('#quelle [data-q]').forEach((z) => { zeilen[z.dataset.q] = z; });
    const felderZu = (schluessel) => alleFelder.filter((f) => f.dataset.f === schluessel);
    const GRUPPEN = [
      ['name', ['anrede', 'vorname', 'nachname']],
      ['anschrift', ['strasse', 'plz', 'ort']],
      ['tarif', ['zaehler', 'tarif', 'lieferbeginn', 'abschlag']],
      ['iban', ['lastschrift', 'kontoinhaber', 'iban']],
      [null, ['datum', 'vertragsnummer']]
    ];
    function quelleZeigen(k) {
      const w = werte(k);
      $('dd', zeilen.name).textContent = w.kontoinhaber;
      $('dd', zeilen.anschrift).textContent = k.strasse + ', ' + w.plz_ort;
      $('dd', zeilen.tarif).textContent = k.tarif + ' ab ' + w.lieferbeginn;
      $('dd', zeilen.iban).textContent = w.iban;
    }

    if (ruhig) { // Standbild: fertig ausgefüllt
      const w = werte(KUNDEN[0]);
      quelleZeigen(KUNDEN[0]);
      alleFelder.forEach((f) => feldSetzen(f, w[f.dataset.f], false));
      stempel.classList.add('gesetzt');
      return;
    }

    const a = ablauf();
    async function schleife(id) {
      let nr = 0;
      while (a.gilt(id)) {
        const k = KUNDEN[nr % KUNDEN.length];
        const w = werte(k);
        stempel.classList.remove('gesetzt');
        alleFelder.forEach(feldLeeren);
        quelleZeigen(k);
        if (!(await a.warte(1100, id))) return;
        for (const [zeile, schluessel] of GRUPPEN) {
          if (zeile) zeilen[zeile].classList.add('aktiv');
          for (const s of schluessel) {
            const ziel = felderZu(s);
            if (!ziel.length) continue;
            if (istHaken(ziel[0])) ziel.forEach((f) => feldSetzen(f, w[s], true));
            else if (!(await tippen(ziel, w[s], 24, a, id))) return;
            if (!(await a.warte(130, id))) return;
          }
          if (zeile) zeilen[zeile].classList.remove('aktiv');
        }
        stempel.classList.add('gesetzt');
        if (!(await a.warte(4200, id))) return;
        nr += 1;
      }
    }

    const pause = $('#buehne-pause');
    pause.hidden = false;
    pause.addEventListener('click', () => {
      a.angehalten = !a.angehalten;
      $('span', pause).textContent = a.angehalten ? 'Weiter abspielen' : 'Bewegung anhalten';
      $('use', pause).setAttribute('href', a.angehalten ? '#i-start' : '#i-pause');
    });
    beiSicht(feld, 0.15, (sichtbar) => { a.ausserSicht = !sichtbar; });
    schleife(a.neu());
  })();

  // ───────── Vergleich: von Hand gegen ein Klick ─────────
  (function vergleich() {
    const feld = $('#rennen');
    if (!feld) return;
    const hand = blattBauen($('.bahn--hand .blatt', feld));
    const tool = blattBauen($('.bahn--tool .blatt', feld));
    const gesamt = hand.felder.length;
    $$('.z-gesamt', feld).forEach((el) => { el.textContent = gesamt; });
    const zHandTasten = $('#z-hand-tasten'), zHandFelder = $('#z-hand-felder');
    const zToolKlicks = $('#z-tool-klicks'), zToolFelder = $('#z-tool-felder');
    const bHand = $('#b-hand'), bTool = $('#b-tool');
    [bHand, bTool].forEach((reihe) => { // je Feld ein Kästchen
      for (let i = 0; i < gesamt; i += 1) reihe.appendChild(document.createElement('i'));
    });
    const ankreuzen = (reihe, n) => Array.from(reihe.children).forEach((k, i) => k.classList.toggle('an', i < n));
    const auchFertig = $('#auch-fertig'), status = $('#rennen-status'), knopf = $('#rennen-start');
    const a = ablauf();
    const w = werte(KUNDEN[0]);
    let lief = false;

    function zuruecksetzen() {
      hand.felder.concat(tool.felder).forEach(feldLeeren);
      zHandTasten.textContent = '0'; zHandFelder.textContent = '0';
      zToolKlicks.textContent = '0'; zToolFelder.textContent = '0';
      ankreuzen(bHand, 0); ankreuzen(bTool, 0);
      auchFertig.classList.remove('da');
      status.textContent = '';
    }

    async function los() {
      const id = a.neu();
      lief = true;
      zuruecksetzen();
      $('span', knopf).textContent = 'Noch einmal ansehen';
      $('use', knopf).setAttribute('href', '#i-nochmal');
      let tasten = 0;
      let toolFertig = false;

      const links = (async () => {
        let n = 0;
        for (const f of hand.felder) {
          if (istHaken(f)) {
            if (!(await a.warte(240, id))) return false;
            feldSetzen(f, w[f.dataset.f], true);
            tasten += 1;
            zHandTasten.textContent = tasten;
          } else if (!(await tippen([f], w[f.dataset.f], 55, a, id, () => { tasten += 1; zHandTasten.textContent = tasten; }))) return false;
          n += 1;
          zHandFelder.textContent = n;
          ankreuzen(bHand, n);
          if (toolFertig && n < gesamt && n % 3 === 0) {
            status.textContent = 'Rechts ist alles fertig. Links fehlen noch ' + (gesamt - n) + ' Felder.';
          }
          if (!(await a.warte(260, id))) return false;
        }
        return true;
      })();

      const rechts = (async () => {
        if (!(await a.warte(900, id))) return false;
        zToolKlicks.textContent = '1';
        let n = 0;
        for (const f of tool.felder) {
          feldSetzen(f, w[f.dataset.f], true);
          n += 1;
          zToolFelder.textContent = n;
          ankreuzen(bTool, n);
          if (!(await a.warte(50, id))) return false;
        }
        auchFertig.classList.add('da');
        toolFertig = true;
        if (!ruhig) status.textContent = 'Rechts ist alles fertig – nach einem Klick. Links wird noch getippt.';
        return true;
      })();

      const [l, r] = await Promise.all([links, rechts]);
      if (l && r && a.gilt(id)) {
        status.textContent = 'Links: ' + tasten + ' Tastenanschläge für ein Dokument. Rechts: 1 Klick für zwei Dokumente.';
      }
    }

    knopf.addEventListener('click', los);
    beiSicht(feld, 0.1, (sichtbar) => { a.ausserSicht = !sichtbar; });
    if (!ruhig && hatIO) beiSicht(feld, 0.3, (sichtbar) => { if (sichtbar && !lief) los(); }, true);
  })();

  // ───────── Feldarten: Vorlage ⇄ ausgefüllt ─────────
  (function arten() {
    const karten = $$('#arten .art');
    if (!karten.length || ruhig || !hatIO) return; // dann stehen Vorlage und Ergebnis einfach nebeneinander
    const zeigen = (karte) => {
      if (!karte.classList.contains('wartet')) return;
      karte.classList.remove('wartet');
      karte.classList.add('gezeigt');
    };
    const io = new IntersectionObserver((eintraege) => {
      eintraege.forEach((e) => { if (e.isIntersecting) { zeigen(e.target); io.unobserve(e.target); } });
    }, { threshold: 0.5 });
    karten.forEach((karte) => {
      const links = karte.getBoundingClientRect().left;
      const spalte = karten.filter((k) => k.offsetTop === karte.offsetTop && k.getBoundingClientRect().left < links).length;
      karte.style.setProperty('--verz', (spalte * 0.25) + 's');
      karte.classList.add('wartet');
      io.observe(karte);
    });
    // Sicherheitsnetz, falls der Beobachter einmal nicht meldet
    let geplant = 0;
    window.addEventListener('scroll', () => {
      if (geplant) return;
      geplant = setTimeout(() => {
        geplant = 0;
        karten.forEach((karte) => { if (karte.getBoundingClientRect().top < window.innerHeight * 0.7) zeigen(karte); });
      }, 300);
    }, { passive: true });
  })();

  // ───────── PDF-Formular, das sich füllt ─────────
  (function pdfSchau() {
    const fenster = $('#pdf-fenster');
    if (!fenster) return;
    const blatt = blattBauen($('.blatt', fenster));
    const stempel = $('#stempel-pdf'), knopf = $('#pdf-nochmal');
    const w = werte(KUNDEN[0]);
    if (ruhig) { // Standbild: fertig ausgefüllt
      blatt.felder.forEach((f) => feldSetzen(f, w[f.dataset.f], false));
      stempel.classList.add('gesetzt');
      return;
    }
    const a = ablauf();
    async function los() {
      const id = a.neu();
      stempel.classList.remove('gesetzt');
      blatt.felder.forEach(feldLeeren);
      if (!(await a.warte(500, id))) return;
      for (const f of blatt.felder) {
        if (istHaken(f)) feldSetzen(f, w[f.dataset.f], true);
        else if (!(await tippen([f], w[f.dataset.f], 22, a, id))) return;
        if (!(await a.warte(160, id))) return;
      }
      stempel.classList.add('gesetzt');
    }
    knopf.hidden = false;
    knopf.addEventListener('click', los);
    beiSicht(fenster, 0.05, (sichtbar) => { a.ausserSicht = !sichtbar; });
    if (hatIO) beiSicht(fenster, 0.35, (sichtbar) => { if (sichtbar) los(); }, true);
    else los();
  })();

  // ───────── Demo ─────────
  (function demo() {
    const feld = $('#demo-feld');
    if (!feld) return;
    const blaetter = $$('.demo-blaetter .blatt', feld).map(blattBauen);
    const alleFelder = blaetter.flatMap((b) => b.felder);
    const form = $('#daten-form');
    const wahl = $('#kunden-wahl');
    const status = $('#demo-status');
    const knopfFuellen = $('#demo-fuellen'), knopfLeeren = $('#demo-leeren');
    const text = $('#einfuege-text');
    const ibanHinweis = $('#iban-hinweis');
    const a = ablauf();
    let gefuellt = false;

    function stempeln(an) { // je Dokument: „Ausgefüllt“ oder, wenn etwas fehlt, „Unvollständig“
      blaetter.forEach((b) => {
        const stempel = $('.stempel--dok', b.platz.parentElement);
        if (!stempel) return;
        const fehlt = b.felder.some((f) => f.dataset.zustand === 'fehlt');
        stempel.textContent = fehlt ? 'Unvollständig' : 'Ausgefüllt';
        stempel.classList.toggle('stempel--mangel', fehlt);
        stempel.classList.toggle('gesetzt', an);
      });
    }

    // Beispielkunden als große Knöpfe
    const kundenKnoepfe = KUNDEN.map((k, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kunde';
      b.setAttribute('aria-pressed', 'false');
      const name = document.createElement('strong');
      name.textContent = k.vorname + ' ' + k.nachname;
      const zusatz = document.createElement('small');
      zusatz.textContent = k.strasse + ', ' + k.ort + ' · ' + k.tarif;
      b.append(name, zusatz);
      b.addEventListener('click', () => { kundeLaden(i); });
      wahl.appendChild(b);
      return b;
    });

    function markiere(nr) {
      kundenKnoepfe.forEach((b, i) => b.setAttribute('aria-pressed', String(i === nr)));
    }
    function auswahlSetzen(select, wert) {
      if (wert && !Array.from(select.options).some((o) => o.value === wert || o.text === wert)) {
        select.add(new Option(wert, wert));
      }
      select.value = wert || '';
    }
    function formSetzen(k) {
      Object.keys(k).forEach((schluessel) => {
        const el = form.elements[schluessel];
        if (!el) return;
        if (el.type === 'checkbox') el.checked = !!k[schluessel];
        else if (el.tagName === 'SELECT') auswahlSetzen(el, k[schluessel]);
        else el.value = schluessel === 'iban' ? ibanLesbar(k[schluessel]) : (k[schluessel] || '');
      });
      ibanPruefen();
    }
    function formLesen() {
      const k = {};
      Array.from(form.elements).forEach((el) => {
        if (!el.name) return;
        k[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
      });
      return k;
    }
    function ibanPruefen() {
      const wert = form.elements.iban.value;
      ibanHinweis.className = 'feld-hinweis';
      if (!ibanRoh(wert)) { ibanHinweis.textContent = ''; return null; }
      const gut = ibanGueltig(wert);
      ibanHinweis.textContent = gut ? 'IBAN ist gültig.' : 'Diese IBAN stimmt nicht. Bitte prüfen.';
      ibanHinweis.classList.add(gut ? 'gut' : 'schlecht');
      return gut;
    }

    function melden() {
      const k = formLesen();
      const leer = [];
      alleFelder.forEach((f) => {
        if (f.dataset.zustand === 'fehlt') {
          const name = NAMEN[f.dataset.f] || f.dataset.f;
          if (!leer.includes(name)) leer.push(name);
        }
      });
      const ibanGut = ibanRoh(k.iban) ? ibanGueltig(k.iban) : null;
      status.className = 'demo-status';
      if (leer.length) {
        status.classList.add('warn');
        status.textContent = 'Noch leer: ' + leer.join(', ') + '. Das richtige Programm fragt an dieser Stelle nach, bevor es die Dateien erstellt.';
      } else if (ibanGut === false) {
        status.classList.add('warn');
        status.textContent = 'Alle Felder sind gefüllt – aber die IBAN stimmt nicht. Das fällt auf, bevor der Vertrag gedruckt wird.';
      } else {
        status.classList.add('gut');
        status.textContent = 'Fertig: ' + alleFelder.length + ' Felder in zwei Dokumenten gefüllt. Die IBAN ist gültig.';
      }
    }

    async function fuellen() {
      const id = a.neu();
      const w = werte(formLesen());
      knopfFuellen.disabled = true;
      status.className = 'demo-status';
      status.textContent = '';
      if (window.innerWidth < 1000) {
        $('.demo-blaetter', feld).scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'start' });
        if (!(await a.warte(450, id))) return;
      }
      stempeln(false);
      alleFelder.forEach(feldLeeren);
      for (const f of alleFelder) {
        feldSetzen(f, w[f.dataset.f], true);
        if (!(await a.warte(70, id))) return;
      }
      gefuellt = true;
      knopfFuellen.disabled = false;
      $('span', knopfFuellen).textContent = 'Noch einmal füllen';
      knopfLeeren.hidden = false;
      stempeln(true);
      melden();
    }
    function nachziehen() { // nach dem ersten Füllen: Änderungen sofort zeigen
      if (!gefuellt) return;
      a.neu();
      knopfFuellen.disabled = false;
      const w = werte(formLesen());
      alleFelder.forEach((f) => {
        const neu = w[f.dataset.f];
        const alt = istHaken(f) ? f.dataset.wert === 'ja' : (f.dataset.zustand === 'fehlt' ? '' : f.textContent);
        if (neu !== alt) feldSetzen(f, neu, true);
      });
      stempeln(true);
      melden();
    }
    function kundeLaden(nr) {
      formSetzen(KUNDEN[nr]);
      markiere(nr);
      nachziehen();
    }

    // Kopierten Text auswerten: Zeilen wie "Nachname: Sommer"
    const BEGRIFFE = {
      anrede: ['anrede'], vorname: ['vorname'], nachname: ['nachname', 'name', 'familienname'],
      strasse: ['straße', 'strasse', 'straße und hausnummer', 'anschrift', 'adresse'],
      plz: ['plz', 'postleitzahl'], ort: ['ort', 'wohnort', 'stadt'],
      kundennummer: ['kundennummer', 'kundennr', 'kunden-nr', 'kd-nr'],
      vertragsnummer: ['vertragsnummer', 'vertragsnr', 'vertrags-nr'],
      zaehler: ['zählernummer', 'zaehlernummer', 'zählernr', 'zähler'],
      tarif: ['tarif', 'produkt'], lieferbeginn: ['lieferbeginn', 'vertragsbeginn', 'beginn'],
      abschlag: ['abschlag'], iban: ['iban'], bank: ['bank', 'kreditinstitut'],
      lastschrift: ['lastschrift', 'sepa-lastschrift', 'sepa'], papier: ['papierrechnung', 'rechnung per post']
    };
    function textAuswerten(roh) {
      const k = {};
      String(roh).split(/\r?\n/).forEach((zeile) => {
        const m = /^\s*([^:=\t]+?)\s*[:=\t]\s*(.*?)\s*$/.exec(zeile);
        if (!m) return;
        const name = m[1].toLowerCase().replace(/\.$/, '');
        const schluessel = Object.keys(BEGRIFFE).find((s) => BEGRIFFE[s].includes(name));
        if (!schluessel || !m[2]) return;
        if (schluessel === 'lastschrift' || schluessel === 'papier') k[schluessel] = /^(ja|x|wahr|true|1)$/i.test(m[2]);
        else if (schluessel === 'lieferbeginn') k[schluessel] = datumDeutsch(m[2]);
        else k[schluessel] = m[2];
      });
      return k;
    }

    text.value = EINFUEGE_BEISPIEL;
    $('#text-uebernehmen').addEventListener('click', () => {
      const k = textAuswerten(text.value);
      const anzahl = Object.keys(k).length;
      status.className = 'demo-status';
      if (!anzahl) {
        status.classList.add('warn');
        status.textContent = 'Im Text wurde nichts erkannt. Schreiben Sie je Zeile zum Beispiel „Nachname: Sommer“.';
        return;
      }
      const leerDatensatz = { anrede: '', vorname: '', nachname: '', strasse: '', plz: '', ort: '', kundennummer: '',
        vertragsnummer: '', zaehler: '', tarif: '', lieferbeginn: '', abschlag: '', iban: '', bank: '',
        lastschrift: false, papier: false };
      formSetzen(Object.assign(leerDatensatz, k));
      markiere(-1);
      if (gefuellt) nachziehen();
      else {
        status.classList.add('gut');
        status.textContent = anzahl + ' Werte erkannt und übernommen. Jetzt „Beide Dokumente füllen“.';
      }
    });

    form.addEventListener('input', (e) => {
      markiere(-1);
      if (e.target.name === 'iban') ibanPruefen();
      nachziehen();
    });
    form.addEventListener('change', (e) => {
      if (e.target.name === 'iban' && ibanGueltig(e.target.value)) e.target.value = ibanLesbar(e.target.value);
      if (e.target.name === 'lieferbeginn') { e.target.value = datumDeutsch(e.target.value); nachziehen(); }
    });
    form.addEventListener('submit', (e) => e.preventDefault());
    knopfFuellen.addEventListener('click', fuellen);
    knopfLeeren.addEventListener('click', () => {
      a.neu();
      gefuellt = false;
      stempeln(false);
      alleFelder.forEach(feldLeeren);
      knopfLeeren.hidden = true;
      knopfFuellen.disabled = false;
      $('span', knopfFuellen).textContent = 'Beide Dokumente füllen';
      status.className = 'demo-status';
      status.textContent = '';
    });

    formSetzen(KUNDEN[0]);
    markiere(0);
  })();

  // ───────── Zeit-Rechner ─────────
  (function rechner() {
    const form = $('#rechner-form');
    if (!form) return;
    const ein = { v: $('#r-vertraege'), h: $('#r-hand'), t: $('#r-tool'), w: $('#r-wochen') };
    const aus = { jahr: $('#e-jahr'), zeile: $('#e-zeile'), weg: $('#e-rechenweg'), vorlesen: $('#e-vorlesen'),
      bHand: $('#vb-hand'), bTool: $('#vb-tool'), wHand: $('#vb-hand-wert'), wTool: $('#vb-tool-wert') };
    let vorleseUhr = 0;

    function lies(el) {
      const zahl = parseFloat(String(el.value).replace(',', '.'));
      if (!isFinite(zahl)) return 0;
      return Math.min(Math.max(zahl, Number(el.min)), Number(el.max));
    }
    function dauer(minuten) {
      const gerundet = Math.round(minuten);
      const std = Math.floor(gerundet / 60), min = gerundet % 60;
      if (!std) return min + ' Min.';
      return std + ' Std.' + (min ? ' ' + min + ' Min.' : '');
    }
    function rechne() {
      const v = lies(ein.v), h = lies(ein.h), t = lies(ein.t), w = lies(ein.w);
      const jeVertrag = h - t;
      const minWoche = v * Math.max(jeVertrag, 0);
      const stdJahr = minWoche * w / 60;
      const handJahr = v * h * w / 60, toolJahr = v * t * w / 60;
      const groesste = Math.max(handJahr, toolJahr, 0.001);

      aus.jahr.textContent = zahlText(stdJahr, stdJahr < 10 ? 1 : 0);
      if (jeVertrag <= 0) {
        aus.zeile.textContent = 'Mit diesen Annahmen spart das Programm keine Zeit. Prüfen Sie die beiden Minuten-Werte.';
      } else {
        aus.zeile.textContent = 'Das sind ' + dauer(minWoche) + ' jede Woche – oder rund ' +
          zahlText(stdJahr / 8, 1) + ' Arbeitstage im Jahr.';
      }
      aus.bHand.style.width = (handJahr / groesste * 100) + '%';
      aus.bTool.style.width = (toolJahr / groesste * 100) + '%';
      aus.wHand.textContent = zahlText(handJahr, 0) + ' Std.';
      aus.wTool.textContent = zahlText(toolJahr, 0) + ' Std.';
      aus.weg.textContent = jeVertrag <= 0
        ? 'Von Hand ' + zahlText(h, 1) + ' Minuten, mit dem Vertragsfüller ' + zahlText(t, 1) + ' Minuten: keine Ersparnis.'
        : zahlText(v, 1) + (v === 1 ? ' Vertrag' : ' Verträge') + ' × (' + zahlText(h, 1) + ' − ' +
          zahlText(t, 1) + ') Minuten × ' + zahlText(w, 0) + ' Wochen = ' + zahlText(minWoche * w, 0) +
          ' Minuten = ' + zahlText(stdJahr, 1) + ' Stunden';

      clearTimeout(vorleseUhr); // Vorlese-Programme erst informieren, wenn der Regler ruht
      vorleseUhr = setTimeout(() => {
        aus.vorlesen.textContent = 'Ergebnis: ' + aus.jahr.textContent + ' Stunden im Jahr. ' + aus.zeile.textContent;
      }, 700);
    }

    $$('input[type="range"]', form).forEach((regler) => {
      const zahl = document.getElementById(regler.dataset.fuer);
      regler.addEventListener('input', () => { zahl.value = regler.value; rechne(); });
      zahl.addEventListener('input', () => { regler.value = lies(zahl); rechne(); });
      zahl.addEventListener('change', () => { zahl.value = lies(zahl); regler.value = zahl.value; rechne(); });
    });
    $$('button[data-schritt]', form).forEach((knopf) => {
      const zahl = document.getElementById(knopf.dataset.fuer);
      knopf.addEventListener('click', () => {
        zahl.value = Math.min(Math.max(lies(zahl) + Number(knopf.dataset.schritt), Number(zahl.min)), Number(zahl.max));
        zahl.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
    form.addEventListener('submit', (e) => e.preventDefault());
    rechne();
  })();

  // ───────── Ideen eingrenzen ─────────
  (function ideen() {
    const filter = $('#ideen-filter'), liste = $('#ideen-liste');
    if (!filter || !liste) return;
    filter.hidden = false;
    const knoepfe = $$('button', filter);
    knoepfe.forEach((k) => k.addEventListener('click', () => {
      knoepfe.forEach((b) => b.setAttribute('aria-pressed', String(b === k)));
      $$('.idee', liste).forEach((idee) => {
        idee.hidden = k.dataset.kat !== 'alle' && idee.dataset.kat !== k.dataset.kat;
        idee.classList.add('da');
      });
    }));
  })();

  // ───────── Link kopieren ─────────
  (function link() {
    const knopf = $('#link-kopieren'), meldung = $('#kopiert');
    if (!knopf) return;
    const adresse = window.location.href.split('#')[0];
    knopf.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(adresse);
        meldung.textContent = 'Link kopiert. Mit Strg + V in eine E-Mail einfügen.';
      } catch (e) {
        meldung.textContent = 'Bitte von Hand kopieren: ' + adresse;
      }
    });
  })();

  // ───────── Sanftes Einblenden beim Scrollen ─────────
  (function einblenden() {
    const schritte = $('.schritte');
    if (ruhig || !hatIO) { if (schritte) schritte.classList.add('da'); return; }
    if (schritte) beiSicht(schritte, 0.4, (sichtbar) => { if (sichtbar) schritte.classList.add('da'); }, true);

    const io = new IntersectionObserver((eintraege) => {
      eintraege.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('da');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    const hoehe = window.innerHeight;
    const versteckt = [];
    $$('.ab-kopf, .gruppe, .idee, .regler, .frage, .weg li, .fakten li, .haus, .aufruf, .pdf-schau, .tabellen-rahmen, .randnotiz').forEach((el) => {
      if (el.getBoundingClientRect().top < hoehe) return; // schon zu sehen: nicht verstecken
      const geschwister = Array.from(el.parentElement.children).indexOf(el);
      el.style.transitionDelay = Math.min(geschwister, 4) * 60 + 'ms';
      el.classList.add('weich');
      versteckt.push(el);
      io.observe(el);
    });
    // Sicherheitsnetz: nichts darf unsichtbar bleiben, auch wenn der Beobachter einmal nicht meldet
    let geplant = 0;
    function nachsehen() {
      geplant = 0;
      const unten = window.innerHeight;
      versteckt.forEach((el) => {
        if (!el.classList.contains('da') && el.getBoundingClientRect().top < unten) el.classList.add('da');
      });
    }
    window.addEventListener('scroll', () => { if (!geplant) geplant = setTimeout(nachsehen, 250); }, { passive: true });
    window.addEventListener('beforeprint', () => versteckt.forEach((el) => el.classList.add('da')));
  })();
})();
