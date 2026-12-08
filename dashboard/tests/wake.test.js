import { describe, expect, it } from "vitest";
import { fetchWithWake, onWaking } from "../src/api.js";

const reply = (status) => ({ status });

function script(...outcomes) {
  const calls = [];
  const fetchImpl = async () => {
    const next = outcomes[calls.length];
    calls.push(next);
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetchImpl, calls };
}

const settings = (extra) => ({ wait: async () => {}, remote: true, ...extra });

describe("waking up a sleeping server", () => {
  it("returns a good answer at once", async () => {
    const { fetchImpl, calls } = script(reply(200));
    expect((await fetchWithWake("https://x.example", {}, settings({ fetchImpl }))).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it("tries again while the server answers 502, 503 or 504 or cannot be reached", async () => {
    const { fetchImpl, calls } = script(reply(503), new Error("network"), reply(504), reply(200));
    expect((await fetchWithWake("https://x.example", {}, settings({ fetchImpl }))).status).toBe(200);
    expect(calls).toHaveLength(4);
  });

  it("does not try again for other answers, even errors", async () => {
    for (const status of [401, 404, 429, 500]) {
      const { fetchImpl, calls } = script(reply(status), reply(200));
      expect((await fetchWithWake("https://x.example", {}, settings({ fetchImpl }))).status).toBe(status);
      expect(calls).toHaveLength(1);
    }
  });

  it("gives up after the number of tries", async () => {
    const { fetchImpl, calls } = script(reply(503), reply(503), reply(503), reply(200));
    expect((await fetchWithWake("https://x.example", {}, settings({ fetchImpl, tries: 3 }))).status).toBe(503);
    expect(calls).toHaveLength(3);
  });

  it("never waits for a server on this computer", async () => {
    const { fetchImpl, calls } = script(new Error("down"), reply(200));
    expect(await fetchWithWake("http://127.0.0.1:3001", {}, settings({ fetchImpl, remote: false }))).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("tells the listeners when the waiting starts and when it ends", async () => {
    const seen = [];
    const stop = onWaking((waking) => seen.push(waking));
    const { fetchImpl } = script(reply(503), reply(200));
    await fetchWithWake("https://x.example", {}, settings({ fetchImpl }));
    stop();
    expect(seen).toEqual([true, false]);
  });
});