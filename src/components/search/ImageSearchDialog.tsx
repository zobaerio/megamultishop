import { useEffect, useRef, useState } from "react";
import { X, Upload, Loader2, Search, History, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import {
  matchImage,
  detectProductType,
  PRODUCT_TYPES,
  type ImageMatch,
  type ProductType,
} from "@/lib/imageMatch";
import { thumbUrl } from "@/lib/imageThumb";

interface Props {
  open: boolean;
  onClose: () => void;
  onKeywords: (kw: string) => void;
}

interface HistoryItem {
  keywords: string;
  thumb: string; // first image data url (small)
  count: number;
  ts: number;
}

const HISTORY_KEY = "img_search_history_v1";
const MAX_FILES = 4;
const MAX_SIZE = 5 * 1024 * 1024;

function loadHistory(): HistoryItem[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 8)));
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// Downscale image for thumbnail storage
async function makeThumb(dataUrl: string, max = 80): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = img.width * scale;
      const h = img.height * scale;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d")?.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", 0.6));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export default function ImageSearchDialog({ open, onClose, onKeywords }: Props) {
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [results, setResults] = useState<{ perImage: string[]; combined: string } | null>(null);
  const [matches, setMatches] = useState<ImageMatch[] | null>(null);
  const [detected, setDetected] = useState<ProductType | null>(null);
  const [needType, setNeedType] = useState(false);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setHistory(loadHistory());
  }, [open]);

  if (!open) return null;

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list).slice(0, MAX_FILES - files.length);
    const accepted: { file: File; url: string }[] = [];
    for (const f of incoming) {
      if (f.size > MAX_SIZE) {
        toast.error(`${f.name} is too large (max 5MB)`);
        continue;
      }
      accepted.push({ file: f, url: await fileToDataUrl(f) });
    }
    setFiles((prev) => [...prev, ...accepted].slice(0, MAX_FILES));
    setMatches(null); setDetected(null); setNeedType(false);
  };

  const removeAt = (i: number) => setFiles((p) => p.filter((_, idx) => idx !== i));

  // Step 1: understand WHAT is in the photo (AI vision keywords -> type).
  // Step 2: colour/design ranking ONLY inside that type. If the AI cannot
  // tell (quota/error/unsure), ask the user to pick the type — never show
  // cross-category colour matches as if they were the same product.
  const showMatchesFor = async (type: ProductType) => {
    const found = await matchImage(files[0].url, 24, type.categories);
    setDetected(type);
    setNeedType(false);
    if (!found.length) {
      setMatches(null);
      toast.error(`দুঃখিত, ${type.label} ক্যাটাগরিতে মিল পেলাম না। নাম লিখে সার্চ করুন।`);
      return;
    }
    setMatches(found);
    toast.success(`${type.label} — মিলে যাওয়া প্রোডাক্ট পাওয়া গেছে`);
  };

  const pickType = async (type: ProductType) => {
    if (files.length === 0 || loading) return;
    setLoading(true);
    try {
      await showMatchesFor(type);
    } catch {
      toast.error("দুঃখিত, ছবি সার্চ এখন কাজ করছে না। একটু পরে আবার চেষ্টা করুন।");
    } finally { setLoading(false); }
  };

  const runSearch = async () => {
    if (files.length === 0) { toast.error("আগে একটা ছবি দিন"); return; }
    setLoading(true); setResults(null); setMatches(null);
    setDetected(null); setNeedType(false);
    try {
      let type: ProductType | null = null;
      try {
        const small = await makeThumb(files[0].url, 512);
        const call = supabase.functions.invoke("image-search", {
          body: { images: [small] },
        });
        const timeout = new Promise<null>((res) => setTimeout(() => res(null), 15000));
        const resp = await Promise.race([call, timeout]);
        const kw = String(resp?.data?.keywords || resp?.data?.combined || "");
        if (kw) type = detectProductType(kw);
      } catch {
        type = null; // vision unavailable -> honest type picker below
      }
      if (type) {
        await showMatchesFor(type);
      } else {
        setNeedType(true);
      }
    } catch {
      toast.error("দুঃখিত, ছবি সার্চ এখন কাজ করছে না। একটু পরে আবার চেষ্টা করুন।");
    } finally { setLoading(false); }
  };

  const pickKeyword = (kw: string) => {
    onKeywords(kw);
    navigate(`/products?search=${encodeURIComponent(kw)}`);
    toast.success(`Searching: ${kw}`);
    onClose();
    setFiles([]);
    setResults(null);
  };

  const reuseHistory = (h: HistoryItem) => {
    onKeywords(h.keywords);
    navigate(`/products?search=${encodeURIComponent(h.keywords)}`);
    onClose();
  };

  const clearHistory = () => {
    localStorage.removeItem(HISTORY_KEY);
    setHistory([]);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto">
      <div className="bg-card rounded-xl shadow-elevated w-full max-w-lg my-8 border border-border">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="font-display font-bold text-lg">📷 Image Search</h2>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Upload area */}
          <div>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
            <button
              onClick={() => inputRef.current?.click()}
              disabled={files.length >= MAX_FILES || loading}
              className="w-full border-2 border-dashed border-primary/40 rounded-lg p-6 text-center hover:bg-muted transition-colors disabled:opacity-50"
            >
              <Upload className="w-8 h-8 mx-auto mb-2 text-primary" />
              <p className="text-sm font-medium">
                {files.length === 0 ? "Tap to upload images" : `Add more (${files.length}/${MAX_FILES})`}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Up to {MAX_FILES} images, 5MB each</p>
            </button>
          </div>

          {/* Preview */}
          {files.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-2">Preview ({files.length})</p>
              <div className="grid grid-cols-4 gap-2">
                {files.map((f, i) => (
                  <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-border group">
                    <img src={f.url} alt="" className="w-full h-full object-cover" />
                    <button
                      onClick={() => removeAt(i)}
                      className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-90 hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={runSearch}
            disabled={loading || files.length === 0}
            className="w-full bg-gradient-primary text-primary-foreground font-semibold py-3 rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
            {loading ? "ছবিটা বুঝছি…" : `Search with ${files.length || ""} image${files.length === 1 ? "" : "s"}`}
          </button>

          {needType && !loading && (
            <div className="border border-primary/30 rounded-lg p-3 bg-muted/30">
              <p className="text-sm font-semibold mb-1">ছবিটা ঠিক চিনতে পারলাম না 🤔</p>
              <p className="text-xs text-muted-foreground mb-2.5">
                প্রোডাক্টের ধরনটা বেছে নিন — তাহলে একই ধরনের প্রোডাক্টের মধ্যে রং আর ডিজাইন মিলিয়ে সবচেয়ে কাছেরগুলো আগে দেখাব।
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PRODUCT_TYPES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => pickType(t)}
                    className="text-xs font-medium px-2.5 py-1.5 rounded-full border border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {matches && (
            <div>
              <p className="text-sm font-semibold mb-2">
                {detected
                  ? `ছবিতে ${detected.label} মনে হচ্ছে — একই ধরনের মিলে যাওয়া প্রোডাক্ট:`
                  : "ছবির সাথে মিলে যাওয়া প্রোডাক্ট:"}
              </p>
              <div className="grid grid-cols-3 gap-2 max-h-[50vh] overflow-y-auto">
                {matches.map((m) => (
                  <button key={m.slug} onClick={() => { navigate(`/product/${m.slug}`); onClose(); setFiles([]); setMatches(null); }}
                    className="text-left border border-border rounded-lg overflow-hidden hover:border-primary">
                    <img src={thumbUrl(m.image, 200)} alt={m.name} className="w-full aspect-square object-cover" loading="lazy" />
                    <div className="p-1.5">
                      <p className="text-[11px] leading-tight line-clamp-2">{m.name}</p>
                      <p className="text-xs font-bold text-primary mt-0.5">৳{Number(m.price).toLocaleString()}</p>
                    </div>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2.5 mb-1.5">ধরনটা ভুল হলে বদলে নিন:</p>
              <div className="flex flex-wrap gap-1.5">
                {PRODUCT_TYPES.filter((t) => t.id !== detected?.id).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => pickType(t)}
                    disabled={loading}
                    className="text-xs font-medium px-2.5 py-1.5 rounded-full border border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Multi-image results: per-image + combined */}
          {results && files.length > 1 && (
            <div className="border border-primary/30 rounded-lg p-3 space-y-3 bg-muted/30">
              <p className="text-sm font-semibold">Tap a keyword to search:</p>

              <button
                onClick={() => pickKeyword(results.combined)}
                className="w-full flex items-center gap-3 p-2 bg-gradient-primary text-primary-foreground rounded-lg hover:opacity-90 text-left"
              >
                <Search className="w-4 h-4 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs opacity-80">Combined ({files.length} images)</p>
                  <p className="text-sm font-semibold truncate">{results.combined}</p>
                </div>
              </button>

              <div>
                <p className="text-xs text-muted-foreground mb-1.5">Per image</p>
                <div className="space-y-1.5">
                  {files.map((f, i) => {
                    const kw = results.perImage[i];
                    if (!kw) return null;
                    return (
                      <button
                        key={i}
                        onClick={() => pickKeyword(kw)}
                        className="w-full flex items-center gap-2 p-1.5 hover:bg-background rounded-lg text-left border border-border"
                      >
                        <img src={f.url} alt="" className="w-9 h-9 rounded object-cover" />
                        <p className="text-sm font-medium truncate flex-1">{kw}</p>
                        <Search className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* History */}
          {history.length > 0 && (
            <div className="border-t border-border pt-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <History className="w-4 h-4" />
                  Recent searches
                </div>
                <button onClick={clearHistory} className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1">
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {history.map((h, i) => (
                  <button
                    key={i}
                    onClick={() => reuseHistory(h)}
                    className="w-full flex items-center gap-3 p-2 hover:bg-muted rounded-lg text-left transition-colors"
                  >
                    <img src={h.thumb} alt="" className="w-10 h-10 rounded object-cover border border-border" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{h.keywords}</p>
                      <p className="text-xs text-muted-foreground">
                        {h.count} image{h.count > 1 ? "s" : ""} · {new Date(h.ts).toLocaleDateString()}
                      </p>
                    </div>
                    <Search className="w-4 h-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
