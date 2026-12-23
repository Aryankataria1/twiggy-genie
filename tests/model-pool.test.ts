import { APICallError, type LanguageModelV4 } from "@ai-sdk/provider";
import { describe, expect, it } from "vitest";
import { AllModelsBusyError, benchFor, createModelPool } from "@/lib/agent/model-pool";

function apiError(statusCode: number, body = "") {
  return new APICallError({ message: `HTTP ${statusCode}`, url: "https://x", requestBodyValues: {}, statusCode, responseBody: body });
}

/** A fake model that answers with its own id, or throws whatever `fail()` returns. */
function fake(id: string, fail: () => unknown = () => null) {
  const calls = { n: 0 };
  const model = {
    specificationVersion: "v4",
    provider: "fake",
    modelId: id,
    supportedUrls: {},
    doGenerate: async () => {
      calls.n++;
      const err = fail();
      if (err) throw err;
      return { text: id } as never;
    },
    doStream: async () => ({ stream: id }) as never,
  } as unknown as LanguageModelV4;
  return { id, model, calls };
}

let poolNo = 0;
const name = () => `test-${poolNo++}`;
const gen = (p: LanguageModelV4) => p.doGenerate({} as never) as unknown as Promise<{ text: string }>;

describe("model pool", () => {
  it("rotates round-robin across models", async () => {
    const pool = createModelPool([fake("a"), fake("b"), fake("c")], { name: name() });
    const got = [];
    for (let i = 0; i < 4; i++) got.push((await gen(pool)).text);
    expect(got).toEqual(["a", "b", "c", "a"]);
  });

  it("skips a model that is out of daily quota and benches it", async () => {
    const a = fake("a", () => apiError(429, "Generate content requests per day limit exceeded"));
    const pool = createModelPool([a, fake("b")], { name: name() });
    expect((await gen(pool)).text).toBe("b"); // a failed, same call went to b
    expect((await gen(pool)).text).toBe("b");
    expect((await gen(pool)).text).toBe("b");
    expect(a.calls.n).toBe(1); // benched: not retried
    expect(pool.available()).toEqual(["b"]);
    expect(pool.servedCounts()).toEqual({ b: 3 });
  });

  it("fallback strategy always prefers the first model", async () => {
    const pool = createModelPool([fake("a"), fake("b")], { name: name(), strategy: "fallback" });
    expect([(await gen(pool)).text, (await gen(pool)).text]).toEqual(["a", "a"]);
  });

  it("does not hide real errors such as a bad request", async () => {
    const pool = createModelPool([fake("a", () => apiError(400, "bad schema")), fake("b")], { name: name(), strategy: "fallback" });
    await expect(gen(pool)).rejects.toThrow("HTTP 400");
  });

  it("fails with a clear error when every model is busy", async () => {
    const busy = () => apiError(503, "overloaded");
    const pool = createModelPool([fake("a", busy), fake("b", busy)], { name: name() });
    await expect(gen(pool)).rejects.toBeInstanceOf(AllModelsBusyError);
  });

  it("gives up on a model that hangs, cancels its request and uses the next one", async () => {
    for (const method of ["doGenerate", "doStream"] as const) {
      let signal: AbortSignal | undefined;
      const hung = fake("hung");
      hung.model[method] = ((o: { abortSignal?: AbortSignal }) => {
        signal = o.abortSignal;
        return new Promise(() => {}); // never answers, even when aborted
      }) as never;
      const pool = createModelPool([hung, fake("b")], { name: name(), timeoutMs: 30 });
      await pool[method]({} as never);
      expect(signal?.aborted).toBe(true);
      expect(pool.available()).toEqual(["b"]);
      expect(pool.servedCounts()).toEqual({ b: 1 });
    }
  });

  it("does not cut off a stream that has already started", async () => {
    let signal: AbortSignal | undefined;
    const a = fake("a");
    a.model.doStream = (async (o: { abortSignal?: AbortSignal }) => {
      signal = o.abortSignal;
      return { stream: "a" };
    }) as never;
    const pool = createModelPool([a], { name: name(), timeoutMs: 20 });
    await pool.doStream({} as never);
    await new Promise((r) => setTimeout(r, 60));
    expect(signal?.aborted).toBe(false);
  });

  it("stops, without trying other models, when the caller cancels", async () => {
    const a = fake("a");
    a.model.doGenerate = ((o: { abortSignal: AbortSignal }) =>
      new Promise((_, reject) => o.abortSignal.addEventListener("abort", () => reject(o.abortSignal.reason)))) as never;
    const b = fake("b");
    const pool = createModelPool([a, b], { name: name(), timeoutMs: 1000 });
    const ctrl = new AbortController();
    const p = pool.doGenerate({ abortSignal: ctrl.signal } as never);
    ctrl.abort(new Error("user left"));
    await expect(p).rejects.toThrow("user left");
    expect(b.calls.n).toBe(0);
    expect(pool.available()).toEqual(["a", "b"]);
  });

  it("benches daily quotas until Pacific midnight and per-minute limits for a minute", () => {
    const now = Date.UTC(2026, 11, 23, 0, 0); // 17:00 previous day in UTC-7
    expect(benchFor(apiError(429, "PerDay"), now)).toBe(7 * 3600_000);
    expect(benchFor(apiError(429, "per minute"), now)).toBe(60_000);
    expect(benchFor(apiError(503), now)).toBe(30_000);
    expect(benchFor(new Error("network"), now)).toBeNull();
  });
});
