
import { ApiError } from "./api.js";

const HOUR = 3_600_000;

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function demoSeries(hours, bucket, now = Date.now()) {
  const step = bucket === "day" ? 24 : 1;
  const count = Math.max(1, Math.round(hours / step));
  const next = random(11 + hours);
  const end = new Date(now);
  end.setMinutes(0, 0, 0);
  if (bucket === "day") end.setHours(0);

  const points = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const at = new Date(end.getTime() - i * step * HOUR);
    const wave = bucket === "day" ? 1 : 0.65 + 0.35 * Math.sin((at.getHours() / 24) * 2 * Math.PI - 1.7);
    const requests = Math.max(1, Math.round((bucket === "day" ? 1150 : 48) * wave * (0.85 + next() * 0.3)));
    const hits = Math.round(requests * (0.27 + next() * 0.1));
    const errors = Math.round(requests * next() * 0.02);
    points.push({
      bucket: at.toISOString(),
      requests,
      errors,
      cache_hits: hits,
      cost_spent_usd: requests * 0.000031 * (0.9 + next() * 0.2),
      cost_saved_usd: hits * 0.000052,
    });
  }
  return points;
}

function overview(hours, now) {
  const points = demoSeries(hours, hours <= 48 ? "hour" : "day", now);
  const sum = (key) => points.reduce((total, p) => total + p[key], 0);
  const requests = sum("requests");
  const errors = sum("errors");
  const hits = sum("cache_hits");
  const spent = sum("cost_spent_usd");
  const saved = sum("cost_saved_usd");
  const consulted = Math.round(requests * 0.82);
  return {
    hours,
    requests,
    errors,
    error_rate: errors / requests,
    fallbacks: Math.round(requests * 0.011),
    cache: { hits, consulted, blocked: Math.round(requests * 0.03), bypass: requests - consulted, hit_rate: hits / consulted },
    tokens: { used: requests * 430, saved: hits * 410 },
    cost: { spent_usd: spent, saved_usd: saved, saving_pct: saved / (spent + saved) },
    latency_ms: { avg: 790, p95: 1240, avg_cache_hit: 19 },
  };
}

const SPLITS = {
  route: [["default", 0.46], ["ml_router", 0.2], ["complexity>strong", 0.14], ["ml_novel>default", 0.08], ["code_task>strong", 0.07], ["n/a", 0.05]],
  provider: [["groq", 0.58], ["cache", 0.32], ["ollama-local", 0.1]],
  model: [["openai/gpt-oss-20b", 0.5], ["none", 0.32], ["openai/gpt-oss-120b", 0.12], ["qwen2.5:0.5b", 0.06]],
  cache: [["miss", 0.44], ["hit", 0.32], ["bypass", 0.18], ["blocked", 0.06]],
  status: [["success", 0.98], ["error", 0.02]],
};

function breakdown(hours, by, now) {
  const total = overview(hours, now).requests;
  return { hours, by, items: (SPLITS[by] ?? []).map(([name, share]) => ({ name, requests: Math.round(total * share) })) };
}

function promptStats(hours, now) {
  const total = overview(hours, now).requests;
  const row = (prompt, version, share, latency, tokens) => ({
    prompt,
    version,
    requests: Math.round(total * share),
    errors: Math.round(total * share * 0.01),
    cache_hit_rate: 0.31,
    avg_latency_ms: latency,
    avg_tokens: tokens,
    cost_spent_usd: total * share * 0.000033,
  });
  return { hours, versions: [row("support", 1, 0.09, 842, 410), row("support", 2, 0.09, 771, 352), row("summarize", 1, 0.06, 1104, 690)] };
}

function traces(query, now) {
  const limit = Number(query?.limit ?? 50);
  const offset = Number(query?.offset ?? 0);
  const models = ["openai/gpt-oss-20b", "openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen2.5:0.5b"];
  const rows = [];
  for (let i = 0; i < limit; i += 1) {
    const n = offset + i;
    const next = random(1000 + n);
    const roll = next();
    const failed = query?.status === "error" || (query?.status !== "success" && roll > 0.97);
    const hit = !failed && roll < 0.3;
    const model = models[Math.floor(next() * models.length)];
    const prompted = next() < 0.3;
    rows.push({
      created_at: new Date(now - n * 97_000).toISOString(),
      request_id: `demo-${String(n).padStart(5, "0")}`,
      requested_model: n % 3 === 0 ? "smart" : "auto",
      routed_model: model,
      served_model: failed ? null : model,
      provider: failed ? "groq" : hit ? "cache" : model.startsWith("qwen") ? "ollama-local" : "groq",
      policy_rule: ["default", "ml_router", "complexity>strong"][Math.floor(next() * 3)],
      cache_status: failed ? "miss" : hit ? "hit" : roll < 0.4 ? "blocked" : "miss",
      cache_reason: hit ? "similar question, guard passed" : roll < 0.4 ? "a number differs" : null,
      status: failed ? "error" : "success",
      http_status: failed ? 502 : 200,
      fallback_used: false,
      total_tokens: failed ? null : hit ? 0 : Math.round(300 + next() * 400),
      estimated_cost_usd: failed ? null : hit ? 0 : 0.00002 + next() * 0.00005,
      latency_ms: hit ? 14 + Math.round(next() * 12) : 500 + Math.round(next() * 900),
      prompt_name: prompted ? "support" : null,
      prompt_version: prompted ? 1 + Math.floor(next() * 2) : null,
    });
  }
  return { traces: rows, limit, offset };
}

const daysAgo = (now, days) => new Date(now - days * 86_400_000).toISOString();

function keys(now) {
  return {
    keys: [
      { id: 3, name: "web app", key_id: "9f3a1c7e", rate_limit_per_min: 60, active: true, created_at: daysAgo(now, 9), revoked_at: null },
      { id: 2, name: "nightly eval", key_id: "41be90d2", rate_limit_per_min: 120, active: true, created_at: daysAgo(now, 21), revoked_at: null },
      { id: 1, name: "old test key", key_id: "c07a55b8", rate_limit_per_min: 30, active: false, created_at: daysAgo(now, 40), revoked_at: daysAgo(now, 12) },
    ],
  };
}

function prompts(now) {
  const version = (number, system, weight, notes) => ({
    version: number,
    system_prompt: system,
    user_template: null,
    weight,
    notes,
    created_at: daysAgo(now, 14 - number),
  });
  return {
    prompts: [
      {
        id: 1,
        name: "support",
        description: "Answers questions from customers",
        created_at: daysAgo(now, 14),
        versions: [
          version(1, "You are a friendly support agent. Answer in two or three sentences.", 50, "baseline"),
          version(2, "You are a support agent. Be brief, and ask one question if the request is unclear.", 50, "shorter answers"),
        ],
      },
      {
        id: 2,
        name: "summarize",
        description: "Short summaries of long text",
        created_at: daysAgo(now, 10),
        versions: [version(1, "Summarize the text in three bullet points.", 100, null)],
      },
    ],
  };
}

export async function demoResponse(path, query = {}, delay = 220, now = Date.now()) {
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  const hours = Number(query?.hours ?? 24);
  switch (path) {
    case "/api/stats/overview":
      return overview(hours, now);
    case "/api/stats/timeseries": {
      const bucket = query?.bucket ?? "hour";
      return { hours, bucket, points: demoSeries(hours, bucket, now) };
    }
    case "/api/stats/breakdown":
      return breakdown(hours, query?.by ?? "route", now);
    case "/api/stats/prompts":
      return promptStats(hours, now);
    case "/api/traces":
      return traces(query, now);
    case "/api/prompts":
      return prompts(now);
    case "/api/keys":
      return keys(now);
    default:
      throw new ApiError(404, "This part is not available in the demo.");
  }
}

const runs = [];

export function resetDemoRuns() {
  runs.length = 0;
}

const normal = (text) => text.trim().toLowerCase();
const wordsOf = (text) => normal(text).replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean).join(" ");
const numbersOf = (text) => (text.match(/\d+/g) ?? []).join(",");

function sampleAnswer(prompt) {
  const sum = /(\d+)\s*(?:plus|\+)\s*(\d+)/i.exec(prompt);
  if (sum) return String(Number(sum[1]) + Number(sum[2]));
  if (/capital of france/i.test(prompt)) return "The capital of France is Paris.";
  return "This is a sample answer. In the real gateway a model writes it.";
}

export async function simulateRun({ model, prompt, skipCache = false }, wait = true) {
  const text = normal(prompt);
  const same = runs.filter((run) => run.model === model);
  let cache = "miss";
  if (skipCache) cache = "bypass";
  else if (same.some((run) => run.text === text)) cache = "hit";
  else if (same.some((run) => wordsOf(run.text) === wordsOf(text) && numbersOf(run.text) !== numbersOf(text))) cache = "blocked";

  runs.push({ model, text });
  const number = runs.length;
  const routed = model === "auto" || model === "smart" ? "openai/gpt-oss-20b" : model;
  const ms = cache === "hit" ? 12 + ((number * 7) % 13) : 620 + ((number * 131) % 480);
  if (wait) await new Promise((resolve) => setTimeout(resolve, cache === "hit" ? 150 : 700));

  const headers = new Headers({
    "x-autopilot-cache": cache,
    "x-autopilot-model": routed,
    "x-autopilot-provider": cache === "hit" ? "cache" : "groq",
    "x-autopilot-fallback": "false",
    "x-request-id": `demo-${String(number).padStart(5, "0")}`,
  });
  if (model === "auto") headers.set("x-autopilot-route", "default");
  if (model === "smart") headers.set("x-autopilot-route", "ml_router");
  if (model === "auto" || model === "smart") headers.set("x-autopilot-routed-model", routed);

  const completion = cache === "hit" ? 0 : 12;
  return {
    status: 200,
    headers,
    ms,
    body: {
      choices: [{ message: { role: "assistant", content: sampleAnswer(prompt) } }],
      usage: { prompt_tokens: 24, completion_tokens: completion, total_tokens: 24 + completion },
    },
  };
}