import { describe, expect, it } from "vitest";
import { collectQualityFindings } from "@/lib/audits.server";

const GOOD_HTML = `<!doctype html><html lang="en"><head>
<title>VibeSafely — scan your app</title>
<meta name="description" content="Find exposed keys and fix them fast.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:title" content="VibeSafely">
<meta property="og:description" content="Scan your app">
<link rel="canonical" href="https://x.test/">
<script type="application/ld+json">{"@type":"FAQPage"}</script>
</head><body><main><h1>Scan your app</h1><h2>How does it work?</h2>
<p>${"Real server rendered copy. ".repeat(40)}</p>
<a href="/privacy">Privacy</a>
<img src="/a.png" alt="a"><button>Go</button></main></body></html>`;

const HEADERS = {
  "cache-control": "public, max-age=60",
  "content-encoding": "br",
};

function run(html: string, headers: Record<string, string> = HEADERS, extra = {}) {
  return collectQualityFindings({ url: "https://x.test/", html, headers, ...extra });
}

const titles = (fs: ReturnType<typeof run>) => fs.map((f) => f.title);

describe("quality audits — clean page", () => {
  it("produces no findings for a well-formed document", () => {
    expect(titles(run(GOOD_HTML))).toEqual([]);
  });
});

describe("seo", () => {
  it("flags a missing title and description", () => {
    const t = titles(run("<html lang=en><body><h1>Hi</h1></body></html>"));
    expect(t).toContain("Missing <title>");
    expect(t).toContain("Missing meta description");
  });

  it("flags noindex as high severity", () => {
    const f = run(GOOD_HTML.replace("</head>", '<meta name="robots" content="noindex,follow"></head>'));
    const hit = f.find((x) => x.title === "Page is set to noindex");
    expect(hit?.severity).toBe("high");
  });

  it("flags noindex delivered via x-robots-tag", () => {
    const f = run(GOOD_HTML, { ...HEADERS, "X-Robots-Tag": "noindex" });
    expect(titles(f)).toContain("Page is set to noindex");
  });

  it("flags multiple h1 tags", () => {
    const f = run(GOOD_HTML.replace("<h2>", "<h1>b</h1><h2>"));
    expect(titles(f)).toContain("Multiple H1 headings");
  });

  it("flags an over-long title", () => {
    const long = `<title>${"x".repeat(80)}</title>`;
    const f = run(GOOD_HTML.replace(/<title>[^<]*<\/title>/, long));
    expect(titles(f)).toContain("Title tag too long");
  });
});

describe("aeo", () => {
  it("flags missing JSON-LD", () => {
    const f = run(GOOD_HTML.replace(/<script[\s\S]*?<\/script>/, ""));
    expect(titles(f)).toContain("No JSON-LD structured data");
  });

  it("flags a shell page with no server-rendered text", () => {
    const f = run('<html lang="en"><head><title>App</title></head><body><div id="root"></div></body></html>');
    expect(titles(f)).toContain("Little server-rendered text");
  });
});

describe("accessibility", () => {
  it("flags images without alt", () => {
    const f = run(GOOD_HTML.replace('<img src="/a.png" alt="a">', '<img src="/a.png">'));
    expect(titles(f)).toContain("1 image without alt text");
  });

  it("flags disabled zoom", () => {
    const f = run(GOOD_HTML.replace("initial-scale=1", "initial-scale=1, user-scalable=no"));
    expect(titles(f)).toContain("Zoom disabled on mobile");
  });

  it("flags an unlabeled input", () => {
    const f = run(GOOD_HTML.replace("<button>Go</button>", '<input type="email"><button>Go</button>'));
    expect(titles(f)).toContain("1 form input without a label");
  });

  it("accepts an input labelled via aria-label", () => {
    const f = run(GOOD_HTML.replace("<button>Go</button>", '<input type="email" aria-label="Email"><button>Go</button>'));
    expect(titles(f).join()).not.toContain("without a label");
  });
});

describe("performance", () => {
  it("flags slow ttfb and scales severity", () => {
    const slow = run(GOOD_HTML, HEADERS, { ttfbMs: 2_000 });
    expect(slow.find((f) => f.title === "Slow time to first byte")?.severity).toBe("low");
    const slower = run(GOOD_HTML, HEADERS, { ttfbMs: 4_000 });
    expect(slower.find((f) => f.title === "Slow time to first byte")?.severity).toBe("medium");
  });

  it("ignores fast responses", () => {
    expect(titles(run(GOOD_HTML, HEADERS, { ttfbMs: 300 }))).toEqual([]);
  });

  it("flags missing compression and cache headers", () => {
    const t = titles(run(GOOD_HTML, {}));
    expect(t).toContain("No Cache-Control header");
    expect(t).toContain("Response not compressed");
  });

  it("flags render-blocking scripts but not defer/async/module", () => {
    expect(titles(run(GOOD_HTML.replace("</body>", '<script src="/a.js"></script></body>'))))
      .toContain("1 render-blocking script");
    expect(titles(run(GOOD_HTML.replace("</body>", '<script defer src="/a.js"></script></body>'))))
      .toEqual([]);
    expect(titles(run(GOOD_HTML.replace("</body>", '<script type="module" src="/a.js"></script></body>'))))
      .toEqual([]);
  });
});

describe("privacy", () => {
  it("flags trackers without a consent banner", () => {
    const f = run(GOOD_HTML.replace("</body>", '<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script></body>'));
    const hit = f.find((x) => x.title.includes("with no consent banner"));
    expect(hit?.severity).toBe("medium");
    expect(hit?.evidence).toContain("Google Analytics");
  });

  it("downgrades when a consent tool is present", () => {
    const f = run(
      GOOD_HTML.replace(
        "</body>",
        '<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script><script src="https://consent.cookiebot.com/uc.js"></script></body>',
      ),
    );
    const hit = f.find((x) => x.title.includes("tracker"));
    expect(hit?.severity).toBe("low");
  });

  it("flags a form posting over http", () => {
    const f = run(GOOD_HTML.replace("</main>", '<form action="http://x.test/p"></form></main>'));
    expect(f.find((x) => x.title === "Form posts over plain HTTP")?.severity).toBe("high");
  });

  it("flags a missing privacy policy link", () => {
    const f = run(GOOD_HTML.replace('<a href="/privacy">Privacy</a>', ""));
    expect(titles(f)).toContain("No privacy policy link found");
  });
});

describe("robustness", () => {
  it("never throws on garbage input", () => {
    expect(() => run("<<<>>> not html")).not.toThrow();
  });
});