import { beforeEach, describe, expect, it } from "vitest";
import { buildRequest, compareWithEarlier, describeCache, readResult, requestSnippet } from "../src/console.js";
import { resetDemoRuns, simulateRun } from "../src/demo.js";

describe("the request", () => {
  it("asks for temperature 0 and sets no token limit unless asked, because a token limit keeps an answer out of the cache", () => {
    expect(buildRequest({ model: "auto", prompt: "hi" })).toEqual({ model: "auto", messages: [{ role: "user", content: "hi" }], temperature: 0 });
  });

  it("adds the options that were chosen", () => {
    const body = buildRequest({ model: "smart", prompt: "hi", skipCache: true, temperature: "0.7", maxTokens: "50" });
    expect(body.temperature).toBe(0.7);
    expect(body.max_tokens).toBe(50);
    expect(body.autopilot).toEqual({ cache: false });
  });

  it("ignores a token limit that is not a positive whole number", () => {
    for (const bad of ["0", "-3", "2.5", "abc"]) {
      expect(buildRequest({ model: "auto", prompt: "hi", maxTokens: bad }).max_tokens).toBeUndefined();
    }
  });
});

describe("reading the answer", () => {
  const good = {
    status: 200,
    ms: 640,
    headers: new Headers({
      "x-autopilot-cache": "miss",
      "x-autopilot-model": "openai/gpt-oss-20b",
      "x-autopilot-provider": "groq",
      "x-autopilot-fallback": "false",
      "x-request-id": "r1",
    }),
    body: { choices: [{ message: { content: "Paris." } }], usage: { total_tokens: 30 } },
  };

  it("reads a good answer and shows only the headers that came", () => {
    const result = readResult(good, "http://gw");
    expect(result).toMatchObject({ ok: true, answer: "Paris.", cache: "miss", fallback: false, ms: 640 });
    expect(result.rows).toContainEqual(["Answered by", "openai/gpt-oss-20b"]);
    expect(result.rows.map(([label]) => label)).not.toContain("Routing rule");
  });

  it("explains the cache in words", () => {
    for (const status of ["hit", "miss", "blocked", "bypass"]) expect(describeCache(status).length).toBeGreaterThan(20);
    expect(describeCache(null)).toContain("no cache information");
  });

  it("explains failures in plain words", () => {
    const failed = (status, headers, detail) => readResult({ status, ms: 5, headers: new Headers(headers), body: detail ? { detail } : null }, "http://gw");
    expect(failed(401, {}, "invalid key").error).toContain("did not accept this key");
    expect(failed(429, { "retry-after": "30" }, "daily request limit reached").error).toBe("daily request limit reached Try again in 30 seconds.");
    expect(failed(0, {}).error).toContain("Cannot reach http://gw");
    expect(failed(502, {}, "providers failed").error).toContain("did not answer");
    expect(failed(422, {}, [{ msg: "bad" }]).error).toContain('"msg":"bad"');
    expect(failed(400, {}, "max_tokens is above the limit").answer).toBeNull();
  });
});

describe("comparing with the first answer", () => {
  const first = { ok: true, model: "auto", prompt: "q", cache: "miss", ms: 700 };

  it("tells how much faster a cache hit was", () => {
    expect(compareWithEarlier([first], { model: "auto", prompt: "q", cache: "hit", ms: 15 })).toEqual({ first: 700, now: 15 });
  });

  it("says nothing for a miss, another question or another model", () => {
    expect(compareWithEarlier([first], { model: "auto", prompt: "q", cache: "miss", ms: 650 })).toBeNull();
    expect(compareWithEarlier([first], { model: "auto", prompt: "other", cache: "hit", ms: 15 })).toBeNull();
    expect(compareWithEarlier([first], { model: "smart", prompt: "q", cache: "hit", ms: 15 })).toBeNull();
  });
});

describe("the code that can be copied", () => {
  it("uses a placeholder key, the gateway address and a safely quoted body", () => {
    const text = requestSnippet("http://gw:8000", { model: "auto", messages: [{ role: "user", content: "it's" }] });
    expect(text).toContain("ap-YOUR-KEY");
    expect(text).toContain("http://gw:8000/v1/chat/completions");
    expect(text).toContain("it''s");
  });
});

describe("the demo console", () => {
  beforeEach(resetDemoRuns);

  it("misses, then hits the same question, and the hit is much faster", async () => {
    const first = await simulateRun({ model: "auto", prompt: "What is 2 plus 3?" }, false);
    const second = await simulateRun({ model: "auto", prompt: "what is 2 plus 3? " }, false);
    expect(first.headers.get("x-autopilot-cache")).toBe("miss");
    expect(second.headers.get("x-autopilot-cache")).toBe("hit");
    expect(second.ms).toBeLessThan(first.ms / 10);
    expect(first.body.choices[0].message.content).toBe("5");
  });

  it("blocks the reuse when only a number changes", async () => {
    await simulateRun({ model: "auto", prompt: "What is 2 plus 3?" }, false);
    const changed = await simulateRun({ model: "auto", prompt: "What is 2 plus 4?" }, false);
    expect(changed.headers.get("x-autopilot-cache")).toBe("blocked");
  });

  it("does not use the cache when asked not to, and keeps the models apart", async () => {
    await simulateRun({ model: "auto", prompt: "hello" }, false);
    expect((await simulateRun({ model: "auto", prompt: "hello", skipCache: true }, false)).headers.get("x-autopilot-cache")).toBe("bypass");
    expect((await simulateRun({ model: "smart", prompt: "hello" }, false)).headers.get("x-autopilot-cache")).toBe("miss");
  });
});