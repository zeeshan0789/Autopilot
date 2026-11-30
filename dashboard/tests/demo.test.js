import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api.js";
import { demoResponse, demoSeries } from "../src/demo.js";

const NOW = new Date("2026-11-29T12:34:00Z").getTime();
const get = (path, query) => demoResponse(path, query, 0, NOW);

describe("demo data", () => {
  it("has the shape that the overview page reads", async () => {
    const o = await get("/api/stats/overview", { hours: 24 });
    expect(o.requests).toBeGreaterThan(0);
    expect(o.error_rate).toBeGreaterThanOrEqual(0);
    expect(o.cache.hits).toBeLessThanOrEqual(o.cache.consulted);
    expect(o.cache.hit_rate).toBeGreaterThan(0);
    expect(o.cost.saving_pct).toBeGreaterThan(0);
    expect(o.latency_ms.p95).toBeGreaterThan(o.latency_ms.avg);
  });

  it("is the same every time for the same moment", async () => {
    expect(await get("/api/stats/overview", { hours: 24 })).toEqual(await get("/api/stats/overview", { hours: 24 }));
  });

  it("agrees with its own time series", async () => {
    const o = await get("/api/stats/overview", { hours: 24 });
    const { points } = await get("/api/stats/timeseries", { hours: 24, bucket: "hour" });
    expect(points).toHaveLength(24);
    expect(points.reduce((sum, p) => sum + p.requests, 0)).toBe(o.requests);
  });

  it("uses a point per day for long ranges", () => {
    expect(demoSeries(168, "day", NOW)).toHaveLength(7);
  });

  it("answers every breakdown the page can ask for", async () => {
    for (const by of ["route", "provider", "model", "cache", "status"]) {
      const { items } = await get("/api/stats/breakdown", { hours: 24, by });
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.requests >= 0)).toBe(true);
    }
  });

  it("gives traces, keys, prompts and prompt numbers", async () => {
    const { traces } = await get("/api/traces", { limit: 8 });
    expect(traces).toHaveLength(8);
    expect(traces[0]).toHaveProperty("request_id");
    expect((await get("/api/traces", { limit: 30, status: "error" })).traces.every((t) => t.status === "error")).toBe(true);
    expect((await get("/api/keys")).keys.some((k) => k.active)).toBe(true);
    const { prompts } = await get("/api/prompts");
    expect(prompts[0].versions.reduce((sum, v) => sum + v.weight, 0)).toBe(100);
    expect((await get("/api/stats/prompts", { hours: 24 })).versions.length).toBeGreaterThan(0);
  });

  it("does not know other paths", async () => {
    await expect(get("/api/admin/users")).rejects.toBeInstanceOf(ApiError);
  });
});