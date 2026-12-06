import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOMAIN_ERROR, isAllowedEmail, safeNext } from "@/lib/auth/domain";

// ---- Layer 1: the sign-in form uses isAllowedEmail before submitting ----
describe("sign-in form domain check", () => {
  const domains = ["iift.edu"];
  it.each(["asha@iift.edu", "ASHA@IIFT.EDU", "  ravi.k@iift.edu  "])("accepts %s", (email) => {
    expect(isAllowedEmail(email, domains)).toBe(true);
  });
  it.each(["asha@gmail.com", "asha@iift.edu.evil.com", "asha@sub.iift.edu", "asha@notiift.edu", "iift.edu", "a@b@iift.edu", ""])(
    "rejects %s",
    (email) => expect(isAllowedEmail(email, domains)).toBe(false),
  );
  it("supports a comma-separated list, case-insensitively", () => {
    expect(isAllowedEmail("x@kol.iift.edu", ["iift.edu", " KOL.IIFT.EDU "])).toBe(true);
  });
  it("shows the agreed message", () => {
    expect(DOMAIN_ERROR).toBe("Please use your IIFT email address.");
  });
});

// ---- Layer 2: the server action re-checks before calling Supabase ----
const signInWithOtp = vi.fn(async () => ({ error: null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithOtp, verifyOtp: vi.fn() } }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

describe("sendOtp server action", () => {
  beforeEach(() => {
    signInWithOtp.mockClear();
    process.env.ALLOWED_EMAIL_DOMAINS = "iift.edu";
    process.env.APP_BASE_URL = "https://pitboard.example";
  });

  const form = (email: string, next = "/r/CW-4-WR") => {
    const fd = new FormData();
    fd.set("email", email);
    fd.set("next", next);
    return fd;
  };

  it("rejects a non-IIFT email without calling Supabase", async () => {
    const { sendOtp } = await import("@/app/login/actions");
    const res = await sendOtp(undefined, form("someone@gmail.com"));
    expect(res).toEqual({ error: DOMAIN_ERROR });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("sends the OTP for an IIFT email and keeps the QR return path", async () => {
    const { sendOtp } = await import("@/app/login/actions");
    const res = await sendOtp(undefined, form("Asha@IIFT.edu"));
    expect(res).toEqual({ sentTo: "asha@iift.edu", next: "/r/CW-4-WR" });
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "asha@iift.edu",
      options: { shouldCreateUser: true, emailRedirectTo: "https://pitboard.example/auth/callback?next=%2Fr%2FCW-4-WR" },
    });
  });

  it("maps a database trigger rejection to the same message", async () => {
    signInWithOtp.mockResolvedValueOnce({ error: { message: "Database error saving new user" } } as never);
    const { sendOtp } = await import("@/app/login/actions");
    expect(await sendOtp(undefined, form("asha@iift.edu"))).toEqual({ error: DOMAIN_ERROR });
  });
});

describe("safeNext (return after sign-in)", () => {
  it.each([
    ["/r/CW-4-WR", "/r/CW-4-WR"],
    ["/issues/PB-0001?confirm=yes", "/issues/PB-0001?confirm=yes"],
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["/login?next=/x", "/"],
    [null, "/"],
  ])("%s -> %s", (input, out) => expect(safeNext(input)).toBe(out));
});
