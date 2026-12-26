import { describe, expect, it } from "vitest";
import { verifyRobotsPolicy } from "./publicHtmlFetch.service.js";

const agenda = "https://example.org/agenda/novembro";

describe("public source robots policy", () => {
  it("allows a missing robots file but obeys explicit restrictions", () => {
    expect(() => verifyRobotsPolicy(agenda, null)).not.toThrow();
    expect(() => verifyRobotsPolicy(agenda, "User-agent: *\nDisallow: /agenda/")).toThrow(/não autoriza/);
    expect(() => verifyRobotsPolicy(agenda, "User-agent: *\nDisallow: /agenda/\nAllow: /agenda/novembro")).not.toThrow();
  });

  it("honors a bot-specific restriction and refuses unsupported crawl delays", () => {
    expect(() => verifyRobotsPolicy(agenda, "User-agent: 77GiraGarimpeiroPilot\nDisallow: /\nUser-agent: *\nAllow: /")).toThrow(/não autoriza/);
    expect(() => verifyRobotsPolicy(agenda, "User-agent: *\nCrawl-delay: 5")).toThrow(/Crawl-delay/);
  });
});
