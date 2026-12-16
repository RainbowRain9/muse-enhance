/**
 * Zero-dependency deterministic property-based testing (PBT) engine with shrinking.
 * Uses Mulberry32 PRNG for reproducible runs and greedy shrinking for minimal counterexamples.
 */

export interface Rng {
  next(): number; // [0, 1)
  int(min: number, max: number): number; // inclusive
  bool(): boolean;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    bool: () => next() < 0.5,
  };
}

export interface Arb<T> {
  generate(rng: Rng): T;
  shrink(value: T): Iterable<T>;
}

function* shrinkInt(v: number, min: number): Generator<number> {
  const target = min <= 0 && v >= 0 ? 0 : min;
  if (v === target) return;
  yield target;
  let cur = Math.trunc((v + target) / 2);
  while (cur !== v && cur !== target) {
    yield cur;
    const next = Math.trunc((v + cur) / 2);
    if (next === cur) break;
    cur = next;
  }
}

export const arb = {
  constant<T>(value: T): Arb<T> {
    return { generate: () => value, shrink: function* () {} };
  },

  constantFrom<T>(...values: readonly T[]): Arb<T> {
    return {
      generate: (rng) => values[rng.int(0, values.length - 1)],
      shrink: function* (v) {
        const idx = values.indexOf(v);
        if (idx > 0) yield values[0];
      },
    };
  },

  bool(): Arb<boolean> {
    return {
      generate: (rng) => rng.bool(),
      shrink: function* (v) {
        if (v) yield false;
      },
    };
  },

  int(min: number, max: number): Arb<number> {
    return {
      generate: (rng) => rng.int(min, max),
      shrink: (v) => shrinkInt(v, min),
    };
  },

  float(min: number, max: number): Arb<number> {
    return {
      generate: (rng) => min + rng.next() * (max - min),
      shrink: function* (v) {
        const target = min <= 0 && max >= 0 ? 0 : min;
        if (v !== target) yield target;
        const rounded = Math.round(v * 100) / 100;
        if (rounded !== v && rounded >= min && rounded <= max) yield rounded;
        const trunc = Math.trunc(v);
        if (trunc !== v && trunc >= min && trunc <= max) yield trunc;
      },
    };
  },

  string(opts: { minLength?: number; maxLength?: number; chars?: string } = {}): Arb<string> {
    const minL = opts.minLength ?? 0;
    const maxL = opts.maxLength ?? 24;
    const alphabet = opts.chars ?? 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-=/!?.';
    return {
      generate: (rng) => {
        const len = rng.int(minL, maxL);
        let out = '';
        for (let i = 0; i < len; i++) out += alphabet[rng.int(0, alphabet.length - 1)];
        return out;
      },
      shrink: function* (v) {
        if (v.length > minL) {
          yield v.slice(0, minL);
          const half = Math.max(minL, Math.floor(v.length / 2));
          if (half < v.length) yield v.slice(0, half);
          yield v.slice(0, v.length - 1);
          yield v.slice(1);
        }
      },
    };
  },

  hexColor(): Arb<string> {
    const hex = '0123456789abcdefABCDEF';
    return {
      generate: (rng) => {
        const len = rng.bool() ? 6 : 3;
        let out = '#';
        for (let i = 0; i < len; i++) out += hex[rng.int(0, hex.length - 1)];
        return out;
      },
      shrink: function* (v) {
        if (v !== '#000000') yield '#000000';
        if (v !== '#ffffff') yield '#ffffff';
      },
    };
  },

  rgb(): Arb<[number, number, number]> {
    return arb.tuple(arb.int(0, 255), arb.int(0, 255), arb.int(0, 255));
  },

  oneOf<T>(...arbs: readonly Arb<T>[]): Arb<T> {
    return {
      generate: (rng) => arbs[rng.int(0, arbs.length - 1)].generate(rng),
      shrink: function* (v) {
        for (const a of arbs) {
          for (const s of a.shrink(v)) {
            yield s;
            break;
          }
        }
      },
    };
  },

  array<T>(item: Arb<T>, opts: { minLength?: number; maxLength?: number } = {}): Arb<T[]> {
    const minL = opts.minLength ?? 0;
    const maxL = opts.maxLength ?? 10;
    return {
      generate: (rng) => {
        const len = rng.int(minL, maxL);
        return Array.from({ length: len }, () => item.generate(rng));
      },
      shrink: function* (arr) {
        if (arr.length > minL) {
          yield arr.slice(0, minL);
          const half = Math.max(minL, Math.floor(arr.length / 2));
          if (half < arr.length) yield arr.slice(0, half);
          yield arr.slice(0, arr.length - 1);
        }
        for (let i = 0; i < arr.length; i++) {
          for (const s of item.shrink(arr[i])) {
            const copy = arr.slice();
            copy[i] = s;
            yield copy;
            break;
          }
        }
      },
    };
  },

  tuple<T extends unknown[]>(...arbs: { [K in keyof T]: Arb<T[K]> }): Arb<T> {
    return {
      generate: (rng) => arbs.map((a) => a.generate(rng)) as T,
      shrink: function* (val) {
        for (let i = 0; i < arbs.length; i++) {
          for (const s of arbs[i].shrink(val[i])) {
            const copy = val.slice() as T;
            copy[i] = s;
            yield copy;
          }
        }
      },
    };
  },

  record<T extends Record<string, unknown>>(shape: { [K in keyof T]: Arb<T[K]> }): Arb<T> {
    const keys = Object.keys(shape) as (keyof T)[];
    return {
      generate: (rng) => {
        const out = {} as T;
        for (const k of keys) out[k] = shape[k].generate(rng);
        return out;
      },
      shrink: function* (val) {
        for (const k of keys) {
          for (const s of shape[k].shrink(val[k])) {
            yield { ...val, [k]: s };
          }
        }
      },
    };
  },

  map<A, B>(base: Arb<A>, fn: (a: A) => B): Arb<B> {
    return {
      generate: (rng) => fn(base.generate(rng)),
      shrink: function* () {},
    };
  },

  jsonValue(maxDepth = 2): Arb<unknown> {
    const leaf = arb.oneOf<unknown>(
      arb.constant(null),
      arb.bool(),
      arb.int(-10000, 10000),
      arb.float(-1e6, 1e6),
      arb.string({ maxLength: 16 }),
      arb.constant(''),
      arb.constant('NaN'),
      arb.constant('Infinity'),
    );
    if (maxDepth <= 0) return leaf;
    const sub = arb.jsonValue(maxDepth - 1);
    return arb.oneOf<unknown>(
      leaf,
      arb.array(sub, { maxLength: 4 }),
      arb.map(arb.array(arb.tuple(arb.string({ minLength: 1, maxLength: 10 }), sub), { maxLength: 4 }), (entries) => {
        const obj: Record<string, unknown> = {};
        for (const [k, v] of entries) if (k !== '__proto__') obj[k] = v;
        return obj;
      }),
    );
  },
};

export interface PropertyOptions {
  runs?: number;
  seed?: number;
  maxShrinks?: number;
}

export function forAll<T>(
  generator: Arb<T>,
  // biome-ignore lint/suspicious/noConfusingVoidType: `| void` 有意同时接受表达式体与块体（返回 void）的谓词
  predicate: (value: T) => boolean | void,
  opts: PropertyOptions = {},
): void {
  const runs = opts.runs ?? 200;
  // Seed injectable via PBT_SEED (CI rotation / replay); default fixed per-property for reproducibility.
  // An explicit opts.seed is the base; PBT_SEED offsets it so each property still explores distinct inputs.
  const envRaw = typeof process !== 'undefined' ? process.env.PBT_SEED : undefined;
  const envSeed = envRaw != null && envRaw.trim() !== '' ? Number(envRaw) : NaN;
  const seed = Number.isFinite(envSeed) ? (envSeed ^ (opts.seed ?? 0x5eed1234)) >>> 0 : (opts.seed ?? 0x5eed1234);
  const maxShrinks = opts.maxShrinks ?? 150;
  const rng = createRng(seed);

  const testOnce = (v: T): { ok: true } | { ok: false; err: unknown } => {
    try {
      const res = predicate(v);
      return res === false ? { ok: false, err: new Error('Property returned false') } : { ok: true };
    } catch (err) {
      return { ok: false, err };
    }
  };

  for (let run = 0; run < runs; run++) {
    const sample = generator.generate(rng);
    const first = testOnce(sample);
    if (first.ok) continue;

    let smallest = sample;
    let lastErr = first.err;
    let shrunkSteps = 0;
    while (shrunkSteps < maxShrinks) {
      let improved = false;
      for (const candidate of generator.shrink(smallest)) {
        const res = testOnce(candidate);
        if (!res.ok) {
          smallest = candidate;
          lastErr = res.err;
          shrunkSteps++;
          improved = true;
          break;
        }
      }
      if (!improved) break;
    }

    const detail = lastErr instanceof Error ? lastErr.message : String(lastErr);
    throw new Error(
      `Property failed after ${run + 1} runs (seed=${seed}${Number.isFinite(envSeed) ? `, PBT_SEED=${envSeed}` : ''}, replay with PBT_SEED=${Number.isFinite(envSeed) ? envSeed : seed ^ (opts.seed ?? 0x5eed1234)}, shrunk ${shrunkSteps}x).\n` +
        `Counterexample: ${JSON.stringify(smallest)}\nReason: ${detail}`,
    );
  }
}
