// Looks for secrets in the built dashboard. Anything in dist/ is public: every visitor can read it.
// Usage: npm run build && npm run check:secrets     (exit code 1 when something is found)
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PATTERNS = [
  { name: "Groq API key", regex: /gsk_[A-Za-z0-9]{20,}/ },
  { name: "Autopilot gateway key", regex: /\bap-[A-Za-z0-9_-]{30,}/ },
  { name: "invite code", regex: /\binv-[A-Za-z0-9_-]{20,}/ },
  { name: "database url with a password", regex: /postgres(?:ql)?:\/\/[^\s"'`]+:[^\s"'`@]+@/ },
  { name: "JWT secret setting", regex: /JWT_SECRET\s*[=:]/ },
  { name: "private key", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "bearer token", regex: /Bearer\s+eyJ[A-Za-z0-9_-]{20,}/ },
];

const TEXT_FILES = /\.(js|mjs|css|html|map|json|txt)$/;

// The found text is cut short, so that the report itself does not leak the secret
export function scanText(text) {
  const findings = [];
  for (const { name, regex } of PATTERNS) {
    const match = regex.exec(text);
    if (match) findings.push({ name, sample: `${match[0].slice(0, 8)}...` });
  }
  return findings;
}

export function scanDirectory(directory) {
  const findings = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      findings.push(...scanDirectory(path));
    } else if (TEXT_FILES.test(entry.name)) {
      for (const finding of scanText(readFileSync(path, "utf8"))) findings.push({ file: path, ...finding });
    }
  }
  return findings;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] ?? "dist";
  let findings;
  try {
    findings = scanDirectory(target);
  } catch {
    console.error(`cannot read ${target}: run npm run build first`);
    process.exit(2);
  }
  if (findings.length === 0) {
    console.log(`no secret found in ${target}`);
  } else {
    for (const f of findings) console.error(`FOUND ${f.name} in ${f.file} (${f.sample})`);
    process.exit(1);
  }
}