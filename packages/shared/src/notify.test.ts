import { describe, expect, it } from "vitest";
import {
  DEFAULT_NOTIFY,
  allowedPhoneHost,
  cleanHandle,
  cleanNotify,
  cleanNtfyServer,
  cleanNtfyTopic,
  cleanPhone,
  hideDollars,
  isQuietHour,
  networkKind,
  notifyChannels,
  phoneMessage,
  sendsLeft,
  wantsKind,
} from "./notify";

describe("cleanHandle", () => {
  it("keeps phone numbers as digits, with the +", () => {
    expect(cleanHandle("+1 (555) 123-4567")).toBe("+15551234567");
    expect(cleanHandle("555.123.4567")).toBe("5551234567");
  });
  it("keeps emails, lower-cased", () => {
    expect(cleanHandle(" Me@iCloud.com ")).toBe("me@icloud.com");
  });
  it("refuses anything that could be more than an address", () => {
    expect(cleanHandle('x" & do shell script "rm')).toBe("");
    expect(cleanHandle("12")).toBe("");
    expect(cleanHandle("hello")).toBe("");
    expect(cleanHandle(42)).toBe("");
  });
});

describe("ntfy settings", () => {
  it("cleans the server address", () => {
    expect(cleanNtfyServer("https://ntfy.sh/")).toBe("https://ntfy.sh");
    expect(cleanNtfyServer("http://100.101.102.103:8080")).toBe("http://100.101.102.103:8080");
    expect(cleanNtfyServer("https://user:pw@ntfy.sh")).toBe("https://ntfy.sh");
    expect(cleanNtfyServer("ftp://x")).toBe("https://ntfy.sh");
    expect(cleanNtfyServer("https://ntfy.sh/?a=1")).toBe("https://ntfy.sh");
  });
  it("accepts only plain topics", () => {
    expect(cleanNtfyTopic("strategy-lab_abc123")).toBe("strategy-lab_abc123");
    expect(cleanNtfyTopic("a/b")).toBe("");
  });
});

describe("cleanNotify and cleanPhone", () => {
  it("starts with everything off", () => {
    expect(cleanNotify(undefined)).toEqual(DEFAULT_NOTIFY);
    expect(cleanNotify(undefined).on).toBe(false);
    expect(cleanPhone(undefined)).toEqual({ on: false, port: 3100, pairGen: 0 });
  });
  it("throws out bad values", () => {
    const n = cleanNotify({ on: "yes", maxPerHour: 1000, imessage: { on: true, to: "nope" } });
    expect(n.on).toBe(false);
    expect(n.maxPerHour).toBe(12);
    expect(n.imessage).toEqual({ on: true, to: "" });
    expect(cleanPhone({ on: true, port: 80 }).port).toBe(3100);
    expect(cleanPhone({ port: 4000, pairGen: 3 })).toEqual({ on: false, port: 4000, pairGen: 3 });
  });
});

describe("channels and kinds", () => {
  const n = cleanNotify({
    on: true,
    imessage: { on: true, to: "+15551234567" },
    ntfy: { on: true, topic: "t" },
  });
  it("needs each way switched on and filled in; Messages only on a Mac", () => {
    expect(notifyChannels(n, true)).toEqual(["imessage", "ntfy"]);
    expect(notifyChannels(n, false)).toEqual(["ntfy"]);
    expect(notifyChannels({ ...n, ntfy: { ...n.ntfy, topic: "" } }, false)).toEqual([]);
  });
  it("maps alert kinds to the What to send switches", () => {
    expect(wantsKind(n, "signal")).toBe(true);
    expect(wantsKind({ ...n, what: { ...n.what, signals: false } }, "signal")).toBe(false);
    expect(wantsKind(n, "something-new")).toBe(false);
  });
});

describe("message text", () => {
  it("hides every dollar figure", () => {
    expect(hideDollars("down $1,234.50 of your $2,000 limit; -$12 today; $1.2M")).toBe(
      "down $••• of your $••• limit; $••• today; $•••",
    );
    expect(hideDollars("up 3.1% on the day")).toBe("up 3.1% on the day");
  });
  it("is one line for one alert, plus the link", () => {
    expect(
      phoneMessage([{ kind: "alert", title: "NVDA closed above $140.00" }], {
        hideAmounts: true,
        link: "http://192.168.1.5:3100/stocks/NVDA",
      }),
    ).toBe("Strategy Lab: NVDA closed above $•••\nhttp://192.168.1.5:3100/stocks/NVDA");
  });
  it("bundles several alerts into one message", () => {
    const text = phoneMessage(
      ["A.", "B", "C", "D", "E"].map((title) => ({ kind: "alert", title })),
      { hideAmounts: false },
    );
    expect(text).toBe("Strategy Lab: 5 new alerts: A; B; C (+2 more)");
  });
  it("keeps long titles short", () => {
    const text = phoneMessage([{ kind: "rule", title: "x".repeat(400) }], { hideAmounts: false });
    expect(text.length).toBeLessThan(200);
    expect(text.endsWith("…")).toBe(true);
  });
});

describe("limits", () => {
  it("counts sends in the last hour", () => {
    const now = 10_000_000;
    expect(sendsLeft([now - 1000, now - 2000, now - 3_700_000], now, 3)).toBe(1);
    expect(sendsLeft([], now, 3)).toBe(3);
  });
  it("is quiet from 10 PM to 7 AM", () => {
    expect([21, 22, 23, 0, 6, 7].map(isQuietHour)).toEqual([false, true, true, true, true, false]);
  });
});

describe("networkKind", () => {
  it("lets in home networks, Tailscale and this computer", () => {
    expect(networkKind("192.168.1.20")).toBe("home");
    expect(networkKind("::ffff:10.0.0.5")).toBe("home");
    expect(networkKind("172.20.1.1")).toBe("home");
    expect(networkKind("100.101.102.103")).toBe("tailscale");
    expect(networkKind("fd7a:115c:a1e0::1")).toBe("tailscale");
    expect(networkKind("fe80::1")).toBe("home");
    expect(networkKind("127.0.0.1")).toBe("this-computer");
    expect(networkKind("::1")).toBe("this-computer");
  });
  it("turns away the open internet", () => {
    for (const a of [
      "8.8.8.8",
      "172.32.0.1",
      "100.128.0.1",
      "2001:4860::8888",
      "192.0.2.2",
      "",
      "x",
    ])
      expect(networkKind(a)).toBeNull();
  });
});

describe("allowedPhoneHost", () => {
  it("allows addresses and this computer's own names", () => {
    for (const h of [
      "192.168.1.5:3100",
      "100.64.1.2:3100",
      "macbook.local:3100",
      "macbook.tail1234.ts.net:3100",
      "macbook:3100",
      "[fd7a:115c:a1e0::1]:3100",
    ])
      expect(allowedPhoneHost(h)).toBe(true);
  });
  it("refuses other domains (DNS rebinding) and junk", () => {
    for (const h of ["evil.example.com", "evil.com:3100", "a b", "", undefined, "[::1"])
      expect(allowedPhoneHost(h)).toBe(false);
  });
});
