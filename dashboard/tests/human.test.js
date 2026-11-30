import { describe, expect, it } from "vitest";
import { firstName, greetingFor, rangePhrase, summarySentence, timeAgo } from "../src/human.js";

const at = (hour) => new Date(2026, 10, 29, hour, 0, 0);

describe("greeting", () => {
  it("follows the time of day", () => {
    expect(greetingFor(at(9))).toBe("Good morning");
    expect(greetingFor(at(14))).toBe("Good afternoon");
    expect(greetingFor(at(19))).toBe("Good evening");
    expect(greetingFor(at(23))).toBe("Working late");
    expect(greetingFor(at(3))).toBe("Working late");
  });

  it("makes a first name out of an email", () => {
    expect(firstName("zeeshan.uddin42@gmail.com")).toBe("Zeeshan");
    expect(firstName("SARA_k@example.com")).toBe("Sara");
    expect(firstName("zeeshanuddin224@gmail.com")).toBe("Zeeshanuddin");
    expect(firstName("1234@example.com")).toBe("there");
    expect(firstName(undefined)).toBe("there");
  });
});

describe("sentences", () => {
  it("names a range of hours in words", () => {
    expect(rangePhrase(1)).toBe("in the last hour");
    expect(rangePhrase(24)).toBe("in the last 24 hours");
    expect(rangePhrase(168)).toBe("in the last 7 days");
    expect(rangePhrase(5)).toBe("in the last 5 hours");
  });

  it("says what happened", () => {
    const base = { requests: 1284, errors: 0, cache: { hits: 410 } };
    expect(summarySentence(base, 24)).toBe("1,284 requests in the last 24 hours, and none of them failed. The cache answered 410 without calling a model.");
    expect(summarySentence({ requests: 1, errors: 0, cache: { hits: 0 } }, 1)).toBe("1 request in the last hour, and none of them failed.");
    expect(summarySentence({ requests: 10, errors: 2, cache: { hits: 0 } }, 168)).toBe("10 requests in the last 7 days, 2 of them failed.");
  });

  it("is honest when there is nothing", () => {
    expect(summarySentence({ requests: 0, errors: 0, cache: { hits: 0 } }, 24)).toBe("Nothing has come through yet.");
    expect(summarySentence(null, 24)).toBe("Nothing has come through yet.");
  });
});

describe("time ago", () => {
  const now = new Date("2026-11-29T12:00:00Z").getTime();
  const ago = (seconds) => new Date(now - seconds * 1000).toISOString();

  it("speaks in the unit that fits", () => {
    expect(timeAgo(ago(10), now)).toBe("just now");
    expect(timeAgo(ago(60), now)).toBe("1 minute ago");
    expect(timeAgo(ago(5 * 60), now)).toBe("5 minutes ago");
    expect(timeAgo(ago(3 * 3600), now)).toBe("3 hours ago");
    expect(timeAgo(ago(2 * 86400), now)).toBe("2 days ago");
    expect(timeAgo(ago(65 * 86400), now)).toBe("2 months ago");
  });

  it("does not break on odd input", () => {
    expect(timeAgo("not a date", now)).toBe("");
    expect(timeAgo(new Date(now + 60_000).toISOString(), now)).toBe("just now");
  });
});