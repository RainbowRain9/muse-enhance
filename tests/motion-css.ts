/** Flat view of a stylesheet for cascade contracts: conditional groups are recorded as context, keyframes are skipped. */
export interface CssRule {
  selector: string;
  body: string;
  context: string;
  index: number;
}

export function cssRules(css: string): CssRule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, ''),
    out: CssRule[] = [],
    stack: string[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const prelude = text.slice(i, open).trim().replace(/\s+/g, ' ');
    i = open + 1;
    if (prelude.startsWith('@')) {
      if (!/^@(media|container|supports)\b/.test(prelude)) {
        for (let depth = 1; depth && i < text.length; i++) {
          if (text[i] === '{') depth++;
          else if (text[i] === '}') depth--;
        }
        continue;
      }
      stack.push(prelude);
    } else {
      const close = text.indexOf('}', i);
      out.push({ selector: prelude, body: text.slice(open + 1, close), context: stack.join(' / '), index: out.length });
      i = close + 1;
    }
    while (text[i] === '}') {
      stack.pop();
      i++;
    }
  }
  return out;
}

/** Name of the `animation` shorthand, `''` when the rule sets none. */
export function animationName(body: string): string {
  return /(?:^|[;\s])animation\s*:\s*([^;\s!]+)/.exec(body)?.[1] ?? '';
}

export type Spec = [number, number, number];
export const compareSpec = (a: Spec, b: Spec): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Arguments of the balanced parenthesis group that starts at `from`, split on top-level commas; `end` receives the index just past `)`. */
function groupArgs(s: string, from: number, end: { at: number }): string[] {
  const args: string[] = [];
  let depth = 1,
    part = '',
    level = 0;
  for (let i = from; i < s.length && depth; i++) {
    const c = s[i];
    if (c === '(') {
      depth++;
      level++;
    } else if (c === ')') {
      depth--;
      level--;
    }
    if (!depth) {
      end.at = i + 1;
      break;
    }
    if (c === ',' && !level) {
      args.push(part);
      part = '';
    } else part += c;
  }
  args.push(part);
  return args;
}

/** (ids, classes/attributes/pseudo-classes, types); :is()/:not()/:has() count as their most specific argument, :where() as nothing. */
export function specificity(selector: string): Spec {
  let s = selector.replace(/::[\w-]+(?:\([^)]*\))?/g, '');
  const total: Spec = [0, 0, 0];
  for (let m = /:(is|not|has|where)\(/.exec(s); m; m = /:(is|not|has|where)\(/.exec(s)) {
    const end = { at: 0 },
      args = groupArgs(s, m.index + m[0].length, end);
    const best: Spec =
      m[1] === 'where'
        ? [0, 0, 0]
        : args.map((a) => specificity(a.trim())).reduce((x, y) => (compareSpec(x, y) >= 0 ? x : y));
    for (let k = 0; k < 3; k++) total[k] += best[k];
    s = s.slice(0, m.index) + s.slice(end.at);
  }
  total[0] += (s.match(/#[\w-]+/g) || []).length;
  total[1] += (s.match(/\[[^\]]*\]|\.[\w-]+|:[\w-]+/g) || []).length;
  total[2] += (s.replace(/\[[^\]]*\]|\.[\w-]+|#[\w-]+|:[\w-]+/g, '').match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) || []).length;
  return total;
}

/** Ids of the compound selector a rule actually styles (the last one), so ancestors like `#mcb-settings .panel` are not mistaken for it. */
export function subjectIds(selector: string): string[] {
  let depth = 0,
    cut = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (!depth && /[\s>+~]/.test(c)) cut = i + 1;
  }
  return (selector.slice(cut).match(/#[\w-]+/g) || []).sort();
}
