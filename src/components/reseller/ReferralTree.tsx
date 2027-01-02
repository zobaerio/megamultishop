import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Crown, Handshake, TrendingUp, Star, ShoppingCart, Wallet,
  Users, CheckCircle2, ChevronDown, Plus, Network, ListTree,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LOGO_192_URL, LOGO_HEADER_URL } from "@/lib/brandAssets";
import { fmtTk, fmtNum } from "@/components/reseller/resellerUi";

/**
 * 4 Generation Referral Tree — REALISTIC PREMIUM rebuild
 * (owner order 2027-01-02: cartoon version rejected, "রিয়েলিস্টিক
 * প্রিমিয়াম করে বানাও"). Photorealistic golden-hour tree photo
 * backdrop + deep navy / gold glassmorphism. Layout/content follow
 * the owner reference images; rates are the LIVE team rates read
 * from site_settings (team_level1..4_percent), defaults
 * 1.5/1/0.5/0.5 only as fallback. Hero = public /reseller-program
 * top. Dashboard = real own-team data from get_my_team() inside
 * the reseller dashboard "আমার টিম" section. No cartoon faces,
 * no fake numbers/names, no downline PII beyond what the RPC
 * already returns to the owner of the team.
 *
 * The background photo ships as public/referral-tree-bg.b64.txt
 * (optimised 1440px WebP, ~218 KB) because binary files cannot go
 * through the GitHub push route — same precedent as the existing
 * reseller-*.b64.txt media in public/. It is decoded once into a
 * data URI; a deep-navy gradient stands in until it arrives.
 */

export const DEFAULT_RATES = [1.5, 1, 0.5, 0.5];
export const fmtRate = (r: number) => `${parseFloat(Number(r).toFixed(2))}%`;

export function useTeamRates() {
  const [rates, setRates] = useState<number[]>(DEFAULT_RATES);
  useEffect(() => {
    (async () => {
      try {
        const { data } = await (supabase as any)
          .from("site_settings").select("key,value")
          .in("key", ["team_level1_percent", "team_level2_percent", "team_level3_percent", "team_level4_percent"]);
        if (Array.isArray(data) && data.length) {
          const r = [...DEFAULT_RATES];
          data.forEach((row: any) => {
            const i = Number(String(row.key).match(/level(\d)/)?.[1]) - 1;
            const v = parseFloat(row.value);
            if (i >= 0 && i < 4 && !Number.isNaN(v) && v >= 0) r[i] = v;
          });
          setRates(r);
        }
      } catch { /* defaults stand */ }
    })();
  }, []);
  return rates;
}

/* Elegant level accents — muted jewel tones on navy, never candy. */
const LEVEL_COLORS = ["#5ea8e8", "#57c785", "#e8a34c", "#b48ce8"];

/* ===== Realistic premium motion layer =====
   Transform/opacity only, gated on the section being in view
   (IntersectionObserver adds .rtp-live, so offscreen trees pause).
   prefers-reduced-motion = static premium still. The <style> tag
   carries className="hidden" because the site global CSS once
   rendered a bare <style> inline-visible; p/h2 are forced block
   for the same global-CSS reason. */
const RTP_CSS = `
.rtp-root{--d:0s}
:where(.rtp-root) :where(p,h2){display:block}
.rtp-root .rtp-glass{background:linear-gradient(150deg,rgba(255,255,255,.13),rgba(255,255,255,.05) 55%,rgba(8,20,40,.28));border:1px solid rgba(216,178,90,.38);box-shadow:0 18px 40px rgba(2,10,24,.45),inset 0 1px 0 rgba(255,255,255,.22);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.rtp-root .rtp-glass-soft{background:linear-gradient(150deg,rgba(255,255,255,.10),rgba(255,255,255,.04) 60%,rgba(8,20,40,.22));border:1px solid rgba(255,255,255,.16);box-shadow:0 14px 34px rgba(2,10,24,.38),inset 0 1px 0 rgba(255,255,255,.16);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.rtp-root .rtp-shine{position:relative;overflow:hidden}
.rtp-root .rtp-shine::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 32%,rgba(255,236,190,.28) 48%,transparent 62%);transform:translateX(-130%)}
.rtp-live .rtp-shine::after{animation:rtp-shine 5.2s ease-in-out infinite;animation-delay:var(--d)}
@keyframes rtp-shine{0%{transform:translateX(-130%)}55%,100%{transform:translateX(130%)}}
.rtp-live .rtp-kenburns{animation:rtp-kenburns 26s ease-in-out infinite alternate}
@keyframes rtp-kenburns{0%{transform:scale(1.03) translateY(0)}100%{transform:scale(1.12) translateY(-1.6%)}}
.rtp-live .rtp-fadeup{animation:rtp-fadeup .9s cubic-bezier(.22,.8,.3,1) backwards;animation-delay:var(--d)}
@keyframes rtp-fadeup{0%{opacity:0;transform:translateY(14px)}100%{opacity:1;transform:translateY(0)}}
.rtp-live .rtp-pop{animation:rtp-pop .8s cubic-bezier(.22,1.25,.36,1) backwards;animation-delay:var(--d)}
@keyframes rtp-pop{0%{opacity:0;transform:scale(.72) translateY(8px)}100%{opacity:1;transform:scale(1) translateY(0)}}
.rtp-live .rtp-slide{animation:rtp-slide .85s cubic-bezier(.22,.9,.3,1) backwards;animation-delay:var(--d)}
@keyframes rtp-slide{0%{opacity:0;transform:translateX(-14px)}100%{opacity:1;transform:translateX(0)}}
.rtp-live .rtp-row{animation:rtp-row .7s ease-out backwards;animation-delay:var(--d)}
@keyframes rtp-row{0%{opacity:0}100%{opacity:1}}
.rtp-live .rtp-glowpulse{animation:rtp-glowpulse 3.4s ease-in-out infinite}
@keyframes rtp-glowpulse{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:1;transform:scale(1.09)}}
.rtp-live .rtp-flow{animation:rtp-flow 2.6s linear infinite}
@keyframes rtp-flow{to{stroke-dashoffset:44}}
.rtp-live .rtp-mote{animation:rtp-mote 6.5s ease-in infinite;animation-delay:var(--d);opacity:0}
@keyframes rtp-mote{0%{opacity:0;transform:translateY(0) scale(.7)}16%{opacity:.95}78%{opacity:.75}100%{opacity:0;transform:translateY(-260px) scale(1.05)}}
.rtp-root .rtp-tap{transition:transform .3s ease,box-shadow .3s ease}
.rtp-root .rtp-tap:hover,.rtp-root .rtp-tap:active{transform:translateY(-2px)}
.rtp-root .rtp-goldtext{background:linear-gradient(100deg,#b8862e,#e9c46a 38%,#fff3cf 50%,#e9c46a 62%,#b8862e);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent}
.rtp-live .rtp-goldtext{animation:rtp-gold 4.2s linear infinite}
@keyframes rtp-gold{to{background-position:-200% 0}}
@media (prefers-reduced-motion:reduce){
.rtp-root *,.rtp-root *::before,.rtp-root *::after{animation:none!important;transition:none!important}
.rtp-root .rtp-mote{display:none}
}
`;

function PremiumStyles() {
  return <style className="hidden">{RTP_CSS}</style>;
}

/** Live only while on screen — pauses every tree animation offscreen. */
function useInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setLive(true); return; }
    const io = new IntersectionObserver(
      ([e]) => setLive(e.isIntersecting),
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, live };
}

/** Counts up to the REAL value once in view; ends exactly on it.
    Reduced motion (or no view yet) shows the real value as-is. */
function useCountUp(value: number, live: boolean, duration = 1300) {
  const [display, setDisplay] = useState(value);
  const started = useRef(false);
  useEffect(() => {
    if (!live) return;
    if (started.current) { setDisplay(value); return; }
    if (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      started.current = true; setDisplay(value); return;
    }
    started.current = true;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setDisplay(p >= 1 ? value : value * e);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live, value, duration]);
  return display;
}

const delay = (s: number): CSSProperties => ({ "--d": `${s}s` } as CSSProperties);

/* ---- Photorealistic tree backdrop (shared, decoded once) ---- */
let treeBgPromise: Promise<string> | null = null;
function loadTreeBg(): Promise<string> {
  if (!treeBgPromise) {
    treeBgPromise = fetch("/referral-tree-bg.b64.txt")
      .then((r) => (r.ok ? r.text() : ""))
      .then((b64) => (b64.trim() ? `data:image/webp;base64,${b64.trim()}` : ""))
      .catch(() => "");
  }
  return treeBgPromise;
}

function useTreeBg() {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let on = true;
    loadTreeBg().then((s) => { if (on && s) setSrc(s); });
    return () => { on = false; };
  }, []);
  return src;
}

/**
 * Golden-hour tree photograph under a deep navy + gold grade.
 * `dark` = dashboard grade (subtler photo, stronger navy for data
 * readability). Slow Ken-Burns drift while in view.
 */
function TreePhoto({ dark = false }: { dark?: boolean }) {
  const src = useTreeBg();
  return (
    <div className="block pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0"
        style={{ background: "radial-gradient(120% 90% at 50% 18%,#1d4a35 0%,#0d2b45 52%,#061426 100%)" }} />
      {src && (
        <img src={src} alt="" decoding="async"
          className="rtp-kenburns absolute inset-0 block h-full w-full object-cover"
          style={{ objectPosition: "50% 36%", opacity: dark ? 0.72 : 0.94 }} />
      )}
      {/* navy grade: top + bottom falloff, centre stays photographic */}
      <div className="absolute inset-0" style={{
        background: dark
          ? "linear-gradient(180deg,rgba(5,17,34,.88) 0%,rgba(5,17,34,.50) 26%,rgba(5,17,34,.40) 55%,rgba(4,13,27,.92) 100%)"
          : "linear-gradient(180deg,rgba(5,17,34,.78) 0%,rgba(5,17,34,.28) 24%,rgba(5,17,34,.16) 48%,rgba(5,17,34,.42) 74%,rgba(4,13,27,.88) 100%)",
      }} />
      <div className="absolute inset-0" style={{
        background: "radial-gradient(90% 70% at 50% 42%,transparent 55%,rgba(3,10,22,.55) 100%)",
      }} />
      {/* warm golden wash from the sun side */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(55% 45% at 82% 30%,rgba(233,196,106,.20) 0%,transparent 70%)",
      }} />
    </div>
  );
}

/* Soft golden light motes rising along the branches — glowing
   dots only, never coins. Limited count, phone-safe. */
function LightMotes() {
  const pts: Array<[string, string, number, number]> = [
    ["18%", "6%", 0, 5], ["36%", "2%", 1.4, 4], ["50%", "8%", 2.6, 6],
    ["64%", "2%", 0.8, 4], ["82%", "6%", 2.0, 5], ["27%", "14%", 3.4, 3],
    ["73%", "14%", 4.1, 3],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden" aria-hidden="true">
      {pts.map(([left, bottom, d, s], i) => (
        <span key={i} className="rtp-mote absolute rounded-full"
          style={{
            left, bottom, width: s, height: s, ...delay(d),
            background: "radial-gradient(circle,#fff6da 0%,#e9c46a 55%,rgba(233,196,106,0) 100%)",
            boxShadow: "0 0 10px 3px rgba(233,196,106,.55)",
          }} />
      ))}
    </div>
  );
}

/* ---- Premium initial monograms in glass / gold rings ---- */
const GENERIC_INITIALS = ["A", "R", "S", "T", "N", "F", "M", "H", "K", "J"];

function Monogram({ letter, size = 56, accent = "#d8b25a", label }: {
  letter: string; size?: number; accent?: string; label?: string;
}) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size, height: size,
        fontSize: Math.max(11, size * 0.36),
        letterSpacing: "0.02em",
        background: `linear-gradient(150deg,rgba(255,255,255,.26),rgba(255,255,255,.06) 42%,rgba(6,18,36,.62)), radial-gradient(90% 90% at 30% 22%, ${accent}55, rgba(6,18,36,.35) 70%)`,
        border: `1.5px solid ${accent}`,
        boxShadow: `0 10px 24px rgba(2,10,24,.5), inset 0 1px 0 rgba(255,255,255,.45), inset 0 0 0 3px rgba(6,18,36,.35)`,
        backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)",
        textShadow: "0 1px 3px rgba(0,0,0,.55)",
      }}
      title={label} aria-label={label}
    >
      {letter}
    </span>
  );
}

/** Kept export name for compatibility — now a premium monogram,
    never a cartoon face. */
export function PersonAvatar({ variant = 0, size = 56, ring = "#d8b25a", label }: {
  variant?: number; size?: number; ring?: string; label?: string;
}) {
  const letter = GENERIC_INITIALS[Math.abs(variant) % GENERIC_INITIALS.length];
  return <Monogram letter={letter} size={size} accent={ring} label={label} />;
}

function InitialAvatar({ name, size = 40, ring }: { name: string; size?: number; ring: string }) {
  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?";
  return <Monogram letter={initial} size={size} accent={ring} label={name} />;
}

function YouBadge({ name, size = 84 }: { name?: string; size?: number }) {
  const initial = name ? (name.trim().charAt(0).toUpperCase() || "আ") : null;
  return (
    <div className="relative z-10 flex flex-col items-center">
      <div className="relative">
        <span className="rtp-glowpulse pointer-events-none absolute -inset-2.5 rounded-full"
          style={{ background: "radial-gradient(circle,rgba(233,196,106,.5) 0%,rgba(233,196,106,0) 68%)" }}
          aria-hidden="true" />
        <span className="relative block rounded-full p-[3px]"
          style={{
            background: "linear-gradient(160deg,#f4e2ac,#d8b25a 45%,#8a6420 80%,#e9c46a)",
            boxShadow: "0 16px 36px rgba(2,10,24,.6), 0 0 26px rgba(216,178,90,.35)",
          }}>
          {initial ? (
            <Monogram letter={initial} size={size} accent="rgba(255,243,207,.9)" label={name} />
          ) : (
            <span className="relative inline-flex shrink-0 flex-col items-center justify-center rounded-full text-white"
              style={{
                width: size, height: size,
                background: "linear-gradient(155deg,rgba(255,255,255,.28),rgba(255,255,255,.06) 42%,rgba(6,18,36,.66)), radial-gradient(90% 90% at 30% 20%,rgba(233,196,106,.55),rgba(6,18,36,.35) 72%)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,.5), inset 0 0 0 3px rgba(6,18,36,.35)",
                backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)",
              }}>
              <Crown className="h-[44%] w-[44%] text-[#f4e2ac]" strokeWidth={1.4} />
            </span>
          )}
        </span>
      </div>
      <span className="rtp-shine relative z-10 -mt-3.5 rounded-full px-5 py-1 text-sm font-bold tracking-wide text-[#2a1e05] shadow-lg sm:text-base"
        style={{ background: "linear-gradient(180deg,#f4e2ac,#e9c46a 55%,#c99b3f)", boxShadow: "0 10px 22px rgba(2,10,24,.5), inset 0 1px 0 rgba(255,255,255,.75)", ...delay(0.4) }}>
        {name ? "আপনি" : "You"}
      </span>
      {name && (
        <span className="rtp-glass-soft mt-1.5 max-w-[190px] truncate rounded-full px-3 py-0.5 text-[11px] font-semibold text-white">
          {name}
        </span>
      )}
    </div>
  );
}

function LevelLabel({ level, className = "", delayS = 0 }: { level: number; className?: string; delayS?: number }) {
  const accent = LEVEL_COLORS[level - 1];
  return (
    <div className={`rtp-slide rtp-glass-soft block rounded-2xl px-2.5 py-2 text-center ${className}`}
      style={{ borderLeft: `3px solid ${accent}`, ...delay(delayS) }}>
      <p className="flex items-center justify-center gap-1.5 text-[13px] font-bold leading-tight text-white sm:text-[15px]">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: accent, boxShadow: `0 0 8px ${accent}` }} />
        Level {level}
      </p>
      <p className="mt-0.5 text-[9px] font-medium leading-tight text-white/70 sm:text-[11px]">
        {level === 1 ? "(Your Referrals)" : "(Their Referrals)"}
      </p>
    </div>
  );
}

function CommissionCard({ level, rate, compact = false, live = true, delayS = 0 }: {
  level: number; rate: number; compact?: boolean; live?: boolean; delayS?: number;
}) {
  const heads = [
    "Get Commission from Your Direct Referrals",
    `Get ${fmtRate(rate)} Commission from 2nd Level`,
    `Get ${fmtRate(rate)} Commission from 3rd Level`,
    `Get ${fmtRate(rate)} Commission from 4th Level`,
  ];
  const shown = useCountUp(rate, live, 1100);
  const accent = LEVEL_COLORS[level - 1];
  return (
    <div className="rtp-tap rtp-shine rtp-glass block rounded-2xl"
      style={{ borderTop: `3px solid ${accent}`, ...delay(delayS) }}>
      <p className={`px-2.5 text-center font-medium leading-snug text-white/85 ${compact ? "pt-2 text-[11px]" : "pt-2.5 text-[12.5px]"}`}>
        {heads[level - 1]}
      </p>
      <p className={`rtp-goldtext text-center font-extrabold leading-none tracking-tight ${compact ? "pb-2.5 pt-1 text-[26px]" : "pb-3 pt-1 text-[36px]"}`}>
        {shown === rate ? fmtRate(rate) : `${shown.toFixed(rate % 1 ? 1 : 0)}%`}
      </p>
    </div>
  );
}

/* Fine gold connector lines between generations. */
function BranchLines({ height = 30 }: { height?: number }) {
  const d = `M250 0 V${height * 0.34} M50 ${height} V${height * 0.52} Q50 ${height * 0.34} 58 ${height * 0.34} H442 Q450 ${height * 0.34} 450 ${height * 0.52} V${height} M150 ${height} V${height * 0.34} M250 ${height} V${height * 0.34} M350 ${height} V${height * 0.34}`;
  return (
    <svg viewBox={`0 0 500 ${height}`} className="w-full max-w-[560px]" aria-hidden="true">
      <path d={d} stroke="rgba(216,178,90,.85)" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path className="rtp-flow" d={d} stroke="rgba(255,243,207,.9)" strokeWidth="1.4"
        strokeDasharray="1.5 9" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function ClusterLines() {
  const cols = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 500 24" className="w-full" aria-hidden="true">
      {cols.map((i) => (
        <Fragment key={i}>
          <path d={`M${50 + i * 100} 0 V7 M${50 + i * 100} 7 L${35 + i * 100} 22 M${50 + i * 100} 7 V22 M${50 + i * 100} 7 L${65 + i * 100} 22`}
            stroke="rgba(216,178,90,.7)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path className="rtp-flow" d={`M${50 + i * 100} 0 V7 M${50 + i * 100} 7 L${35 + i * 100} 22 M${50 + i * 100} 7 V22 M${50 + i * 100} 7 L${65 + i * 100} 22`}
            stroke="rgba(255,243,207,.85)" strokeWidth="1.1" strokeDasharray="1.5 8" fill="none" strokeLinecap="round" />
        </Fragment>
      ))}
    </svg>
  );
}

/* Generic monogram tree rows for the public hero. */
function HeroTree({ avatarSize = 64, clusterSize = 34 }: { avatarSize?: number; clusterSize?: number }) {
  const cols = [0, 1, 2, 3, 4];
  return (
    <div className="relative z-10 flex flex-col items-center">
      <LightMotes />
      <YouBadge size={avatarSize + 20} />
      <BranchLines height={32} />
      <div className="grid w-full max-w-[560px] justify-items-center" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
        {cols.map((i) => (
          <span key={i} className="rtp-pop rtp-tap inline-block rounded-full" style={delay(0.15 + i * 0.12)}>
            <PersonAvatar variant={i} size={avatarSize} ring={LEVEL_COLORS[0]} />
          </span>
        ))}
      </div>
      {([2, 3, 4] as const).map((level) => (
        <div key={level} className="block w-full max-w-[560px]">
          <ClusterLines />
          <div className="grid grid-cols-5 justify-items-center">
            {cols.map((i) => (
              <span key={i} className="rtp-pop rtp-tap rtp-glass-soft flex -space-x-2.5 rounded-full px-1.5 py-1"
                style={{ borderColor: `${LEVEL_COLORS[level - 1]}88`, ...delay(0.3 + (level - 2) * 0.25 + i * 0.09) }}>
                {[0, 1, 2].map((j) => (
                  <PersonAvatar key={j} variant={i + j + level}
                    size={level === 4 ? clusterSize - 7 : clusterSize}
                    ring={LEVEL_COLORS[level - 1]} />
                ))}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function HeadlineSign() {
  return (
    <div className="rtp-shine rtp-glass relative z-10 mx-auto mt-5 flex w-fit max-w-full items-center gap-3 rounded-2xl px-5 py-3 sm:gap-4 sm:px-8 sm:py-3.5"
      style={delay(0.9)}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12"
        style={{ background: "linear-gradient(150deg,rgba(244,226,172,.28),rgba(216,178,90,.10))", border: "1px solid rgba(216,178,90,.55)" }}>
        <TrendingUp className="h-6 w-6 text-[#e9c46a]" strokeWidth={1.7} />
      </span>
      <p className="text-left font-extrabold leading-tight">
        <span className="block text-base tracking-tight text-white sm:text-2xl">Grow Your Network</span>
        <span className="rtp-goldtext block text-lg tracking-tight sm:text-3xl">Earn More!</span>
      </p>
    </div>
  );
}

function BottomStrip() {
  const items = [
    { icon: Handshake, text: "Build Your Team" },
    { icon: Wallet, text: "Earn Commission" },
    { icon: TrendingUp, text: "Grow Together" },
    { icon: Star, text: "Be Successful" },
  ];
  return (
    <div className="relative z-10 mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
      <div className="rtp-shine rtp-glass-soft grid flex-1 grid-cols-2 overflow-hidden rounded-2xl lg:grid-cols-4" style={delay(1.05)}>
        {items.map((it, i) => (
          <div key={it.text}
            className={`flex items-center justify-center gap-2 px-2 py-3 text-[12px] font-semibold tracking-wide text-white sm:text-sm ${i > 0 ? "border-l border-white/10" : ""}`}>
            <it.icon className="h-5 w-5 shrink-0 text-[#e9c46a]" strokeWidth={1.7} />
            {it.text}
          </div>
        ))}
      </div>
      <div className="rtp-shine rtp-glass flex items-center justify-center gap-2.5 rounded-2xl px-5 py-3" style={delay(1.2)}>
        <ShoppingCart className="h-6 w-6 shrink-0 text-[#e9c46a]" strokeWidth={1.7} />
        <p className="leading-tight">
          <span className="block text-sm font-bold text-white">Mega Multi Shop</span>
          <span className="block text-[11px] font-semibold tracking-wide text-[#e9c46a]">Your Growth Partner</span>
        </p>
      </div>
    </div>
  );
}

/** Public hero — top of /reseller-program (reference image 1 layout). */
export function ReferralTreeHero() {
  const rates = useTeamRates();
  const { ref, live } = useInView<HTMLElement>();
  return (
    <section ref={ref} aria-label="4 Generation Referral Tree"
      className={`rtp-root ${live ? "rtp-live" : ""} relative block overflow-hidden rounded-[28px]`}
      style={{
        background: "#061426",
        boxShadow: "0 30px 70px rgba(3,12,26,.5), inset 0 0 0 1px rgba(216,178,90,.35)",
      }}>
      <PremiumStyles />
      <TreePhoto />
      <div className="relative block px-3 pb-5 pt-5 sm:px-6 sm:pb-7 sm:pt-7">
        {/* Header: logo left, crown badge right */}
        <div className="relative z-20 flex flex-wrap items-start justify-between gap-3">
          <div className="rtp-fadeup flex min-w-0 items-center gap-3" style={delay(0.05)}>
            <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-1.5 shadow-lg ring-1 ring-[#d8b25a]/60">
              <img src={LOGO_192_URL} alt="Mega Multi Shop" width={56} height={56} loading="eager" decoding="async"
                onError={(e) => { const img = e.currentTarget; if (!img.dataset.fallback) { img.dataset.fallback = "1"; img.src = LOGO_HEADER_URL; } }}
                className="h-11 w-11 object-contain text-transparent sm:h-14 sm:w-14" />
            </span>
            <div>
              <p className="text-xl font-extrabold leading-none tracking-tight sm:text-3xl"
                style={{ textShadow: "0 2px 14px rgba(0,0,0,.6)" }}>
                <span className="text-white">Mega </span>
                <span className="rtp-goldtext">Multi </span>
                <span className="text-white">Shop</span>
              </p>
              <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.28em] text-white/75 sm:text-xs">
                Shop · Refer · Earn
              </p>
            </div>
          </div>
          <div className="w-full min-w-0 max-w-full sm:ml-auto sm:w-auto sm:max-w-[440px]">
            <div className="rtp-fadeup rtp-shine rtp-glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 sm:px-4" style={delay(0.15)}>
              <Crown className="h-6 w-6 shrink-0 text-[#e9c46a] sm:h-8 sm:w-8" strokeWidth={1.6} />
              <p className="min-w-0 break-words text-sm font-extrabold leading-tight tracking-tight text-white sm:text-xl"
                style={{ textShadow: "0 2px 10px rgba(0,0,0,.55)" }}>
                <span className="rtp-goldtext">4</span> Generation Referral Tree
              </p>
            </div>
            <p className="rtp-fadeup mt-2 whitespace-normal break-words rounded-xl px-3 py-1.5 text-center text-[11px] font-bold leading-snug text-[#2a1e05] shadow-lg sm:text-[13px]"
              style={{ background: "linear-gradient(180deg,#f4e2ac,#e9c46a 55%,#c99b3f)", boxShadow: "0 12px 26px rgba(2,10,24,.45), inset 0 1px 0 rgba(255,255,255,.75)", ...delay(0.28) }}>
              Invite Friends / Earn Commission for 4 Levels!
            </p>
            <p className="rtp-fadeup rtp-glass-soft mx-auto mt-2 w-fit whitespace-normal break-words rounded-full px-3.5 py-1 text-center text-[11px] font-semibold leading-snug text-white"
              style={delay(0.4)}>
              বন্ধুদের যোগ করুন — ৪ লেভেল পর্যন্ত কমিশন পান, সম্পূর্ণ ফ্রি
            </p>
          </div>
        </div>

        {/* Desktop: labels | tree | commission cards */}
        <div className="relative mt-3 hidden lg:grid lg:grid-cols-[158px_minmax(0,1fr)_222px] lg:items-start lg:gap-4">
          <div className="relative z-10">
            {[1, 2, 3, 4].map((l, i) => (
              <div key={l} className="absolute left-0 right-0" style={{ top: [196, 286, 362, 432][i] }}>
                <LevelLabel level={l} delayS={0.2 + i * 0.18} />
              </div>
            ))}
          </div>
          <div className="relative px-2 pb-2 pt-1">
            <HeroTree avatarSize={74} clusterSize={39} />
          </div>
          <div className="relative z-10 flex flex-col gap-2.5 pt-[172px]">
            {[1, 2, 3, 4].map((l) => (
              <CommissionCard key={l} level={l} rate={rates[l - 1]} live={live} delayS={0.3 + (l - 1) * 0.4} />
            ))}
          </div>
        </div>

        {/* Phone / tablet: tree full width, labels + cards below */}
        <div className="relative block mt-2 lg:hidden">
          <div className="relative px-1 pb-1 pt-1">
            <HeroTree avatarSize={52} clusterSize={27} />
          </div>
          <div className="relative z-10 mt-3.5 grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((l) => <LevelLabel key={l} level={l} delayS={0.2 + (l - 1) * 0.15} />)}
          </div>
          <div className="relative z-10 mt-2 grid grid-cols-2 gap-2">
            {[1, 2, 3, 4].map((l) => (
              <CommissionCard key={l} level={l} rate={rates[l - 1]} compact live={live} delayS={0.3 + (l - 1) * 0.4} />
            ))}
          </div>
        </div>

        <HeadlineSign />
        <BottomStrip />
        <p className="rtp-glass-soft relative z-10 mx-auto mt-4 max-w-2xl rounded-2xl px-4 py-2.5 text-center text-[11px] font-medium leading-relaxed text-white/85">
          টিম মেম্বারের অর্ডার ডেলিভারি সম্পন্ন হলে ডেলিভারি চার্জ বাদে প্রোডাক্টের দামের উপর
          Level 1-এ {fmtRate(rates[0])}, Level 2-এ {fmtRate(rates[1])}, Level 3-এ {fmtRate(rates[2])},
          Level 4-এ {fmtRate(rates[3])} কমিশন ওয়ালেটে জমা হয়। আয় আসল বিক্রির উপর নির্ভর করে।
        </p>
      </div>
    </section>
  );
}

/* ---------------- Dashboard (reference image 2 layout, real data) ---------------- */

export type TreeMember = {
  level: number; name: string; shop_name: string | null;
  joined_at: string; delivered_orders: number;
  joined_count?: number; referrer_name?: string | null;
};
export type ReferrerRow = {
  level: number; referrer_name: string; joined_members: number; commission_amount: number;
};
export type TreeTeamData = {
  levels: Array<{ level: number; members: number; delivered_orders: number; commission_earned: number }>;
  total_members: number; total_delivered_orders: number; total_commission_earned: number;
  members: TreeMember[]; referrers?: ReferrerRow[]; my_name?: string | null; my_shop_name?: string | null;
};

export function ReferralTreeDashboard({ team, rates }: { team: TreeTeamData | null; rates: number[] }) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  const { ref, live } = useInView<HTMLElement>();
  const members = team?.members ?? [];
  const byLevel = (l: number) => members.filter((m) => m.level === l);
  const levelRow = (l: number) =>
    team?.levels?.find((x) => x.level === l) ?? { level: l, members: byLevel(l).length, delivered_orders: 0, commission_earned: 0 };
  const direct = levelRow(1).members;
  const myName = team?.my_shop_name || team?.my_name || "আপনি";
  const l1Shown = byLevel(1).slice(0, 5);
  const emptySlots = Math.max(0, 5 - l1Shown.length);

  const referrers: ReferrerRow[] = team?.referrers?.length
    ? team.referrers
    : [{ level: 1, referrer_name: myName, joined_members: direct, commission_amount: levelRow(1).commission_earned }];

  /* Count-ups land exactly on the real values above. */
  const directShown = useCountUp(direct, live);
  const totalMembersShown = useCountUp(team?.total_members ?? 0, live);
  const totalCommissionShown = useCountUp(team?.total_commission_earned ?? 0, live, 1500);
  const levelCommissionShown = [
    useCountUp(levelRow(1).commission_earned, live),
    useCountUp(levelRow(2).commission_earned, live),
    useCountUp(levelRow(3).commission_earned, live),
    useCountUp(levelRow(4).commission_earned, live),
  ];

  return (
    <section ref={ref} aria-label="Referral Tree Dashboard"
      className={`rtp-root ${live ? "rtp-live" : ""} relative block overflow-hidden rounded-[24px]`}
      style={{
        background: "#061426",
        boxShadow: "0 24px 56px rgba(3,12,26,.45), inset 0 0 0 1px rgba(216,178,90,.32)",
      }}>
      <PremiumStyles />
      <TreePhoto dark />
      <div className="relative block">
        {/* Header */}
        <div className="rtp-shine flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-4 sm:px-5"
          style={{ background: "linear-gradient(90deg,rgba(6,20,38,.72),rgba(6,20,38,.38) 60%,rgba(216,178,90,.14))", ...delay(0.05) }}>
          <span className="rtp-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
            <Network className="h-5 w-5 text-[#e9c46a]" strokeWidth={1.7} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold tracking-tight text-white sm:text-xl">Referral Tree Dashboard</h2>
            <p className="mt-0.5 text-[11px] font-medium text-white/70 sm:text-xs">আপনার রেফারেল নেটওয়ার্ক ও কমিশন — আসল তথ্য, লাইভ</p>
          </div>
          <span className="rtp-glass-soft ml-auto hidden items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-xs font-semibold text-white sm:inline-flex">
            <InitialAvatar name={myName} size={28} ring="#d8b25a" /> {myName}
          </span>
        </div>

        <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_304px]">
          {/* Tree panel */}
          <div className="rtp-glass-soft relative block overflow-hidden rounded-[20px]">
            <div className="relative block px-2.5 pb-4 pt-3.5 sm:px-4">
              <div className="relative z-20 flex items-start justify-between gap-2">
                <div className="rtp-shine rtp-glass rounded-2xl px-3.5 py-2.5" style={delay(0.15)}>
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold leading-tight text-white/85 sm:text-[11px]">
                    <Users className="h-4 w-4 shrink-0 text-[#e9c46a]" strokeWidth={1.7} /> Total Direct Referrals (Level 1)
                  </p>
                  <p className="rtp-goldtext mt-1 text-center text-[28px] font-extrabold leading-none sm:text-[34px]">
                    {fmtNum(Math.round(directShown))}
                  </p>
                </div>
                <p className="rtp-glass-soft rounded-xl px-3 py-1.5 text-right text-[10px] font-semibold leading-snug text-white sm:text-[11px]">
                  মোট নেটওয়ার্ক: <span className="text-[#e9c46a]">{fmtNum(Math.round(totalMembersShown))}</span> জন
                </p>
              </div>

              <div className="relative mt-1">
                <div className="relative z-10 flex flex-col items-center px-1 pb-1 pt-1">
                  <LightMotes />
                  <YouBadge name={myName} size={70} />
                  <BranchLines height={28} />
                  {/* Level 1 real members + inviting empty slots */}
                  <div className="grid w-full max-w-[540px] justify-items-center gap-1" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
                    {l1Shown.map((m, i) => (
                      <div key={i} className="rtp-pop flex w-full min-w-0 flex-col items-center" style={delay(0.15 + i * 0.12)}>
                        <InitialAvatar name={m.shop_name || m.name} size={52} ring={LEVEL_COLORS[0]} />
                        <p className="mt-1.5 w-full self-stretch truncate text-center text-[10px] font-semibold text-white"
                          style={{ textShadow: "0 1px 6px rgba(0,0,0,.7)" }}>
                          {m.shop_name || m.name}
                        </p>
                        <span className="rtp-glass-soft mt-1 rounded-lg px-2 py-0.5 text-center text-[10px] font-bold leading-tight text-[#9fe8bb]"
                          style={{ borderColor: "rgba(87,199,133,.5)" }}>
                          {fmtNum(m.joined_count ?? 0)}<span className="block text-[8px] font-semibold text-white/70">Joined</span>
                        </span>
                      </div>
                    ))}
                    {Array.from({ length: emptySlots }).map((_, i) => (
                      <div key={`e${i}`} className="rtp-pop flex w-full min-w-0 flex-col items-center" style={delay(0.15 + (l1Shown.length + i) * 0.12)}>
                        <span className="inline-flex items-center justify-center rounded-full text-[#e9c46a]"
                          style={{
                            width: 52, height: 52,
                            border: "1.5px dashed rgba(216,178,90,.75)",
                            background: "linear-gradient(150deg,rgba(255,255,255,.10),rgba(6,18,36,.4))",
                            backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)",
                          }}
                          title="খালি জায়গা — বন্ধুকে যোগ করুন">
                          <Plus className="h-5 w-5" strokeWidth={1.7} />
                        </span>
                        <p className="mt-1.5 w-full self-stretch truncate text-center text-[10px] font-medium text-white/75">খালি</p>
                        <span className="mt-1 rounded-lg px-2 py-0.5 text-center text-[9px] font-semibold leading-tight text-white/70"
                          style={{ border: "1px dashed rgba(255,255,255,.35)", background: "rgba(6,18,36,.35)" }}>
                          যোগ করুন
                        </span>
                      </div>
                    ))}
                  </div>
                  {direct > 5 && (
                    <p className="rtp-glass mt-2 rounded-full px-3.5 py-1 text-[11px] font-semibold text-white">
                      আরও <span className="text-[#e9c46a]">{fmtNum(direct - 5)}</span> জন Level 1 মেম্বার
                    </p>
                  )}

                  {/* Levels 2–4 real clusters */}
                  {([2, 3, 4] as const).map((level) => {
                    const list = byLevel(level);
                    const shown = list.slice(0, 15);
                    return (
                      <div key={level} className="mt-3 w-full max-w-[540px]">
                        <div className="flex items-center gap-2">
                          <LevelLabel level={level} className="w-[88px] shrink-0 sm:w-[106px]" delayS={0.25 + (level - 2) * 0.2} />
                          <span className="h-0 flex-1 border-t border-dashed" style={{ borderColor: `${LEVEL_COLORS[level - 1]}99` }} />
                          <span className="rtp-glass-soft shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white">
                            {fmtNum(levelRow(level).members)} জন
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 pl-[96px] sm:pl-[114px]">
                          {shown.length ? shown.map((m, i) => (
                            <span key={i} className="rtp-pop inline-block rounded-full" style={delay(0.35 + (level - 2) * 0.22 + i * 0.05)}>
                              <InitialAvatar name={m.shop_name || m.name} size={level === 4 ? 30 : 36} ring={LEVEL_COLORS[level - 1]} />
                            </span>
                          )) : (
                            <span className="rtp-glass-soft rounded-full px-3.5 py-1 text-[11px] font-medium text-white/75">
                              এখনো কেউ নেই — টিম বাড়লেই এখানে দেখা যাবে
                            </span>
                          )}
                          {list.length > shown.length && (
                            <span className="rounded-full px-2.5 py-1 text-[11px] font-bold text-white"
                              style={{ background: "rgba(6,18,36,.65)", border: `1px solid ${LEVEL_COLORS[level - 1]}` }}>
                              +{fmtNum(list.length - shown.length)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {direct === 0 && (
                <p className="rtp-glass-soft relative z-10 mx-auto mt-3.5 max-w-md rounded-2xl px-4 py-2.5 text-center text-xs font-medium leading-relaxed text-white/90">
                  আপনার টিম এখনো খালি। উপরের রেফারেল লিংক বা সেলার কোড শেয়ার করে প্রথম মেম্বার যোগ করুন — সম্পূর্ণ ফ্রি।
                </p>
              )}
            </div>
          </div>

          {/* Commission summary */}
          <div className="flex flex-col gap-3">
            <div className="rtp-shine rtp-glass overflow-hidden rounded-[20px]" style={delay(0.35)}>
              <p className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-sm font-bold text-white">
                <Star className="h-5 w-5 text-[#e9c46a]" strokeWidth={1.7} /> Commission Summary
              </p>
              <div className="px-4 py-4 text-center">
                <p className="text-xs font-medium tracking-wide text-white/70">Total Commission Earned</p>
                <p className="mt-1.5 flex items-center justify-center gap-2.5 text-[34px] font-extrabold leading-none">
                  <Wallet className="h-8 w-8 shrink-0 text-[#e9c46a]" strokeWidth={1.6} />
                  <span className="rtp-goldtext">{fmtTk(totalCommissionShown)}</span>
                </p>
                <p className="mt-1.5 text-[11px] font-medium text-white/60">ডেলিভারি সম্পন্ন অর্ডার থেকে ওয়ালেটে জমা</p>
              </div>
            </div>

            <div className="rtp-shine rtp-glass-soft rounded-[20px] px-4 py-3.5" style={delay(0.9)}>
              <p className="text-sm font-bold text-white">Level-wise Commission</p>
              <ul className="mt-2.5 space-y-2.5">
                {[1, 2, 3, 4].map((l) => (
                  <li key={l} className="flex items-center gap-2.5 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: LEVEL_COLORS[l - 1], boxShadow: `0 0 9px ${LEVEL_COLORS[l - 1]}` }} />
                    <span className="min-w-0 flex-1 font-medium text-white/90">
                      Level {l} ({fmtRate(rates[l - 1])})
                      <span className="block text-[10px] font-medium text-white/55">{fmtNum(levelRow(l).members)} জন মেম্বার</span>
                    </span>
                    <span className="font-bold text-white">{fmtTk(levelCommissionShown[l - 1])}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rtp-shine rtp-glass-soft rounded-[20px] px-4 py-4 text-center"
              style={{ borderColor: "rgba(87,199,133,.45)", ...delay(1.4) }}>
              <p className="flex items-center justify-center gap-1.5 text-xs font-bold tracking-wide text-white">
                <CheckCircle2 className="h-4 w-4 text-[#57c785]" strokeWidth={1.8} /> Total Network Members
              </p>
              <p className="mt-1.5 flex items-center justify-center gap-2.5 text-[34px] font-extrabold leading-none text-white">
                <Users className="h-7 w-7 text-[#e9c46a]" strokeWidth={1.6} />
                {fmtNum(Math.round(totalMembersShown))}
              </p>
            </div>
          </div>
        </div>

        {/* Detailed referral tree table */}
        <div className="block px-3 pb-4 sm:px-4">
          <div className="rtp-glass-soft block overflow-hidden rounded-[20px]">
            <p className="rtp-shine flex items-center gap-2 border-b border-white/10 px-3.5 py-3 text-sm font-bold text-white sm:px-4" style={delay(1.7)}>
              <ListTree className="h-5 w-5 text-[#e9c46a]" strokeWidth={1.7} /> Detailed Referral Tree
              <span className="ml-auto text-[10px] font-medium text-white/60">সব সময়ের আসল হিসাব</span>
            </p>
            <div className="block overflow-x-auto">
              <table className="w-full table-fixed text-left text-[10px] sm:min-w-[520px] sm:text-sm">
                <colgroup><col style={{ width: "14%" }} /><col style={{ width: "18%" }} /><col style={{ width: "13%" }} /><col style={{ width: "11%" }} /><col style={{ width: "16%" }} /><col style={{ width: "28%" }} /></colgroup>
                <thead>
                  <tr className="border-b border-white/10 text-[9px] uppercase tracking-normal text-white/55 sm:text-[11px] sm:tracking-wide">
                    <th className="px-1 py-2.5 font-semibold sm:px-3">Level</th>
                    <th className="px-1 py-2.5 font-semibold sm:px-2">Referrer</th>
                    <th className="px-1 py-2.5 font-semibold sm:px-2">Joined<span className="hidden sm:inline"> Members</span></th>
                    <th className="px-1 py-2.5 font-semibold sm:px-2"><span className="hidden sm:inline">Commission </span>Rate</th>
                    <th className="px-1 py-2.5 font-semibold sm:px-2"><span className="hidden sm:inline">Commission </span>Amount</th>
                    <th className="px-1 py-2.5 text-right font-semibold sm:px-3">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {referrers.map((r, i) => (
                    <Fragment key={i}>
                      <tr className="rtp-row border-b border-white/[0.07]" style={delay(0.2 + i * 0.1)}>
                        <td className="px-1 py-2.5 sm:px-3">
                          <span className="flex items-center gap-1 font-semibold leading-tight text-white/90 sm:gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: LEVEL_COLORS[r.level - 1], boxShadow: `0 0 8px ${LEVEL_COLORS[r.level - 1]}` }} />
                            Level {r.level}
                            <span className="hidden font-medium text-white/55 sm:inline">
                              {r.level === 1 ? "(Your Referrals)" : `(From Level ${r.level - 1})`}
                            </span>
                          </span>
                        </td>
                        <td className="truncate px-1 py-2.5 font-medium text-white/85 sm:px-2">
                          {r.level === 1 ? `You (${r.referrer_name})` : r.referrer_name}
                        </td>
                        <td className="px-1 py-2.5 font-medium text-white/85 sm:px-2">{fmtNum(r.joined_members)}<span className="hidden sm:inline"> {r.joined_members === 1 ? "Member" : "Members"}</span></td>
                        <td className="px-1 py-2.5 font-medium text-white/85 sm:px-2">{fmtRate(rates[r.level - 1])}</td>
                        <td className="px-1 py-2.5 font-bold text-[#9fe8bb] sm:px-2">{fmtTk(r.commission_amount)}</td>
                        <td className="px-1 py-2.5 text-right sm:px-3">
                          <button type="button" onClick={() => setOpenRow(openRow === i ? null : i)}
                            className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10px] font-semibold text-[#2a1e05] shadow-sm transition-opacity hover:opacity-90 sm:px-2.5 sm:text-[11px]"
                            style={{ background: "linear-gradient(180deg,#f4e2ac,#e9c46a 55%,#c99b3f)" }}>
                            <span className="hidden sm:inline">View&nbsp;</span>Details <ChevronDown className={`h-3 w-3 shrink-0 transition-transform sm:h-3.5 sm:w-3.5 ${openRow === i ? "rotate-180" : ""}`} />
                          </button>
                        </td>
                      </tr>
                      {openRow === i && (
                        <tr className="border-b border-white/[0.07]" style={{ background: "rgba(6,18,36,.45)" }}>
                          <td colSpan={6} className="px-3 py-2.5">
                            {byLevel(r.level).length ? (
                              <span className="flex flex-wrap gap-1.5">
                                {byLevel(r.level).slice(0, 30).map((m, j) => (
                                  <span key={j} className="rtp-glass-soft rounded-full px-2.5 py-1 text-[11px] font-medium text-white/90">
                                    {m.shop_name || m.name} • ডেলিভার্ড {fmtNum(m.delivered_orders)}
                                  </span>
                                ))}
                                {byLevel(r.level).length > 30 && (
                                  <span className="rtp-glass-soft rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/70">
                                    +{fmtNum(byLevel(r.level).length - 30)} জন আরও
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-white/65">
                                এই লেভেলে এখনো কোনো মেম্বার নেই।
                              </span>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="px-3.5 py-2.5 text-[10px] leading-relaxed text-white/55 sm:px-4">
              কমিশন শুধু ডেলিভারি সম্পন্ন অর্ডারে, ডেলিভারি চার্জ বাদে হিসাব হয়। বাতিল/রিটার্ন হলে সমন্বয় হয়ে যায়।
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
