import { describe, expect, it } from "vitest";

import { site } from "./site";

describe("site", () => {
  it("holds the owner, tagline and social links", () => {
    expect(site.owner).toBe("K-T-Ng");
    expect(site.tagline).toBe(
      "I build APIs by day and nap-friendly side projects by night.",
    );
    expect(site.social.github).toBe("https://github.com/K-T-Ng");
    expect(site.social.instagram).toBe(
      "https://www.instagram.com/kuoktong_ng/",
    );
  });
});
