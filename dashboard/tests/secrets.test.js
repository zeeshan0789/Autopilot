import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scanDirectory, scanText } from "../scripts/scan-secrets.mjs";

const names = (text) => scanText(text).map((f) => f.name);

describe("secret scanner", () => {
  it("finds the kinds of secret that must never be in the dashboard", () => {
    expect(names(`const k = "gsk_${"a".repeat(30)}"`)).toContain("Groq API key");
    expect(names(`key: "ap-${"b".repeat(43)}"`)).toContain("Autopilot gateway key");
    expect(names(`code = "inv-${"c".repeat(24)}"`)).toContain("invite code");
    expect(names("postgres://autopilot:autopilot_dev@127.0.0.1:5432/autopilot")).toContain("database url with a password");
    expect(names("JWT_SECRET=abc")).toContain("JWT secret setting");
    expect(names("-----BEGIN PRIVATE KEY-----")).toContain("private key");
    expect(names(`Authorization: Bearer eyJ${"d".repeat(30)}`)).toContain("bearer token");
  });

  it("does not report the placeholders of the examples", () => {
    expect(scanText('$key = "ap-YOUR-KEY"; placeholder="inv-..."; Bearer ap-YOUR-KEY; postgres is a database')).toEqual([]);
  });

  it("does not put the secret in its own report", () => {
    const secret = `gsk_${"z".repeat(30)}`;
    expect(JSON.stringify(scanText(`x = "${secret}"`))).not.toContain(secret);
  });

  it("scans a folder and its subfolders", () => {
    const dir = mkdtempSync(join(tmpdir(), "scan-"));
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "index.html"), "<html>clean</html>");
    writeFileSync(join(dir, "assets", "app.js"), `var a = "gsk_${"q".repeat(30)}";`);
    const findings = scanDirectory(dir);
    expect(findings).toHaveLength(1);
    expect(findings[0].file.endsWith("app.js")).toBe(true);
  });
});