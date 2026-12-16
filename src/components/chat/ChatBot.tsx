import { useState, useRef, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import { MessageCircle, X, Send, Bot, Sparkles, FileDown, FileText, Share2, Copy, Link2, Mic, MicOff, Volume2, VolumeX, Square, ShoppingBag } from "lucide-react";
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
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { Suspense } from "react";
const ShareLinkDialog = lazy(() => import("@/components/share/ShareLinkDialog"));
import { toast } from "sonner";

type Msg = { role: "user" | "assistant"; content: string };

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
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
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
  const [vmHint, setVmHint] = useState<string | null>(null);
  const [vmTyped, setVmTyped] = useState("");
  const [orderActive, setOrderActive] = useState(false);
  const [orderStepUi, setOrderStepUi] = useState<OrderStep | null>(null);
  const [orderCard, setOrderCard] = useState<{ trackingId: string; total: number } | null>(null);
  const vmActiveRef = useRef(false);
  const vmPhaseRef = useRef<VmState>("idle");
  const vmRecRef = useRef<any>(null);
  const vmErrorsRef = useRef(0);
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
  }, [messages]);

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

  const streamChat = async (allMessages: Msg[]) => {
    const token = session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const resp = await fetch(CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({
        messages: allMessages,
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
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: text } : m));
        }
        return [...prev, { role: "assistant", content: text }];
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
    const userMsg: Msg = { role: "user", content: text.trim() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setIsLoading(true);
    try {
      await streamChat(updated);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `⚠️ ${e.message || "Something went wrong. Please try again."}` },
      ]);
    }
    setIsLoading(false);
  };

  const clearChat = () => setMessages([]);

  // ---- Voice output: neural TTS (Gemini) first, device voice as fallback ----
  /** Cancel ALL speech: pending TTS fetches, playing audio, device voice. */
  const stopAllSpeech = () => {
    speechGenRef.current++;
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

  /** Speak inside voice mode (TTS forced on); `next` runs when speech ends. */
  const vmSpeak = (text: string, next?: () => void) => {
    setVmPrompt(text);
    const clean = cleanTextForSpeech(text);
    if (!clean) {
      next?.();
      return;
    }
    vmStopRecognition(); // never listen while speaking — the mic would hear the speaker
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

  /** One listening turn; the final transcript goes to handleVmFinalRef. */
  const vmListen = () => {
    if (!vmActiveRef.current) return;
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    vmStopRecognition();
    const rec = new Ctor();
    rec.lang = "bn-BD";
    rec.interimResults = true;
    rec.continuous = false;
    let gotFinal = false;
    rec.onresult = (event: any) => {
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim) setVmHeard(interim);
      if (finalText.trim()) {
        gotFinal = true;
        vmErrorsRef.current = 0;
        setVmHeard(finalText.trim());
        // Invalidate any pending speak→listen chain; the answer handler drives next.
        vmSpeakTokenRef.current++;
        stopAllSpeech();
        vmRecRef.current = null;
        handleVmFinalRef.current(finalText.trim());
      }
    };
    rec.onerror = (event: any) => {
      if (vmRecRef.current === rec) vmRecRef.current = null;
      if (!vmActiveRef.current || event.error === "aborted") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        vmErrorsRef.current = 99;
        setPhase("paused");
        setVmHint("🎤 মাইক্রোফোনের অনুমতি দরকার — ব্রাউজারে মাইক চালু করে আবার চেষ্টা করুন।");
        return;
      }
      vmErrorsRef.current += 1;
      if (vmErrorsRef.current >= 2) {
        setPhase("paused");
        setVmHint("🎤 শুনতে সমস্যা হচ্ছে — 'আবার চেষ্টা' চাপ দিয়ে বলুন, বা নিচে লিখে দিন।");
      }
    };
    rec.onend = () => {
      if (vmRecRef.current === rec) vmRecRef.current = null;
      if (!vmActiveRef.current || gotFinal) return;
      if (vmPhaseRef.current !== "listening") return;
      if (vmErrorsRef.current >= 2) {
        setPhase("paused");
        return;
      }
      // Silent end (pause in speech) — keep the hands-free loop going.
      setTimeout(() => {
        if (vmActiveRef.current && vmPhaseRef.current === "listening") vmListen();
      }, 250);
    };
    vmRecRef.current = rec;
    setPhase("listening");
    try {
      rec.start();
    } catch {
      /* already started */
    }
  };

  const exitVoiceMode = (sayBye: boolean) => {
    vmActiveRef.current = false;
    vmStopRecognition();
    vmSpeakTokenRef.current++;
    setStep(null);
    setOrderActive(false);
    setPhase("idle");
    setVoiceMode(false);
    setVmHint(null);
    stopAllSpeech();
    if (sayBye) speakNeural("ঠিক আছে, ধন্যবাদ!");
  };

  const enterVoiceMode = () => {
    setVoiceMode(true);
    vmActiveRef.current = true;
    vmErrorsRef.current = 0;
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
    setMessages((prev) => [...prev, { role: "assistant", content: greeting }]);
    vmSpeak(greeting, () => vmListen());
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

  return (
    <>
      {/* Floating button */}
      <button
        onClick={handleToggleOpen}
        className="fixed bottom-20 right-5 z-50 w-11 h-11 rounded-full bg-gradient-primary text-primary-foreground shadow-xl flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Chat"
      >
        {open ? <X size={20} /> : <MessageCircle size={20} />}
        {resellerMode && !open && (
          <span className="absolute -top-1 -right-1 bg-accent text-accent-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 flex items-center gap-0.5">
            <Sparkles size={10} /> AI
          </span>
        )}
      </button>

      {/* Chat window */}
      {open && (
        <div className="fixed bottom-40 right-5 z-50 w-[380px] max-w-[calc(100vw-2rem)] h-[540px] max-h-[75vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4">
          {/* Header */}
          <div className="bg-gradient-primary text-primary-foreground px-4 py-3 flex items-center gap-2">
            <Bot size={20} />
            <div className="flex-1">
              <p className="font-bold text-sm flex items-center gap-1.5">
                Mega Assistant
                {resellerMode && (
                  <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                    <Sparkles size={10} /> Reseller Mode
                  </span>
                )}
              </p>
              <p className="text-xs opacity-80">
                {resellerMode
                  ? `${profile?.full_name || "Reseller"} • আপনার ডেটা সম্পর্কে জিজ্ঞাসা করুন`
                  : "Bengali & English Support"}
              </p>
            </div>
            {speechSupported && (
              <button
                onClick={toggleVoice}
                title={voiceOn ? "ভয়েস উত্তর বন্ধ করুন" : "ভয়েস উত্তর চালু করুন"}
                className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
              >
                {voiceOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
            )}
            {messages.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => exportChat("csv")}
                  title="CSV এক্সপোর্ট"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <FileText size={14} />
                </button>
                <button
                  onClick={() => exportChat("pdf")}
                  title="PDF এক্সপোর্ট"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <FileDown size={14} />
                </button>
                <button
                  onClick={shareAllChat}
                  title="শেয়ার"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <Share2 size={14} />
                </button>
                <button
                  onClick={openShareLinkForChat}
                  title="শেয়ার লিংক (মেয়াদ/পাসওয়ার্ড)"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <Link2 size={14} />
                </button>
                <button
                  onClick={clearChat}
                  className="text-xs opacity-70 hover:opacity-100 px-2 py-1 rounded hover:bg-white/10"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Voice mode entry */}
          {recognitionSupported && !voiceMode && (
            <button
              onClick={enterVoiceMode}
              className="mx-3 mt-3 py-2.5 rounded-xl bg-[#ff5722] text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Mic size={17} /> 🎤 ভয়েসে কথা বলুন
            </button>
          )}

          {voiceMode ? (
            /* ── Voice mode panel ── */
            <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center gap-3">
              <div
                className={`w-20 h-20 rounded-full flex items-center justify-center text-white shrink-0 transition-all ${
                  vmState === "listening"
                    ? "bg-[#ff5722] animate-pulse scale-105"
                    : vmState === "speaking"
                      ? "bg-primary"
                      : vmState === "thinking"
                        ? "bg-amber-500"
                        : "bg-muted-foreground"
                }`}
              >
                {vmState === "speaking" ? (
                  <Volume2 size={34} />
                ) : vmState === "thinking" ? (
                  <Bot size={34} />
                ) : vmState === "listening" ? (
                  <Mic size={34} />
                ) : (
                  <MicOff size={34} />
                )}
              </div>
              <p className="font-bold text-sm text-foreground">
                {vmState === "listening"
                  ? "শুনছি… বলুন"
                  : vmState === "speaking"
                    ? "বলছি…"
                    : vmState === "thinking"
                      ? "ভাবছি…"
                      : vmState === "paused"
                        ? "থেমে আছে"
                        : "ভয়েস মোড"}
              </p>
              {vmPrompt && (
                <p className="text-sm text-center bg-muted text-foreground rounded-2xl rounded-bl-md px-3 py-2 max-w-[92%]">
                  🤖 {vmPrompt}
                </p>
              )}
              {vmHeard && (
                <p className="text-sm text-center bg-primary/10 text-foreground rounded-2xl rounded-br-md px-3 py-2 max-w-[92%]">
                  🧑 আপনি: {vmHeard}
                </p>
              )}
              {vmHint && (
                <p className="text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-1.5 text-center">
                  {vmHint}
                </p>
              )}

              {orderActive && draftRef.current.product && (
                <div className="w-full text-xs bg-muted/60 text-foreground rounded-xl px-3 py-2 space-y-0.5">
                  <p className="font-bold flex items-center gap-1">
                    <ShoppingBag size={12} /> আপনার অর্ডার
                  </p>
                  <p>
                    📦 {draftRef.current.product.name}
                    {draftRef.current.size ? ` — সাইজ ${draftRef.current.size}` : ""} × {draftRef.current.qty}
                  </p>
                  {draftRef.current.name && <p>👤 {draftRef.current.name}</p>}
                  {draftRef.current.phone && <p>📞 {draftRef.current.phone}</p>}
                  {draftRef.current.address && <p>📍 {draftRef.current.address}</p>}
                </div>
              )}

              {orderStepUi === "size" && draftRef.current.product && (
                <div className="flex flex-wrap gap-2 justify-center">
                  {draftRef.current.product.sizes.map((s) => (
                    <button
                      key={s}
                      onClick={() => submitVmText(s)}
                      className="px-3 py-1.5 rounded-full border border-[#ff5722] text-[#ff5722] text-sm font-bold"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {orderStepUi === "district_zone" && (
                <div className="flex gap-2">
                  <button
                    onClick={() => submitVmText("ঢাকার ভিতরে")}
                    className="px-3 py-1.5 rounded-full border border-[#ff5722] text-[#ff5722] text-sm font-bold"
                  >
                    ঢাকার ভিতরে
                  </button>
                  <button
                    onClick={() => submitVmText("ঢাকার বাইরে")}
                    className="px-3 py-1.5 rounded-full border border-[#ff5722] text-[#ff5722] text-sm font-bold"
                  >
                    ঢাকার বাইরে
                  </button>
                </div>
              )}
              {orderStepUi === "payment" && (
                <div className="flex flex-wrap gap-2 justify-center">
                  {["ক্যাশ অন ডেলিভারি", "বিকাশ", "নগদ"].map((label) => (
                    <button
                      key={label}
                      onClick={() => submitVmText(label)}
                      className="px-3 py-1.5 rounded-full border border-[#ff5722] text-[#ff5722] text-sm font-bold"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {(orderStepUi === "confirm" ||
                orderStepUi === "product_confirm" ||
                orderStepUi === "phone_confirm" ||
                orderStepUi === "retry") && (
                <div className="flex gap-2">
                  <button
                    onClick={() => submitVmText("হ্যাঁ")}
                    className="px-4 py-1.5 rounded-full bg-[#ff5722] text-white text-sm font-bold"
                  >
                    হ্যাঁ
                  </button>
                  <button
                    onClick={() => submitVmText("না")}
                    className="px-4 py-1.5 rounded-full border border-border text-sm font-bold"
                  >
                    না
                  </button>
                  {orderStepUi === "confirm" && (
                    <button
                      onClick={() => submitVmText("বাতিল")}
                      className="px-4 py-1.5 rounded-full border border-destructive text-destructive text-sm font-bold"
                    >
                      বাতিল
                    </button>
                  )}
                </div>
              )}

              {orderCard && (
                <div className="w-full rounded-xl border border-green-500/40 bg-green-500/10 px-3 py-3 text-center space-y-1">
                  <p className="font-bold text-sm text-foreground">✅ অর্ডার সফল হয়েছে!</p>
                  <p className="text-sm text-foreground">
                    ট্র্যাকিং আইডি: <strong>{orderCard.trackingId}</strong>
                  </p>
                  <p className="text-sm text-foreground">মোট: ৳{orderCard.total}</p>
                  <Link
                    to={`/track-order?tid=${orderCard.trackingId}`}
                    className="inline-block mt-1 text-sm font-bold text-[#ff5722] underline"
                  >
                    অর্ডার ট্র্যাক করুন
                  </Link>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitVmText(vmTyped);
                }}
                className="w-full flex gap-2 mt-auto"
              >
                <input
                  value={vmTyped}
                  onChange={(e) => setVmTyped(e.target.value)}
                  placeholder="অথবা এখানে লিখে দিন…"
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="submit"
                  disabled={!vmTyped.trim()}
                  className="p-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50"
                >
                  <Send size={18} />
                </button>
              </form>

              <div className="flex gap-2 w-full">
                {!orderActive && !orderCard && (
                  <button
                    onClick={() => {
                      vmStopRecognition();
                      stopAllSpeech();
                      void startOrderFlow("");
                    }}
                    className="flex-1 py-2.5 rounded-lg bg-[#ff5722] text-white font-bold text-sm flex items-center justify-center gap-1.5"
                  >
                    <ShoppingBag size={16} /> ভয়েসে অর্ডার করুন
                  </button>
                )}
                {vmState === "paused" && (
                  <button
                    onClick={() => {
                      vmErrorsRef.current = 0;
                      setVmHint(null);
                      vmListen();
                    }}
                    className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground font-bold text-sm"
                  >
                    আবার চেষ্টা করুন
                  </button>
                )}
                <button
                  onClick={() => exitVoiceMode(true)}
                  className="flex-1 py-2.5 rounded-lg bg-destructive text-destructive-foreground font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <Square size={15} /> বন্ধ করুন
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Messages */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground text-center mt-4">
                  {resellerMode ? (
                    <>
                      👋 আপনার রেসেলার ড্যাশবোর্ড সহকারী!<br />
                      <span className="text-xs">অর্ডার, কমিশন, ইনসাইট সম্পর্কে জিজ্ঞাসা করুন</span>
                    </>
                  ) : (
                    <>
                      আসসালামু আলাইকুম! আমি মেগা অ্যাসিস্ট্যান্ট — বলুন তো, আজ কী খুঁজছেন?<br />
                      <span className="text-xs">বলুন, আজ কী খুঁজছেন? পছন্দের পণ্য খুঁজে দেব, দাম জানাব — এমনকি 🎤 ভয়েসে কথা বলেও অর্ডার করতে পারবেন!</span>
                    </>
                  )}
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {quickPrompts.map((q) => (
                    <button
                      key={q.label}
                      onClick={() => send(q.msg)}
                      className="text-xs px-3 py-1.5 rounded-full border border-border bg-background hover:bg-accent hover:text-accent-foreground transition-colors"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-md"
                      : "bg-muted text-foreground rounded-bl-md"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:m-0">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                  ) : (
                    m.content
                  )}
                </div>
                {m.role === "assistant" && m.content && !isLoading && (
                  <div className="flex gap-1 mt-1 opacity-70">
                    <button
                      onClick={() => copyMessage(m.content)}
                      title="কপি"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      onClick={() =>
                        exportRecordsPDF(
                          [{ role: "AI Assistant", content: m.content }],
                          `ai-insight-${Date.now()}`,
                          "Mega Multi Shop - AI Insight"
                        )
                      }
                      title="PDF এক্সপোর্ট"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <FileDown size={11} />
                    </button>
                    <button
                      onClick={() => shareText(m.content, "AI Insight")}
                      title="শেয়ার"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <Share2 size={11} />
                    </button>
                    <button
                      onClick={() => openShareLinkForMessage(m.content)}
                      title="শেয়ার লিংক"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <Link2 size={11} />
                    </button>
                  </div>
                )}
              </div>
            ))}

            {isLoading && messages[messages.length - 1]?.role === "user" && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-2 text-sm">
                  <span className="animate-pulse">●●●</span>
                </div>
              </div>
            )}
          </div>

          {/* Voice hint (mic errors) */}
          {voiceHint && (
            <div className="border-t border-border px-3 py-1.5 text-xs text-destructive bg-destructive/10">
              {voiceHint}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-border p-2 flex gap-2"
          >
            {recognitionSupported && (
              <button
                type="button"
                onClick={listening ? stopListening : startListening}
                disabled={isLoading}
                title={listening ? "শোনা বন্ধ করুন" : "বলুন — ভয়েসে বার্তা পাঠান"}
                className={`p-2 rounded-lg disabled:opacity-50 transition-all ${
                  listening
                    ? "bg-[#ff5722] text-white animate-pulse"
                    : "bg-muted text-foreground hover:bg-accent"
                }`}
              >
                {listening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
            )}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "🎤 শুনছি... বলুন" : resellerMode ? "আপনার অর্ডার/কমিশন সম্পর্কে জিজ্ঞাসা করুন..." : "Type a message... / বার্তা লিখুন..."}
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50 hover:opacity-90 transition-opacity"
            >
              <Send size={18} />
            </button>
          </form>
            </>
          )}
        </div>
      )}
      {shareBlob && (
        <Suspense fallback={null}><ShareLinkDialog
          open
          onClose={() => setShareBlob(null)}
          blob={shareBlob.blob}
          filename={shareBlob.filename}
          mimeType={shareBlob.mimeType}
          title={shareBlob.title}
        /></Suspense>
      )}
    </>
  );
}
