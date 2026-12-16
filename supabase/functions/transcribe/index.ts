// Speech-to-text fallback for Mega Assistant live voice:
// browser records audio (MediaRecorder) -> Gemini transcribes Bangla.
// Audio is processed in-request only, never stored.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MIME_OK = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg"];
const B64_MAX = 4_000_000; // ~3MB audio, plenty for a voice turn
const hits = new Map<string, number[]>();

function rateOk(req: Request): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length <= 60;
}

async function viaLovable(key: string, mime: string, data: string, json: (b: unknown, s?: number) => Response) {
  const format = mime === "audio/wav" ? "wav" : mime === "audio/mpeg" ? "mp3" : mime === "audio/mp4" ? "mp4" : "webm";
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "এই অডিওতে যা বলা হয়েছে হুবহু বাংলায় লিখে দাও। শুধু বলা কথাটুকুই লিখবে, আর কিছু না। কিছু শোনা না গেলে খালি উত্তর দাও।" },
          { type: "input_audio", input_audio: { data, format } },
        ],
      }],
      temperature: 0,
    }),
  });
  if (!resp.ok) {
    console.error("Lovable transcribe error:", resp.status, (await resp.text()).slice(0, 300));
    return json({ text: "", error: "upstream", status: resp.status }, 502);
  }
  const j = await resp.json();
  return json({ text: String(j?.choices?.[0]?.message?.content || "").trim() });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    if (!rateOk(req)) return json({ text: "", error: "rate_limited" }, 429);
    const { audio, mimeType } = await req.json();
    const mime = String(mimeType || "").split(";")[0];
    const data = String(audio || "").replace(/\s/g, "");
    if (!MIME_OK.includes(mime) || !data || data.length > B64_MAX) {
      return json({ text: "", error: "bad_audio" }, 400);
    }
    const key = Deno.env.get("GEMINI_API_KEY");
    const lovableKey = Deno.env.get("LOVABLE_API_KEY");
    if (!key && !lovableKey) return json({ text: "", error: "no_key" }, 500);
    if (!key) return await viaLovable(lovableKey!, mime, data, json);
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: "এই অডিওতে যা বলা হয়েছে হুবহু বাংলায় লিখে দাও। শুধু বলা কথাটুকুই লিখবে, আর কিছু না। কিছু শোনা না গেলে খালি উত্তর দাও।" },
              { inlineData: { mimeType: mime, data } },
            ],
          }],
          generationConfig: { temperature: 0 },
        }),
      },
    );
    if (!resp.ok) {
      const detail = (await resp.text()).slice(0, 300);
      console.error("Gemini transcribe error:", resp.status, detail);
      // Gemini free-tier quota exhausted -> Lovable gateway second.
      if (lovableKey) return await viaLovable(lovableKey, mime, data, json);
      return json({ text: "", error: "upstream", status: resp.status }, 502);
    }
    const j = await resp.json();
    const text = String(j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "").trim();
    return json({ text });
  } catch (e) {
    console.error("transcribe failed:", e);
    return json({ text: "", error: "failed" }, 500);
  }
});
