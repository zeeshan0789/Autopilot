import { useState } from "react";
import { Link } from "react-router-dom";
import { GATEWAY_URL } from "./api.js";
import { Badge, Button, Card, EmptyState, ErrorBox, cacheTone, inputClass } from "./components.jsx";
import { Snippet } from "./CopyButton.jsx";
import { EXAMPLES, MODELS, buildRequest, compareWithEarlier, describeCache, readResult, requestSnippet } from "./console.js";
import { getConsoleKey, setConsoleKey } from "./consoleKey.js";
import { useIsDemo } from "./demoContext.js";
import { int } from "./format.js";

async function send(body, key) {
  const started = performance.now();
  try {
    const response = await fetch(`${GATEWAY_URL}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, body: json, ms: Math.round(performance.now() - started) };
  } catch {
    return { status: 0, headers: new Headers(), body: null, ms: Math.round(performance.now() - started) };
  }
}

export default function RequestConsole() {
  const demo = useIsDemo();
  const [key, setKey] = useState(getConsoleKey);
  const [model, setModel] = useState("auto");
  const [prompt, setPrompt] = useState(EXAMPLES[0].prompt);
  const [skipCache, setSkipCache] = useState(false);
  const [temperature, setTemperature] = useState("0");
  const [maxTokens, setMaxTokens] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  const canRun = !busy && prompt.trim() !== "" && (demo || key.trim() !== "");

  function changeKey(value) {
    setKey(value);
    setConsoleKey(value);
  }

  async function run(event) {
    event?.preventDefault();
    if (!canRun) return;
    const text = prompt.trim();
    const body = buildRequest({ model, prompt: text, skipCache, temperature, maxTokens });
    setBusy(true);
    let response;
    if (demo) {
      const { simulateRun } = await import("./demo.js");
      response = await simulateRun({ model, prompt: text, skipCache });
    } else {
      response = await send(body, key.trim());
    }
    const outcome = readResult(response, GATEWAY_URL);
    const entry = { at: new Date(), model, prompt: text, cache: outcome.cache, ms: outcome.ms, ok: outcome.ok };
    setResult({ ...outcome, body, comparison: compareWithEarlier(history, entry) });
    setHistory((list) => [entry, ...list].slice(0, 8));
    setBusy(false);
  }

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold text-slate-900">Request console</h1>
        <p className="mt-1 text-sm text-slate-600">Send a request through the gateway and see what it did with it.</p>
      </div>

      {demo && (
        <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
          Demo: nothing is sent anywhere. The answers are made up, but the cache, the guard and the timing behave like the real thing.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Request">
          <form onSubmit={run} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  onClick={() => setPrompt(example.prompt)}
                  className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:border-indigo-500 hover:text-indigo-700"
                >
                  {example.label}
                </button>
              ))}
            </div>

            <label className="block text-xs text-slate-600">
              Message
              <textarea
                className={`${inputClass} mt-1 min-h-28`}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run(e);
                }}
              />
            </label>

            <label className="block text-xs text-slate-600">
              Model
              <select className={`${inputClass} mt-1`} value={model} onChange={(e) => setModel(e.target.value)}>
                {MODELS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap items-end gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={skipCache} onChange={(e) => setSkipCache(e.target.checked)} />
                Skip the cache
              </label>
              <label className="text-xs text-slate-600">
                Temperature
                <input className={`${inputClass} mt-1 w-24`} type="number" min="0" max="2" step="0.1" value={temperature} onChange={(e) => setTemperature(e.target.value)} />
              </label>
              <label className="text-xs text-slate-600">
                Max tokens (optional)
                <input className={`${inputClass} mt-1 w-28`} type="number" min="1" value={maxTokens} onChange={(e) => setMaxTokens(e.target.value)} placeholder="no limit" />
              </label>
            </div>
            <p className="text-xs text-slate-500">A token limit or a high temperature keeps an answer out of the cache.</p>

            {!demo && (
              <label className="block text-xs text-slate-600">
                Your API key
                <input
                  className={`${inputClass} mt-1 font-mono`}
                  type="password"
                  value={key}
                  onChange={(e) => changeKey(e.target.value)}
                  placeholder="ap-..."
                  autoComplete="off"
                />
                <span className="mt-1 block text-slate-500">
                  Make one on the{" "}
                  <Link to="/keys" className="font-medium text-indigo-600 hover:underline">
                    API keys page
                  </Link>
                  . It stays in this tab's memory and goes only to {GATEWAY_URL}.
                </span>
              </label>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={!canRun}>
                {busy ? "Sending..." : "Run"}
              </Button>
              <span className="text-xs text-slate-500">Ctrl+Enter also sends</span>
            </div>
          </form>
        </Card>

        <Card title="What the gateway did">
          {!result ? (
            <EmptyState title="Nothing sent yet">Send a request, then send the same one again and compare the two times.</EmptyState>
          ) : (
            <div key={history.length} className="animate-rise space-y-4">
              {result.ok ? (
                <blockquote className="rounded-xl bg-slate-50 p-4 font-serif text-lg text-slate-900">{result.answer || "(empty answer)"}</blockquote>
              ) : (
                <ErrorBox error={new Error(result.error)} />
              )}

              {result.cache && (
                <div className="space-y-1">
                  <Badge tone={cacheTone(result.cache)}>cache: {result.cache}</Badge>
                  <p className="text-sm text-slate-600">{describeCache(result.cache)}</p>
                </div>
              )}

              <div>
                <div className="font-serif text-3xl font-semibold text-slate-900">{result.ms} ms</div>
                <div className="text-xs text-slate-500">round trip from this browser</div>
                {result.comparison && (
                  <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">
                    The first answer took {result.comparison.first} ms. This one took {result.comparison.now} ms.
                  </p>
                )}
              </div>

              {result.rows.length > 0 && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  {result.rows.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-slate-500">{label}</dt>
                      <dd className="break-all font-mono text-slate-800">{value}</dd>
                    </div>
                  ))}
                  {result.usage && (
                    <div className="contents">
                      <dt className="text-slate-500">Tokens</dt>
                      <dd className="font-mono text-slate-800">{int(result.usage.total_tokens ?? 0)}</dd>
                    </div>
                  )}
                </dl>
              )}

              <details className="text-sm">
                <summary className="cursor-pointer text-indigo-600">Copy this request as code</summary>
                <div className="mt-2">
                  <Snippet text={requestSnippet(GATEWAY_URL, result.body)} />
                </div>
              </details>
            </div>
          )}
        </Card>
      </div>

      {history.length > 0 && (
        <Card title="This session">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500">
                <tr>
                  {["Time", "Model", "Cache", "Took", "Message"].map((h) => (
                    <th key={h} className="px-2 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item, index) => (
                  <tr key={`${item.at.getTime()}-${index}`}>
                    <td className="px-2 py-2">{item.at.toLocaleTimeString()}</td>
                    <td className="px-2 py-2 font-mono">{item.model}</td>
                    <td className="px-2 py-2">{item.cache ? <Badge tone={cacheTone(item.cache)}>{item.cache}</Badge> : <Badge tone="red">failed</Badge>}</td>
                    <td className="px-2 py-2">{item.ms} ms</td>
                    <td className="max-w-xs truncate px-2 py-2">{item.prompt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}