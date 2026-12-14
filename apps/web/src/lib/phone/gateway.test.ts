import { describe, expect, it } from "vitest";
import { rewriteLocation, safePath } from "./gateway";

describe("safePath", () => {
  it("passes ordinary pages through", () => {
    expect(safePath("/today")).toBe("/today");
    expect(safePath("/stocks/NVDA?tab=chart")).toBe("/stocks/NVDA?tab=chart");
    expect(safePath("/a/../alerts")).toBe("/alerts");
  });
  it("never passes the desktop app's routes or the sign-in endpoints", () => {
    for (const p of [
      "/api/desktop/menu-bar",
      "/api//desktop/menu-bar",
      "/api/./desktop/menu-bar",
      "/api/%64esktop/menu-bar",
      "/API/DESKTOP/x",
      "/api/auth/callback/password",
      "/api/%61uth/signin/github",
    ])
      expect(safePath(p)).toBeNull();
  });
  it("refuses requests that aren't a path", () => {
    expect(safePath("http://evil.com/")).toBeNull();
    expect(safePath("*")).toBeNull();
  });
  it("keeps the session endpoints a signed-in phone needs", () => {
    expect(safePath("/api/auth/session")).toBe("/api/auth/session");
  });
});

describe("rewriteLocation", () => {
  it("points redirects at the phone's address", () => {
    expect(
      rewriteLocation("http://localhost:3000/sign-in?x=1", 3000, "http://192.168.1.5:3100"),
    ).toBe("http://192.168.1.5:3100/sign-in?x=1");
    expect(rewriteLocation("http://127.0.0.1:3000", 3000, "http://a:3100")).toBe("http://a:3100");
  });
  it("leaves other redirects alone", () => {
    expect(rewriteLocation("/today", 3000, "http://a:3100")).toBe("/today");
    expect(rewriteLocation("http://localhost:30001/x", 3000, "http://a:3100")).toBe(
      "http://localhost:30001/x",
    );
    expect(rewriteLocation("https://github.com/login", 3000, "http://a:3100")).toBe(
      "https://github.com/login",
    );
  });
});
