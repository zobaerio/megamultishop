// Phone OTP verification — send step.
//
// Flow: signed-in user POSTs { phone } -> we generate a 6-digit code,
// store only its SHA-256 hash in public.phone_otps (10-min expiry), and
// send the code by SMS. Verification is the verify_phone_otp RPC.
//
// SMS provider hook: set these EDGE-FUNCTION SECRETS in the Supabase
// dashboard (Project Settings -> Edge Functions -> Secrets). They must
// NEVER go into site_settings (public SELECT) or the repo:
//   SMS_API_URL    e.g. https://api.sms-provider.example/send
//   SMS_API_KEY    provider API key
//   SMS_SENDER_ID  sender id / masking name (optional)
// The request sent is POST JSON { api_key, sender_id, to, message } with
// Authorization: Bearer <SMS_API_KEY> — most BD SMS gateways accept one
// of those two key forms; adjust here if the chosen provider differs.
// Until the secrets exist this returns { ok:false, configured:false }
// and NO code is stored — verification is never faked.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeBdMobile(raw: string): string | null {
  const digits = String(raw || "").replace(/[^\d]/g, "");
  const local = digits.startsWith("880") ? "0" + digits.slice(3) : digits;
  return /^01[3-9]\d{8}$/.test(local) ? local : null;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ ok: false, error: "not_authenticated" }, 401);
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) return json({ ok: false, error: "not_authenticated" }, 401);
    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const phone = normalizeBdMobile(body?.phone || "");
    if (!phone) return json({ ok: false, error: "invalid_phone" }, 400);

    const smsUrl = Deno.env.get("SMS_API_URL");
    const smsKey = Deno.env.get("SMS_API_KEY");
    if (!smsUrl || !smsKey) {
      return json({ ok: false, configured: false, error: "sms_not_configured" });
    }

    // Rate limit: max 3 codes per user per hour.
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await admin
      .from("phone_otps")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", since);
    if ((count ?? 0) >= 3) return json({ ok: false, error: "rate_limited" }, 429);

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await sha256Hex(`${phone}:${code}`);
    const { error: insErr } = await admin.from("phone_otps").insert({
      user_id: userId,
      phone,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (insErr) return json({ ok: false, error: "store_failed" }, 500);

    const message = `MegaMultiShop যাচাইকরণ কোড: ${code} (১০ মিনিটের মধ্যে ব্যবহার করুন)`;
    const smsRes = await fetch(smsUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${smsKey}`,
      },
      body: JSON.stringify({
        api_key: smsKey,
        sender_id: Deno.env.get("SMS_SENDER_ID") || "MegaMultiShop",
        to: `88${phone}`,
        number: `88${phone}`,
        message,
      }),
    });
    if (!smsRes.ok) {
      // Code stays stored but unsent; user can retry (rate limit applies).
      return json({ ok: false, configured: true, error: "sms_send_failed" }, 502);
    }
    return json({ ok: true, configured: true, expires_in_seconds: 600 });
  } catch (_e) {
    return json({ ok: false, error: "server_error" }, 500);
  }
});
