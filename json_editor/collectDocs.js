// Nur im Editor verwenden.
// collectDocs(PointAreaExt)  oder  collectDocs(moduleNamespace)
// -> { own: {logs, events, messages}, inherited: {logs, events, messages} }
// Geerbte Einträge tragen zusätzlich `from` (Name der Quelle).
//
// Ausschlüsse:
//  - registerChildModule(Kind, { logs, events, messages }):
//      children-Eintrag { module, exclude } -> gilt für alles, was über dieses Kind erreicht wird
//  - unregisterChildModule({ logs, events, messages }):
//      excludeInherited im __docs einer Klasse -> gilt für alle Superklassen darüber
//      (nicht für die Klasse selbst und nicht für deren children)

const TYPES = ['logs', 'events', 'messages'];
const empty = () => Object.fromEntries(TYPES.map((type) => [type, []]));
const emptyExcl = () => Object.fromEntries(TYPES.map((type) => [type, new Set()]));

// Neue Ausschluss-Menge = bisherige + zusätzliche Namen ({ logs?, events?, messages? })
const extend = (base, add) =>
  Object.fromEntries(TYPES.map((type) => [type, new Set([...base[type], ...(add?.[type] ?? [])])]));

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

  function walk(src, isRoot, excl) {
    if (!src || stack.has(src)) return;
    stack.add(src);
    try {
      const d = docsOf(src);
      let parentExcl = excl;

      if (d) {
        for (const type of TYPES) {
          for (const entry of d.own[type]) {
            if (excl[type].has(entry.name)) continue;
            const id = `${type}|${d.name}|${entry.where}|${entry.name}`;
            if (added.has(id)) continue;
            added.add(id);
            if (isRoot) result.own[type].push(entry);
            else result.inherited[type].push({ ...entry, from: d.name });
          }
        }

        // registerChildModule(Kind, exclude)
        for (const child of d.children ?? []) {
          walk(child.module, false, extend(excl, child.exclude));
        }

        // unregisterChildModule(...) gilt für die Superklassen
        parentExcl = extend(excl, d.excludeInherited);
      }

      // Modul-Namespace (import * as x): auch die exportierten Klassen/Funktionen durchsuchen
      if (Object.prototype.toString.call(src) === '[object Module]') {
        Object.values(src).forEach((value) => walk(value, false, excl));
      }

      // extends: Basisklasse automatisch als "geerbt" behandeln
      if (typeof src === 'function') {
        const parent = Object.getPrototypeOf(src);
        if (parent && parent !== Function.prototype) walk(parent, false, parentExcl);
      }
    } finally {
      stack.delete(src);
    }
  }

  walk(source, true, emptyExcl());
  return result;
}