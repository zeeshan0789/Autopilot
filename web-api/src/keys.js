import { createHash, randomBytes } from "node:crypto";



export function generateApiKey() {
  return "ap-" + randomBytes(32).toString("base64url");
}

export function hashApiKey(key) {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function keyIdOf(hash) {
  return hash.slice(0, 8);
}


export function generateInviteCode() {
  return "inv-" + randomBytes(18).toString("base64url");
}

export const hashInviteCode = hashApiKey;