import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { signToken } from "../src/auth.js";
import { createDb, DEFAULT_DATABASE_URL } from "../src/db.js";
import { createRateLimiter } from "../src/rateLimit.js";
import { config as baseConfig } from "./helpers.js";

// These tests use the real database of docker compose. They skip themselves when it is not running.
const db = createDb(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);
const reachable = await db.query("select 1").then(
  () => true,
  () => false,
);

const tag = Math.random().toString(36).slice(2, 10);
const config = { ...baseConfig, signupMode: "open", maxUsers: 1_000_000, maxKeysPerUser: 10, maxPromptsPerUser: 10 };
const generous = () => createRateLimiter({ windowMs: 60_000, max: 100_000 });
const app = createApp({ db, config, loginLimiter: generous(), signupLimiter: generous() });

const ids = {};
const as = (name) => ({ Authorization: `Bearer ${signToken({ id: ids[name] }, config)}` });

async function addUser(name, role) {
  const { rows } = await db.query(
    "insert into users (email, password_hash, role) values ($1, 'not-a-real-hash', $2) returning id",
    [`it-${tag}-${name}@example.com`, role],
  );
  ids[name] = rows[0].id;
}

// The table of traces belongs to the gateway: fill every required column that has no default
// in the database (some defaults live in the Python code), with a value that fits its type
async function insertTrace(overrides) {
  const { rows } = await db.query(
    `select column_name, data_type from information_schema.columns
     where table_schema = 'public' and table_name = 'traces' and is_nullable = 'NO' and column_default is null`,
  );
  const names = Object.keys(overrides);
  const params = Object.values(overrides);
  const placeholders = names.map((_, i) => `$${i + 1}`);
  const param = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  for (const { column_name, data_type } of rows) {
    if (column_name in overrides) continue;
    names.push(column_name);
    if (data_type === "uuid") placeholders.push("gen_random_uuid()");
    else if (/json/.test(data_type)) placeholders.push(param("{}"));
    else if (/int|numeric|double|real|float/.test(data_type)) placeholders.push(param(0));
    else if (data_type === "boolean") placeholders.push(param(false));
    else if (/timestamp/.test(data_type)) placeholders.push(param(new Date()));
    else placeholders.push(param("x"));
  }
  await db.query(`insert into traces (${names.join(", ")}) values (${placeholders.join(", ")})`, params);
}

afterAll(async () => {
  if (reachable) {
    const mine = "select id from users where email like $1";
    await db.query(`delete from traces where user_id in (${mine})`, [`it-${tag}-%`]);
    await db.query("delete from users where email like $1", [`it-${tag}-%`]); // keys and prompts go with them
  }
  await db.close();
});

describe.skipIf(!reachable)("ownership with the real database", () => {
  let aliceKey;

  beforeAll(async () => {
    await addUser("admin", "admin");
    await addUser("alice", "member");
    await addUser("bob", "member");
  });

  it("keeps the keys of a member private", async () => {
    const created = await request(app).post("/api/keys").set(as("alice")).send({ name: "alice key" });
    expect(created.status).toBe(201);
    aliceKey = created.body;

    const bob = await request(app).get("/api/keys").set(as("bob"));
    expect(bob.body.keys).toEqual([]);
    const alice = await request(app).get("/api/keys").set(as("alice"));
    expect(alice.body.keys.map((k) => k.id)).toEqual([aliceKey.id]);
    expect(JSON.stringify(alice.body)).not.toMatch(/key_hash/);
  });

  it("does not let another member change or revoke a key by guessing its number", async () => {
    for (const id of [aliceKey.id - 1, aliceKey.id, aliceKey.id + 1]) {
      expect((await request(app).post(`/api/keys/${id}/revoke`).set(as("bob"))).status).toBe(404);
      expect((await request(app).patch(`/api/keys/${id}`).set(as("bob")).send({ rate_limit_per_min: 1 })).status).toBe(404);
    }
    const { rows } = await db.query("select active, rate_limit_per_min from api_keys where id = $1", [aliceKey.id]);
    expect(rows[0]).toEqual({ active: true, rate_limit_per_min: 60 });
  });

  it("keeps prompts private and lets two members use the same name", async () => {
    expect((await request(app).post("/api/prompts").set(as("alice")).send({ name: "qa" })).status).toBe(201);
    const version = await request(app)
      .post("/api/prompts/qa/versions")
      .set(as("alice"))
      .send({ system_prompt: "You are the assistant of Alice.", weight: 1 });
    expect(version.status).toBe(201);
    expect(version.body.version).toBe(1);

    expect((await request(app).get("/api/prompts").set(as("bob"))).body.prompts).toEqual([]);
    expect((await request(app).post("/api/prompts/qa/versions").set(as("bob")).send({ system_prompt: "x" })).status).toBe(404);
    expect((await request(app).post("/api/prompts").set(as("bob")).send({ name: "qa" })).status).toBe(201);
    expect((await request(app).put("/api/prompts/qa/weights").set(as("bob")).send({ weights: { 1: 99 } })).status).toBe(404);

    const { rows } = await db.query(
      `select v.weight from prompt_versions v join prompts p on p.id = v.prompt_id where p.user_id = $1`,
      [ids.alice],
    );
    expect(rows).toEqual([{ weight: 1 }]);
  });

  it("shows each member only the traces and the numbers of their own requests", async () => {
    const traceAlice = randomUUID();
    const traceBob = randomUUID();
    await insertTrace({ request_id: traceAlice, user_id: ids.alice, status: "success" });
    await insertTrace({ request_id: traceBob, user_id: ids.bob, status: "success" });

    const alice = await request(app).get("/api/traces").set(as("alice"));
    expect(alice.body.traces.map((t) => t.request_id)).toEqual([traceAlice]);
    const bob = await request(app).get("/api/traces").set(as("bob"));
    expect(bob.body.traces.map((t) => t.request_id)).toEqual([traceBob]);

    expect((await request(app).get("/api/stats/overview").set(as("alice"))).body.requests).toBe(1);
    expect((await request(app).get("/api/stats/overview").set(as("bob"))).body.requests).toBe(1);
    expect((await request(app).get("/api/stats/timeseries").set(as("bob"))).status).toBe(200);
    expect((await request(app).get("/api/stats/breakdown?by=provider").set(as("bob"))).status).toBe(200);
    expect((await request(app).get("/api/stats/prompts").set(as("bob"))).status).toBe(200);
  });

  it("keeps the platform numbers and the user list for administrators", async () => {
    expect((await request(app).get("/api/admin/stats/overview").set(as("alice"))).status).toBe(403);
    expect((await request(app).get("/api/admin/users").set(as("alice"))).status).toBe(403);

    const platform = await request(app).get("/api/admin/stats/overview").set(as("admin"));
    expect(platform.status).toBe(200);
    expect(platform.body.requests).toBeGreaterThanOrEqual(2);

    const users = await request(app).get("/api/admin/users").set(as("admin"));
    expect(users.status).toBe(200);
    const emails = users.body.users.map((u) => u.email);
    expect(emails).toContain(`it-${tag}-alice@example.com`);
    expect(JSON.stringify(users.body)).not.toMatch(/password_hash|not-a-real-hash/);

    expect((await request(app).get("/api/admin/invites").set(as("admin"))).status).toBe(200);
  });

  it("applies a suspension at once and does not let a member promote anyone", async () => {
    expect((await request(app).patch(`/api/admin/users/${ids.alice}`).set(as("admin")).send({ status: "suspended" })).status).toBe(200);
    expect((await request(app).get("/api/me").set(as("alice"))).status).toBe(403);
    expect((await request(app).patch(`/api/admin/users/${ids.alice}`).set(as("admin")).send({ status: "active" })).status).toBe(200);
    expect((await request(app).get("/api/me").set(as("alice"))).status).toBe(200);

    expect((await request(app).patch(`/api/admin/users/${ids.bob}`).set(as("alice")).send({ status: "suspended" })).status).toBe(403);
    expect((await request(app).patch(`/api/admin/users/${ids.admin}`).set(as("admin")).send({ status: "suspended" })).status).toBe(400);
    const { rows } = await db.query("select role, status from users where id = $1", [ids.bob]);
    expect(rows[0]).toEqual({ role: "member", status: "active" });
  });

  it("signs up a member with the starting limits, and never an admin", async () => {
    const email = `it-${tag}-signup@example.com`;
    const created = await request(app).post("/api/auth/signup").send({ email, password: "a-long-password" });
    expect(created.status).toBe(201);
    expect(created.body.user.role).toBe("member");

    const { rows } = await db.query("select role, daily_request_limit, max_tokens_cap from users where email = $1", [email]);
    expect(rows[0]).toEqual({ role: "member", daily_request_limit: config.newUserDailyLimit, max_tokens_cap: config.newUserMaxTokens });

    expect((await request(app).post("/api/auth/signup").send({ email, password: "a-long-password" })).status).toBe(409);
    const withRole = await request(app).post("/api/auth/signup").send({ email: `it-${tag}-x@example.com`, password: "a-long-password", role: "admin" });
    expect(withRole.status).toBe(400);
  });
});