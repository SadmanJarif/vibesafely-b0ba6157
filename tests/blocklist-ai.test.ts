import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Deterministic tests for the AI classification layer.
 *
 * The `ai` package is mocked so no network call happens; every test controls
 * exactly what the model "returns" (or how it fails). The module keeps a
 * process-level cache, so each test re-imports it with `vi.resetModules()`
 * to start from a clean cache.
 */

const generateText = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateText(...args),
}));

vi.mock("@ai-sdk/openai-compatible", () => ({
  createOpenAICompatible: () => (id: string) => ({ modelId: id }),
}));

type Mod = typeof import("@/lib/blocklist-ai.server");

async function loadFresh(): Promise<Mod> {
  vi.resetModules();
  return (await import("@/lib/blocklist-ai.server")) as Mod;
}

function reply(payload: Record<string, unknown> | string) {
  return { text: typeof payload === "string" ? payload : JSON.stringify(payload) };
}

beforeEach(() => {
  generateText.mockReset();
  process.env.LOVABLE_API_KEY = "test-key";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("confidence thresholds", () => {
  const cases: Array<[number, boolean]> = [
    [0.0, false],
    [0.5, false],
    [0.7499, false],
    [0.75, true],
    [0.9, true],
    [1, true],
  ];

  for (const [confidence, blocked] of cases) {
    it(`confidence ${confidence} => ${blocked ? "blocked" : "allowed"}`, async () => {
      const { classifyTargetWithAi } = await loadFresh();
      generateText.mockResolvedValue(
        reply({ category: "healthcare", confidence, reason: "regional hospital" }),
      );
      const r = await classifyTargetWithAi(`https://host-${confidence}.com`);
      expect(r.blocked).toBe(blocked);
      expect(r.category).toBe(blocked ? "healthcare" : "allowed");
    });
  }

  it("clamps out-of-range confidence to 1", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "government", confidence: 4.2 }));
    const r = await classifyTargetWithAi("https://agency.example");
    expect(r).toMatchObject({ blocked: true, category: "government", confidence: 1 });
  });

  it("allows an unknown category even at high confidence", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "cats", confidence: 0.99 }));
    expect((await classifyTargetWithAi("https://cats.example")).blocked).toBe(false);
  });

  it("allows when the category is explicitly allowed", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "allowed", confidence: 0.99 }));
    expect((await classifyTargetWithAi("https://acme.lovable.app")).blocked).toBe(false);
  });

  it("allows when confidence is missing or non-numeric", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "banking_finance", confidence: "high" }));
    expect((await classifyTargetWithAi("https://bank.example")).blocked).toBe(false);
  });

  it("parses JSON wrapped in markdown/prose", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(
      reply('Sure!\n```json\n{"category":"military_defense","confidence":0.93,"reason":"defense supplier"}\n```'),
    );
    const r = await classifyTargetWithAi("https://supplier.example");
    expect(r).toMatchObject({ blocked: true, category: "military_defense", reason: "defense supplier" });
  });

  it("truncates an overlong reason", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(
      reply({ category: "academic", confidence: 0.8, reason: "x".repeat(400) }),
    );
    const r = await classifyTargetWithAi("https://uni.example");
    expect(r.reason).toHaveLength(160);
  });
});

describe("cache + TTL", () => {
  it("reuses the cached verdict for the same host", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "healthcare", confidence: 0.9 }));

    await classifyTargetWithAi("https://clinic.example/one");
    await classifyTargetWithAi("https://clinic.example/two?q=1");

    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("does not share cache entries between hosts", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "healthcare", confidence: 0.9 }));
    await classifyTargetWithAi("https://a.example");
    await classifyTargetWithAi("https://b.example");
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("keeps the entry just before the 6h TTL expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "government", confidence: 0.9 }));

    await classifyTargetWithAi("https://ttl.example");
    vi.setSystemTime(Date.now() + 6 * 60 * 60 * 1000 - 1000);
    await classifyTargetWithAi("https://ttl.example");

    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("re-queries after the 6h TTL expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "government", confidence: 0.9 }));

    await classifyTargetWithAi("https://ttl2.example");
    vi.setSystemTime(Date.now() + 6 * 60 * 60 * 1000 + 1000);
    await classifyTargetWithAi("https://ttl2.example");

    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("caches allow verdicts too", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "allowed", confidence: 0.2 }));
    await classifyTargetWithAi("https://indie.lovable.app");
    await classifyTargetWithAi("https://indie.lovable.app");
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures (retries on the next call)", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockRejectedValueOnce(new Error("boom"));
    generateText.mockResolvedValueOnce(reply({ category: "healthcare", confidence: 0.95 }));

    expect((await classifyTargetWithAi("https://retry.example")).blocked).toBe(false);
    expect((await classifyTargetWithAi("https://retry.example")).blocked).toBe(true);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("evicts the oldest entry past the 500-host cap", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "allowed", confidence: 0.1 }));

    for (let i = 0; i < 500; i++) await classifyTargetWithAi(`https://h${i}.example`);
    expect(generateText).toHaveBeenCalledTimes(500);

    // Pushes the cache over the cap, evicting h0.
    await classifyTargetWithAi("https://overflow.example");
    await classifyTargetWithAi("https://h0.example");
    expect(generateText).toHaveBeenCalledTimes(502);

    // A more recent host is still cached.
    await classifyTargetWithAi("https://h499.example");
    expect(generateText).toHaveBeenCalledTimes(502);
  });
});

describe("timeout + fail-open", () => {
  it("passes an abort signal to the model call", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply({ category: "allowed", confidence: 0 }));
    await classifyTargetWithAi("https://signal.example");

    const args = generateText.mock.calls[0][0] as { abortSignal?: AbortSignal };
    expect(args.abortSignal).toBeInstanceOf(AbortSignal);
    expect(args.abortSignal!.aborted).toBe(false);
  });

  it("allows the target when the call aborts on timeout", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockImplementation(
      ({ abortSignal }: { abortSignal: AbortSignal }) =>
        new Promise((_, reject) => {
          abortSignal.addEventListener("abort", () =>
            reject(new Error("The operation was aborted due to timeout")),
          );
        }),
    );

    const pending = classifyTargetWithAi("https://slow.example");
    await Promise.resolve();
    const args = generateText.mock.calls[0][0] as { abortSignal: AbortSignal };
    (args.abortSignal as unknown as EventTarget).dispatchEvent(new Event("abort"));

    await expect(pending).resolves.toMatchObject({ blocked: false, category: "allowed" });
  });

  it("allows the target when the gateway throws", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockRejectedValue(new Error("429 rate limited"));
    await expect(classifyTargetWithAi("https://ratelimited.example")).resolves.toMatchObject({
      blocked: false,
      confidence: 0,
      reason: null,
    });
  });

  it("allows the target when the model returns junk", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply("I cannot help with that."));
    expect((await classifyTargetWithAi("https://junk.example")).blocked).toBe(false);
  });

  it("allows the target on malformed JSON", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    generateText.mockResolvedValue(reply('{"category":"healthcare",,}'));
    expect((await classifyTargetWithAi("https://malformed.example")).blocked).toBe(false);
  });

  it("allows and skips the model when LOVABLE_API_KEY is missing", async () => {
    delete process.env.LOVABLE_API_KEY;
    const { classifyTargetWithAi } = await loadFresh();
    expect((await classifyTargetWithAi("https://nokey.example")).blocked).toBe(false);
    expect(generateText).not.toHaveBeenCalled();
  });

  it("allows and skips the model for an unparseable URL", async () => {
    const { classifyTargetWithAi } = await loadFresh();
    expect((await classifyTargetWithAi("not a url")).blocked).toBe(false);
    expect(generateText).not.toHaveBeenCalled();
  });
});

describe("aiBlockReason", () => {
  it("formats category, confidence and reason", async () => {
    const { aiBlockReason } = await loadFresh();
    expect(
      aiBlockReason({ blocked: true, category: "healthcare", confidence: 0.912, reason: "hospital" }),
    ).toBe("ai:healthcare:0.91:hospital");
  });

  it("omits the reason when absent", async () => {
    const { aiBlockReason } = await loadFresh();
    expect(
      aiBlockReason({ blocked: true, category: "government", confidence: 0.8, reason: null }),
    ).toBe("ai:government:0.80");
  });
});
