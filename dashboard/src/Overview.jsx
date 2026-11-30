import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GATEWAY_URL } from "./api.js";
import { useAuth } from "./auth.jsx";
import { Card, EmptyState, ErrorBox, RangeSelect, Skeleton, Stat } from "./components.jsx";
import { Snippet } from "./CopyButton.jsx";
import { int, ms, pct, shortTime, usd } from "./format.js";
import { firstName, greetingFor, summarySentence } from "./human.js";
import { powershellSnippet } from "./snippets.js";
import { useTheme } from "./theme.jsx";
import TraceTable from "./TraceTable.jsx";
import { useFetch } from "./useFetch.js";

const BREAKDOWNS = [
  { value: "route", label: "Routing rule" },
  { value: "provider", label: "Provider" },
  { value: "model", label: "Served model" },
  { value: "cache", label: "Cache result" },
  { value: "status", label: "Status" },
];

// recharts draws with colour attributes, which cannot use CSS variables: one set per theme
const PALETTE = {
  light: { requests: "#1F8579", requestsFill: "#A6D5CE", hits: "#B7791F", hitsFill: "#F1DDAA", errors: "#D1495B", errorsFill: "#F4C2C9", grid: "#E6DFD3", tick: "#7D7466" },
  dark: { requests: "#5CC4B7", requestsFill: "#1A4D47", hits: "#E0A93B", hitsFill: "#4A3A14", errors: "#F07188", errorsFill: "#4C1D2B", grid: "#2A251F", tick: "#9A9183" },
};

const tooltipStyle = {
  background: "rgb(var(--card))",
  border: "1px solid rgb(var(--slate-200))",
  borderRadius: 12,
  color: "rgb(var(--slate-800))",
  fontSize: 12,
};

function Chart({ children, height = 260 }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

function GetStarted() {
  const { user } = useAuth();
  const keys = useFetch("/api/keys");
  const hasKey = (keys.data?.keys ?? []).some((key) => key.active);

  return (
    <Card title="Get started" subtitle="Three steps and your first request shows up on this page.">
      <ol className="space-y-5 text-sm text-slate-700">
        <li>
          <div className="font-medium text-slate-900">1. Create an API key {hasKey && <span className="text-emerald-600">(you have one)</span>}</div>
          <p className="mt-1 text-slate-600">
            Keys are made on the{" "}
            <Link to="/keys" className="font-medium text-indigo-600 hover:underline">
              API keys page
            </Link>
            . A key is shown once, copy it somewhere safe.
          </p>
        </li>
        <li>
          <div className="font-medium text-slate-900">2. Send a request to the gateway</div>
          <p className="mb-2 mt-1 text-slate-600">Replace ap-YOUR-KEY with your key. The model name auto lets the gateway choose a model.</p>
          <Snippet text={powershellSnippet(GATEWAY_URL)} />
        </li>
        <li>
          <div className="font-medium text-slate-900">3. Come back and refresh</div>
          <p className="mt-1 text-slate-600">The request appears in the charts and in the latest requests below.</p>
        </li>
      </ol>
      {user.role !== "admin" && (
        <p className="mt-5 text-xs text-slate-500">
          Your account can send {int(user.daily_request_limit)} requests a day (all keys together) and ask for answers of up to {int(user.max_tokens_cap)} tokens.
        </p>
      )}
    </Card>
  );
}

function RecentRequests() {
  const recent = useFetch("/api/traces", { limit: 8 });
  return (
    <Card title="Latest requests">
      <ErrorBox error={recent.error} />
      {recent.loading && !recent.data ? <Skeleton className="h-32 w-full" /> : <TraceTable traces={recent.data?.traces ?? []} />}
    </Card>
  );
}

// scope "mine": the numbers of the logged in user. scope "platform": everybody (the admin pages only).
export default function Overview({ base = "/api/stats", title, scope = "mine" }) {
  const { user } = useAuth();
  const { dark } = useTheme();
  const colors = dark ? PALETTE.dark : PALETTE.light;
  const [hours, setHours] = useState(24);
  const [by, setBy] = useState("route");
  const bucket = hours <= 48 ? "hour" : "day";

  const overview = useFetch(`${base}/overview`, { hours });
  const series = useFetch(`${base}/timeseries`, { hours, bucket });
  const breakdown = useFetch(`${base}/breakdown`, { hours, by });

  const o = overview.data;
  const points = (series.data?.points ?? []).map((p) => ({ ...p, label: shortTime(p.bucket, bucket) }));
  const axis = { tick: { fontSize: 11, fill: colors.tick }, stroke: colors.grid };
  const heading = title ?? `${greetingFor()}, ${firstName(user.email)}`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{heading}</h1>
          <p className="mt-1 text-sm text-slate-600">{o ? summarySentence(o, hours) : "Looking at the numbers..."}</p>
        </div>
        <RangeSelect hours={hours} onChange={setHours} />
      </div>

      <ErrorBox error={overview.error} />
      {overview.loading && !o && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      )}

      {o && o.requests === 0 && scope === "mine" && <GetStarted />}

      {o && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Requests" to={o.requests} format={int} value={int(o.requests)} hint={`${int(o.fallbacks)} used a fallback`} delay={0} />
          <Stat label="Error rate" to={o.error_rate} format={pct} value={pct(o.error_rate)} hint={`${int(o.errors)} errors`} delay={50} />
          <Stat
            label="Cache hit rate"
            to={o.cache.hit_rate}
            format={pct}
            value={pct(o.cache.hit_rate)}
            hint={`${int(o.cache.hits)} of ${int(o.cache.consulted)} looked up, ${int(o.cache.blocked)} blocked by the guard, ${int(o.cache.bypass)} bypassed`}
            delay={100}
          />
          <Stat
            label="Latency (provider calls)"
            to={o.latency_ms.avg}
            format={ms}
            value={ms(o.latency_ms.avg)}
            hint={`p95 ${ms(o.latency_ms.p95)}, cache hits ${ms(o.latency_ms.avg_cache_hit)}`}
            delay={150}
          />
          <Stat label="Estimated cost spent" to={o.cost.spent_usd} format={usd} value={usd(o.cost.spent_usd)} hint="at list prices, not real spend" delay={200} />
          <Stat
            label="Estimated cost saved"
            to={o.cost.saved_usd}
            format={usd}
            value={usd(o.cost.saved_usd)}
            hint={`${pct(o.cost.saving_pct)} of what the same traffic would have cost`}
            delay={250}
          />
          <Stat label="Tokens saved" to={o.tokens.saved} format={int} value={int(o.tokens.saved)} hint={`${int(o.tokens.used)} tokens used`} delay={300} />
        </div>
      )}

      <Card title="Requests over time" subtitle={`One point per ${bucket}`}>
        <ErrorBox error={series.error} />
        {series.loading && !series.data ? (
          <Skeleton className="h-64 w-full" />
        ) : points.length === 0 ? (
          <EmptyState title="No traffic in this period">Send a request through the gateway and it appears here.</EmptyState>
        ) : (
          <Chart>
            <AreaChart data={points}>
              <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
              <XAxis dataKey="label" {...axis} />
              <YAxis allowDecimals={false} {...axis} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="requests" name="Requests" stroke={colors.requests} fill={colors.requestsFill} />
              <Area type="monotone" dataKey="cache_hits" name="Cache hits" stroke={colors.hits} fill={colors.hitsFill} />
              <Area type="monotone" dataKey="errors" name="Errors" stroke={colors.errors} fill={colors.errorsFill} />
            </AreaChart>
          </Chart>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Estimated cost" subtitle="At published list prices. The real spend is $0 (free tiers and a local model).">
          {series.loading && !series.data ? (
            <Skeleton className="h-64 w-full" />
          ) : points.length === 0 ? (
            <EmptyState title="Nothing to show yet" />
          ) : (
            <Chart>
              <LineChart data={points}>
                <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
                <XAxis dataKey="label" {...axis} />
                <YAxis tickFormatter={usd} width={80} {...axis} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => usd(value)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="cost_spent_usd" name="Spent" stroke={colors.requests} dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="cost_saved_usd" name="Saved by the cache" stroke={colors.hits} dot={false} strokeWidth={2} />
              </LineChart>
            </Chart>
          )}
        </Card>

        <Card
          title="Requests by"
          actions={
            <select
              value={by}
              onChange={(event) => setBy(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
            >
              {BREAKDOWNS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          }
        >
          <ErrorBox error={breakdown.error} />
          {breakdown.loading && !breakdown.data ? (
            <Skeleton className="h-64 w-full" />
          ) : (breakdown.data?.items ?? []).length === 0 ? (
            <EmptyState title="Nothing to show yet" />
          ) : (
            <Chart>
              <BarChart data={breakdown.data.items} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
                <XAxis type="number" allowDecimals={false} {...axis} />
                <YAxis type="category" dataKey="name" width={150} {...axis} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: colors.grid, opacity: 0.4 }} />
                <Bar dataKey="requests" name="Requests" fill={colors.requests} radius={[0, 6, 6, 0]} />
              </BarChart>
            </Chart>
          )}
        </Card>
      </div>

      {scope === "mine" && <RecentRequests />}
    </>
  );
}