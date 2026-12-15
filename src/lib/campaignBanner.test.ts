import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { computeCampaign, CAMPAIGN_DEFAULTS } from "./campaignBanner";

describe("monthly campaign auto-generation", () => {
  it("December 2026: winter title, 1–31 Dec, default pool ৳10,000", () => {
    const c = computeCampaign(new Date(2026, 11, 15));
    expect(c.title).toContain("উইন্টার");
    expect(c.title).toContain("ডিসেম্বর");
    expect(c.dateLabel).toBe("১ – ৩১ ডিসেম্বর ২০২৬");
    expect(c.totalPool).toBe(10000);
    expect(c.boxes.map((b) => b.amount)).toEqual([5000, 2000, 3000]);
  });

  it("rolls to January automatically (new month, new banner)", () => {
    const c = computeCampaign(new Date(2027, 0, 3));
    expect(c.title).toContain("জানুয়ারি");
    expect(c.title).toContain("২০২৭");
    expect(c.dateLabel).toBe("১ – ৩১ জানুয়ারি ২০২৭");
  });

  it("February respects month length (2027 not a leap year)", () => {
    const c = computeCampaign(new Date(2027, 1, 10));
    expect(c.dateLabel).toBe("১ – ২৮ ফেব্রুয়ারি ২০২৭");
    expect(c.title).toContain("বসন্ত");
  });

  it("admin overrides: title, amounts, custom dates, disable", () => {
    const c = computeCampaign(new Date(2026, 11, 15), {
      ...CAMPAIGN_DEFAULTS,
      enabled: false,
      titleOverride: "ঈদ স্পেশাল ক্যাম্পেইন",
      topSellerAmount: 10000,
      startDate: "2026-12-20",
      endDate: "2027-01-10",
    });
    expect(c.enabled).toBe(false);
    expect(c.title).toBe("ঈদ স্পেশাল ক্যাম্পেইন");
    expect(c.totalPool).toBe(15000);
    expect(c.dateLabel).toBe("২০ ডিসেম্বর – ১০ জানুয়ারি ২০২৭");
  });
});
