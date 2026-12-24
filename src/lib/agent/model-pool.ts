import {
  APICallError,
  type LanguageModelV4,
  type LanguageModelV4CallOptions,
  type LanguageModelV4GenerateResult,
  type LanguageModelV4StreamResult,
} from "@ai-sdk/provider";

/**
 * A pool of chat models used round-robin, with automatic skip-over.
 *
 * Free LLM tiers cap requests per model (e.g. Gemini Flash-Lite: 500/day, Flash: 20/day).
 * Each model call goes to the next model in the rotation that isn't cooling down; if it
 * answers "quota exceeded" (429) or "overloaded" (503/500), that model is benched for a
 * while and the same call is retried on the next one. A model that doesn't start answering
 * within the timeout is treated the same way. Only when every model is benched does the
 * call fail.
 *
 * The pool is one LanguageModel, so streamText/generateText and the tool loop don't know
 * it exists. Each step of a conversation may be answered by a different model; the
 * guardrails don't depend on which one, because they run in code inside the tools.
 */

export interface PoolEntry {
  id: string;
  model: LanguageModelV4;
}

/**
 * Rotation order for several models and several API keys. Neighbours differ in model and, with
 * two or more models, in key as well (except where a round wraps with an awkward count), so when
 * one call hangs or hits a limit, the next attempt changes both. Every model/key pair appears once.
 */
export function planRotation<M>(models: M[], keyCount: number, usesKeys: (m: M) => boolean = () => true): { model: M; key: number }[] {
  const plan: { model: M; key: number }[] = [];
  for (let round = 0; round < Math.max(1, keyCount); round++) {
    models.forEach((model, i) => {
      if (usesKeys(model)) {
        if (keyCount > 0) plan.push({ model, key: (i + round) % keyCount });
      } else if (round === 0) plan.push({ model, key: 0 });
    });
  }
  return plan;
}

export type PoolStrategy = "round-robin" | "fallback";

interface PoolState {
  next: number;
  benchedUntil: Map<string, number>;
  served: Map<string, number>;
}

const g = globalThis as unknown as { __twiggyPool?: Map<string, PoolState> };
const states = (g.__twiggyPool ??= new Map());

const MINUTE = 60_000;

/** How long one model gets to answer (or, when streaming, to start) before the next is tried. */
export const MODEL_TIMEOUT_MS = 10_000;

export class ModelTimeoutError extends Error {
  constructor(id: string, ms: number) {
    super(`${id} did not answer within ${ms / 1000}s`);
    this.name = "ModelTimeoutError";
  }
}

/** How long to bench a model after an error, or null if the error isn't about capacity. */
export function benchFor(error: unknown, now = Date.now()): number | null {
  if (error instanceof ModelTimeoutError) return 5 * MINUTE;
  if (!APICallError.isInstance(error)) return null;
  const status = error.statusCode ?? 0;
  const body = `${error.responseBody ?? ""} ${error.message}`;
  // A mistyped or revoked key (Gemini answers 400, others 401) must not break the other keys.
  if (status === 401 || (status === 400 && /API_KEY_INVALID|API key not valid|API key expired/i.test(body))) return msUntilPacificMidnight(now);
  if (status === 429) {
    // Daily quotas reset at midnight US Pacific; per-minute ones in about a minute.
    if (/per\s*day|PerDay/i.test(body)) return msUntilPacificMidnight(now);
    return MINUTE;
  }
  if (status === 503 || status === 500 || status === 502 || status === 504) return 30_000;
  // A model the key can't use (retired, not available on this tier) is benched for the day.
  if (status === 404 || status === 403) return msUntilPacificMidnight(now);
  return null;
}

function msUntilPacificMidnight(now: number): number {
  // Pacific is UTC-8 (PST) in winter, UTC-7 in summer; using -7 benches for at most an hour too long.
  const offset = 7 * 60 * MINUTE;
  const local = now - offset;
  const nextMidnight = Math.floor(local / (24 * 60 * MINUTE) + 1) * 24 * 60 * MINUTE;
  return nextMidnight - local;
}

export class AllModelsBusyError extends Error {
  constructor(
    readonly causes: { id: string; error: unknown }[],
    readonly poolSize = causes.length,
  ) {
    super(
      `All ${poolSize} models in the pool are out of quota or busy right now. Last tried: ` +
        causes.map((c) => `${c.id} (${c.error instanceof Error ? c.error.message.slice(0, 80) : "error"})`).join("; "),
    );
    this.name = "AllModelsBusyError";
  }
}

export function createModelPool(entries: PoolEntry[], opts: { name?: string; strategy?: PoolStrategy; timeoutMs?: number } = {}): LanguageModelV4 & {
  servedCounts(): Record<string, number>;
  available(): string[];
} {
  if (entries.length === 0) throw new Error("Model pool is empty");
  const key = opts.name ?? entries.map((e) => e.id).join(",");
  const strategy = opts.strategy ?? "round-robin";
  const timeoutMs = opts.timeoutMs ?? MODEL_TIMEOUT_MS;
  let state = states.get(key);
  if (!state) {
    state = { next: 0, benchedUntil: new Map(), served: new Map() };
    states.set(key, state);
  }
  const s = state;

  /** Models to try for one call, in order. */
  function order(): PoolEntry[] {
    const start = strategy === "round-robin" ? s.next % entries.length : 0;
    if (strategy === "round-robin") s.next = (s.next + 1) % entries.length;
    const rotated = [...entries.slice(start), ...entries.slice(0, start)];
    const now = Date.now();
    const ready = rotated.filter((e) => (s.benchedUntil.get(e.id) ?? 0) <= now);
    // If everything is benched, still try the one whose bench ends soonest.
    if (ready.length) return ready;
    return [...rotated].sort((a, b) => (s.benchedUntil.get(a.id) ?? 0) - (s.benchedUntil.get(b.id) ?? 0)).slice(0, 1);
  }

  /** One attempt on one model. The timer stops once it answers, so a long stream isn't cut off. */
  async function attempt<T>(e: PoolEntry, o: LanguageModelV4CallOptions, call: (m: LanguageModelV4, o: LanguageModelV4CallOptions) => PromiseLike<T>): Promise<T> {
    const ctrl = new AbortController();
    const abortSignal = o.abortSignal ? AbortSignal.any([o.abortSignal, ctrl.signal]) : ctrl.signal;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new ModelTimeoutError(e.id, timeoutMs);
        reject(error); // before abort(), so this error wins over the model's own abort error
        ctrl.abort(error);
      }, timeoutMs);
    });
    try {
      return await Promise.race([call(e.model, { ...o, abortSignal }), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function run<T>(o: LanguageModelV4CallOptions, call: (m: LanguageModelV4, o: LanguageModelV4CallOptions) => PromiseLike<T>): Promise<T> {
    const causes: { id: string; error: unknown }[] = [];
    for (const e of order()) {
      try {
        const out = await attempt(e, o, call);
        s.served.set(e.id, (s.served.get(e.id) ?? 0) + 1);
        return out;
      } catch (error) {
        const ms = benchFor(error);
        if (ms === null) throw error; // a real error (bad request, auth…): don't hide it
        s.benchedUntil.set(e.id, Date.now() + ms);
        causes.push({ id: e.id, error });
      }
    }
    throw new AllModelsBusyError(causes, entries.length);
  }

  return {
    specificationVersion: "v4",
    provider: "pool",
    modelId: entries.map((e) => e.id).join("|"),
    supportedUrls: {},
    doGenerate: (o: LanguageModelV4CallOptions): Promise<LanguageModelV4GenerateResult> => run(o, (m, opt) => m.doGenerate(opt)),
    // A 429 arrives when the request is made, before any tokens stream, so falling over here is safe.
    doStream: (o: LanguageModelV4CallOptions): Promise<LanguageModelV4StreamResult> => run(o, (m, opt) => m.doStream(opt)),
    servedCounts: () => Object.fromEntries(s.served),
    available: () => entries.filter((e) => (s.benchedUntil.get(e.id) ?? 0) <= Date.now()).map((e) => e.id),
  };
}
