import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = "dist/_headers";
const origins = [...new Set([process.env.VITE_API_URL, process.env.VITE_GATEWAY_URL].filter(Boolean).map((value) => new URL(value).origin))];

if (existsSync(file)) {
  const text = readFileSync(file, "utf8")
    .replace("__CONNECT_ORIGINS__", origins.join(" "))
    .replace(/connect-src 'self'\s+;/, "connect-src 'self';");
  writeFileSync(file, text);
  console.log(`connect-src allows: ${origins.length ? origins.join(", ") : "only this site"}`);
}