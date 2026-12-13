import { describe, expect, it } from "vitest";
import { constantTimeEqual } from "../src/http";

describe("webhook secret comparison", () => {
  it("accepts the same secret", async () => {
    expect(await constantTimeEqual("apify-hook-secret", "apify-hook-secret")).toBe(true);
  });
  it("rejects a different secret and a different length", async () => {
    expect(await constantTimeEqual("apify-hook-secret", "another-secret")).toBe(false);
    expect(await constantTimeEqual("short", "much-longer-secret")).toBe(false);
  });
});
