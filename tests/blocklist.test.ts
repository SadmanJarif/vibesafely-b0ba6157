import { describe, it, expect } from "vitest";
import { isDomainBlocked, getBlockReasonInternal, assertScannable } from "@/lib/blocklist";

const BLOCKED = [
  "https://parliament.gov.uk",
  "https://senate.gov",
  "https://military.com",
  "https://hospital.nhs.uk",
  "https://wellsfargo.com",
  "https://stripe.com",
  "https://lockheed-martin.com",
  "https://power-plant.com",
  "https://nuclear-facility.org",
  "https://cia.gov",
  "https://fbi.gov",
  "https://interpol.int",
  "https://bundeswehr.de",
  "https://hospital-booking.app",
  "https://myhospital.com",
  "https://kantei.go.jp",
  "https://mit.edu",
  "https://ox.ac.uk",
  "https://water-utility.gov.au",
  "https://defence.gouv.fr",
  "https://gobierno.gob.mx",
  "https://justice.gc.ca",
  "https://airport-authority.co.uk",
  "https://portal.nhs.uk",
];

const ALLOWED = [
  "https://myproject.com",
  "https://startup.io",
  "https://lovable-app.xyz",
  "https://saas-tool.dev",
  "https://techstartup.co",
  "https://my-business.net",
  // regression guards against over-broad short tokens
  "https://booking.com",
  "https://whoop.com",
  "https://understood.org",
  "https://feddit.io",
  "https://vibesafely.lovable.app",
  "https://iceland-travel.com",
];

describe("blocklist", () => {
  it.each(BLOCKED)("blocks %s", (url) => {
    expect(isDomainBlocked(url)).toBe(true);
    expect(getBlockReasonInternal(url)).toBeTruthy();
  });

  it.each(ALLOWED)("allows %s", (url) => {
    expect(isDomainBlocked(url)).toBe(false);
  });

  it("accepts bare hostnames", () => {
    expect(isDomainBlocked("senate.gov")).toBe(true);
    expect(isDomainBlocked("myproject.com")).toBe(false);
  });

  it("assertScannable throws a generic message", () => {
    expect(() => assertScannable("https://fbi.gov")).toThrowError(
      /only scans indie projects/i,
    );
    expect(() => assertScannable("https://myproject.com")).not.toThrow();
  });
});
