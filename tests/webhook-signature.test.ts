import { createHmac } from "node:crypto";
import { describe, expect, it, beforeEach } from "vitest";
import { verifyMetaSignature, verifyWebhookToken } from "@/lib/whatsapp/webhook";

const SECRET = "meta-app-secret-test";

function sign(body: string, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;
}

describe("verifyMetaSignature", () => {
  it("accepts a valid sha256 signature", () => {
    const body = JSON.stringify({ entry: [] });
    expect(verifyMetaSignature(body, sign(body), SECRET)).toBe(true);
  });

  it("rejects a signature created with a different secret", () => {
    const body = JSON.stringify({ entry: [] });
    expect(verifyMetaSignature(body, sign(body, "wrong-secret"), SECRET)).toBe(false);
  });

  it("rejects a tampered payload", () => {
    const body = JSON.stringify({ entry: [] });
    const signature = sign(body);
    expect(verifyMetaSignature(`${body} `, signature, SECRET)).toBe(false);
  });

  it("rejects missing signatures and secrets", () => {
    const body = "{}";
    expect(verifyMetaSignature(body, null, SECRET)).toBe(false);
    expect(verifyMetaSignature(body, sign(body), "")).toBe(false);
    expect(verifyMetaSignature(body, "sha256=zzzz", SECRET)).toBe(false);
  });
});

describe("verifyWebhookToken", () => {
  beforeEach(() => {
    process.env.WHATSAPP_VERIFY_TOKEN = "verify-me";
  });

  it("accepts the configured verification token", () => {
    expect(verifyWebhookToken("verify-me")).toBe(true);
  });

  it("rejects unknown or empty tokens", () => {
    expect(verifyWebhookToken("nope")).toBe(false);
    expect(verifyWebhookToken(null)).toBe(false);
  });
});
