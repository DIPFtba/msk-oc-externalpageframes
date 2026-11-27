import path from 'node:path';

/**
 * Sammelt registerLog / registerEvent / registerMessage / registerChildModule /
 * unregisterChildModule / changeChildModule zur Build-Zeit, entfernt die Aufrufe und
 * hängt (nur wenn enabled !== false) die Daten an die umgebende Klasse
 * (static get __docs) bzw. das Modul (export const __moduleDocs).
 *
 * registerChildModule(Modul, changes?, exclude?)
 *   changes (2. Argument, optional): ändert/erweitert die Parameter importierter Einträge
 *     { logs: { logName: { ...params }, '*': { ...params } },
 *       messages: { msgName: { ...params } | [ ...params ] } }
 *     Der Wert wird zur Laufzeit mit den params des Eintrags gemergt.
 *     Der Name '*' gilt für alle Einträge des jeweiligen Typs.
 *   exclude (3. Argument, optional): { logs: [...], events: [...], messages: [...] }
 *     Namen, die NICHT übernommen werden sollen.
 *   Abgelegt als { module, changes?, exclude? } im children-Array.
 *   Für nur exclude: registerChildModule(Modul, undefined, { ... })
 *
 * Für GEERBTE Klassen (nur innerhalb einer Klasse mit "extends" erlaubt):
 *   unregisterChildModule({ logs: [...], events: [...], messages: [...] })
 *     Entspricht dem exclude-Argument von registerChildModule, aber für die Superklassen.
 *     Abgelegt als excludeInherited im __docs der Klasse.
 *   changeChildModule({ logs: { name|'*': ... }, messages: { name|'*': ... } })
 *     Entspricht dem changes-Argument von registerChildModule, aber für die Superklassen.
 *     Abgelegt als changeInherited im __docs der Klasse.
 *   Beides gilt für alle Klassen oberhalb der aufrufenden Klasse (nicht für die Klasse
 *   selbst und nicht für deren children). Angewendet wird es zur Laufzeit vom
 *   Konsumenten (collectDocs).
 *
 * Optionen: { enabled: boolean (default true), debug: boolean, debugFile: string }
 */

const MARKERS = {
  registerLog: 'logs',
  registerEvent: 'events',
  registerMessage: 'messages',
};
const CHILD = 'registerChildModule';
const UNREGISTER = 'unregisterChildModule';
const CHANGE = 'changeChildModule';
const EXCLUDE_KEYS = ['logs', 'events', 'messages'];
const CHANGE_KEYS = ['logs', 'messages']; // Events haben keine params

const isMarker = (name) =>
  Object.hasOwn(MARKERS, name) || name === CHILD || name === UNREGISTER || name === CHANGE;
const emptyBucket = () => ({ logs: [], events: [], messages: [] });
const hasEntries = (b) => b.logs.length + b.events.length + b.messages.length > 0;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = isObj(out[k]) && isObj(v) ? deepMerge(out[k], v) : v;
  }
  return out;
}

// Zwei Änderungen für denselben Namen zusammenführen (spätere gewinnt)
function combineChange(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  if (isObj(a) && isObj(b)) return deepMerge(a, b);
  return b;
}

export default function staticCollectorPlugin({ types: t }) {
  // Aufruf entfernen, ohne die Syntax zu zerstören (z. B. Arrow-Body)
  function drop(p) {
    if (p.parentPath.isExpressionStatement()) p.parentPath.remove();
    else p.replaceWith(t.unaryExpression('void', t.numericLiteral(0)));
  }

  function keyName(key) {
    if (!key) return '?';
    if (t.isIdentifier(key)) return key.name;
    if (t.isPrivateName(key)) return `#${key.id.name}`;
    if (t.isStringLiteral(key) || t.isNumericLiteral(key)) return String(key.value);
    return '[computed]';
  }

  function classNameOf(cls) {
    if (cls.node.id) return cls.node.id.name;
    if (cls.parentPath.isVariableDeclarator() && t.isIdentifier(cls.parent.id)) {
      return cls.parent.id.name;
    }
    return 'anonymous';
  }

  // Lesbare Herkunft: "Klasse#methode", "Klasse.statischeMethode", "funktionsname"
  function whereOf(p, cls) {
    if (cls) {
      const name = classNameOf(cls);
      const member = p.findParent((x) => x.parent === cls.node.body);
      if (!member) return name;
      const key = member.isStaticBlock() ? 'static' : keyName(member.node.key);
      const sep = member.isStaticBlock() || member.node.static ? '.' : '#';
      return `${name}${sep}${key}`;
    }
    for (
      let fn = p.findParent((x) => x.isFunction());
      fn;
      fn = fn.findParent((x) => x.isFunction())
    ) {
      if (fn.node.id) return fn.node.id.name;
      if (fn.parentPath.isVariableDeclarator() && t.isIdentifier(fn.parent.id)) {
        return fn.parent.id.name;
      }
    }
    return '(module)';
  }

  // { name, changes?, exclude? } -> { module: Bezeichner, changes?: {...}, exclude?: {...} }
  function childNode(child) {
    const props = [t.objectProperty(t.identifier('module'), t.identifier(child.name))];
    if (child.changes) {
      props.push(t.objectProperty(t.identifier('changes'), t.valueToNode(child.changes)));
    }
    if (child.exclude) {
      props.push(t.objectProperty(t.identifier('exclude'), t.valueToNode(child.exclude)));
    }
    return t.objectExpression(props);
  }

  // Fügt Ausschlüsse (ohne Duplikate) in ein Ziel-Objekt { logs?, events?, messages? } ein
  function mergeExclude(target, exclude) {
    for (const key of EXCLUDE_KEYS) {
      if (!exclude[key]) continue;
      target[key] = [...new Set([...(target[key] ?? []), ...exclude[key]])];
    }
  }

  // Fügt Änderungen { logs?, messages? } in ein Ziel-Objekt ein (mehrere Aufrufe pro Klasse)
  function mergeChanges(target, changes) {
    for (const key of CHANGE_KEYS) {
      if (!changes[key]) continue;
      const into = (target[key] ??= {});
      for (const [name, change] of Object.entries(changes[key])) {
        into[name] = Object.hasOwn(into, name) ? combineChange(into[name], change) : change;
      }
    }
  }

  return {
    name: 'static-collector',
    visitor: {
      // Alles in Program.enter: läuft VOR Klassen-Transformationen anderer Plugins.
      Program(programPath, state) {
        const enabled = state.opts.enabled !== false;
        const debug = state.opts.debug === true;
        const file = path.relative(process.cwd(), state.filename || 'unknown');

        // debugFile: optionaler Teilstring, um die Ausgabe auf bestimmte Dateien zu beschränken
        const debugFile =
          typeof state.opts.debugFile === 'string' ? file.includes(state.opts.debugFile) : true;
        const log = (msg) => {
          if (debug && debugFile) console.log(`[static-collector] ${msg}`);
        };
        log(`Verarbeite ${file} (enabled=${enabled})`);

        const moduleDocs = { own: emptyBucket(), children: [] };
        // class node -> { cls, name, own, children, excludeInherited, changeInherited }
        const classDocs = new Map();

        const warn = (p, msg) =>
          console.warn(`[static-collector] ${file}:${p.node.loc?.start.line ?? '?'} ${msg}`);

        // Liest und validiert ein Ausschluss-Objekt { logs?, events?, messages? }
        // (3. Argument von registerChildModule bzw. Argument von unregisterChildModule).
        // null/undefined gelten als "nicht angegeben".
        // Rückgabe: { logs?, events?, messages? } (nur nicht-leere Listen) oder null
        function parseExclude(p, argPath, fnName, argLabel) {
          if (!argPath) return null;
          const r = argPath.evaluate();
          if (r.confident && (r.value === null || r.value === undefined)) return null;
          if (!r.confident || !isObj(r.value)) {
            warn(p, `${argLabel} von ${fnName} muss ein statisches Objekt sein – ignoriert.`);
            return null;
          }

          const exclude = {};
          for (const [key, value] of Object.entries(r.value)) {
            if (!EXCLUDE_KEYS.includes(key)) {
              warn(
                p,
                `Unbekannter Schlüssel '${key}' in den Ausschlüssen von ${fnName} ` +
                  `(erlaubt: ${EXCLUDE_KEYS.join(', ')}) – ignoriert.`
              );
              continue;
            }
            if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) {
              warn(p, `'${key}' muss ein Array aus Strings sein – ignoriert.`);
              continue;
            }
            if (value.length > 0) exclude[key] = value;
          }
          return Object.keys(exclude).length > 0 ? exclude : null;
        }

        // Liest und validiert ein Änderungs-Objekt
        // (2. Argument von registerChildModule bzw. Argument von changeChildModule):
        // { logs: { name|'*': paramsChange }, messages: { name|'*': paramsChange } }
        // paramsChange: Objekt (wird in Objekt-params gemergt) oder Array (an Array-params angehängt)
        // Rückgabe: Objekt mit nur gültigen, nicht-leeren Teilen oder null
        function parseChanges(p, argPath, fnName, argLabel) {
          if (!argPath) return null;
          const r = argPath.evaluate();
          if (r.confident && (r.value === null || r.value === undefined)) return null;
          if (!r.confident || !isObj(r.value)) {
            warn(
              p,
              `${argLabel} von ${fnName} (Änderungen) muss ein statisches Objekt sein – ignoriert.` +
                (fnName === CHILD ? ' (Ausschlüsse sind das dritte Argument.)' : '')
            );
            return null;
          }

          const changes = {};
          for (const [key, byName] of Object.entries(r.value)) {
            if (!CHANGE_KEYS.includes(key)) {
              warn(
                p,
                `Unbekannter Schlüssel '${key}' in den Änderungen von ${fnName} ` +
                  `(erlaubt: ${CHANGE_KEYS.join(', ')}) – ignoriert.`
              );
              continue;
            }
            if (!isObj(byName)) {
              warn(
                p,
                `'${key}' muss ein Objekt { name: params } sein – ignoriert. ` +
                  '(Ausschluss-Listen gehören in exclude bzw. unregisterChildModule.)'
              );
              continue;
            }
            const valid = {};
            for (const [name, change] of Object.entries(byName)) {
              if (!isObj(change) && !Array.isArray(change)) {
                warn(p, `Änderung für '${key}.${name}' muss ein Objekt oder Array sein – ignoriert.`);
                continue;
              }
              valid[name] = change;
            }
            if (Object.keys(valid).length > 0) changes[key] = valid;
          }
          return Object.keys(changes).length > 0 ? changes : null;
        }

        programPath.traverse({
          // Imports der Marker-Funktionen entfernen (sie existieren im Build nicht mehr)
          ImportDeclaration(p) {
            const had = p.node.specifiers.length > 0;
            p.get('specifiers').forEach((s) => {
              if (s.isImportSpecifier() && isMarker(s.node.local.name)) s.remove();
            });
            if (had && p.node && p.node.specifiers.length === 0) p.remove();
          },

          CallExpression(p) {
            const { callee } = p.node;
            if (!t.isIdentifier(callee)) return;
            const line = p.node.loc?.start.line ?? '?';

            if (!isMarker(callee.name)) {
              // Hinweis auf Tippfehler / Umbenennungen (z. B. registerChildMOdule, registerLog$1)
              if (/^(un)?register|ChildModule$/i.test(callee.name)) {
                log(
                  `  Zeile ${line}: '${callee.name}()' wird NICHT erkannt ` +
                    `(erwartet: ${[...Object.keys(MARKERS), CHILD, UNREGISTER, CHANGE].join(', ')})`
                );
              }
              return;
            }

            log(`  Zeile ${line}: ${callee.name}() gefunden`);
            if (enabled) collect(p, callee.name);
            else log('    enabled=false -> Aufruf wird nur entfernt');
            drop(p);
          },
        });

        // unregisterChildModule / changeChildModule sind nur in Klassen mit extends sinnvoll
        function inheritedAllowed(p, cls, fnName) {
          if (!cls) {
            warn(p, `${fnName} ist nur innerhalb einer Klasse erlaubt – ignoriert.`);
            return false;
          }
          if (!cls.node.superClass) {
            warn(p, `${fnName} in Klasse '${classNameOf(cls)}' ohne 'extends' – ignoriert.`);
            return false;
          }
          return true;
        }

        function collect(p, calleeName) {
          const cls = p.findParent((x) => x.isClass());
          let target = moduleDocs;
          if (cls) {
            if (!classDocs.has(cls.node)) {
              classDocs.set(cls.node, {
                cls,
                name: classNameOf(cls),
                own: emptyBucket(),
                children: [],
                excludeInherited: {},
                changeInherited: {},
              });
            }
            target = classDocs.get(cls.node);
          }

          // --- Geerbte Daten ausschließen ---
          if (calleeName === UNREGISTER) {
            if (!inheritedAllowed(p, cls, UNREGISTER)) return;
            const [excludeArg] = p.get('arguments');
            if (!excludeArg) {
              warn(
                p,
                'unregisterChildModule erwartet ein Objekt { logs, events, messages } – ignoriert.'
              );
              return;
            }
            const exclude = parseExclude(p, excludeArg, UNREGISTER, 'Das Argument');
            if (exclude) {
              mergeExclude(target.excludeInherited, exclude);
              log(
                `    -> geerbte Daten ausgeschlossen bei Klasse ${classNameOf(cls)}: ` +
                  JSON.stringify(exclude)
              );
            }
            return;
          }

          // --- Geerbte Daten ändern ---
          if (calleeName === CHANGE) {
            if (!inheritedAllowed(p, cls, CHANGE)) return;
            const [changesArg] = p.get('arguments');
            if (!changesArg) {
              warn(p, 'changeChildModule erwartet ein Objekt { logs, messages } – ignoriert.');
              return;
            }
            const changes = parseChanges(p, changesArg, CHANGE, 'Das Argument');
            if (changes) {
              mergeChanges(target.changeInherited, changes);
              log(
                `    -> geerbte Daten geändert bei Klasse ${classNameOf(cls)}: ` +
                  JSON.stringify(changes)
              );
            }
            return;
          }

          // --- Kind-Modul ---
          if (calleeName === CHILD) {
            const [moduleArg, changesArg, excludeArg] = p.get('arguments');
            const arg = moduleArg?.node;
            const scope = cls ? cls.scope : programPath.scope;
            if (!t.isIdentifier(arg)) {
              warn(p, 'registerChildModule erwartet einen Bezeichner – ignoriert.');
            } else if (!scope.hasBinding(arg.name)) {
              warn(p, `'${arg.name}' ist im Geltungsbereich nicht erreichbar – ignoriert.`);
            } else {
              const changes = parseChanges(p, changesArg, CHILD, 'Das zweite Argument');
              const exclude = parseExclude(p, excludeArg, CHILD, 'Das dritte Argument');
              const child = { name: arg.name };
              if (changes) child.changes = changes;
              if (exclude) child.exclude = exclude;
              target.children.push(child);
              log(
                `    -> Kind '${arg.name}' eingetragen bei ` +
                  `${cls ? `Klasse ${classNameOf(cls)}` : 'Modul'}` +
                  (changes ? ` (changes: ${JSON.stringify(changes)})` : '') +
                  (exclude ? ` (exclude: ${JSON.stringify(exclude)})` : '')
              );
            }
            return;
          }

          // --- Log / Event / Message ---
          const [nameArg, descrArg, paramsArg] = p.get('arguments');
          const nameEval = nameArg?.evaluate();
          if (!nameEval?.confident) {
            warn(
              p,
              `Erstes Argument (name) von ${calleeName} nicht statisch auswertbar – ignoriert.`
            );
            return;
          }

          const entry = { name: nameEval.value, where: whereOf(p, cls) };

          // 2. Argument -> descr, 3. Argument -> params (jeweils optional)
          for (const [argPath, field] of [
            [descrArg, 'descr'],
            [paramsArg, 'params'],
          ]) {
            if (!argPath) continue;
            const r = argPath.evaluate();
            if (r.confident) entry[field] = r.value;
            else
              warn(p, `Argument '${field}' von ${calleeName} nicht statisch auswertbar – ignoriert.`);
          }
          target.own[MARKERS[calleeName]].push(entry);

          log(`    -> ${MARKERS[calleeName]}: ${JSON.stringify(entry)}`);
        }

        log(
          `  Zusammenfassung: ${classDocs.size} Klasse(n) mit Einträgen, ` +
            `Modul-Ebene: ${hasEntries(moduleDocs.own) || moduleDocs.children.length ? 'ja' : 'nein'}`
        );

        if (!enabled) return;

        // Klassen: static get __docs() {
        //   return { name, own, children, excludeInherited?, changeInherited? }
        // }
        for (const {
          cls,
          name,
          own,
          children,
          excludeInherited,
          changeInherited,
        } of classDocs.values()) {
          const hasExcludeInherited = Object.keys(excludeInherited).length > 0;
          const hasChangeInherited = Object.keys(changeInherited).length > 0;
          if (
            !hasEntries(own) &&
            children.length === 0 &&
            !hasExcludeInherited &&
            !hasChangeInherited
          ) {
            continue;
          }

          const props = [
            t.objectProperty(t.identifier('name'), t.stringLiteral(name)),
            t.objectProperty(t.identifier('own'), t.valueToNode(own)),
            t.objectProperty(t.identifier('children'), t.arrayExpression(children.map(childNode))),
          ];
          if (hasExcludeInherited) {
            props.push(
              t.objectProperty(t.identifier('excludeInherited'), t.valueToNode(excludeInherited))
            );
          }
          if (hasChangeInherited) {
            props.push(
              t.objectProperty(t.identifier('changeInherited'), t.valueToNode(changeInherited))
            );
          }

          const getter = t.classMethod(
            'get',
            t.identifier('__docs'),
            [],
            t.blockStatement([t.returnStatement(t.objectExpression(props))]),
            false, // computed
            true // static
          );
          cls.get('body').pushContainer('body', getter);
          log(`  static get __docs() in Klasse '${name}' eingefügt`);
        }

        // Modul-Ebene: export const __moduleDocs = { name, own, get children() {...} }
        if (hasEntries(moduleDocs.own) || moduleDocs.children.length > 0) {
          const decl = t.exportNamedDeclaration(
            t.variableDeclaration('const', [
              t.variableDeclarator(
                t.identifier('__moduleDocs'),
                t.objectExpression([
                  t.objectProperty(t.identifier('name'), t.stringLiteral(path.basename(file))),
                  t.objectProperty(t.identifier('own'), t.valueToNode(moduleDocs.own)),
                  t.objectMethod(
                    'get',
                    t.identifier('children'),
                    [],
                    t.blockStatement([
                      t.returnStatement(t.arrayExpression(moduleDocs.children.map(childNode))),
                    ])
                  ),
                ])
              ),
            ])
          );
          programPath.pushContainer('body', decl);
          log('  export const __moduleDocs eingefügt');
        }
      },
    },
  };
}
