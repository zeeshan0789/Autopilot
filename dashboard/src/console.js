export const MODELS = [
  { value: "auto", label: "auto: the rules choose the model" },
  { value: "smart", label: "smart: the learned router chooses" },
  { value: "openai/gpt-oss-20b", label: "openai/gpt-oss-20b" },
  { value: "openai/gpt-oss-120b", label: "openai/gpt-oss-120b" },
];

export const EXAMPLES = [
  { label: "A first question", prompt: "What is the capital of France?" },
  { label: "The same question in other words", prompt: "Which city is the capital of France?" },
  { label: "A sum", prompt: "What is 17 plus 25? Reply with only the number." },
  { label: "The same sum with one number changed", prompt: "What is 17 plus 26? Reply with only the number." },
];

export function buildRequest({ model, prompt, skipCache = false, temperature = "0", maxTokens = "" }) {
  const heat = Number(temperature);
  const body = { model, messages: [{ role: "user", content: prompt }], temperature: Number.isFinite(heat) ? heat : 0 };
  const limit = Number(maxTokens);
  if (maxTokens !== "" && Number.isInteger(limit) && limit > 0) body.max_tokens = limit;
  if (skipCache) body.autopilot = { cache: false };
  return body;
}

const CACHE_TEXT = {
  hit: "Answered from the cache. No model was called.",
  miss: "Not in the cache yet. A model answered, and the answer is saved for the next time.",
  blocked: "A similar question was found, but the guard refused to reuse its answer because a number, a name or another detail differs. A model answered instead.",
  bypass: "The cache was not used for this request (it was switched off, or the request cannot be cached safely).",
};

export const describeCache = (status) => CACHE_TEXT[status] ?? "The gateway sent no cache information.";

export function explainFailure(status, detail, retryAfter, gatewayUrl = "the gateway") {
  const text = typeof detail === "string" ? detail : detail ? JSON.stringify(detail) : "";
  if (status === 0) return `Cannot reach ${gatewayUrl}. Check that the gateway is running and that this site is allowed to call it.`;
  if (status === 401) return "The gateway did not accept this key. Check that you copied all of it, or create a new key.";
  if (status === 429) return `${text || "A limit was reached."}${retryAfter ? ` Try again in ${retryAfter} seconds.` : ""}`;
  if (status >= 500) return "The models behind the gateway did not answer. Try again in a moment.";
  return text || `The request failed (${status}).`;
}

const LABELS = [
  ["x-autopilot-routed-model", "Routed to"],
  ["x-autopilot-route", "Routing rule"],
  ["x-autopilot-model", "Answered by"],
  ["x-autopilot-provider", "Provider"],
  ["x-autopilot-fallback", "Fallback used"],
  ["x-autopilot-prompt", "Prompt version"],
  ["x-ratelimit-remaining", "Left this minute"],
  ["x-quota-remaining", "Left today"],
  ["x-request-id", "Request id"],
];

export function readResult({ status, headers, body, ms }, gatewayUrl) {
  const ok = status >= 200 && status < 300;
  return {
    ok,
    status,
    ms,
    answer: ok ? body?.choices?.[0]?.message?.content ?? "" : null,
    error: ok ? null : explainFailure(status, body?.detail, headers.get("retry-after"), gatewayUrl),
    cache: headers.get("x-autopilot-cache"),
    fallback: headers.get("x-autopilot-fallback") === "true",
    usage: body?.usage ?? null,
    rows: LABELS.map(([name, label]) => [label, headers.get(name)]).filter(([, value]) => value !== null && value !== ""),
  };
}

export function compareWithEarlier(history, entry) {
  if (entry.cache !== "hit") return null;
  const earlier = history.find((item) => item.ok && item.model === entry.model && item.prompt === entry.prompt && item.cache !== "hit");
  return earlier ? { first: earlier.ms, now: entry.ms } : null;
}

export function requestSnippet(gatewayUrl, body) {
  const json = JSON.stringify(body).replace(/'/g, "''");
  return [
    '$key = "ap-YOUR-KEY"',
    `$body = '${json}'`,
    `Invoke-RestMethod -Method Post -Uri ${gatewayUrl}/v1/chat/completions -ContentType "application/json" -Headers @{ Authorization = "Bearer $key" } -Body $body`,
  ].join("\n");
}