import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Neural text-to-speech for the Mega Assistant, powered by the owner's
// existing Gemini API key (same GEMINI_API_KEY secret the chat function
// uses). Returns a WAV file (audio/wav) for one short piece of text.
//
// POST { "text": "...", "style": true|false }
//   text  — Bengali or mixed text, capped at 500 chars server-side.
//   style — optional, default true: prepend a natural-language delivery
//           instruction the preview TTS model follows (it is not meant
//           to be spoken aloud). Exists so the behaviour can be A/B
//           tested against the deployed function.

const TTS_MODELS = ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"];
// Warm, friendly female voices, in preference order.
const TTS_VOICES = ["Aoede", "Kore", "Leda"];
const STYLE_PREFIX =
  "তুমি একজন হাসিখুশি বাংলাদেশি কাস্টমার-কেয়ার মেয়ে, ফোনে কাস্টমারের সাথে লাইভ কথা বলছ — রেকর্ডিং পড়ছ না। ঠিক মানুষ যেভাবে কথা বলে সেভাবে বলো: গতি কখনো একটু দ্রুত, কখনো ধীর; বাক্যের মাঝে স্বাভাবিক ছোট বিরতি আর শ্বাস; দাম, সংখ্যা আর ভালো দিকটায় হালকা জোর; প্রশ্নের শেষে গলার সুর একটু উঠবে; খুশির কথায় গলায় হাসি, আশ্বাসের কথায় নরম উষ্ণতা। একঘেয়ে সুর একদম না — প্রতিটা বাক্যে অনুভূতি থাকবে। এবার বলো: ";
const MAX_CHARS = 500;

/** Decode base64 into bytes (chunked so long audio cannot overflow the stack). */
function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Wrap raw PCM (16-bit little-endian) in a standard 44-byte WAV header. */
function pcmToWav(pcm: Uint8Array, sampleRate: number, channels = 1, bitsPerSample = 16): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

type SynthResult = { pcm: Uint8Array; sampleRate: number; model: string; voice: string };

async function synthesize(text: string, apiKey: string): Promise<SynthResult> {
  let lastError = "TTS failed";
  for (const model of TTS_MODELS) {
    for (const voice of TTS_VOICES) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voice },
                },
              },
            },
          }),
        }
      );

      if (!resp.ok) {
        const bodyText = (await resp.text()).slice(0, 300);
        lastError = `${model}/${voice} HTTP ${resp.status}: ${bodyText}`;
        console.error("Gemini TTS error:", lastError);
        // 400 (bad voice name / invalid arg) → try the next voice.
        // 404 (unknown model) → move on to the next model.
        // Anything else (401/403 key, 429 quota, 5xx) → stop; retrying
        // other voices/models would only burn quota.
        if (resp.status === 400) continue;
        if (resp.status === 404) break;
        throw new Error(lastError);
      }

      const json = await resp.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p?.inlineData?.data);
      if (!audioPart) {
        lastError = `${model}/${voice}: no audio part in response`;
        console.error("Gemini TTS error:", lastError);
        continue;
      }
      const mime: string = audioPart.inlineData.mimeType || "";
      const rateMatch = mime.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
      return {
        pcm: base64ToBytes(audioPart.inlineData.data),
        sampleRate,
        model,
        voice,
      };
    }
  }
  throw new Error(lastError);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const jsonError = (message: string, status: number) =>
    new Response(JSON.stringify({ error: message }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    if (req.method !== "POST") return jsonError("Method not allowed", 405);

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return jsonError("TTS is not configured", 500);

    const body = await req.json().catch(() => ({}));
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    if (!rawText) return jsonError("Missing 'text'", 400);
    const text = rawText.slice(0, MAX_CHARS);
    const useStyle = body?.style !== false;
    const spokenText = useStyle ? STYLE_PREFIX + text : text;

    const { pcm, sampleRate, model, voice } = await synthesize(spokenText, apiKey);
    if (pcm.length === 0) return jsonError("TTS returned empty audio", 502);
    const wav = pcmToWav(pcm, sampleRate);

    return new Response(wav, {
      headers: {
        ...corsHeaders,
        "Content-Type": "audio/wav",
        "X-TTS-Model": model,
        "X-TTS-Voice": voice,
      },
    });
  } catch (e) {
    console.error("tts error:", e);
    return jsonError(
      e instanceof Error ? e.message.slice(0, 300) : "TTS failed",
      502
    );
  }
});
