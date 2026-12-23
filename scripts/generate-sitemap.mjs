#!/usr/bin/env node
/**
 * Step 14: sitemap generator.
 *
 * Builds public/sitemap.xml from LIVE data — every product page,
 * every brand page, every category listing — using the public anon
 * key (the same key the storefront ships with). Run automatically as
 * the first half of `npm run build`, or by hand any time:
 *
 *   node scripts/generate-sitemap.mjs
 *
 * FAIL-SOFT BY DESIGN: any error (offline, Supabase down, bad env)
 * logs a warning and exits 0, leaving the previously generated
 * sitemap.xml untouched — a sitemap refresh must never fail a deploy.
 */
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE_URL = "https://megamultishop.vercel.app";
const PAGE_SIZE = 1000;

const STATIC_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/products", changefreq: "daily", priority: "0.9" },
  { path: "/categories", changefreq: "daily", priority: "0.9" },
  { path: "/brands", changefreq: "weekly", priority: "0.7" },
  { path: "/reseller-program", changefreq: "weekly", priority: "0.8" },
  { path: "/gift-cards", changefreq: "monthly", priority: "0.4" },
  { path: "/become-reseller", changefreq: "monthly", priority: "0.7" },
  { path: "/about", changefreq: "monthly", priority: "0.5" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
  { path: "/faq", changefreq: "monthly", priority: "0.5" },
  { path: "/privacy-policy", changefreq: "yearly", priority: "0.3" },
  { path: "/terms", changefreq: "yearly", priority: "0.3" },
  { path: "/return-policy", changefreq: "monthly", priority: "0.4" },
  { path: "/shipping-policy", changefreq: "monthly", priority: "0.4" },
  { path: "/cancellation-policy", changefreq: "yearly", priority: "0.3" },
  { path: "/disclaimer", changefreq: "yearly", priority: "0.2" },
];

function readEnv() {
  const env = { ...process.env };
  const envFile = join(ROOT, ".env.production");
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

async function fetchAll(baseUrl, anonKey, table, select) {
  const rows = [];
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  };
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const url =
      `${baseUrl}/rest/v1/${table}?select=${encodeURIComponent(select)}` +
      `&order=slug.asc&limit=${PAGE_SIZE}&offset=${offset}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`${table} fetch failed: HTTP ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

function categorySlugsFromTree() {
  // The category tree is static code (src/data/categories.ts). Pull
  // every slug out of it so group + subcategory listing pages are all
  // in the sitemap; if the file moves, this just yields fewer URLs.
  try {
    const src = readFileSync(join(ROOT, "src/data/categories.ts"), "utf8");
    const slugs = new Set();
    for (const m of src.matchAll(/slug:\s*"([^"]+)"/g)) slugs.add(m[1]);
    return [...slugs];
  } catch {
    return [];
  }
}

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function urlEntry(loc, { changefreq, priority, lastmod } = {}) {
  const parts = [`<loc>${xmlEscape(loc)}</loc>`];
  if (lastmod) parts.push(`<lastmod>${lastmod}</lastmod>`);
  if (changefreq) parts.push(`<changefreq>${changefreq}</changefreq>`);
  if (priority) parts.push(`<priority>${priority}</priority>`);
  return `  <url>${parts.join("")}</url>`;
}

async function main() {
  const env = readEnv();
  const baseUrl = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !anonKey) throw new Error("VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY missing");

  const today = new Date().toISOString().slice(0, 10);
  const entries = [];

  for (const r of STATIC_ROUTES) {
    entries.push(urlEntry(`${SITE_URL}${r.path}`, { ...r, lastmod: today }));
  }

  // Category listings: slugs from the static category tree ONLY
  // (13 groups + 107 subcategories = 120 real, browsable listings).
  // Product `category` values are deliberately NOT unioned in: legacy
  // products still carry Lovable-era category names (Beauty, Books,
  // Groceries…) that are not real category pages.
  const products = await fetchAll(baseUrl, anonKey, "products", "slug,category,updated_at");
  const categorySlugs = new Set(categorySlugsFromTree());
  for (const slug of [...categorySlugs].sort()) {
    entries.push(
      urlEntry(`${SITE_URL}/category/${encodeURIComponent(slug)}`, {
        changefreq: "daily",
        priority: "0.8",
        lastmod: today,
      })
    );
  }

  // Brand pages (table may not exist on older deploys — fail soft).
  try {
    const brands = await fetchAll(baseUrl, anonKey, "brands", "slug");
    for (const b of brands) {
      if (b.slug) {
        entries.push(
          urlEntry(`${SITE_URL}/brand/${encodeURIComponent(b.slug)}`, {
            changefreq: "weekly",
            priority: "0.6",
            lastmod: today,
          })
        );
      }
    }
  } catch (e) {
    console.warn(`[sitemap] brands skipped: ${e.message}`);
  }

  // Product pages. Skip broken slugs (e.g. the legacy "-" row) and
  // duplicates — a sitemap URL must be a real, crawlable page.
  const seenSlugs = new Set();
  for (const p of products) {
    if (!p.slug || !/^[a-z0-9][a-z0-9-]*$/i.test(p.slug) || seenSlugs.has(p.slug)) continue;
    seenSlugs.add(p.slug);
    entries.push(
      urlEntry(`${SITE_URL}/product/${encodeURIComponent(p.slug)}`, {
        changefreq: "weekly",
        priority: "0.7",
        lastmod: p.updated_at ? String(p.updated_at).slice(0, 10) : today,
      })
    );
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");

  const target = join(ROOT, "public/sitemap.xml");
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, xml, "utf8");
  renameSync(tmp, target);
  console.log(`[sitemap] wrote ${entries.length} URLs (${products.length} products, ${categorySlugs.size} categories)`);
}

main().catch((e) => {
  // Fail soft: keep the existing sitemap and let the build continue.
  console.warn(`[sitemap] generation skipped (${e.message}); keeping existing public/sitemap.xml`);
  process.exit(0);
});
