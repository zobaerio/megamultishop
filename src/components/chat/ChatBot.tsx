import { useState, useRef, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import { X, Send, Bot, PhoneOff, Sparkles, FileDown, FileText, Share2, Copy, Link2, Mic, MicOff, Volume2, VolumeX, Square, ShoppingBag, ChevronDown, MoreVertical, Tag, Package, Gift, Headphones, LifeBuoy, LayoutGrid, Smile, Paperclip, User } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { exportRecordsCSV, exportRecordsPDF, shareText, buildRecordsPDFBlob } from "@/lib/exportUtils";
import {
  fetchDeliveryConfig,
  LEGACY_DELIVERY,
  zoneOfDistrict,
  type DeliveryConfig,
  type DeliveryDistrict,
} from "@/lib/delivery";
import {
  fetchProductBySlug,
  searchProducts,
  placeVoiceOrder,
  unitSellPrice,
  parseQuantity,
  parseOrdinal,
  normalizePhone,
  groupPhone,
  isYes,
  isNo,
  isCancel,
  isStop,
  hasOrderIntent,
  type VoiceProduct,
} from "./voiceOrder";
import { ASSISTANT_AVATAR_URL } from "./avatarAsset";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { Suspense } from "react";
const ShareLinkDialog = lazy(() => import("@/components/share/ShareLinkDialog"));
import { toast } from "sonner";

type Msg = { role: "user" | "assistant"; content: string; ts?: number; image?: string };

/**
 * Prepare an attached photo for the chat function: shrink to max 1024px and
 * re-encode as JPEG so the base64 payload stays well under ~1 MB. Returns
 * the data URL (for the in-chat preview) plus raw base64 + mime to send.
 * The photo is never uploaded to storage — it rides inside the chat request.
 */
async function prepareChatImage(file: File): Promise<{ preview: string; data: string; mimeType: string }> {
  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;
  let objectUrl = "";
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    objectUrl = URL.createObjectURL(file);
    imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("decode"));
      im.src = objectUrl;
    });
  }
  const src: CanvasImageSource = (bitmap || imgEl) as CanvasImageSource;
  let w = bitmap ? bitmap.width : (imgEl as HTMLImageElement).naturalWidth;
  let h = bitmap ? bitmap.height : (imgEl as HTMLImageElement).naturalHeight;
  if (!w || !h) throw new Error("decode");
  const scale = Math.min(1, 1024 / Math.max(w, h));
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));
  let quality = 0.82;
  let dataUrl = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length < 900_000) break;
    quality = Math.max(0.5, quality - 0.12);
    w = Math.round(w * 0.8);
    h = Math.round(h * 0.8);
  }
  bitmap?.close?.();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  return { preview: dataUrl, data: dataUrl.split(",")[1] || "", mimeType: "image/jpeg" };
}

const fmtTime = (ts?: number) => ts ? new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";

/** Cute original robot mascot with orange headphones (inline SVG, no asset download). */
function RobotMascot({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0 drop-shadow">
      <defs><linearGradient id="rm-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ffffff"/><stop offset="100%" stopColor="#dbeafe"/></linearGradient><linearGradient id="rm-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1e3a8a"/><stop offset="100%" stopColor="#0b1226"/></linearGradient></defs>
      <path d="M22 42a28 28 0 0 1 56 0" fill="none" stroke="#f97316" strokeWidth="6" strokeLinecap="round"/>
      <rect x="12" y="40" width="14" height="22" rx="7" fill="#f97316"/><rect x="74" y="40" width="14" height="22" rx="7" fill="#f97316"/>
      <rect x="20" y="24" width="60" height="48" rx="22" fill="url(#rm-body)" stroke="#bfdbfe"/>
      <rect x="27" y="31" width="46" height="34" rx="16" fill="url(#rm-face)"/>
      <path d="M36 47q4-6 8 0" stroke="#38bdf8" strokeWidth="3.5" fill="none" strokeLinecap="round"/><path d="M56 47q4-6 8 0" stroke="#38bdf8" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
      <path d="M43 56q7 6 14 0" stroke="#38bdf8" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
      <ellipse cx="50" cy="86" rx="20" ry="12" fill="url(#rm-body)" stroke="#bfdbfe"/>
      <text x="50" y="91" textAnchor="middle" fontSize="13" fontWeight="800" fill="#f97316">M</text>
    </svg>
  );
}

/**
 * Live talking avatar for the voice-call panel (owner-approved preview).
 * Viseme-like mouth: height/width driven by smoothed TTS amplitude +
 * spectral centroid (wide "ee" vs round "oo" vs open "aa"), jaw layer
 * shifts subtly, listening = gentle nod, thinking = tilt, periodic blink.
 * Mouth centre measured on the asset: x 51.6%, y 44.3%.
 */
type TalkShape = { h: number; w: number; level: number };
const TALK_IDLE: TalkShape = { h: 0, w: 8.2, level: 0 };
function LiveAvatar({ state, talk, muted }: { state: VmState; talk: TalkShape; muted: boolean }) {
  const speaking = state === "speaking" && !muted;
  return (
    <div className="relative mx-auto w-[min(248px,74vw)] aspect-square">
      <div className="absolute -inset-2 rounded-[34px] bg-gradient-to-br from-sky-300/50 via-white/20 to-orange-300/40 blur-md" aria-hidden="true" />
      <div
        className="relative w-full h-full rounded-[30px] overflow-hidden ring-2 ring-white/70 shadow-[0_16px_40px_rgba(2,20,70,.5)] bg-white"
        style={{
          animation: state === "listening" && !muted ? "mms-nod 1.9s ease-in-out infinite" : state === "thinking" ? "mms-think 2.6s ease-in-out infinite" : undefined,
          transform: speaking ? `translateY(${(-talk.level * 2).toFixed(1)}px)` : undefined,
          transition: "transform .1s linear",
        }}
      >
        <img src={ASSISTANT_AVATAR_URL} alt="Mega Assistant" width={480} height={480} loading="lazy" decoding="async" className="w-full h-full object-cover select-none" draggable={false} />
        {/* jaw layer: lower face shifts down a touch as the mouth opens */}
        {speaking && (
          <img src={ASSISTANT_AVATAR_URL} alt="" aria-hidden="true" draggable={false}
            className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
            style={{
              transform: `translateY(${(talk.h * 0.85).toFixed(2)}px)`,
              transition: "transform .08s linear",
              WebkitMaskImage: "radial-gradient(ellipse 34% 26% at 51.6% 52%, black 55%, transparent 78%)",
              maskImage: "radial-gradient(ellipse 34% 26% at 51.6% 52%, black 55%, transparent 78%)",
            }} />
        )}
        {/* blink eyelids (measured eye boxes) */}
        <span aria-hidden="true" className="absolute rounded-full bg-[#e9bd97]" style={{ left: "38.7%", top: "31%", width: "7.4%", height: "3.2%", opacity: 0, animation: "mms-blink 4.6s ease-in-out infinite" }} />
        <span aria-hidden="true" className="absolute rounded-full bg-[#e9bd97]" style={{ left: "53.4%", top: "30%", width: "7.6%", height: "3.2%", opacity: 0, animation: "mms-blink 4.6s ease-in-out infinite" }} />
        {/* viseme mouth opening, feathered, inside the natural lips */}
        {speaking && talk.h > 0.25 && (
          <span aria-hidden="true" className="absolute rounded-[50%] pointer-events-none"
            style={{
              left: "51.6%", top: "44.6%", width: `${talk.w}%`, height: `${talk.h}%`,
              transform: "translate(-50%,-50%)",
              background: "radial-gradient(ellipse at 50% 36%, #5c2530 0%, #77323e 52%, rgba(146,68,78,.55) 82%, rgba(146,68,78,0) 100%)",
              filter: "blur(.7px)", opacity: 0.94,
              transition: "height .07s linear, width .07s linear",
            }}>
            {talk.h > 1.7 && <span className="absolute left-[26%] right-[26%] bottom-[6%] h-[34%] rounded-[50%] bg-[#a85a66]/70" style={{ filter: "blur(1px)" }} />}
          </span>
        )}
        {state === "thinking" && (
          <span className="absolute top-2.5 right-2.5 bg-white/90 text-slate-700 text-[11px] font-extrabold px-2 py-0.5 rounded-full shadow animate-pulse">ভাবছি…</span>
        )}
        <span className="absolute bottom-2.5 left-2.5 bg-[#0b1e4b]/75 backdrop-blur text-white text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${muted ? "bg-red-400" : "bg-green-400 animate-pulse"}`} />Mega Assistant
        </span>
      </div>
    </div>
  );
}

// ---- Voice mode (hands-free conversation + voice-guided ordering) ----
type VmState = "idle" | "listening" | "thinking" | "speaking" | "paused";
type OrderStep =
  | "product_confirm" | "product_ask" | "product_pick" | "size" | "qty"
  | "name" | "phone" | "phone_confirm" | "address" | "district"
  | "district_zone" | "payment" | "confirm" | "fix" | "retry";

type OrderDraft = {
  product: VoiceProduct | null;
  size: string | null;
  qty: number;
  name: string;
  phone: string;
  address: string;
  district: DeliveryDistrict | null;
  cityKey: "dhaka" | "outside-dhaka";
  deliveryCharge: number;
  etaMin: number;
  etaMax: number;
  payment: "cod" | "bkash" | "nagad";
};

const freshDraft = (): OrderDraft => ({
  product: null,
  size: null,
  qty: 1,
  name: "",
  phone: "",
  address: "",
  district: null,
  cityKey: "outside-dhaka",
  deliveryCharge: LEGACY_DELIVERY.outside.charge,
  etaMin: LEGACY_DELIVERY.outside.etaMinDays,
  etaMax: LEGACY_DELIVERY.outside.etaMaxDays,
  payment: "cod",
});

// ---- Voice (Web Speech API) — feature-detected, zero server changes ----
const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;
const recognitionSupported =
  typeof window !== "undefined" &&
  !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

/** Strip markdown / links / emojis so a reply can be read aloud cleanly. */
function cleanTextForSpeech(text: string): string {
  let t = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // [label](url) -> label
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#`>~|]/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "") // emoji & symbols
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > 400) {
    const cut = t.slice(0, 400);
    const lastEnd = Math.max(
      cut.lastIndexOf("।"),
      cut.lastIndexOf("."),
      cut.lastIndexOf("!"),
      cut.lastIndexOf("?"),
      cut.lastIndexOf(",")
    );
    t = (lastEnd > 120 ? cut.slice(0, lastEnd + 1) : cut).trim();
  }
  return t;
}

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
const TTS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/tts`;
const TRANSCRIBE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/transcribe`;

/** Session cache of neural-TTS audio, keyed by the exact cleaned sentence. */
const ttsAudioCache = new Map<string, Blob>();

const DEFAULT_PROMPTS = [
  { label: "🔍 Search Products", msg: "Show me available products" },
  { label: "🛒 Order Help", msg: "How can I track my order?" },
  { label: "🚚 Delivery Info", msg: "What are the delivery charges?" },
  { label: "💰 Reseller Program", msg: "Tell me about the reseller program" },
  { label: "🇧🇩 বাংলায় কথা বলুন", msg: "আমি বাংলায় কথা বলতে চাই। আপনাদের দোকানে কী কী পণ্য পাওয়া যায়?" },
];

const RESELLER_PROMPTS = [
  { label: "📊 আমার পারফরম্যান্স সারাংশ", msg: "আমার সাম্প্রতিক পারফরম্যান্সের একটি সারাংশ দিন — মোট অর্ডার, কমিশন এবং ব্যালেন্স।" },
  { label: "🧾 সাম্প্রতিক অর্ডার", msg: "আমার সাম্প্রতিক অর্ডারগুলো এবং প্রতিটির স্ট্যাটাস দেখান।" },
  { label: "💡 AI ইনসাইট", msg: "আমার সাম্প্রতিক অর্ডার বিশ্লেষণ করে কেন বিক্রি হলো বা হলো না এবং পরবর্তী পদক্ষেপ সাজেস্ট করুন।" },
  { label: "💰 কমিশন ব্রেকডাউন", msg: "আমার কমিশন কত এসেছে, কত উইথড্র হয়েছে আর এখন কত ব্যালেন্স আছে?" },
  { label: "🚀 বিক্রি বাড়ানোর টিপস", msg: "আমার ডেটার ভিত্তিতে বিক্রি বাড়ানোর ৩টি কার্যকর টিপস দিন।" },
];

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  // Bumped on every chat/call close: in-flight replies from a closed
  // session are discarded, so reopening always starts completely fresh.
  const sessionGenRef = useRef(0);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [cardProducts, setCardProducts] = useState<Record<string, VoiceProduct>>({});
  const attachRef = useRef<HTMLInputElement>(null);
  const [shareBlob, setShareBlob] = useState<{ blob: Blob; filename: string; mimeType: string; title: string } | null>(null);
  // Voice state
  const [voiceOn, setVoiceOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mms_assistant_voice") === "on";
    } catch {
      return false;
    }
  });
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const prevLoadingRef = useRef(false);
  // Neural speech engine: current <audio> element + a generation counter
  // that invalidates pending fetches/playback whenever speech is cancelled.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechGenRef = useRef(0);
  // Voice-mode state (Part A/B). Flow data lives in refs because the
  // speech-recognition callbacks must always see the latest values.
  const [voiceMode, setVoiceMode] = useState(false);
  const [vmState, setVmState] = useState<VmState>("idle");
  const [vmPrompt, setVmPrompt] = useState("");
  const [vmHeard, setVmHeard] = useState("");
  const [vmInterim, setVmInterim] = useState(""); // live words as he speaks
  const [vmHearing, setVmHearing] = useState(false); // recognition actually capturing speech
  const [vmHint, setVmHint] = useState<string | null>(null);
  const [vmTyped, setVmTyped] = useState("");
  const [orderActive, setOrderActive] = useState(false);
  const [orderStepUi, setOrderStepUi] = useState<OrderStep | null>(null);
  const [orderCard, setOrderCard] = useState<{ trackingId: string; total: number } | null>(null);
  const [callSec, setCallSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [talkShape, setTalkShape] = useState<TalkShape>(TALK_IDLE); // viseme mouth from TTS audio
  const talkCtxRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadRafRef = useRef(0);
  const speakStartRef = useRef(0);
  const silenceTimerRef = useRef<any>(null);
  const finalBufferRef = useRef("");
  const vmActiveRef = useRef(false);
  const vmPhaseRef = useRef<VmState>("idle");
  const vmRecRef = useRef<any>(null);
  const vmErrorsRef = useRef(0);
  const vmWatchdogRef = useRef<any>(null);
  const vmRestartRef = useRef(0);
  const vmFallbackRef = useRef(false); // MediaRecorder+Gemini STT fallback
  const vmRecorderRef = useRef<any>(null);
  const vmSpeakTokenRef = useRef(0);
  const awaitingReplyRef = useRef(false);
  const handleVmFinalRef = useRef<(text: string) => void>(() => {});
  const deliveryConfigRef = useRef<DeliveryConfig | null>(null);
  const deliveryLoadedRef = useRef(false);
  const draftRef = useRef<OrderDraft>(freshDraft());
  const stepRef = useRef<OrderStep | null>(null);
  const candidatesRef = useRef<VoiceProduct[]>([]);
  const attemptsRef = useRef<Record<string, number>>({});
  const afterFixRef = useRef(false);
  const location = useLocation();
  const { isReseller, session, profile } = useAuth();

  const resellerMode = isReseller && location.pathname.startsWith("/reseller");
  const quickPrompts = resellerMode ? RESELLER_PROMPTS : DEFAULT_PROMPTS;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, cardProducts]);

  // Allow other pages to open the chatbot with an optional prefilled prompt
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      setOpen(true);
      if (detail.prompt) {
        setTimeout(() => send(detail.prompt), 150);
      }
    };
    window.addEventListener("open-chatbot", handler as EventListener);
    return () => window.removeEventListener("open-chatbot", handler as EventListener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, isLoading, resellerMode, session]);

  // Real product cards inside chat: resolve /product/<slug> links in replies.
  useEffect(() => {
    const slugs = new Set<string>();
    messages.forEach((m) => { if (m.role === "assistant") { const re = /\/product\/([a-zA-Z0-9-]+)/g; let x; while ((x = re.exec(m.content))) slugs.add(x[1]); } });
    slugs.forEach((slug) => {
      if (!cardProducts[slug]) fetchProductBySlug(slug).then((p) => { if (p) setCardProducts((prev) => ({ ...prev, [slug]: p })); });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  const streamChat = async (allMessages: Msg[], image?: { data: string; mimeType: string }) => {
    const gen = sessionGenRef.current;
    const token = session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const resp = await fetch(CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({
        // Preview data URLs stay in the UI; only text history goes out,
        // plus the one attached photo (base64) for this request.
        messages: allMessages.map(({ role, content }) => ({ role, content })),
        image: image || undefined,
        context: resellerMode ? "reseller" : undefined,
        // Voice mode asks the chat function for short, spoken-style replies.
        voice: vmActiveRef.current ? true : undefined,
      }),
    });

    if (!resp.ok || !resp.body) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || "Failed to connect");
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let assistantText = "";

    const updateAssistant = (text: string) => {
      if (gen !== sessionGenRef.current) return; // session closed mid-reply
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: text } : m));
        }
        return [...prev, { role: "assistant", content: text, ts: Date.now() }];
      });
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        let line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (!line.startsWith("data: ") || line.trim() === "") continue;
        const json = line.slice(6).trim();
        if (json === "[DONE]") return;
        try {
          const parsed = JSON.parse(json);
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            assistantText += content;
            updateAssistant(assistantText);
          }
        } catch {
          buffer = line + "\n" + buffer;
          break;
        }
      }
    }
  };

  const send = async (text: string) => {
    if (!text.trim() || isLoading) return;
    stopAllSpeech();
    const userMsg: Msg = { role: "user", content: text.trim(), ts: Date.now() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setIsLoading(true);
    const gen = sessionGenRef.current;
    try {
      await streamChat(updated);
    } catch (e: any) {
      if (gen === sessionGenRef.current) setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `⚠️ ${e.message || "Something went wrong. Please try again."}`, ts: Date.now() },
      ]);
    }
    setIsLoading(false);
  };

  /** Attach button: validate, shrink, preview in chat, send for recognition. */
  const sendImage = async (file: File) => {
    if (isLoading) return;
    if (!file.type.startsWith("image/")) {
      toast.error("এটা তো ছবি মনে হচ্ছে না। প্রোডাক্টের একটা ছবি (JPG/PNG) পাঠান।");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("ছবিটা অনেক বড়। ১৫ MB-এর নিচের ছবি পাঠান, তাহলেই হবে।");
      return;
    }
    let prepared: { preview: string; data: string; mimeType: string };
    try {
      prepared = await prepareChatImage(file);
    } catch {
      toast.error("ছবিটা খুলতে পারলাম না। অন্য একটা ছবি পাঠাবেন?");
      return;
    }
    stopAllSpeech();
    const caption = input.trim() || "এই প্রোডাক্টটা কি আপনাদের কাছে আছে?";
    const userMsg: Msg = { role: "user", content: caption, ts: Date.now(), image: prepared.preview };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setIsLoading(true);
    const gen = sessionGenRef.current;
    try {
      await streamChat(updated, { data: prepared.data, mimeType: prepared.mimeType });
    } catch (e: any) {
      if (gen === sessionGenRef.current) setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "দুঃখিত, ছবিটা পাঠাতে গিয়ে সমস্যা হলো। আরেকবার চেষ্টা করবেন?", ts: Date.now() },
      ]);
    }
    setIsLoading(false);
  };

  /**
   * Owner rule: closing the chat or ending the call deletes the whole
   * conversation. Reopening (or reloading) always starts fresh — no
   * history is kept in state or localStorage between sessions.
   */
  const resetSession = () => {
    sessionGenRef.current++;
    setMessages([]);
    setInput("");
    setIsLoading(false);
    setMenuOpen(false);
    setEmojiOpen(false);
    setCardProducts({});
    setShareBlob(null);
    setVmPrompt("");
    setVmHeard("");
    setVmTyped("");
    setVmHint(null);
    setOrderCard(null);
    setOrderActive(false);
    setOrderStepUi(null);
    draftRef.current = freshDraft();
    stepRef.current = null;
    candidatesRef.current = [];
    attemptsRef.current = {};
    afterFixRef.current = false;
    awaitingReplyRef.current = false;
    finalBufferRef.current = "";
    try {
      // Defensive: drop any legacy chat-history keys (voice pref stays).
      Object.keys(localStorage)
        .filter((k) => /chat|assistant/i.test(k) && k !== "mms_assistant_voice")
        .forEach((k) => localStorage.removeItem(k));
    } catch { /* private mode */ }
  };

  const clearChat = () => resetSession();

  // ---- Voice output: neural TTS (Gemini) first, device voice as fallback ----
  /** Cancel ALL speech: pending TTS fetches, playing audio, device voice. */
  const stopAllSpeech = () => {
    speechGenRef.current++;
    setTalkShape(TALK_IDLE);
    if (speechSupported) window.speechSynthesis.cancel();
    if (audioRef.current) {
      try {
        audioRef.current.pause();
      } catch {
        /* ignore */
      }
      audioRef.current = null;
    }
  };

  /** The phone's built-in voice — used only when neural TTS is unavailable. */
  const speakWithDeviceVoice = (clean: string, onDone?: () => void) => {
    if (!speechSupported) {
      onDone?.();
      return;
    }
    const gen = speechGenRef.current;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    const bnVoice = window.speechSynthesis
      .getVoices()
      .find((v) => v.lang?.toLowerCase().startsWith("bn"));
    if (bnVoice) utter.voice = bnVoice;
    utter.rate = 1.0;
    let fired = false;
    const done = () => {
      if (fired) return;
      fired = true;
      if (speechGenRef.current === gen) onDone?.();
    };
    utter.onend = done;
    utter.onerror = done;
    // No analysable audio for device voice — simulate mouth movement.
    const sim = setInterval(() => {
      const env = 0.2 + Math.random() * 0.75; const wide = Math.random();
      setTalkShape({ level: env, h: 0.4 + env * 2.5 * (1 - wide * 0.45), w: 8 + wide * 2.6 - env * 0.6 });
    }, 115);
    const clearSim = () => { clearInterval(sim); setTalkShape(TALK_IDLE); };
    const prevDone = done;
    utter.onend = () => { clearSim(); prevDone(); };
    utter.onerror = () => { clearSim(); prevDone(); };
    setTimeout(clearSim, Math.min(45000, Math.max(3000, 2000 + clean.length * 140)));
    window.speechSynthesis.speak(utter);
    // Safety net: some browsers never fire onend for cancelled/long utterances.
    setTimeout(done, Math.min(45000, Math.max(3000, 2000 + clean.length * 140)));
  };

  /** Fetch one sentence of neural audio (session-cached). Null on any failure. */
  const fetchTtsAudio = async (sentence: string): Promise<Blob | null> => {
    const cached = ttsAudioCache.get(sentence);
    if (cached) return cached;
    try {
      const token = session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const resp = await fetch(TTS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ text: sentence }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) return null;
      if (!(resp.headers.get("content-type") || "").includes("audio")) return null;
      const blob = await resp.blob();
      if (blob.size < 100) return null;
      ttsAudioCache.set(sentence, blob);
      return blob;
    } catch {
      return null;
    }
  };

  /**
   * Speak text with the realistic neural voice: the reply is split into
   * sentences, audio is fetched sentence-by-sentence and played in order,
   * starting as soon as the first sentence lands. Any neural failure hands
   * the remaining text to the device voice — speech never just goes silent.
   */
  const speakNeural = (text: string, onDone?: () => void) => {
    // Lines that are only a markdown product link are cards, not speech.
    const noLinkLines = text.replace(/^\s*\[[^\]]*\]\([^)]*\)\s*$/gm, "");
    const clean = cleanTextForSpeech(noLinkLines);
    if (!clean) {
      onDone?.();
      return;
    }
    const gen = speechGenRef.current;
    const sentences = (clean.match(/[^।.!?]+[।.!?]+["'""'']*\s*/g) || [clean])
      .map((s) => s.trim())
      .filter(Boolean);
    const chunks = sentences.length > 0 ? sentences : [clean];
    const playFrom = async (idx: number): Promise<void> => {
      if (speechGenRef.current !== gen) return;
      if (idx >= chunks.length) {
        onDone?.();
        return;
      }
      // Warm the cache for the next sentence while this one plays.
      if (idx + 1 < chunks.length) void fetchTtsAudio(chunks[idx + 1]);
      const blob = await fetchTtsAudio(chunks[idx]);
      if (speechGenRef.current !== gen) return;
      if (!blob) {
        speakWithDeviceVoice(chunks.slice(idx).join(" "), onDone);
        return;
      }
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      // Route through an analyser so the avatar mouth follows real amplitude.
      try {
        const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (Ctx) {
          const ctx: AudioContext = talkCtxRef.current || new Ctx();
          talkCtxRef.current = ctx;
          void ctx.resume();
          const srcNode = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
          srcNode.connect(analyser); analyser.connect(ctx.destination);
          const data = new Uint8Array(analyser.fftSize);
          const freq = new Uint8Array(analyser.frequencyBinCount);
          let env = 0; let wideS = 0.4; let lastT = 0;
          const tick = () => {
            if (audioRef.current !== audio) { setTalkShape(TALK_IDLE); return; }
            const now = performance.now();
            if (now - lastT > 40) {
              lastT = now;
              analyser.getByteTimeDomainData(data);
              let sum = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
              const lvl = Math.min(1, Math.sqrt(sum / data.length) * 3.6);
              // smoothed envelope: fast attack, slower release = natural jaw
              env += (lvl - env) * (lvl > env ? 0.55 : 0.28);
              // spectral centroid -> wide (ee/fricative) vs round (oo) viseme
              analyser.getByteFrequencyData(freq);
              let num = 0, den = 0;
              for (let i = 2; i < freq.length; i++) { num += i * freq[i]; den += freq[i]; }
              const cent = den > 0 ? num / den / freq.length : 0.2;
              const wide = Math.max(0, Math.min(1, (cent - 0.10) * 3.2));
              wideS += (wide - wideS) * 0.35;
              setTalkShape({
                level: env,
                h: env < 0.06 ? 0 : 0.35 + env * 2.55 * (1 - wideS * 0.45),
                w: 8.1 + wideS * 2.6 - env * 0.7,
              });
            }
            requestAnimationFrame(tick);
          };
          tick();
        }
      } catch { /* plain playback still works via element output fallback */ }
      const cleanup = () => {
        URL.revokeObjectURL(url);
        if (audioRef.current === audio) audioRef.current = null;
      };
      audio.onended = () => {
        cleanup();
        void playFrom(idx + 1);
      };
      audio.onerror = () => {
        cleanup();
        if (speechGenRef.current === gen) {
          speakWithDeviceVoice(chunks.slice(idx).join(" "), onDone);
        }
      };
      audio.play().catch(() => {
        // Autoplay blocked — fall back to the device voice for the rest.
        cleanup();
        if (speechGenRef.current === gen) {
          speakWithDeviceVoice(chunks.slice(idx).join(" "), onDone);
        }
      });
    };
    void playFrom(0);
  };

  const speak = (text: string) => {
    stopAllSpeech();
    speakNeural(text);
  };

  const toggleVoice = () => {
    setVoiceOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("mms_assistant_voice", next ? "on" : "off");
      } catch {
        /* ignore */
      }
      if (!next) stopAllSpeech();
      return next;
    });
  };

  // Speak each new assistant reply once streaming finishes.
  // In voice mode the voice-mode engine owns speech (it must chain
  // listening after speaking), so this toggle-driven effect stands down.
  useEffect(() => {
    if (vmActiveRef.current) {
      prevLoadingRef.current = isLoading;
      return;
    }
    if (prevLoadingRef.current && !isLoading && voiceOn) {
      const last = messages[messages.length - 1];
      if (last?.role === "assistant" && last.content) speak(last.content);
    }
    prevLoadingRef.current = isLoading;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, messages, voiceOn]);

  // ---- Voice input (speech recognition, bn-BD) ----
  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    setListening(false);
  };

  const startListening = () => {
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    setVoiceHint(null);
    const rec = new Ctor();
    rec.lang = "bn-BD";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (event: any) => {
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim) setInput(interim);
      if (finalText.trim()) {
        setInput("");
        send(finalText); // auto-send through the normal send path
      }
    };
    rec.onerror = (event: any) => {
      recognitionRef.current = null;
      setListening(false);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceHint("🎤 মাইক্রোফোনের অনুমতি দিন — ব্রাউজারে মাইক অ্যাক্সেস চালু করে আবার চেষ্টা করুন।");
      } else if (event.error === "no-speech") {
        setVoiceHint("🎤 কিছু শোনা যায়নি — মাইক বাটনে চাপ দিয়ে আবার বলুন।");
      } else if (event.error !== "aborted") {
        setVoiceHint("🎤 ভয়েস ইনপুটে সমস্যা হয়েছে — আবার চেষ্টা করুন।");
      }
    };
    rec.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    recognitionRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  };

  // Stop voice I/O when the widget unmounts
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        /* ignore */
      }
      try {
        vmRecRef.current?.abort();
      } catch {
        /* ignore */
      }
      vmActiveRef.current = false;
      stopAllSpeech();
    };
  }, []);

  /* ══════════════ VOICE MODE ENGINE (Part A) ══════════════ */

  const setPhase = (p: VmState) => {
    vmPhaseRef.current = p;
    setVmState(p);
  };

  const vmStopRecognition = () => {
    try {
      vmRecRef.current?.abort();
    } catch {
      /* ignore */
    }
    vmRecRef.current = null;
  };

  /** Mic stream with echo cancellation — powers live level + barge-in. */
  const ensureMicStream = async (): Promise<boolean> => {
    if (micStreamRef.current) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      micStreamRef.current = stream;
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx(); audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
        src.connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        let loudFrames = 0; let lastLevel = 0;
        const loop = () => {
          if (!vmActiveRef.current) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
          const rms = Math.sqrt(sum / data.length);
          if (Math.abs(rms - lastLevel) > 0.04) { lastLevel = rms; setMicLevel(Math.min(1, rms * 3)); }
          // Barge-in: user speaks over the assistant -> stop TTS, listen.
          if (vmPhaseRef.current === "speaking" && !mutedRef.current && Date.now() - speakStartRef.current > 700 && rms > 0.16) {
            if (++loudFrames >= 3) {
              loudFrames = 0;
              vmSpeakTokenRef.current++;
              stopAllSpeech();
              setVmPrompt("");
              vmListen();
            }
          } else loudFrames = 0;
          vadRafRef.current = requestAnimationFrame(loop);
        };
        vadRafRef.current = requestAnimationFrame(loop);
      }
      return true;
    } catch {
      setPhase("paused");
      setVmHint("🎤 মাইক্রোফোনের অনুমতি দরকার — ব্রাউজারের সেটিংসে এই সাইটের মাইক চালু করে আবার চেষ্টা করুন।");
      return false;
    }
  };

  const stopMicStream = () => {
    cancelAnimationFrame(vadRafRef.current);
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setMicLevel(0);
  };

  /** Speak inside voice mode (TTS forced on); `next` runs when speech ends. */
  const vmSpeak = (text: string, next?: () => void) => {
    setVmPrompt(text);
    const clean = cleanTextForSpeech(text);
    if (!clean) {
      next?.();
      return;
    }
    vmStopRecognition(); // recognition pauses; VAD stays live for barge-in
    speakStartRef.current = Date.now();
    const token = ++vmSpeakTokenRef.current;
    setPhase("speaking");
    stopAllSpeech();
    let fired = false;
    const done = () => {
      if (fired || vmSpeakTokenRef.current !== token) return;
      fired = true;
      if (vmActiveRef.current) next?.();
    };
    speakNeural(text, done);
    // Safety net: if the speech chain never reports back, keep the loop moving.
    setTimeout(done, Math.min(45000, Math.max(3000, 2000 + clean.length * 140)));
  };

  /** Fallback STT: record with MediaRecorder, transcribe via Gemini edge.
   *  Used only if Web Speech repeatedly fails to capture anything. */
  const vmListenFallback = async () => {
    if (!vmActiveRef.current || mutedRef.current) return;
    setPhase("listening");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      setPhase("paused");
      setVmHint("🎤 মাইক্রোফোনের অনুমতি দরকার — ব্রাউজারের সেটিংসে এই সাইটের মাইক চালু করে আবার চেষ্টা করুন।");
      return;
    }
    if (!vmActiveRef.current || mutedRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => (window as any).MediaRecorder?.isTypeSupported?.(m)) || "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    vmRecorderRef.current = rec;
    const chunks: Blob[] = [];
    rec.ondataavailable = (e: any) => { if (e.data?.size) chunks.push(e.data); };
    // VAD: stop after 1.3s silence following speech, or 15s max.
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = Ctx ? new Ctx() : null;
    let spoke = false; let silentSince = Date.now(); const t0 = Date.now();
    let vadTimer: any = null;
    if (ctx) {
      const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      vadTimer = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(1, rms * 3));
        if (rms > 0.045) { spoke = true; silentSince = Date.now(); setVmHearing(true); }
        if ((spoke && Date.now() - silentSince > 1300) || Date.now() - t0 > 15000) {
          clearInterval(vadTimer);
          try { rec.stop(); } catch { /* ignore */ }
        }
      }, 90);
    } else {
      vadTimer = setTimeout(() => { try { rec.stop(); } catch { /* ignore */ } }, 8000);
    }
    rec.onstop = async () => {
      clearInterval(vadTimer);
      stream.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      setVmHearing(false); setMicLevel(0);
      if (!vmActiveRef.current || mutedRef.current) return;
      if (!spoke || !chunks.length) { vmListenFallback(); return; }
      setPhase("thinking");
      try {
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        const buf = new Uint8Array(await blob.arrayBuffer());
        let bin = ""; for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
        const resp = await fetch(TRANSCRIBE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
          body: JSON.stringify({ audio: btoa(bin), mimeType: (rec.mimeType || "audio/webm").split(";")[0] }),
        });
        const j = await resp.json().catch(() => ({}));
        const text = String(j?.text || "").trim();
        if (text) { setVmHeard(text); handleVmFinalRef.current(text); return; }
      } catch { /* fall through to retry */ }
      if (vmActiveRef.current && !mutedRef.current) vmListenFallback();
    };
    try { rec.start(250); } catch { stream.getTracks().forEach((t) => t.stop()); }
  };

  /**
   * Listening — Android-Chrome-proof:
   * - NO getUserMedia stream held while recognition runs (holding the mic
   *   silently starves SpeechRecognition on Android: green mic dot shows,
   *   but no words ever arrive — the exact bug the owner hit).
   * - continuous=false single-shot + restart loop (continuous=true is
   *   broken on Android Chrome: session hangs with no results).
   * - Watchdog: if recognition never starts capturing, abort + restart;
   *   after repeated failures switch to MediaRecorder+Gemini fallback.
   * - Interim words shown live so the user sees he is being heard.
   */
  const vmListen = () => {
    if (!vmActiveRef.current || mutedRef.current) return;
    if (vmFallbackRef.current) { void vmListenFallback(); return; }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) { vmFallbackRef.current = true; void vmListenFallback(); return; }
    vmStopRecognition();
    stopMicStream(); // release any VAD stream BEFORE recognition grabs the mic
    finalBufferRef.current = "";
    setVmInterim("");
    const rec = new Ctor();
    rec.lang = "bn-BD";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let gotResult = false;
    let started = false;
    const dispatch = () => {
      const text = finalBufferRef.current.trim();
      if (!text) return;
      finalBufferRef.current = "";
      vmErrorsRef.current = 0;
      vmRestartRef.current = 0;
      setVmHeard(text);
      setVmInterim("");
      setVmHearing(false);
      vmSpeakTokenRef.current++;
      stopAllSpeech();
      vmStopRecognition();
      handleVmFinalRef.current(text);
    };
    const restart = (delay: number) => {
      clearTimeout(vmWatchdogRef.current);
      setTimeout(() => {
        if (vmActiveRef.current && vmPhaseRef.current === "listening" && !mutedRef.current) vmListen();
      }, delay);
    };
    const failOver = () => {
      vmFallbackRef.current = true;
      setVmHint(null);
      void vmListenFallback();
    };
    rec.onstart = () => { started = true; };
    rec.onaudiostart = () => { started = true; vmRestartRef.current = 0; };
    rec.onspeechstart = () => setVmHearing(true);
    rec.onspeechend = () => setVmHearing(false);
    rec.onresult = (event: any) => {
      gotResult = true;
      vmErrorsRef.current = 0;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalBufferRef.current += res[0].transcript + " ";
        else interim += res[0].transcript;
      }
      setVmHearing(true);
      setVmInterim((finalBufferRef.current + interim).trim());
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(dispatch, interim ? 1200 : 600);
    };
    rec.onerror = (event: any) => {
      if (vmRecRef.current === rec) vmRecRef.current = null;
      setVmHearing(false);
      if (!vmActiveRef.current || event.error === "aborted") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setPhase("paused");
        setVmHint("🎤 মাইক্রোফোনের অনুমতি দরকার — ব্রাউজারের সেটিংসে এই সাইটের মাইক চালু করে আবার চেষ্টা করুন।");
        return;
      }
      if (event.error === "language-not-supported") { failOver(); return; }
      // no-speech / audio-capture / network: count, restart with backoff,
      // then fall back to recording+Gemini transcription.
      vmErrorsRef.current += 1;
      if (vmErrorsRef.current >= 4) { vmErrorsRef.current = 0; failOver(); }
    };
    rec.onend = () => {
      if (vmRecRef.current === rec) vmRecRef.current = null;
      setVmHearing(false);
      if (!vmActiveRef.current || mutedRef.current) return;
      if (vmPhaseRef.current !== "listening") return;
      if (finalBufferRef.current.trim()) { dispatch(); return; }
      if (vmFallbackRef.current) return;
      restart(gotResult ? 200 : Math.min(1200, 300 + vmErrorsRef.current * 250));
    };
    vmRecRef.current = rec;
    setPhase("listening");
    // Watchdog: recognition that never starts (Android hang) gets recycled;
    // three dead starts in a row -> fallback path.
    clearTimeout(vmWatchdogRef.current);
    vmWatchdogRef.current = setTimeout(() => {
      if (!vmActiveRef.current || vmPhaseRef.current !== "listening" || mutedRef.current) return;
      if (started || gotResult) return;
      vmRestartRef.current += 1;
      try { rec.abort(); } catch { /* ignore */ }
      if (vmRestartRef.current >= 3) { vmRestartRef.current = 0; failOver(); }
      else restart(400);
    }, 5000);
    // Small delay so a just-released mic stream / finished TTS fully frees
    // the audio route before recognition starts (Android quirk).
    setTimeout(() => {
      if (!vmActiveRef.current || vmRecRef.current !== rec || mutedRef.current) return;
      try { rec.start(); } catch { restart(500); }
    }, 350);
  };

  const exitVoiceMode = (sayBye: boolean) => {
    vmActiveRef.current = false;
    clearTimeout(vmWatchdogRef.current);
    try { vmRecorderRef.current?.stop(); } catch { /* ignore */ }
    setVmInterim(""); setVmHearing(false);
    vmStopRecognition();
    vmSpeakTokenRef.current++;
    setStep(null);
    setOrderActive(false);
    setPhase("idle");
    setVoiceMode(false);
    setVmHint(null);
    stopMicStream();
    mutedRef.current = false; setMuted(false); setCallSec(0);
    stopAllSpeech();
    resetSession();
    if (sayBye) speakNeural("ঠিক আছে, ধন্যবাদ!");
  };

  const enterVoiceMode = async () => {
    setVoiceMode(true);
    vmActiveRef.current = true;
    setCallSec(0);
    mutedRef.current = false; setMuted(false);
    // Do NOT hold a getUserMedia stream: it starves SpeechRecognition on
    // Android. Recognition requests mic permission itself.
    vmErrorsRef.current = 0;
    vmRestartRef.current = 0;
    vmFallbackRef.current = false;
    setVmInterim("");
    setVmHeard("");
    setVmHint(null);
    setOrderCard(null);
    if (resellerMode) {
      // Reseller dashboard assistant keeps its original greeting/behaviour.
      vmSpeak("আসসালামু আলাইকুম! বলুন, কী জানতে চান?", () =>
        vmListen()
      );
      return;
    }
    // Customer mode: greet only the first time — re-entering voice mode
    // mid-conversation must not restart with a fresh greeting.
    if (messages.length > 0) {
      vmSpeak("বলুন, শুনছি।", () => vmListen());
      return;
    }
    const greeting =
      "আসসালামু আলাইকুম! আমি মেগা অ্যাসিস্ট্যান্ট। বলুন তো, আজ কী খুঁজছেন?";
    setMessages((prev) => [...prev, { role: "assistant", content: greeting, ts: Date.now() }]);
    vmSpeak(greeting, () => vmListen());
  };

  useEffect(() => {
    if (!voiceMode) return;
    const t = setInterval(() => setCallSec((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [voiceMode]);

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next; setMuted(next);
    if (next) { vmStopRecognition(); setVmHint("🔇 মিউট করা আছে — কথা বলতে মিউট খুলুন।"); }
    else { setVmHint(null); if (vmPhaseRef.current !== "speaking") vmListen(); }
  };

  /** Typed answers / tappable chips feed the exact same pipeline as speech. */
  const submitVmText = (raw: string) => {
    const text = raw.trim();
    if (!text || !vmActiveRef.current) return;
    vmStopRecognition();
    vmSpeakTokenRef.current++;
    stopAllSpeech();
    setVmHeard(text);
    setVmTyped("");
    vmErrorsRef.current = 0;
    handleVmFinalRef.current(text);
  };

  /* ══════════════ VOICE-GUIDED ORDERING (Part B) ══════════════ */

  const setStep = (s: OrderStep | null) => {
    stepRef.current = s;
    setOrderStepUi(s);
  };

  const bumpAttempt = (key: string): number => {
    attemptsRef.current[key] = (attemptsRef.current[key] || 0) + 1;
    return attemptsRef.current[key];
  };

  /** Speak a question, then listen for its answer. */
  const askOrder = (promptText: string) => {
    vmSpeak(promptText, () => vmListen());
  };

  const abortOrder = (line: string) => {
    setStep(null);
    setOrderActive(false);
    afterFixRef.current = false;
    vmSpeak(`${line} আর কিছু সাহায্য করতে পারি?`, () => vmListen());
  };

  /** Most recent product linked in the conversation (assistant replies link /product/<slug>). */
  const lastProductSlug = (): string | null => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i].content.match(/\/product\/([a-zA-Z0-9-]+)/);
      if (m) return m[1];
    }
    return null;
  };

  const startOrderFlow = async (triggerText: string) => {
    setOrderActive(true);
    setOrderCard(null);
    attemptsRef.current = {};
    afterFixRef.current = false;
    draftRef.current = freshDraft();
    if (!deliveryLoadedRef.current) {
      deliveryLoadedRef.current = true;
      deliveryConfigRef.current = await fetchDeliveryConfig();
    }
    const slug = lastProductSlug();
    if (slug) {
      const p = await fetchProductBySlug(slug);
      if (p && p.stock > 0) {
        draftRef.current.product = p;
        setStep("product_confirm");
        askOrder(`আপনি কি "${p.name}" অর্ডার করতে চান? দাম ${unitSellPrice(p, 1)} টাকা। হ্যাঁ বা না বলুন।`);
        return;
      }
    }
    const results = triggerText.trim() ? await searchProducts(triggerText) : [];
    if (results.length === 1) {
      const p = results[0];
      draftRef.current.product = p;
      setStep("product_confirm");
      askOrder(`আপনি কি "${p.name}" অর্ডার করতে চান? দাম ${unitSellPrice(p, 1)} টাকা। হ্যাঁ বা না বলুন।`);
      return;
    }
    if (results.length > 1) {
      candidatesRef.current = results.slice(0, 3);
      setStep("product_pick");
      askOrder(
        `কয়েকটা পণ্য পেয়েছি। ${candidatesRef.current
          .map((c, i) => `${i + 1} নম্বর: ${c.name}, দাম ${unitSellPrice(c, 1)} টাকা`)
          .join("। ")}। কোনটা নেবেন? নাম বা নম্বর বলুন।`
      );
      return;
    }
    setStep("product_ask");
    askOrder("কোন প্রোডাক্টটা নেবেন? নাম বলুন।");
  };

  /** After a field is set: in fix-mode jump straight back to the read-back, else advance. */
  const advanceFrom = (current: OrderStep) => {
    if (afterFixRef.current && current !== "confirm") {
      afterFixRef.current = false;
      goConfirm();
      return true;
    }
    return false;
  };

  const askSizeOrQty = () => {
    const d = draftRef.current;
    const p = d.product;
    if (!p) return;
    if (p.sizes.length > 0 && !d.size) {
      setStep("size");
      askOrder(`সাইজ কোনটা নেবেন? অপশনগুলো হলো: ${p.sizes.join(", ")}।`);
    } else {
      setStep("qty");
      askOrder("কয়টা নেবেন?");
    }
  };

  const askQty = () => {
    setStep("qty");
    askOrder("কয়টা নেবেন?");
  };

  const askName = () => {
    setStep("name");
    askOrder("আপনার নাম বলুন।");
  };

  const askPhone = () => {
    setStep("phone");
    askOrder("আপনার মোবাইল নম্বর বলুন।");
  };

  const askAddress = () => {
    setStep("address");
    askOrder("আপনার পুরো ঠিকানা বলুন — বাসা, রোড, এলাকা।");
  };

  const askDistrict = () => {
    setStep("district");
    askOrder("কোন জেলায় ডেলিভারি হবে? জেলার নাম বলুন।");
  };

  const askPayment = () => {
    setStep("payment");
    askOrder("পেমেন্ট কীভাবে করবেন? ক্যাশ অন ডেলিভারি, নাকি বিকাশ বা নগদে আগে পেমেন্ট করবেন?");
  };

  const applyZone = (zone: { cityKey: "dhaka" | "outside-dhaka"; charge: number; etaMinDays: number; etaMaxDays: number }) => {
    const d = draftRef.current;
    d.cityKey = zone.cityKey;
    d.deliveryCharge = zone.charge;
    d.etaMin = zone.etaMinDays;
    d.etaMax = zone.etaMaxDays;
  };

  const applyLegacyZone = (cityKey: "dhaka" | "outside-dhaka") => {
    const cfg = deliveryConfigRef.current;
    const zone = cfg?.zones.find((z) => z.cityKey === cityKey);
    if (zone) {
      applyZone(zone);
    } else if (cityKey === "dhaka") {
      applyZone({ cityKey, charge: LEGACY_DELIVERY.dhaka.charge, etaMinDays: LEGACY_DELIVERY.dhaka.etaMinDays, etaMaxDays: LEGACY_DELIVERY.dhaka.etaMaxDays });
    } else {
      applyZone({ cityKey, charge: LEGACY_DELIVERY.outside.charge, etaMinDays: LEGACY_DELIVERY.outside.etaMinDays, etaMaxDays: LEGACY_DELIVERY.outside.etaMaxDays });
    }
  };

  const goConfirm = () => {
    const d = draftRef.current;
    const p = d.product;
    if (!p) return;
    const unit = unitSellPrice(p, d.qty);
    const subtotal = unit * d.qty;
    const total = subtotal + d.deliveryCharge;
    setStep("confirm");
    const payLabel = d.payment === "cod" ? "ক্যাশ অন ডেলিভারি" : d.payment === "bkash" ? "বিকাশ" : "নগদ";
    const districtLabel = d.district ? d.district.nameBn || d.district.name : d.cityKey === "dhaka" ? "ঢাকা" : "ঢাকার বাইরে";
    askOrder(
      `অর্ডারের বিবরণ শুনুন। প্রোডাক্ট: ${p.name}${d.size ? `, সাইজ ${d.size}` : ""}, পরিমাণ ${d.qty}টি, দাম ${subtotal} টাকা, ডেলিভারি চার্জ ${d.deliveryCharge} টাকা, সর্বমোট ${total} টাকা। নাম: ${d.name}, ফোন: ${groupPhone(d.phone)}, ঠিকানা: ${d.address}, এলাকা: ${districtLabel}, পেমেন্ট: ${payLabel}। সব ঠিক আছে? হ্যাঁ বললে অর্ডার হয়ে যাবে।`
    );
  };

  const doPlaceOrder = async () => {
    const d = draftRef.current;
    const p = d.product;
    if (!p) return;
    setStep(null);
    setPhase("thinking");
    setVmPrompt("অর্ডারটি দেওয়া হচ্ছে… একটু অপেক্ষা করুন।");
    try {
      const res = await placeVoiceOrder({
        product: p,
        size: d.size,
        quantity: d.qty,
        fullName: d.name,
        phone: d.phone,
        address: d.address,
        districtName: d.district?.name ?? null,
        cityKey: d.cityKey,
        deliveryCharge: d.deliveryCharge,
        etaMinDays: d.etaMin,
        etaMaxDays: d.etaMax,
        paymentMethod: d.payment,
        userId: session?.user?.id ?? null,
      });
      setOrderCard({ trackingId: res.trackingId, total: res.total });
      setOrderActive(false);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `✅ আপনার অর্ডার সফল হয়েছে!\n\n🔖 ট্র্যাকিং আইডি: **${res.trackingId}**\n💰 মোট: ৳${res.total}\n\n[অর্ডার ট্র্যাক করুন](/track-order?tid=${res.trackingId})`,
        },
      ]);
      const spaced = res.trackingId.split("").join(" ");
      vmSpeak(
        `আপনার অর্ডার হয়ে গেছে! মোট ${res.total} টাকা। আপনার ট্র্যাকিং আইডি: ${spaced}। আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!`,
        () => vmListen()
      );
    } catch (e: any) {
      setStep("retry");
      askOrder(
        `দুঃখিত, অর্ডারটি সম্পন্ন করা যায়নি${e?.message ? ` — ${e.message}` : ""}। আপনার তথ্য রেখে দিয়েছি। আবার চেষ্টা করব? হ্যাঁ বা না বলুন।`
      );
    }
  };

  const handleOrderAnswer = async (text: string) => {
    const step = stepRef.current;
    const d = draftRef.current;
    if (!step) return;
    if (isCancel(text) && step !== "retry") {
      abortOrder("ঠিক আছে, অর্ডার বাতিল করা হলো।");
      return;
    }
    switch (step) {
      case "product_confirm": {
        if (isYes(text)) {
          askSizeOrQty();
        } else if (isNo(text)) {
          draftRef.current.product = null;
          setStep("product_ask");
          askOrder("তাহলে কোন প্রোডাক্টটা নেবেন? নাম বলুন।");
        } else {
          askOrder("হ্যাঁ বা না বলুন — এই প্রোডাক্টটাই অর্ডার করবেন?");
        }
        return;
      }
      case "product_ask": {
        const results = await searchProducts(text);
        if (results.length === 0) {
          if (bumpAttempt("product_ask") >= 3) {
            abortOrder("দুঃখিত, পণ্যটি খুঁজে পেলাম না।");
          } else {
            askOrder("দুঃখিত, এই নামে কোনো পণ্য পেলাম না। আরেকবার নামটা বলুন।");
          }
        } else if (results.length === 1) {
          d.product = results[0];
          setStep("product_confirm");
          askOrder(`আপনি কি "${results[0].name}" অর্ডার করতে চান? দাম ${unitSellPrice(results[0], 1)} টাকা। হ্যাঁ বা না বলুন।`);
        } else {
          candidatesRef.current = results.slice(0, 3);
          setStep("product_pick");
          askOrder(
            `কয়েকটা পণ্য পেয়েছি। ${candidatesRef.current
              .map((c, i) => `${i + 1} নম্বর: ${c.name}, দাম ${unitSellPrice(c, 1)} টাকা`)
              .join("। ")}। কোনটা নেবেন? নাম বা নম্বর বলুন।`
          );
        }
        return;
      }
      case "product_pick": {
        const ord = parseOrdinal(text);
        let picked: VoiceProduct | null = ord >= 0 ? candidatesRef.current[ord] || null : null;
        if (!picked) {
          const lt = text.toLowerCase();
          picked =
            candidatesRef.current.find(
              (c) => lt.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(lt)
            ) || null;
        }
        if (picked) {
          d.product = picked;
          askSizeOrQty();
        } else if (bumpAttempt("product_pick") >= 3) {
          setStep("product_ask");
          askOrder("বুঝতে পারলাম না। কোন প্রোডাক্টটা নেবেন? আবার নাম বলুন।");
        } else {
          askOrder("কোনটা নেবেন বুঝতে পারলাম না — নম্বর বলুন, যেমন ১ নম্বর।");
        }
        return;
      }
      case "size": {
        const p = d.product;
        if (!p) return;
        const SIZE_WORDS: Record<string, string> = {
          এক্সেল: "XL", ডাবল: "XXL", এল: "L", এম: "M", এস: "S", স্মল: "S", মিডিয়াম: "M", লার্জ: "L",
        };
        const lt = text.trim().toLowerCase();
        let matched =
          p.sizes.find((s) => lt.includes(s.toLowerCase())) ||
          p.sizes.find((s) => s.toLowerCase().includes(lt) && lt.length > 0) ||
          null;
        if (!matched) {
          for (const [word, code] of Object.entries(SIZE_WORDS)) {
            if (text.includes(word)) {
              matched = p.sizes.find((s) => s.toUpperCase() === code) || null;
              if (matched) break;
            }
          }
        }
        if (matched) {
          d.size = matched;
          if (!advanceFrom("size")) askQty();
        } else if (bumpAttempt("size") >= 3) {
          setVmHint("🎤 সাইজটা নিচের অপশন থেকে চাপ দিয়ে বেছে নিন।");
          askOrder(`সাইজ বুঝতে পারলাম না। অপশনগুলো হলো: ${p.sizes.join(", ")}। আবার বলুন।`);
        } else {
          askOrder(`সাইজ বুঝতে পারলাম না। অপশনগুলো হলো: ${p.sizes.join(", ")}। আবার বলুন।`);
        }
        return;
      }
      case "qty": {
        const n = parseQuantity(text);
        if (n) {
          d.qty = n;
          if (!advanceFrom("qty")) askName();
        } else {
          askOrder("কয়টা নেবেন বুঝতে পারলাম না — যেমন বলুন: দুইটা।");
        }
        return;
      }
      case "name": {
        const name = text.trim();
        if (name.length >= 3 && !isYes(text) && !isNo(text)) {
          d.name = name.slice(0, 100);
          if (!advanceFrom("name")) askPhone();
        } else {
          askOrder("আপনার পুরো নামটা আবার বলুন।");
        }
        return;
      }
      case "phone": {
        const phone = normalizePhone(text);
        if (phone) {
          d.phone = phone;
          attemptsRef.current.phone = 0;
          setStep("phone_confirm");
          askOrder(`আপনার নম্বর হলো ${groupPhone(phone)} — ঠিক আছে তো? হ্যাঁ বা না বলুন।`);
        } else if (bumpAttempt("phone") >= 3) {
          setVmHint("🎤 নম্বরটা নিচে লিখে দিন — লিখলেই পরের ধাপে যাব।");
          setPhase("paused");
          setVmPrompt("মোবাইল নম্বরটা শুনে বুঝতে পারছি না — নিচে লিখে দিন।");
        } else {
          askOrder("নম্বরটা সঠিক শোনা যায়নি। ধীরে ধীরে আবার বলুন — ০১ দিয়ে শুরু হওয়া ১১ ডিজিটের নম্বর।");
        }
        return;
      }
      case "phone_confirm": {
        if (isYes(text)) {
          if (!advanceFrom("phone")) askAddress();
        } else if (isNo(text)) {
          askPhone();
        } else {
          askOrder("হ্যাঁ বা না বলুন — নম্বরটা ঠিক আছে?");
        }
        return;
      }
      case "address": {
        const addr = text.trim();
        if (addr.length >= 8) {
          d.address = addr.slice(0, 500);
          if (!advanceFrom("address")) askDistrict();
        } else {
          askOrder("ঠিকানাটা আরেকটু বিস্তারিত বলুন — বাসা নম্বর, রোড, এলাকা।");
        }
        return;
      }
      case "district": {
        const cfg = deliveryConfigRef.current;
        const lt = text.replace(/জেলা/g, "").trim().toLowerCase();
        const matched =
          cfg?.districts.find(
            (dist) =>
              (dist.name && lt.includes(dist.name.toLowerCase())) ||
              (dist.nameBn && text.includes(dist.nameBn)) ||
              (dist.name && dist.name.toLowerCase().includes(lt) && lt.length >= 3)
          ) || null;
        if (matched) {
          d.district = matched;
          const zone = cfg ? zoneOfDistrict(cfg, matched) : null;
          if (zone) applyZone(zone);
          else applyLegacyZone(matched.name.toLowerCase() === "dhaka" ? "dhaka" : "outside-dhaka");
          if (!advanceFrom("district")) askPayment();
        } else {
          setStep("district_zone");
          askOrder("জেলাটা চিনতে পারলাম না। আপনার ঠিকানা কি ঢাকার ভিতরে?");
        }
        return;
      }
      case "district_zone": {
        if (text.includes("বাইরে") || isNo(text)) {
          applyLegacyZone("outside-dhaka");
          if (!advanceFrom("district")) askPayment();
        } else if (text.includes("ঢাকা") || text.includes("ভিতরে") || isYes(text)) {
          applyLegacyZone("dhaka");
          if (!advanceFrom("district")) askPayment();
        } else {
          askOrder("ঢাকার ভিতরে হলে 'ভিতরে', বাইরে হলে 'বাইরে' বলুন।");
        }
        return;
      }
      case "payment": {
        const lt = text.toLowerCase();
        if (lt.includes("বিকাশ") || lt.includes("bkash")) d.payment = "bkash";
        else if (lt.includes("নগদ") || lt.includes("nagad")) d.payment = "nagad";
        else if (lt.includes("ক্যাশ") || lt.includes("ডেলিভারি") || lt.includes("cod") || lt.includes("cash")) d.payment = "cod";
        else {
          askOrder("বুঝতে পারলাম না — ক্যাশ অন ডেলিভারি, বিকাশ, নাকি নগদ?");
          return;
        }
        if (!advanceFrom("payment")) goConfirm();
        return;
      }
      case "confirm": {
        if (isYes(text)) {
          void doPlaceOrder();
        } else if (isNo(text)) {
          setStep("fix");
          askOrder("কোনটা ঠিক করবেন? বলুন — প্রোডাক্ট, সাইজ, পরিমাণ, নাম, ফোন, ঠিকানা, জেলা, নাকি পেমেন্ট।");
        } else {
          askOrder("সব ঠিক থাকলে 'হ্যাঁ' বলুন, কিছু বদলাতে চাইলে 'না' বলুন।");
        }
        return;
      }
      case "fix": {
        afterFixRef.current = true;
        if (text.includes("প্রোডাক্ট") || text.includes("পণ্য")) {
          setStep("product_ask");
          askOrder("কোন প্রোডাক্টটা নেবেন? নাম বলুন।");
        } else if (text.includes("সাইজ")) {
          if (d.product?.sizes.length) askSizeOrQty();
          else {
            afterFixRef.current = false;
            askOrder("এই প্রোডাক্টে সাইজ নেই। আর কোনটা ঠিক করবেন?");
            setStep("fix");
          }
        } else if (text.includes("পরিমাণ") || text.includes("কয়টা") || text.includes("সংখ্যা")) {
          askQty();
        } else if (text.includes("নাম") && !text.includes("নম্বর")) {
          askName();
        } else if (text.includes("ফোন") || text.includes("নম্বর") || text.includes("মোবাইল")) {
          askPhone();
        } else if (text.includes("ঠিকানা")) {
          askAddress();
        } else if (text.includes("জেলা") || text.includes("এলাকা")) {
          askDistrict();
        } else if (text.includes("পেমেন্ট") || text.includes("টাকা")) {
          askPayment();
        } else {
          afterFixRef.current = false;
          askOrder("বুঝতে পারলাম না — কোনটা ঠিক করবেন? প্রোডাক্ট, সাইজ, পরিমাণ, নাম, ফোন, ঠিকানা, জেলা, নাকি পেমেন্ট।");
        }
        return;
      }
      case "retry": {
        if (isYes(text)) {
          void doPlaceOrder();
        } else {
          setStep(null);
          setOrderActive(false);
          vmSpeak("ঠিক আছে, অর্ডার করা হয়নি। আপনার তথ্য রেখে দিলাম — চাইলে পরে আবার চেষ্টা করতে পারবেন, বা সাধারণ চেকআউটে অর্ডার করতে পারবেন। আর কিছু সাহায্য করতে পারি?", () =>
            vmListen()
          );
        }
        return;
      }
    }
  };

  // The dispatcher every final transcript (spoken or typed) flows through.
  // Re-assigned every render so it always closes over fresh state.
  useEffect(() => {
    handleVmFinalRef.current = (text: string) => {
      if (isStop(text)) {
        exitVoiceMode(true);
        return;
      }
      if (stepRef.current) {
        void handleOrderAnswer(text);
        return;
      }
      if (hasOrderIntent(text)) {
        void startOrderFlow(text);
        return;
      }
      awaitingReplyRef.current = true;
      setPhase("thinking");
      void send(text);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // Voice mode: when a chat reply finishes streaming, speak it, then listen again.
  const prevVmLoadingRef = useRef(false);
  useEffect(() => {
    const was = prevVmLoadingRef.current;
    prevVmLoadingRef.current = isLoading;
    if (!vmActiveRef.current || !was || isLoading) return;
    if (!awaitingReplyRef.current) return;
    awaitingReplyRef.current = false;
    if (stepRef.current) return; // order flow took over meanwhile
    const last = messages[messages.length - 1];
    if (last?.role === "assistant" && last.content) {
      vmSpeak(last.content, () => vmListen());
    } else {
      vmListen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, messages]);

  const handleToggleOpen = () => {
    if (open) {
      stopListening();
      if (voiceMode) exitVoiceMode(false);
      stopAllSpeech();
      resetSession(); // close = delete conversation; reopen starts fresh
    }
    setOpen(!open);
  };

  const exportChat = (fmt: "csv" | "pdf") => {
    const records = messages.map((m) => ({
      role: m.role === "user" ? "User" : "AI Assistant",
      content: m.content,
    }));
    const name = `chat-${resellerMode ? "reseller-" : ""}${Date.now()}`;
    if (fmt === "csv") exportRecordsCSV(records, name, "Mega Multi Shop - Chat Transcript");
    else exportRecordsPDF(records, name, "Mega Multi Shop - Chat Transcript");
  };

  const shareAllChat = async () => {
    const text = messages.map((m) => `${m.role === "user" ? "🙋 You" : "🤖 AI"}: ${m.content}`).join("\n\n");
    await shareText(text, "Mega Multi Shop Chat");
  };

  const copyMessage = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("কপি হয়েছে");
  };

  const openShareLinkForChat = async () => {
    if (!session) {
      toast.error("শেয়ার লিংক তৈরির জন্য লগইন প্রয়োজন");
      return;
    }
    const records = messages.map((m) => ({ role: m.role === "user" ? "User" : "AI Assistant", content: m.content }));
    const built = await buildRecordsPDFBlob(records, `chat-${Date.now()}`, "Mega Multi Shop - Chat Transcript");
    setShareBlob({ ...built, title: "Mega Chat Transcript" });
  };

  const openShareLinkForMessage = async (content: string) => {
    if (!session) {
      toast.error("শেয়ার লিংক তৈরির জন্য লগইন প্রয়োজন");
      return;
    }
    const built = await buildRecordsPDFBlob([{ role: "AI Assistant", content }], `ai-insight-${Date.now()}`, "Mega Multi Shop - AI Insight");
    setShareBlob({ ...built, title: "AI Insight" });
  };

  // Storefront assistant must not float over the admin workspace.
  if (location.pathname.startsWith("/admin")) return null;

  const slugsIn = (content: string) => Array.from(new Set(Array.from(content.matchAll(/\/product\/([a-zA-Z0-9-]+)/g)).map((x) => x[1]))).slice(0, 3);
  const quickCards = [
    { icon: <ShoppingBag size={26} className="text-[#ff5722]" />, label: "প্রোডাক্ট দেখুন", msg: "আপনাদের প্রোডাক্টগুলো দেখান" },
    { icon: <Tag size={26} className="text-sky-500" />, label: "অফার & ডিসকাউন্ট", msg: "আজকের অফার আর ডিসকাউন্টগুলো বলুন" },
    { icon: <Package size={26} className="text-orange-500" />, label: "অর্ডার ট্র্যাক করুন", msg: "আমার অর্ডার ট্র্যাক করতে চাই" },
  ];
  const bottomChips = [
    { icon: <Gift size={18} className="text-indigo-500" />, label: "অফার", msg: "আজকের অফারগুলো বলুন" },
    { icon: <Headphones size={18} className="text-sky-500" />, label: "সার্ভিস", msg: "আপনাদের সার্ভিস সম্পর্কে বলুন" },
    { icon: <LifeBuoy size={18} className="text-emerald-500" />, label: "সাপোর্ট", msg: "আমার সাহায্য দরকার" },
    { icon: <LayoutGrid size={18} className="text-indigo-500" />, label: "আরও অপশন", msg: "আর কী কী করতে পারবেন?" },
  ];
  const waveBars = [10, 18, 26, 14, 30, 20, 12, 24, 16, 28, 14, 20];

  return (
    <>
      <style>{`@keyframes mms-wave{0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1)}} @keyframes mms-nod{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(3px) rotate(.6deg)}} @keyframes mms-think{0%,100%{transform:rotate(-1.2deg)}50%{transform:rotate(1.2deg) translateY(2px)}} @keyframes mms-blink{0%,92%,100%{opacity:0}95%,97%{opacity:.92}} @keyframes mms-glow{0%,100%{box-shadow:0 0 0 0 rgba(56,189,248,.55),0 0 24px rgba(56,189,248,.8)}50%{box-shadow:0 0 0 10px rgba(56,189,248,0),0 0 36px rgba(56,189,248,1)}}`}</style>
      {/* Floating button */}
      <button onClick={handleToggleOpen} aria-label="Chat"
        className="fixed bottom-20 right-4 z-50 w-14 h-14 rounded-full bg-gradient-to-br from-[#ff7a18] to-[#f43f1e] shadow-[0_10px_28px_rgba(255,87,34,.45)] flex items-center justify-center hover:scale-105 transition-transform ring-4 ring-white/70">
        {open ? <X size={24} className="text-white" /> : <RobotMascot size={44} />}
        {resellerMode && !open && (<span className="absolute -top-1 -right-1 bg-accent text-accent-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 flex items-center gap-0.5"><Sparkles size={10} /> AI</span>)}
      </button>

      {open && (
        <div className="fixed bottom-[9.5rem] right-2 sm:right-5 z-50 w-[392px] max-w-[calc(100vw-1rem)] h-[600px] max-h-[78vh] rounded-[28px] shadow-[0_24px_60px_rgba(30,58,138,.28)] flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 border border-white/60 bg-gradient-to-b from-[#fff7ed] via-[#eef4ff] to-[#e8efff]">
          {/* Header */}
          <div className="relative bg-gradient-to-r from-[#ff7a18] via-[#ff5722] to-[#f43f1e] text-white px-4 pt-3 pb-5 rounded-b-[26px] shadow-md">
            <div className="flex items-center gap-1.5">
              <div className="w-9 h-9 rounded-xl bg-white/15 ring-1 ring-white/40 flex items-center justify-center shrink-0"><span className="relative"><ShoppingBag size={24} /><span className="absolute inset-0 flex items-center justify-center text-[11px] font-black pt-1">M</span></span></div>
              <div className="flex-1 min-w-0">
                <p className="font-extrabold text-[14px] leading-tight whitespace-nowrap">MegaMultiShop</p>
                <p className="text-[10px] opacity-90 leading-tight whitespace-nowrap">{resellerMode ? `${profile?.full_name || "Reseller"} • রিসেলার সহকারী` : "Shop Smart, Live Better"}</p>
              </div>
              <span className="flex items-center gap-1 text-[11px] font-semibold shrink-0"><span className="w-2.5 h-2.5 rounded-full bg-green-400 ring-2 ring-white/50 animate-pulse" />Online</span>
              <div className="relative">
                <button onClick={() => setMenuOpen(!menuOpen)} className="p-1.5 rounded-full hover:bg-white/15" aria-label="Menu"><MoreVertical size={18} /></button>
                {menuOpen && (
                  <div className="absolute right-0 top-9 w-52 bg-white text-slate-800 rounded-2xl shadow-2xl border p-1.5 z-20 text-sm">
                    {speechSupported && <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 flex gap-2 items-center" onClick={() => { toggleVoice(); setMenuOpen(false); }}>{voiceOn ? <Volume2 size={15}/> : <VolumeX size={15}/>} ভয়েস উত্তর {voiceOn ? "বন্ধ" : "চালু"} করুন</button>}
                    {messages.length > 0 && <>
                      <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 flex gap-2 items-center" onClick={() => { exportChat("csv"); setMenuOpen(false); }}><FileText size={15}/> CSV এক্সপোর্ট</button>
                      <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 flex gap-2 items-center" onClick={() => { exportChat("pdf"); setMenuOpen(false); }}><FileDown size={15}/> PDF এক্সপোর্ট</button>
                      <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 flex gap-2 items-center" onClick={() => { shareAllChat(); setMenuOpen(false); }}><Share2 size={15}/> শেয়ার</button>
                      <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 flex gap-2 items-center" onClick={() => { openShareLinkForChat(); setMenuOpen(false); }}><Link2 size={15}/> শেয়ার লিংক</button>
                      <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-red-50 text-red-600 flex gap-2 items-center" onClick={() => { clearChat(); setMenuOpen(false); }}><X size={15}/> চ্যাট মুছুন (Clear)</button>
                    </>}
                  </div>
                )}
              </div>
              <button onClick={handleToggleOpen} className="p-1.5 rounded-full hover:bg-white/15" aria-label="Close"><X size={18} /></button>
            </div>
          </div>

          {voiceMode ? (
            /* ── Voice mode: floating blue panel ── */
            <div className="flex-1 overflow-y-auto p-3">
              <div className="relative rounded-[26px] bg-gradient-to-b from-[#2563eb] via-[#1d4ed8] to-[#172554] text-white p-4 shadow-[0_18px_44px_rgba(37,99,235,.45)] overflow-hidden">
                <span className="absolute top-3 left-3 z-10 flex items-center gap-1.5 bg-red-600 text-white text-[11px] font-extrabold px-2.5 py-1 rounded-full shadow"><span className="w-2 h-2 rounded-full bg-white animate-pulse"/>LIVE {String(Math.floor(callSec/60)).padStart(2,"0")}:{String(callSec%60).padStart(2,"0")}</span>
                <button onClick={() => exitVoiceMode(true)} className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full ring-1 ring-white/50 flex items-center justify-center hover:bg-white/15" aria-label="Close voice"><X size={16}/></button>
                <div className="pt-7">
                  <LiveAvatar state={vmState} talk={talkShape} muted={muted} />
                  <div className="space-y-2 pt-3 min-w-0">
                    <div className="bg-blue-500/50 ring-1 ring-white/25 rounded-2xl px-3 py-2 flex items-center justify-center gap-1 h-11 overflow-hidden">
                      {waveBars.map((h, i) => (<span key={i} className="w-1 rounded-full bg-sky-200 origin-center" style={{ height: vmState === "listening" ? Math.max(4, h * (0.35 + micLevel)) : h, animation: vmState === "speaking" ? `mms-wave .9s ease-in-out ${i * 0.07}s infinite` : undefined, transition: "height .08s" }} />))}
                    </div>
                    <div className="bg-[#0b1e4b]/80 ring-1 ring-white/20 rounded-2xl px-3 py-2 text-center">
                      <p className="font-extrabold text-lg leading-snug">{muted ? "মিউট করা আছে" : vmState === "listening" ? "শুনছি... বলুন" : vmState === "speaking" ? "বলছি..." : vmState === "thinking" ? "ভাবছি..." : vmState === "paused" ? "থেমে আছে" : "ভয়েস মোড"}</p>
                      <p className="text-xs text-sky-200">{muted ? "মাইক বন্ধ — মিউট বাটনে চাপ দিন" : vmState === "listening" ? "আপনার কথা শুনছি... থামলেই উত্তর দেব" : vmState === "speaking" ? "মাঝখানে বললেই থেমে শুনব" : "Mega Assistant আপনার সাথে আছে"}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-4 py-4">
                  <div className="flex items-center gap-1">{waveBars.slice(0,5).map((h,i)=>(<span key={i} className="w-1 rounded-full bg-sky-300" style={{height:h, animation: vmState==="listening"?`mms-wave .8s ease-in-out ${i*0.08}s infinite`:undefined}}/>))}</div>
                  <button onClick={() => { if (vmState === "paused" && !muted) { vmErrorsRef.current = 0; vmFallbackRef.current = false; setVmHint(null); vmListen(); } else if (vmState === "speaking" && !muted) { vmSpeakTokenRef.current++; stopAllSpeech(); vmListen(); } else toggleMute(); }}
                    className="w-[74px] h-[74px] rounded-full bg-gradient-to-br from-sky-400 to-blue-700 ring-4 ring-sky-300/60 flex items-center justify-center"
                    style={{ animation: vmState === "listening" ? "mms-glow 1.6s ease-in-out infinite" : undefined }} aria-label="Microphone">
                    {muted ? <MicOff size={34}/> : vmState === "speaking" ? <Volume2 size={34}/> : vmState === "thinking" ? <Bot size={34}/> : vmState === "paused" ? <MicOff size={34}/> : <Mic size={34}/>}
                  </button>
                  <div className="flex items-center gap-1">{waveBars.slice(5,10).map((h,i)=>(<span key={i} className="w-1 rounded-full bg-sky-300" style={{height:h, animation: vmState==="listening"?`mms-wave .8s ease-in-out ${i*0.08}s infinite`:undefined}}/>))}</div>
                </div>
                <div className="flex items-center justify-center gap-3 pb-3">
                  <button onClick={toggleMute} className={`px-4 py-2 rounded-full text-sm font-bold flex items-center gap-1.5 shadow ${muted ? "bg-red-500 text-white" : "bg-white/15 ring-1 ring-white/40 text-white"}`}>{muted ? <MicOff size={16}/> : <Mic size={16}/>} {muted ? "মিউট খুলুন" : "মিউট"}</button>
                  <button onClick={() => exitVoiceMode(true)} className="px-4 py-2 rounded-full bg-red-600 text-white text-sm font-bold flex items-center gap-1.5 shadow"><PhoneOff size={16}/> কল শেষ</button>
                </div>
                {vmPrompt && <p className="text-sm bg-white text-slate-800 rounded-2xl rounded-bl-md px-3 py-2 mb-2 shadow">{vmPrompt}</p>}
                {vmState === "listening" && (
                  <div className={`rounded-2xl px-3 py-2.5 mb-2 shadow ring-1 ${vmHearing ? "bg-green-400/25 ring-green-300/60" : "bg-white/10 ring-white/25"}`}>
                    <p className="text-[11px] font-extrabold tracking-wide text-sky-100 flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${vmHearing ? "bg-green-300" : "bg-sky-300"} animate-pulse`}/>{vmHearing ? "শুনতে পাচ্ছি…" : "মাইক চালু আছে — বলুন"}</p>
                    <p className="text-base font-bold leading-snug min-h-[24px]">{vmInterim || <span className="text-sky-200/70 font-semibold">আপনার কথা এখানে লেখা উঠবে…</span>}</p>
                  </div>
                )}
                {vmHeard && vmState !== "listening" && <p className="text-sm bg-orange-100 text-slate-800 rounded-2xl rounded-br-md px-3 py-2 mb-2 ml-auto w-fit max-w-[92%] shadow">আপনি: {vmHeard}</p>}
                {vmHint && <p className="text-xs bg-red-500/20 ring-1 ring-red-300/40 rounded-xl px-3 py-1.5 text-center mb-2">{vmHint}</p>}
              </div>

              {orderActive && draftRef.current.product && (
                <div className="mt-3 text-xs bg-white text-slate-800 rounded-2xl px-3 py-2.5 space-y-0.5 shadow">
                  <p className="font-bold flex items-center gap-1"><ShoppingBag size={12}/> আপনার অর্ডার</p>
                  <p>📦 {draftRef.current.product.name}{draftRef.current.size ? ` — সাইজ ${draftRef.current.size}` : ""} × {draftRef.current.qty}</p>
                  {draftRef.current.name && <p>👤 {draftRef.current.name}</p>}
                  {draftRef.current.phone && <p>📞 {draftRef.current.phone}</p>}
                  {draftRef.current.address && <p>📍 {draftRef.current.address}</p>}
                </div>
              )}
              <div className="flex flex-wrap gap-2 justify-center mt-3">
                {orderStepUi === "size" && draftRef.current.product?.sizes.map((s) => (<button key={s} onClick={() => submitVmText(s)} className="px-3 py-1.5 rounded-full bg-white border border-[#ff5722] text-[#ff5722] text-sm font-bold shadow-sm">{s}</button>))}
                {orderStepUi === "district_zone" && <><button onClick={() => submitVmText("ঢাকার ভিতরে")} className="px-3 py-1.5 rounded-full bg-white border border-[#ff5722] text-[#ff5722] text-sm font-bold">ঢাকার ভিতরে</button><button onClick={() => submitVmText("ঢাকার বাইরে")} className="px-3 py-1.5 rounded-full bg-white border border-[#ff5722] text-[#ff5722] text-sm font-bold">ঢাকার বাইরে</button></>}
                {orderStepUi === "payment" && ["ক্যাশ অন ডেলিভারি","বিকাশ","নগদ"].map((l)=>(<button key={l} onClick={() => submitVmText(l)} className="px-3 py-1.5 rounded-full bg-white border border-[#ff5722] text-[#ff5722] text-sm font-bold">{l}</button>))}
                {(orderStepUi === "confirm" || orderStepUi === "product_confirm" || orderStepUi === "phone_confirm" || orderStepUi === "retry") && <>
                  <button onClick={() => submitVmText("হ্যাঁ")} className="px-5 py-1.5 rounded-full bg-[#ff5722] text-white text-sm font-bold shadow">হ্যাঁ</button>
                  <button onClick={() => submitVmText("না")} className="px-5 py-1.5 rounded-full bg-white border text-sm font-bold">না</button>
                  {orderStepUi === "confirm" && <button onClick={() => submitVmText("বাতিল")} className="px-4 py-1.5 rounded-full bg-white border border-red-400 text-red-600 text-sm font-bold">বাতিল</button>}
                </>}
              </div>
              {orderCard && (
                <div className="mt-3 rounded-2xl border border-green-300 bg-green-50 px-3 py-3 text-center space-y-1 shadow-sm">
                  <p className="font-bold text-sm">✅ অর্ডার সফল হয়েছে!</p>
                  <p className="text-sm">ট্র্যাকিং আইডি: <strong>{orderCard.trackingId}</strong></p>
                  <p className="text-sm">মোট: ৳{orderCard.total}</p>
                  <Link to={`/track-order?tid=${orderCard.trackingId}`} className="inline-block mt-1 text-sm font-bold text-[#ff5722] underline">অর্ডার ট্র্যাক করুন</Link>
                </div>
              )}
              <form onSubmit={(e) => { e.preventDefault(); submitVmText(vmTyped); }} className="flex gap-2 mt-3">
                <input value={vmTyped} onChange={(e) => setVmTyped(e.target.value)} placeholder="অথবা এখানে লিখে দিন…" className="flex-1 min-w-0 px-4 py-2.5 text-sm rounded-full border bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-400" />
                <button type="submit" disabled={!vmTyped.trim()} className="w-11 h-11 rounded-full bg-gradient-to-br from-[#ff7a18] to-[#f43f1e] text-white flex items-center justify-center disabled:opacity-50 shadow"><Send size={18}/></button>
              </form>
              <div className="flex gap-2 mt-3">
                {!orderActive && !orderCard && <button onClick={() => { vmStopRecognition(); stopAllSpeech(); void startOrderFlow(""); }} className="flex-1 py-2.5 rounded-full bg-[#ff5722] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow"><ShoppingBag size={16}/> ভয়েসে অর্ডার করুন</button>}
                {vmState === "paused" && <button onClick={() => { vmErrorsRef.current = 0; setVmHint(null); vmListen(); }} className="flex-1 py-2.5 rounded-full bg-blue-600 text-white font-bold text-sm shadow">আবার চেষ্টা করুন</button>}
                <button onClick={() => exitVoiceMode(true)} className="flex-1 py-2.5 rounded-full bg-red-500 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow"><Square size={15}/> বন্ধ করুন</button>
              </div>
            </div>
          ) : (
            <>
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
                {messages.length === 0 && !resellerMode && (
                  <div className="space-y-3">
                    <div className="flex items-end gap-1">
                      <RobotMascot size={92} />
                      <div className="flex-1 bg-white rounded-3xl rounded-bl-md px-4 py-3 shadow-md border border-orange-100">
                        <p className="text-[15px] leading-snug text-slate-800"><strong>Hello! আমি Mega Assistant</strong> 👋<br/>আপনার জন্য এখানে আছি।<br/>কি জানতে চান?</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {quickCards.map((c) => (
                        <button key={c.label} onClick={() => send(c.msg)} className="bg-white rounded-2xl py-3 px-1 shadow-md border border-slate-100 flex flex-col items-center gap-1.5 hover:scale-[1.03] transition-transform">
                          {c.icon}<span className="text-[11px] font-bold text-slate-700 leading-tight text-center">{c.label}</span>
                        </button>
                      ))}
                    </div>
                    {recognitionSupported && (
                      <button onClick={enterVoiceMode} className="w-full py-2.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:opacity-95"><Mic size={17}/> লাইভ ভয়েস কল</button>
                    )}
                  </div>
                )}
                {messages.length === 0 && resellerMode && (
                  <div className="space-y-3">
                    <div className="flex items-end gap-1"><RobotMascot size={76}/><div className="flex-1 bg-white rounded-3xl rounded-bl-md px-4 py-3 shadow-md"><p className="text-sm text-slate-800">👋 আপনার রিসেলার ড্যাশবোর্ড সহকারী!<br/><span className="text-xs text-slate-500">অর্ডার, কমিশন, ইনসাইট সম্পর্কে জিজ্ঞাসা করুন</span></p></div></div>
                    <div className="flex flex-wrap gap-2 justify-center">{quickPrompts.map((q)=>(<button key={q.label} onClick={() => send(q.msg)} className="text-xs px-3 py-1.5 rounded-full bg-white border shadow-sm hover:bg-orange-50">{q.label}</button>))}</div>
                    {recognitionSupported && <button onClick={enterVoiceMode} className="w-full py-2.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md"><Mic size={17}/> লাইভ ভয়েস কল</button>}
                  </div>
                )}

                {messages.map((m, i) => {
                  const slugs = m.role === "assistant" ? slugsIn(m.content) : [];
                  const cards = slugs.map((sl) => cardProducts[sl]).filter(Boolean) as VoiceProduct[];
                  return (
                    <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                      <div className={`flex items-end gap-1.5 max-w-full ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                        {m.role === "assistant" ? <span className="w-9 h-9 rounded-full bg-white shadow border flex items-center justify-center overflow-hidden shrink-0"><RobotMascot size={34}/></span>
                          : <span className="w-9 h-9 rounded-full bg-orange-200 text-orange-800 shadow flex items-center justify-center shrink-0"><User size={18}/></span>}
                        <div className={`max-w-[82%] rounded-3xl px-3.5 py-2.5 text-sm shadow-md ${m.role === "user" ? "bg-gradient-to-br from-[#ffb25e] to-[#ff8a3d] text-slate-900 rounded-br-md" : "bg-white text-slate-800 rounded-bl-md border border-slate-100"}`}>
                          {m.image && <img src={m.image} alt="পাঠানো ছবি" className="w-44 max-w-full rounded-2xl mb-1.5 object-cover shadow" />}
                          {m.role === "assistant" ? <div className="prose prose-sm max-w-none [&>p]:m-0"><ReactMarkdown>{m.content}</ReactMarkdown></div> : m.content}
                        </div>
                      </div>
                      {m.ts && <span className={`text-[10px] text-slate-400 mt-0.5 ${m.role === "user" ? "mr-11" : "ml-11"}`}>{fmtTime(m.ts)}</span>}
                      {cards.length > 0 && (
                        <div className="ml-10 mt-2 w-[calc(100%-2.5rem)]">
                          <div className="grid grid-cols-3 gap-2">
                            {cards.map((p) => (
                              <div key={p.id} className="bg-white rounded-2xl shadow-md border border-slate-100 p-1.5 flex flex-col items-center">
                                {p.images?.[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" className="w-full h-16 object-cover rounded-xl" /> : <span className="w-full h-16 rounded-xl bg-orange-50 flex items-center justify-center"><ShoppingBag className="text-orange-400"/></span>}
                                <p className="text-[10px] font-semibold text-slate-600 line-clamp-2 text-center mt-1 leading-tight">{p.name}</p>
                                <p className="font-extrabold text-[13px] text-slate-800">৳{unitSellPrice(p, 1).toLocaleString("en-IN")}</p>
                                <Link to={`/product/${p.slug}`} className="mt-1 w-full text-center text-[11px] font-bold text-white bg-gradient-to-r from-[#ff7a18] to-[#f43f1e] rounded-full py-1 shadow">বিস্তারিত</Link>
                              </div>
                            ))}
                          </div>
                          <Link to="/products" className="mt-2 flex items-center justify-center gap-1 bg-white rounded-full py-2 text-sm font-bold text-slate-700 shadow-md border border-slate-100">আরও দেখুন <ChevronDown size={15} className="-rotate-90"/></Link>
                        </div>
                      )}
                      {m.role === "assistant" && m.content && !isLoading && (
                        <div className="flex gap-1 mt-1 ml-11 opacity-60">
                          <button onClick={() => copyMessage(m.content)} title="কপি" className="p-1 rounded-full hover:bg-white"><Copy size={11}/></button>
                          <button onClick={() => exportRecordsPDF([{ role: "AI Assistant", content: m.content }], `ai-insight-${Date.now()}`, "Mega Multi Shop - AI Insight")} title="PDF" className="p-1 rounded-full hover:bg-white"><FileDown size={11}/></button>
                          <button onClick={() => shareText(m.content, "AI Insight")} title="শেয়ার" className="p-1 rounded-full hover:bg-white"><Share2 size={11}/></button>
                          <button onClick={() => openShareLinkForMessage(m.content)} title="শেয়ার লিংক" className="p-1 rounded-full hover:bg-white"><Link2 size={11}/></button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {isLoading && messages[messages.length - 1]?.role === "user" && (
                  <div className="flex items-end gap-1.5"><span className="w-9 h-9 rounded-full bg-white shadow border flex items-center justify-center overflow-hidden"><RobotMascot size={34}/></span><div className="bg-white rounded-3xl rounded-bl-md px-4 py-2.5 text-sm shadow-md"><span className="animate-pulse">●●●</span></div></div>
                )}
              </div>

              {!resellerMode && (
                <div className="px-3 pb-1.5 grid grid-cols-4 gap-2">
                  {bottomChips.map((c) => (
                    <button key={c.label} onClick={() => send(c.msg)} className="bg-white rounded-2xl py-2 shadow-md border border-slate-100 flex flex-col items-center gap-0.5 hover:scale-[1.03] transition-transform">
                      {c.icon}<span className="text-[10px] font-bold text-slate-700 leading-tight">{c.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {voiceHint && <div className="mx-3 mb-1.5 px-3 py-1.5 text-xs text-red-700 bg-red-50 ring-1 ring-red-200 rounded-xl">{voiceHint}</div>}
              {emojiOpen && (
                <div className="mx-3 mb-1.5 bg-white rounded-2xl shadow-md border p-2 flex gap-1 justify-between text-xl">
                  {["😊","🙏","❤️","👍","🛒","🎁","🔥","😍"].map((e)=>(<button key={e} onClick={() => { setInput(input + e); setEmojiOpen(false); }} className="hover:scale-125 transition-transform">{e}</button>))}
                </div>
              )}
              <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="px-3 pb-3 pt-1 flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center gap-1 bg-white rounded-full shadow-md border border-slate-100 pl-2 pr-1 py-1">
                  <button type="button" onClick={() => setEmojiOpen(!emojiOpen)} className="p-1.5 text-indigo-600 shrink-0" aria-label="Emoji"><Smile size={21}/></button>
                  <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={listening ? "🎤 শুনছি... বলুন" : resellerMode ? "আপনার প্রশ্ন লিখুন..." : "আপনার প্রশ্ন লিখুন..."} className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none placeholder:text-slate-400" disabled={isLoading} />
                  <input ref={attachRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void sendImage(f); }} />
                  <button type="button" onClick={() => attachRef.current?.click()} disabled={isLoading} title="প্রোডাক্টের ছবি পাঠান" className="p-1.5 text-indigo-600 shrink-0 disabled:opacity-40" aria-label="Attach"><Paperclip size={19}/></button>
                  {recognitionSupported && (
                    <button type="button" onClick={listening ? stopListening : startListening} disabled={isLoading} title="ভয়েসে বার্তা পাঠান" className={`p-1.5 rounded-full shrink-0 ${listening ? "bg-[#ff5722] text-white animate-pulse" : "text-indigo-600"}`}>{listening ? <MicOff size={19}/> : <Mic size={19}/>}</button>
                  )}
                </div>
                <button type="submit" disabled={isLoading || !input.trim()} className="w-12 h-12 rounded-full bg-gradient-to-br from-[#ff7a18] to-[#f43f1e] text-white flex items-center justify-center disabled:opacity-50 shadow-[0_8px_20px_rgba(255,87,34,.45)] shrink-0" aria-label="Send"><Send size={20}/></button>
              </form>
            </>
          )}
        </div>
      )}
      {shareBlob && (
        <Suspense fallback={null}><ShareLinkDialog open onClose={() => setShareBlob(null)} blob={shareBlob.blob} filename={shareBlob.filename} mimeType={shareBlob.mimeType} title={shareBlob.title} /></Suspense>
      )}
    </>
  );
}
