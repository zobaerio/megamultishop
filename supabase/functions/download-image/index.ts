import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// Public image-download proxy for the "ছবি ডাউনলোড" button.
//
// Product photos are hotlinked from shopbasebd.com, which sends no CORS
// headers, so the browser ignores the cross-origin `download` attribute
// and fetch-blob fails too — tapping download just opened the image in a
// viewer. This function fetches the (allowlisted) image server-side and
// streams it back with Content-Disposition: attachment, so the browser
// saves the file instead.
//
// GET ?url=<encoded image url>&name=<filename>
//   url  — https only, host must be in ALLOWED_HOSTS (SSRF guard).
//   name — suggested filename, sanitized server-side.

const ALLOWED_HOSTS = new Set([
  "shopbasebd.com",
  "www.shopbasebd.com",
  "qjcixsiuhxtagrccwjkg.supabase.co",
]);

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
};

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeFilename(raw: string | null, sourceUrl: URL): string {
  let name = (raw ?? "").split(/[\\/]/).pop() ?? "";
  name = name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!name || name === "." || name === "..") name = "product-image";
  if (!/\.[A-Za-z0-9]{2,5}$/.test(name)) {
    const ext = sourceUrl.pathname.match(/\.(jpe?g|png|webp|gif|avif)$/i)?.[1]
      ?.toLowerCase();
    name += `.${ext === "jpeg" ? "jpg" : ext ?? "jpg"}`;
  }
  return name.slice(0, 120);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    return errorResponse(405, "Method not allowed");
  }

  const params = new URL(req.url).searchParams;
  const rawUrl = params.get("url");
  if (!rawUrl) return errorResponse(400, "Missing url parameter");

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return errorResponse(400, "Invalid url parameter");
  }
  if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname)) {
    return errorResponse(400, "URL host not allowed");
  }

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; MegaMultiShop image download)",
        Accept: "image/*,*/*;q=0.8",
      },
    });
  } catch {
    return errorResponse(502, "Could not fetch image");
  }

  // Re-validate after redirects so an allowlisted host cannot bounce the
  // proxy to an arbitrary internal/external address.
  try {
    const finalUrl = new URL(upstream.url || target.toString());
    if (
      finalUrl.protocol !== "https:" || !ALLOWED_HOSTS.has(finalUrl.hostname)
    ) {
      await upstream.body?.cancel();
      return errorResponse(400, "Redirect target not allowed");
    }
  } catch {
    await upstream.body?.cancel();
    return errorResponse(502, "Could not fetch image");
  }

  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    return errorResponse(502, `Upstream returned ${upstream.status}`);
  }

  const declaredLength = Number(upstream.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BYTES) {
    await upstream.body.cancel();
    return errorResponse(413, "Image too large");
  }

  const upstreamType = upstream.headers.get("content-type") ?? "";
  const contentType = upstreamType.startsWith("image/")
    ? upstreamType
    : "application/octet-stream";
  const filename = sanitizeFilename(params.get("name"), target);

  const headers: Record<string, string> = {
    ...corsHeaders,
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "public, max-age=86400",
  };
  if (declaredLength > 0) headers["Content-Length"] = String(declaredLength);

  if (req.method === "HEAD") {
    await upstream.body.cancel();
    return new Response(null, { status: 200, headers });
  }

  // Stream through, aborting if the body grows past the cap (in case the
  // upstream lied about or omitted Content-Length).
  let seen = 0;
  const capped = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        seen += chunk.byteLength;
        if (seen > MAX_BYTES) {
          controller.error(new Error("Image too large"));
          return;
        }
        controller.enqueue(chunk);
      },
    }),
  );

  return new Response(capped, { status: 200, headers });
});
