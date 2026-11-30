import { int } from "./format.js";

export function greetingFor(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 22) return "Good evening";
  return "Working late";
}

export function firstName(email) {
  const local = String(email ?? "").split("@")[0];
  const part = local.split(/[._+-]/)[0].replace(/\d+/g, "");
  if (!part) return "there";
  return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
}

export function rangePhrase(hours) {
  if (hours === 1) return "in the last hour";
  if (hours % 24 === 0) return hours === 24 ? "in the last 24 hours" : `in the last ${hours / 24} days`;
  return `in the last ${hours} hours`;
}

// One sentence that says what happened, in words
export function summarySentence(overview, hours) {
  if (!overview || overview.requests === 0) return "Nothing has come through yet.";
  const noun = overview.requests === 1 ? "request" : "requests";
  let text = `${int(overview.requests)} ${noun} ${rangePhrase(hours)}`;
  text += overview.errors === 0 ? ", and none of them failed" : `, ${int(overview.errors)} of them failed`;
  const hits = overview.cache?.hits ?? 0;
  if (hits > 0) text += `. The cache answered ${int(hits)} without calling a model`;
  return `${text}.`;
}

export function timeAgo(value, now = Date.now()) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((now - then) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.round(days / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}