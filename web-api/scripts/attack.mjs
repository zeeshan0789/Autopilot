// Attacks the running stack with the scenarios of docs/PRE_DEPLOY_CHECKLIST.md and prints what happened.
// Usage (from the web-api folder):  npm run attack  [-- --web URL --gateway URL --dashboard URL --throttle]
// Needs: SIGNUP_MODE=open on the web API, the web API, the gateway and the dashboard running.
// It creates accounts named attack-...@example.com (delete them with the SQL printed at the end).
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import jwt from "jsonwebtoken";

const { values: options } = parseArgs({
  options: {
    web: { type: "string", default: "http://127.0.0.1:3001" },
    gateway: { type: "string", default: "http://127.0.0.1:8000" },
    dashboard: { type: "string", default: "http://localhost:5173" },
    throttle: { type: "boolean", default: false },
  },
});
const { web, gateway, dashboard } = options;

const SECRET_PATTERNS = [
  { name: "Groq API key", regex: /gsk_[A-Za-z0-9]{20,}/ },
  { name: "Autopilot gateway key", regex: /\bap-[A-Za-z0-9_-]{30,}/ },
  { name: "invite code", regex: /\binv-[A-Za-z0-9_-]{20,}/ },
  { name: "database url with a password", regex: /postgres(?:ql)?:\/\/[^\s"'`]+:[^\s"'`@]+@/ },
  { name: "JWT secret setting", regex: /JWT_SECRET\s*[=:]/ },
];

const results = [];
function record(scenario, name, ok, detail = "") {
  results.push({ scenario, name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  [${scenario}] ${name}${detail ? `  (${detail})` : ""}`);
}
const notApplicable = (scenario, text) => console.log(`N/A   [${scenario}] ${text}`);
const pause = (ms) => new Promise((resolveTimer) => setTimeout(resolveTimer, ms));

async function call(base, path, { method = "GET", token, body, raw, headers = {} } = {}) {
  const hasBody = body !== undefined || raw !== undefined;
  let response;
  try {
    response = await fetch(base + path, {
      method,
      headers: {
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    // The request could not even be sent (for example a header with a line break): nothing reached the server
    return { status: 0, json: null, headers: new Headers() };
  }
  let json = null;
  try {
    json = await response.json();
  } catch {
    /* not JSON */
  }
  return { status: response.status, json, headers: response.headers };
}

const tag = Math.random().toString(36).slice(2, 8);
const password = `Attack-Pass-${tag}-xyz`;

async function makeAccount(name) {
  const email = `attack-${tag}-${name}@example.com`;
  const r = await call(web, "/api/auth/signup", { method: "POST", body: { email, password } });
  if (r.status !== 201) {
    console.error(`could not create ${email}: ${r.status} ${JSON.stringify(r.json)}`);
    console.error("Signup must be open (SIGNUP_MODE=open). Signups are limited to 5 an hour per address: restart web-api to reset it.");
    process.exit(2);
  }
  return { email, token: r.json.token, id: r.json.user.id };
}

console.log(`Attacking: web ${web}, gateway ${gateway}, dashboard ${dashboard}\n`);
const A = await makeAccount("a");
const B = await makeAccount("b");
const keyA = (await call(web, "/api/keys", { method: "POST", token: A.token, body: { name: "attack key", rate_limit_per_min: 60 } })).json;
const chat = (body, key = keyA.key) => call(gateway, "/v1/chat/completions", { method: "POST", token: key, body });
const hi = [{ role: "user", content: "hi" }];

// 1. API key in the devtools
try {
  const page = await (await fetch(dashboard + "/")).text();
  const scripts = [...page.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  const files = [page];
  for (const script of scripts) files.push(await (await fetch(new URL(script, dashboard))).text());
  const found = SECRET_PATTERNS.filter((p) => p.regex.test(files.join("\n"))).map((p) => p.name);
  record("api key in devtools", `the dashboard page and its ${scripts.length} script(s) contain no secret`, found.length === 0, found.join(", "));
} catch {
  notApplicable("api key in devtools", `the dashboard at ${dashboard} is not reachable`);
}
const listed = JSON.stringify((await call(web, "/api/keys", { token: A.token })).json);
record("api key in devtools", "the key list never contains a key hash or the full key", !/key_hash/.test(listed) && !listed.includes(keyA.key));
const me = (await call(web, "/api/me", { token: A.token })).json;
record("api key in devtools", "the account data contains no password hash", !/hash/i.test(JSON.stringify(me)));

// 2. Jailbreaking the AI (abuse of the model behind the gateway)
const huge = await call(gateway, "/v1/chat/completions", {
  method: "POST",
  raw: JSON.stringify({ model: "mock", messages: [{ role: "user", content: "x".repeat(2_000_000) }] }),
});
record("jailbreak and abuse", "a request of 2 MB is refused", huge.status === 413, `status ${huge.status}`);
const many = await chat({ model: "mock", messages: Array.from({ length: 80 }, () => hi[0]) });
record("jailbreak and abuse", "80 messages are refused", many.status === 400, `status ${many.status}`);
const long = await chat({ model: "mock", messages: [{ role: "user", content: "x".repeat(40_000) }] });
record("jailbreak and abuse", "a prompt of 40000 characters is refused", long.status === 413, `status ${long.status}`);
const tokens = await chat({ model: "mock", messages: hi, max_tokens: 1_000_000 });
record("jailbreak and abuse", "max_tokens of one million is refused", tokens.status === 400, `status ${tokens.status}`);
const normal = await chat({ model: "mock", messages: hi });
record("jailbreak and abuse", "a normal request still works", normal.status === 200, `status ${normal.status}`);
notApplicable("jailbreak and abuse", "prompt injection against the model is measured by the evaluation sets (RAG and eval cases), not here");

// 3. Faked payment
notApplicable("faked a payment", "there are no payments in this project");

// 4. .env in the git history
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
try {
  record(".env in git history", "no .env file was ever committed", git("log", "--all", "--oneline", "--", "*.env") === "");
  // -G with a pattern that looks like a real key (gsk_ followed by 20 or more letters or digits). The plain text "gsk_"
  // also appears in the source of the scanners themselves, so searching for it alone finds the commit that added them.
  const leaked = git("log", "--all", "--oneline", "-Ggsk_[A-Za-z0-9]{20,}");
  record(".env in git history", "no Groq key (gsk_...) was ever committed", leaked === "", leaked.split("\n")[0]);
  const tracked = git("ls-files").split("\n").filter((f) => /(^|\/)\.env$|api_keys\.json$/.test(f));
  record(".env in git history", "no secret file is tracked now", tracked.length === 0, tracked.join(", "));
} catch {
  notApplicable(".env in git history", "git is not available here: run the commands of the checklist by hand");
}

// 5. Code in a username (and in every other field)
const payloads = ["' or 1=1 --", "'; drop table users; --", "<script>alert(1)</script>", "${7*7}", "a\nb"];
let serverErrors = 0;
let stored = 0;
for (const payload of payloads) {
  const requests = [
    call(web, "/api/auth/login", { method: "POST", body: { email: payload, password: payload } }),
    call(web, "/api/keys", { method: "POST", token: A.token, body: { name: payload } }),
    call(web, "/api/prompts", { method: "POST", token: A.token, body: { name: payload } }),
    call(web, "/api/keys", { headers: { Authorization: `Bearer ${payload.replace(/[\r\n]+/g, " ")}` } }),
  ];
  const [login, key, prompt, bearer] = await Promise.all(requests);
  for (const r of [login, key, prompt, bearer]) if (r.status >= 500) serverErrors += 1;
  if (key.status === 201 && key.json.name === payload.trim()) stored += 1; // kept as plain text
}
record("code in a username", "no payload caused a server error", serverErrors === 0, `${serverErrors} errors`);
record("code in a username", "a payload in a key name is kept as plain text, not changed", stored === payloads.length, `${stored} of ${payloads.length}`);

// 6. Swapping the number in the url
const prompt = await call(web, "/api/prompts", { method: "POST", token: A.token, body: { name: `attack_${tag}` } });
const statuses = [];
for (const id of [keyA.id - 1, keyA.id, keyA.id + 1]) {
  statuses.push((await call(web, `/api/keys/${id}/revoke`, { method: "POST", token: B.token })).status);
  statuses.push((await call(web, `/api/keys/${id}`, { method: "PATCH", token: B.token, body: { rate_limit_per_min: 1 } })).status);
}
record("swapped the url number", "another member cannot revoke or change a key by guessing its number", statuses.every((s) => s === 404), statuses.join(", "));
const stillActive = (await call(web, "/api/keys", { token: A.token })).json.keys.find((k) => k.id === keyA.id);
record("swapped the url number", "the key is still active after the attempts", stillActive?.active === true);
const bobKeys = (await call(web, `/api/keys?user_id=${A.id}`, { token: B.token })).json.keys;
record("swapped the url number", "a user id in the query string does not show the keys of someone else", bobKeys.length === 0);
const bobPrompts = (await call(web, "/api/prompts", { token: B.token })).json.prompts;
record("swapped the url number", "another member does not see the prompts of this member", prompt.status === 201 && bobPrompts.length === 0);
const bobWeights = await call(web, `/api/prompts/attack_${tag}/weights`, { method: "PUT", token: B.token, body: { weights: { 1: 1 } } });
const bobVersion = await call(web, `/api/prompts/attack_${tag}/versions`, { method: "POST", token: B.token, body: { system_prompt: "x" } });
record("swapped the url number", "another member cannot change the prompt", bobWeights.status === 404 && bobVersion.status === 404, `${bobWeights.status}, ${bobVersion.status}`);
await pause(1500); // the trace of the request above is written in the background
const aTraces = (await call(web, "/api/traces", { token: A.token })).json.traces.length;
const bTraces = (await call(web, "/api/traces", { token: B.token })).json.traces.length;
record("swapped the url number", "a member sees only the traces of their own requests", aTraces >= 1 && bTraces === 0, `member A ${aTraces}, member B ${bTraces}`);

// 7. Signing up as an admin
const adminPaths = ["/api/admin/users", "/api/admin/invites", "/api/admin/stats/overview", "/api/admin", "/api/admin/anything"];
const memberStatuses = [];
const anonymousStatuses = [];
for (const path of adminPaths) {
  memberStatuses.push((await call(web, path, { token: A.token })).status);
  anonymousStatuses.push((await call(web, path)).status);
}
record("signed up as admin", "a member gets 403 on every admin path", memberStatuses.every((s) => s === 403), memberStatuses.join(", "));
record("signed up as admin", "without a login every admin path gives 401", anonymousStatuses.every((s) => s === 401), anonymousStatuses.join(", "));
const forged = jwt.sign({ sub: String(A.id), role: "admin" }, "wrong-secret-wrong-secret-wrong-secret-1");
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const unsigned = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "1", role: "admin" })}.`;
const forgedStatuses = [
  (await call(web, "/api/admin/users", { token: forged })).status,
  (await call(web, "/api/admin/users", { token: unsigned })).status,
];
record("signed up as admin", "a forged token and an unsigned token give 401", forgedStatuses.every((s) => s === 401), forgedStatuses.join(", "));
const roleSignups = [];
for (const role of ["admin", "ADMIN"]) {
  roleSignups.push((await call(web, "/api/auth/signup", { method: "POST", body: { email: `attack-${tag}-${role}@example.com`, password, role } })).status);
}
record("signed up as admin", "a signup that asks for a role creates nothing", roleSignups.every((s) => s === 400 || s === 429), roleSignups.join(", "));
const selfPromote = await call(web, `/api/admin/users/${A.id}`, { method: "PATCH", token: A.token, body: { status: "active" } });
record("signed up as admin", "a member cannot change their own account through the admin route", selfPromote.status === 403, `status ${selfPromote.status}`);

// 8. Changing the price
const sneaky = await fetch(gateway + "/v1/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${keyA.key}` },
  body: JSON.stringify({ model: "mock", messages: hi, estimated_cost_usd: 0, user_id: 1, role: "admin", daily_request_limit: 999999, rate_limit_per_min: 999999 }),
});
const limitHeader = sneaky.headers.get("x-quota-limit");
record(
  "changed the price",
  "fields that carry a cost, a role or a limit in a request are ignored",
  sneaky.status === 422 || (sneaky.status === 200 && limitHeader === String(me.daily_request_limit)),
  `status ${sneaky.status}, quota limit ${limitHeader}, account limit ${me.daily_request_limit}`,
);

// 9. Guessing the login code
let refused = 0;
for (let i = 0; i < 14; i += 1) {
  const r = await call(web, "/api/auth/login", { method: "POST", body: { email: A.email, password: `wrong-${i}` } });
  if (r.status === 429) refused += 1;
}
record("guessed the login code", "repeated wrong passwords end in 429", refused > 0, `${refused} of 14 refused`);
const right = await call(web, "/api/auth/login", { method: "POST", body: { email: A.email, password } });
record("guessed the login code", "even the right password is refused while the account is blocked", right.status === 429, `status ${right.status}`);

// 10. Fake photo upload
const upload = await fetch(web + "/api/keys", {
  method: "POST",
  headers: { Authorization: `Bearer ${A.token}`, "Content-Type": "multipart/form-data; boundary=x" },
  body: '--x\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n\r\nnot an image\r\n--x--\r\n',
});
record("fake photo upload", "a multipart body is refused (the API has no upload route)", upload.status >= 400 && upload.status < 500, `status ${upload.status}`);
notApplicable("fake photo upload", "if an upload is ever added: check the type from the content, cap the size, store outside the served folder");

// Browser rules
const cors = await fetch(web + "/api/health", { headers: { Origin: "https://evil.example" } });
record("browser rules", "another origin is not allowed", cors.headers.get("access-control-allow-origin") !== "https://evil.example");
record("browser rules", "the server does not announce its framework", !cors.headers.has("x-powered-by"));

// The brake on wrong gateway keys (it blocks this address from /v1 for a while, so it is opt in)
if (options.throttle) {
  const statusesSeen = [];
  for (let i = 0; i < 26; i += 1) {
    statusesSeen.push((await call(gateway, "/v1/chat/completions", { method: "POST", token: `ap-wrong-${i}`, body: { model: "mock", messages: hi } })).status);
  }
  record("guessed the login code", "a flood of wrong gateway keys ends in 429", statusesSeen.includes(429), `${statusesSeen.filter((s) => s === 401).length} x 401 then ${statusesSeen.filter((s) => s === 429).length} x 429`);
  console.log("\nThis address is now blocked from the gateway /v1 routes for about 10 minutes (docker compose exec redis redis-cli flushall clears it).");
} else {
  notApplicable("guessed the login code", "the flood of wrong gateway keys was skipped (it blocks this address for 10 minutes): add --throttle");
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
console.log(`Clean up the attack accounts:  docker compose exec postgres psql -U autopilot -d autopilot -c "delete from users where email like 'attack-%@example.com'"`);
process.exit(failed.length === 0 ? 0 : 1);