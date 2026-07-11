import { describe, it, expect } from "vitest";
import { mintApiToken, sha256Hex, extractBearer } from "@/lib/api-auth.server";

describe("api-auth", () => {
  it("mints tokens in the expected shape", () => {
    const { token, prefix } = mintApiToken();
    expect(token).toMatch(/^vs_[a-z0-9]{8}\.[a-z0-9]{40}$/);
    expect(token.startsWith(`vs_${prefix}.`)).toBe(true);
    expect(prefix).toHaveLength(8);
  });

  it("hashing is stable and different tokens hash differently", async () => {
    const a = await sha256Hex("vs_aaaaaaaa.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    const b = await sha256Hex("vs_aaaaaaaa.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    const c = await sha256Hex("vs_bbbbbbbb.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("extractBearer accepts valid tokens and rejects everything else", () => {
    const { token } = mintApiToken();
    const req = (auth?: string) =>
      new Request("https://example.test/api/public/v1/scans", {
        headers: auth ? { authorization: auth } : {},
      });

    expect(extractBearer(req(`Bearer ${token}`))).toBe(token);
    expect(extractBearer(req(`bearer ${token}`))).toBe(token);
    expect(extractBearer(req())).toBeNull();
    expect(extractBearer(req("Bearer not-a-token"))).toBeNull();
    expect(extractBearer(req("Basic abc123"))).toBeNull();
    expect(extractBearer(req(`Bearer vs_short.tooshort`))).toBeNull();
  });
});