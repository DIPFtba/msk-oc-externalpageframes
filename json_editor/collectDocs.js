// Nur im Editor verwenden.
// collectDocs(PointAreaExt)  oder  collectDocs(moduleNamespace)
// -> { own: {logs, events, messages}, inherited: {logs, events, messages} }
// Geerbte Einträge tragen zusätzlich `from` (Name der Quelle).
//
// ============================================================================
// Einflüsse auf importierte / geerbte Einträge (alles wird hier zur Laufzeit angewendet,
// weil das Plugin zur Build-Zeit den Inhalt der Kind-/Basisklassen nicht kennt)
// ============================================================================
//
//  Quelle im Code                              Ablage im __docs / children        Wirkung auf
//  ------------------------------------------  ---------------------------------  -----------------------
//  registerChildModule(Kind, changes, exclude) children: { module, changes,       Kind + alles, was über
//                                                 exclude }                       das Kind erreicht wird
//  unregisterChildModule(exclude)              excludeInherited                   alle Superklassen
//  changeChildModule(changes)                  changeInherited                    alle Superklassen
//
// --- exclude / excludeInherited ------------------------------------------------
//  Format:   { logs?: string[], events?: string[], messages?: string[] }
//  Bedeutung: Einträge mit einem dieser Namen werden NICHT übernommen.
//
//  - Abgleich: nur über den Namen (`entry.name`), exakt und case-sensitiv, pro Typ getrennt
//    (ein Log "undo" und eine Message "undo" sind unabhängig). Keine Wildcards, kein Abgleich
//    über `where`: heißt der Eintrag in zwei Klassen gleich, fallen beide weg.
//  - Alle drei Typen (logs, events, messages) können ausgeschlossen werden
//    (anders als changes, das nur für logs und messages gilt).
//  - Reichweite von exclude (registerChildModule, 3. Argument): das Kind und alles, was von
//    dort aus erreicht wird, also dessen Superklassen, dessen eigene children und – bei einem
//    Modul-Namespace – alle exportierten Klassen.
//  - Reichweite von excludeInherited (unregisterChildModule): ab der Basisklasse der aufrufenden
//    Klasse nach oben. Die aufrufende Klasse selbst und ihre eigenen children sind NICHT
//    betroffen (dafür ist exclude am registerChildModule-Aufruf da).
//  - Ausschlüsse sammeln sich entlang des Pfades an (Vereinigung der Namen). Ein weiter
//    unten liegender Ausschluss kann einen weiter oben definierten nie aufheben.
//  - Das Root-Modul (der Wert, der an collectDocs übergeben wird) ist nie von Ausschlüssen
//    betroffen, da noch keiner aktiv ist; seine own-Einträge bleiben immer erhalten.
//  - Reihenfolge: Ausschlüsse werden VOR changes geprüft. Ein ausgeschlossener Eintrag
//    wird nicht erst geändert und dann entfernt, sondern gar nicht berücksichtigt.
//  - Ausschlüsse wirken auf Einträge, die über einen bestimmten Weg erreicht werden. Wird
//    derselbe Eintrag auch über einen anderen Weg ohne Ausschluss erreicht (z. B. dasselbe
//    Modul ist an anderer Stelle ebenfalls Kind), taucht er von dort aus trotzdem auf.
//
// --- changes / changeInherited -------------------------------------------------
//  Format:   { logs?: { name|'*': paramsChange }, messages?: { name|'*': paramsChange } }
//  paramsChange wird mit den params des Eintrags gemergt:
//    Objekt + Objekt -> tief gemergt (Änderung gewinnt)
//    Array  + Array  -> angehängt
//    keine params    -> params = Änderung
//    Typen passen nicht -> Änderung ersetzt die params
//  '*' gilt für alle Namen und wird zuerst angewendet, ein konkreter Name danach.
//  Reichweite wie bei exclude / excludeInherited (siehe oben).
//  Bei mehreren Ebenen gewinnt die Änderung, die näher am Root definiert wurde.
//  changeInherited einer Klasse wirkt "näher am Eintrag" als Änderungen, die weiter oben
//  in der Kette definiert wurden.

const TYPES = ['logs', 'events', 'messages'];
const CHANGE_TYPES = ['logs', 'messages'];
const empty = () => Object.fromEntries(TYPES.map((type) => [type, []]));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Aktive Ausschlüsse beim Durchlaufen: pro Typ eine Menge von Namen.
// Start: nichts ausgeschlossen.
const emptyExcl = () => Object.fromEntries(TYPES.map((type) => [type, new Set()]));

// Neue Ausschluss-Menge = bisherige + zusätzliche Namen ({ logs?, events?, messages? }).
// Es wird eine NEUE Menge erzeugt, die bisherige bleibt unverändert, damit ein Ausschluss
// nur für den Zweig gilt, in dem er definiert wurde (andere Zweige sehen ihn nicht).
const extend = (base, add) =>
  Object.fromEntries(TYPES.map((type) => [type, new Set([...base[type], ...(add?.[type] ?? [])])]));

function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = isObj(out[k]) && isObj(v) ? deepMerge(out[k], v) : v;
  }
  return out;
}

function mergeParams(base, change) {
  if (base === undefined || base === null) return change;
  if (Array.isArray(base) && Array.isArray(change)) return [...base, ...change];
  if (isObj(base) && isObj(change)) return deepMerge(base, change);
  return change; // Typen passen nicht zusammen -> ersetzen
}

// layers: Liste von changes-Objekten, äußerste zuerst. Von innen nach außen anwenden,
// damit die äußere Änderung gewinnt. Das Original-Objekt wird nie verändert.
function applyChanges(type, entry, layers) {
  if (!CHANGE_TYPES.includes(type) || layers.length === 0) return entry;
  const keys = entry.name === '*' ? ['*'] : ['*', entry.name];
  let params = entry.params;
  let changed = false;
  for (let i = layers.length - 1; i >= 0; i--) {
    const byName = layers[i][type];
    if (!byName) continue;
    for (const key of keys) {
      if (Object.hasOwn(byName, key)) {
        params = mergeParams(params, byName[key]);
        changed = true;
      }
    }
  }
  return changed ? { ...entry, params } : entry;
}

function docsOf(src) {
  if (!src || (typeof src !== 'function' && typeof src !== 'object')) return null;
  // hasOwn: static Getter einer Basisklasse nicht fälschlich als "eigene" Doku lesen
  if (Object.hasOwn(src, '__docs')) return src.__docs;
  if (Object.hasOwn(src, '__moduleDocs')) return src.__moduleDocs;
  return null;
}

export function collectDocs(source) {
  const result = { own: empty(), inherited: empty() };
  const added = new Set(); // Duplikate vermeiden (gleicher Eintrag über mehrere Wege erreicht)
  const stack = new Set(); // Schutz vor Zyklen

  // excl:   aktive Ausschlüsse für alles, was ab hier erreicht wird (siehe oben)
  // layers: aktive changes-Schichten, äußerste zuerst
  function walk(src, isRoot, excl, layers) {
    if (!src || stack.has(src)) return;
    stack.add(src);
    try {
      const d = docsOf(src);
      // Ausschlüsse/Änderungen, die für die Superklassen von src gelten
      // (zunächst gleich wie für src selbst; unten um excludeInherited/changeInherited ergänzt)
      let parentExcl = excl;
      let parentLayers = layers;

      if (d) {
        for (const type of TYPES) {
          for (const raw of d.own[type]) {
            // exclude: Eintrag über seinen Namen herausfiltern (vor changes und Duplikat-Prüfung)
            if (excl[type].has(raw.name)) continue;
            const id = `${type}|${d.name}|${raw.where}|${raw.name}`;
            if (added.has(id)) continue;
            added.add(id);
            const entry = applyChanges(type, raw, layers);
            if (isRoot) result.own[type].push(entry);
            else result.inherited[type].push({ ...entry, from: d.name });
          }
        }

        // registerChildModule(Kind, changes, exclude):
        // exclude des Kindes wird zu den bisherigen Ausschlüssen addiert und gilt nur für
        // dieses Kind (und alles darunter), nicht für die Geschwister.
        for (const child of d.children ?? []) {
          walk(
            child.module,
            false,
            extend(excl, child.exclude),
            child.changes ? [...layers, child.changes] : layers
          );
        }

        // unregisterChildModule(...) / changeChildModule(...) gelten nur für die Superklassen
        // (parentExcl / parentLayers werden unten nur an die Basisklasse weitergegeben,
        // nicht an die children von src oben).
        parentExcl = extend(excl, d.excludeInherited);
        // changeInherited liegt "innen" (näher am Eintrag) als bereits aktive Änderungen
        parentLayers = d.changeInherited ? [...layers, d.changeInherited] : layers;
      }

      // Modul-Namespace (import * as x): auch die exportierten Klassen/Funktionen durchsuchen
      if (Object.prototype.toString.call(src) === '[object Module]') {
        Object.values(src).forEach((value) => walk(value, false, excl, layers));
      }

      // extends: Basisklasse automatisch als "geerbt" behandeln
      if (typeof src === 'function') {
        const parent = Object.getPrototypeOf(src);
        if (parent && parent !== Function.prototype) {
          walk(parent, false, parentExcl, parentLayers);
        }
      }
    } finally {
      stack.delete(src);
    }
  }

  walk(source, true, emptyExcl(), []);
  return result;
}