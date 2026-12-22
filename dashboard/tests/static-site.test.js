import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("the static site", () => {
  const headers = read("../public/_headers");
  const policy = headers.split("\n").find((line) => line.includes("Content-Security-Policy")) ?? "";

  it("has a content security policy that allows no inline script and no outside connection", () => {
    expect(policy).not.toBe("");
    expect(/script-src ([^;]*)/.exec(policy)[1].trim()).toBe("'self'");
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("connect-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe-eval");
  });

  it("sends the other protective headers", () => {
    for (const name of ["X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy", "Strict-Transport-Security"]) {
      expect(headers).toContain(name);
    }
  });

  it("loads no inline script (the policy would block it)", () => {
    const html = read("../index.html");
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)];
    expect(inline).toHaveLength(0);
    expect(existsSync(new URL("../public/theme-init.js", import.meta.url))).toBe(true);
  });

  it("sends every page to the app through the Worker assets setting, not through a _redirects rule", () => {
    expect(read("../wrangler.jsonc")).toContain('"not_found_handling": "single-page-application"');
    expect(existsSync(new URL("../public/_redirects", import.meta.url))).toBe(false);
  });
});