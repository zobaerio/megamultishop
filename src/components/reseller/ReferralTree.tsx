import { Fragment, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  Crown, Handshake, Coins, TrendingUp, Star, ShoppingCart, Wallet,
  Users, CheckCircle2, ChevronDown, Plus, Network, ListTree,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LOGO_192_URL, LOGO_HEADER_URL } from "@/lib/brandAssets";
import { fmtTk, fmtNum } from "@/components/reseller/resellerUi";

/**
 * 4 Generation Referral Tree — owner-supplied reference design
 * (2027-01-02), rebuilt as real components (never the PNG: it carries
 * wrong rates / mock numbers). Rates are the LIVE team rates read from
 * site_settings (team_level1..4_percent), defaults 1.5/1/0.5/0.5 only
 * as fallback — same pattern as TeamCommissionDemo / ResellerTeam.
 * Hero = public /reseller-program top. Dashboard = real own-team data
 * from get_my_team() inside the reseller dashboard "আমার টিম" section.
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

const LEVEL_COLORS = ["#1565c0", "#2e7d32", "#ef6c00", "#7b1fa2"];
const LEVEL_BG = ["#e3f2fd", "#e8f5e9", "#fff3e0", "#f3e5f5"];
/* ===== Premium + alive layer (2027-01-02 owner order) =====
   Pure CSS/SVG animation (transform/opacity only), gated on the
   section being in view (IntersectionObserver adds .rtp-live, so
   offscreen trees pause). prefers-reduced-motion = static premium
   still. All styles live inside this component; the <style> tag
   carries className="hidden" because the site global CSS once
   rendered a bare <style> inline-visible. */
const RTP_CSS = `
.rtp-root{--d:0s}
.rtp-root .rtp-shine{position:relative;overflow:hidden}
.rtp-root .rtp-shine::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.5) 48%,transparent 62%);transform:translateX(-130%)}
.rtp-live .rtp-shine::after{animation:rtp-shine 4.2s ease-in-out infinite;animation-delay:var(--d)}
@keyframes rtp-shine{0%{transform:translateX(-130%)}55%,100%{transform:translateX(130%)}}
.rtp-live .rtp-pop{animation:rtp-pop .75s cubic-bezier(.2,1.45,.4,1) backwards;animation-delay:var(--d)}
@keyframes rtp-pop{0%{opacity:0;transform:scale(.45) translateY(10px)}70%{opacity:1;transform:scale(1.1)}100%{opacity:1;transform:scale(1)}}
.rtp-live .rtp-slide{animation:rtp-slide .8s cubic-bezier(.2,1.2,.3,1) backwards;animation-delay:var(--d)}
@keyframes rtp-slide{0%{opacity:0;transform:translateX(-16px)}100%{opacity:1;transform:translateX(0)}}
.rtp-live .rtp-row{animation:rtp-row .7s ease-out backwards;animation-delay:var(--d)}
@keyframes rtp-row{0%{opacity:0}100%{opacity:1}}
.rtp-live .rtp-float{animation:rtp-float 3.6s ease-in-out infinite}
@keyframes rtp-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.rtp-live .rtp-glowring{animation:rtp-glowring 2.6s ease-out infinite}
@keyframes rtp-glowring{0%{opacity:.75;transform:scale(1)}100%{opacity:0;transform:scale(1.45)}}
.rtp-live .rtp-sway-a{animation:rtp-sway 7s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 90%}
.rtp-live .rtp-sway-b{animation:rtp-sway 9.5s ease-in-out infinite reverse;transform-box:fill-box;transform-origin:50% 90%}
.rtp-live .rtp-sway-c{animation:rtp-sway 5.8s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 85%}
@keyframes rtp-sway{0%,100%{transform:rotate(-.7deg) scale(1)}50%{transform:rotate(.7deg) scale(1.012)}}
.rtp-live .rtp-drift-a{animation:rtp-drift 26s ease-in-out infinite alternate}
.rtp-live .rtp-drift-b{animation:rtp-drift 34s ease-in-out infinite alternate-reverse}
@keyframes rtp-drift{0%{transform:translateX(-14px)}100%{transform:translateX(26px)}}
.rtp-live .rtp-sun{animation:rtp-sun 5s ease-in-out infinite}
@keyframes rtp-sun{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:.9;transform:scale(1.12)}}
.rtp-live .rtp-flow{animation:rtp-flow 1.5s linear infinite}
@keyframes rtp-flow{to{stroke-dashoffset:48}}
.rtp-live .rtp-coin{animation:rtp-coin 4.6s ease-in infinite;animation-delay:var(--d);opacity:0}
@keyframes rtp-coin{0%{opacity:0;transform:translateY(0) scale(.7) rotate(-8deg)}14%{opacity:1}82%{opacity:1}100%{opacity:0;transform:translateY(-300px) scale(1.05) rotate(10deg)}}
.rtp-live .rtp-twinkle{animation:rtp-twinkle 2.8s ease-in-out infinite;animation-delay:var(--d);opacity:.25}
@keyframes rtp-twinkle{0%,100%{opacity:.2;transform:scale(.6) rotate(0deg)}50%{opacity:1;transform:scale(1.15) rotate(45deg)}}
.rtp-live .rtp-bounce{animation:rtp-bounce 2.9s ease-in-out infinite;animation-delay:var(--d)}
@keyframes rtp-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-3.5px)}}
.rtp-live .rtp-pulse{animation:rtp-pulse 2.6s ease-in-out infinite;animation-delay:var(--d)}
@keyframes rtp-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
.rtp-live .rtp-invite{animation:rtp-invite 2.4s ease-in-out infinite;animation-delay:var(--d)}
@keyframes rtp-invite{0%,100%{box-shadow:0 0 0 0 rgba(21,101,192,.35)}50%{box-shadow:0 0 0 7px rgba(21,101,192,0)}}
.rtp-root .rtp-tap{transition:transform .25s ease,box-shadow .25s ease}
.rtp-root .rtp-tap:hover,.rtp-root .rtp-tap:active{transform:translateY(-2px) scale(1.03)}
.rtp-root .rtp-goldtext{background:linear-gradient(100deg,#ff8f00,#ffd54f 40%,#fff3c4 50%,#ffd54f 60%,#ff8f00);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent}
.rtp-live .rtp-goldtext{animation:rtp-gold 3.4s linear infinite}
@keyframes rtp-gold{to{background-position:-200% 0}}
@media (prefers-reduced-motion:reduce){
.rtp-root *,.rtp-root *::before,.rtp-root *::after{animation:none!important;transition:none!important}
.rtp-root .rtp-coin{display:none}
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

/* Golden ৳ coins drifting up the tree (commission flowing to You). */
function CoinFlow() {
  const coins: Array<[string, string, number]> = [
    ["16%", "4%", 0], ["34%", "0%", 0.9], ["50%", "6%", 1.8],
    ["66%", "0%", 0.45], ["84%", "5%", 1.35], ["25%", "12%", 2.6],
    ["75%", "12%", 3.2],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden" aria-hidden="true">
      {coins.map(([left, bottom, d], i) => (
        <span key={i} className="rtp-coin absolute flex h-[22px] w-[22px] items-center justify-center rounded-full text-[11px] font-extrabold text-[#6d4c00] shadow-md ring-2 ring-amber-200"
          style={{ left, bottom, background: "radial-gradient(circle at 32% 30%,#fff3c4,#ffd54f 55%,#ffb300)", ...delay(d) }}>
          ৳
        </span>
      ))}
    </div>
  );
}

/* Tiny gold sparkles over the canopy. */
function Sparkles() {
  const pts: Array<[string, string, number]> = [
    ["8%", "16%", 0], ["22%", "8%", 0.7], ["78%", "10%", 0.4],
    ["90%", "22%", 1.1], ["14%", "34%", 1.5], ["86%", "40%", 0.2],
    ["40%", "6%", 1.9], ["62%", "14%", 2.3],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden" aria-hidden="true">
      {pts.map(([left, top, d], i) => (
        <span key={i} className="rtp-twinkle absolute block h-2.5 w-2.5"
          style={{ left, top, background: "linear-gradient(135deg,#fff3c4,#ffb300)",
            clipPath: "polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)",
            ...delay(d) }} />
      ))}
    </div>
  );
}


/* Illustrated generic person avatar (image-style), variant-driven. */
const PEOPLE = [
  { skin: "#f2c49b", hair: "#263238", shirt: "#1565c0", female: false },
  { skin: "#f7cfa5", hair: "#212121", shirt: "#ec407a", female: true },
  { skin: "#e8b088", hair: "#263238", shirt: "#2e7d32", female: false },
  { skin: "#f7cfa5", hair: "#37474f", shirt: "#f9a825", female: true },
  { skin: "#f2c49b", hair: "#212121", shirt: "#6a1b9a", female: false },
  { skin: "#e8b088", hair: "#4e342e", shirt: "#00838f", female: true },
  { skin: "#f2c49b", hair: "#263238", shirt: "#c62828", female: false },
  { skin: "#f7cfa5", hair: "#212121", shirt: "#283593", female: true },
];

export function PersonAvatar({ variant = 0, size = 56, ring = "#1565c0", label }: {
  variant?: number; size?: number; ring?: string; label?: string;
}) {
  const p = PEOPLE[Math.abs(variant) % PEOPLE.length];
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-sky-100 to-sky-300 shadow-lg"
      style={{ width: size, height: size, border: `3px solid ${ring}`,
        boxShadow: `0 6px 14px rgba(13,43,82,.28), inset 0 0 0 2px rgba(255,255,255,.65)` }}
      title={label} aria-label={label}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        {p.female && <path d="M28 38 Q24 78 34 88 L66 88 Q76 78 72 38 Q70 16 50 14 Q30 16 28 38Z" fill={p.hair} />}
        <path d="M18 100 Q22 72 50 70 Q78 72 82 100Z" fill={p.shirt} />
        <circle cx="50" cy="42" r="19" fill={p.skin} />
        {!p.female && <path d="M31 40 Q30 20 50 19 Q70 20 69 40 Q64 28 50 28 Q36 28 31 40Z" fill={p.hair} />}
        {p.female && <path d="M31 42 Q30 20 50 19 Q70 20 69 42 Q66 27 50 27 Q34 27 31 42Z" fill={p.hair} />}
        <circle cx="43" cy="43" r="2.2" fill="#263238" />
        <circle cx="57" cy="43" r="2.2" fill="#263238" />
        <path d="M43 52 Q50 57 57 52" stroke="#8d5a3b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <circle cx="37" cy="50" r="3.4" fill="#f4a7a7" opacity="0.55" />
        <circle cx="63" cy="50" r="3.4" fill="#f4a7a7" opacity="0.55" />
      </svg>
      <span className="pointer-events-none absolute inset-x-1 top-0.5 h-[38%] rounded-full bg-gradient-to-b from-white/55 to-transparent" aria-hidden="true" />
    </span>
  );
}

function InitialAvatar({ name, size = 40, ring }: { name: string; size?: number; ring: string }) {
  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-extrabold text-white shadow-md"
      style={{ width: size, height: size, background: `linear-gradient(160deg, ${ring}, ${ring}cc 55%, #0d2b52)`, border: "3px solid #fff", fontSize: Math.max(11, size * 0.38), boxShadow: "0 5px 12px rgba(13,43,82,.3)" }}
      title={name}
    >{initial}<span className="pointer-events-none absolute inset-x-1 top-0.5 h-[38%] rounded-full bg-gradient-to-b from-white/45 to-transparent" aria-hidden="true" /></span>
  );
}

/* Tree backdrop: layered foliage canopy (swaying), textured trunk
   + roots, grass/flowers/stones foreground, sun glow — SVG only. */
function TreeBackdrop() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const back: Array<[number, number, number]> = [
    [500, 60, 165], [340, 85, 130], [660, 85, 130], [210, 150, 105],
    [790, 150, 105], [120, 220, 82], [880, 220, 82],
  ];
  const mid: Array<[number, number, number]> = [
    [500, 145, 175], [330, 165, 115], [670, 165, 115], [440, 55, 95],
    [580, 50, 90], [270, 60, 80], [730, 60, 80], [500, 225, 130],
  ];
  const front: Array<[number, number, number]> = [
    [400, 120, 80], [610, 115, 82], [500, 95, 88], [300, 205, 66],
    [705, 205, 66], [185, 185, 56], [820, 185, 56],
  ];
  const speckles = (blobs: Array<[number, number, number]>, seed: number) =>
    blobs.flatMap(([cx, cy, r], bi) =>
      Array.from({ length: 7 }, (_, j) => {
        const a = ((bi * 7 + j + seed) * 137) % 360;
        const d = r * (0.25 + (((bi + j * 3 + seed) % 5) / 9));
        return {
          x: cx + Math.cos((a * Math.PI) / 180) * d,
          y: cy + Math.sin((a * Math.PI) / 180) * d * 0.8,
          r: 5 + ((bi * 3 + j * 7 + seed) % 8),
          light: (bi + j) % 2 === 0,
        };
      }));
  const flowers: Array<[number, number, string]> = [
    [150, 618, "#f48fb1"], [235, 630, "#fff59d"], [330, 616, "#ffffff"],
    [430, 632, "#f48fb1"], [560, 618, "#fff59d"], [660, 630, "#ffffff"],
    [760, 616, "#f48fb1"], [850, 628, "#fff59d"], [90, 632, "#ffffff"],
    [915, 618, "#f48fb1"],
  ];
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <radialGradient id={`rtpLeafBack-${uid}`} cx="38%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#66bb6a" /><stop offset="60%" stopColor="#388e3c" /><stop offset="100%" stopColor="#1b5e20" />
        </radialGradient>
        <radialGradient id={`rtpLeafMid-${uid}`} cx="38%" cy="28%" r="80%">
          <stop offset="0%" stopColor="#a5d6a7" /><stop offset="55%" stopColor="#4caf50" /><stop offset="100%" stopColor="#2e7d32" />
        </radialGradient>
        <radialGradient id={`rtpLeafFront-${uid}`} cx="35%" cy="25%" r="85%">
          <stop offset="0%" stopColor="#c8e6c9" /><stop offset="55%" stopColor="#66bb6a" /><stop offset="100%" stopColor="#388e3c" />
        </radialGradient>
        <linearGradient id={`rtpTrunk-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6d4420" /><stop offset="35%" stopColor="#a9713a" />
          <stop offset="60%" stopColor="#8d5a2b" /><stop offset="100%" stopColor="#5d3a17" />
        </linearGradient>
        <linearGradient id={`rtpGrass-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#81c784" /><stop offset="100%" stopColor="#43a047" />
        </linearGradient>
        <radialGradient id={`rtpSun-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff9c4" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffecb3" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffecb3" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="rtp-sun" cx="880" cy="46" r="150" fill={`url(#rtpSun-${uid})`} />
      {/* trunk + branches + roots */}
      <path d="M462 640 Q474 440 450 325 Q434 252 372 202 L400 180 Q462 232 484 300 Q494 232 548 176 L576 198 Q522 258 516 332 Q532 452 550 640Z" fill={`url(#rtpTrunk-${uid})`} />
      <path d="M488 640 Q494 452 486 332 L503 332 Q510 462 516 640Z" fill="#c08a4e" opacity="0.55" />
      <path d="M476 600 Q482 480 476 380 M528 600 Q522 470 528 360 M494 560 Q498 470 494 400" stroke="#5d3a17" strokeWidth="4" fill="none" opacity="0.45" strokeLinecap="round" />
      <ellipse cx="503" cy="470" rx="11" ry="17" fill="#6d4420" opacity="0.65" />
      <ellipse cx="503" cy="470" rx="5" ry="9" fill="#4e2f12" opacity="0.8" />
      <path d="M462 640 Q410 622 372 640 M550 640 Q600 620 642 640 M488 640 Q470 624 440 632 M524 640 Q544 624 574 632" stroke="#6d4420" strokeWidth="13" fill="none" strokeLinecap="round" opacity="0.9" />
      <ellipse cx="505" cy="638" rx="270" ry="26" fill="#1b5e20" opacity="0.28" />
      {/* canopy layers */}
      <g className="rtp-sway-b">
        {back.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={`url(#rtpLeafBack-${uid})`} opacity="0.96" />)}
        {speckles(back, 3).map((sp, i) => <circle key={`s${i}`} cx={sp.x} cy={sp.y} r={sp.r} fill={sp.light ? "#81c784" : "#1b5e20"} opacity="0.4" />)}
      </g>
      <g className="rtp-sway-a">
        {mid.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={`url(#rtpLeafMid-${uid})`} opacity="0.95" />)}
        {speckles(mid, 11).map((sp, i) => <circle key={`s${i}`} cx={sp.x} cy={sp.y} r={sp.r} fill={sp.light ? "#c8e6c9" : "#2e7d32"} opacity="0.3" />)}
      </g>
      <g className="rtp-sway-c">
        {front.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={`url(#rtpLeafFront-${uid})`} opacity="0.92" />)}
        {front.map(([cx, cy, r], i) => (
          <circle key={`h${i}`} cx={cx - r * 0.32} cy={cy - r * 0.38} r={r * 0.34} fill="#e8f5e9" opacity="0.3" />
        ))}
        {speckles(front, 23).map((sp, i) => <circle key={`s${i}`} cx={sp.x} cy={sp.y} r={sp.r * 0.8} fill={sp.light ? "#e8f5e9" : "#388e3c"} opacity="0.45" />)}
      </g>
      {/* foreground: grass, stones, flowers */}
      <ellipse cx="500" cy="652" rx="580" ry="50" fill={`url(#rtpGrass-${uid})`} />
      <ellipse cx="500" cy="642" rx="440" ry="36" fill="#81c784" opacity="0.85" />
      {[70, 180, 300, 420, 590, 710, 830, 940].map((x, i) => (
        <path key={i} d={`M${x} 640 q3 -20 9 -28 M${x + 12} 640 q-2 -16 -8 -24 M${x + 22} 640 q4 -14 12 -20`}
          stroke="#2e7d32" strokeWidth="3.4" fill="none" strokeLinecap="round" opacity="0.8" />
      ))}
      <ellipse cx="255" cy="634" rx="34" ry="12" fill="#b0bec5" />
      <ellipse cx="748" cy="634" rx="38" ry="13" fill="#90a4ae" />
      <ellipse cx="500" cy="640" rx="46" ry="12" fill="#b0bec5" opacity="0.9" />
      {flowers.map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="5.5" fill={c} />
          <circle cx={x} cy={y} r="2.2" fill="#ffb300" />
        </g>
      ))}
    </svg>
  );
}

function Clouds() {
  const clouds: Array<[string, string, string]> = [
    ["left-[3%] top-[5%]", "h-9 w-28", "rtp-drift-a"],
    ["right-[4%] top-[9%]", "h-7 w-24", "rtp-drift-b"],
    ["left-[14%] top-[19%]", "h-6 w-20", "rtp-drift-b"],
    ["right-[15%] top-[25%]", "h-6 w-20", "rtp-drift-a"],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {clouds.map(([pos, size, drift], i) => (
        <span key={i} className={`absolute ${pos} ${drift}`}>
          <span className={`relative block rounded-full bg-white/85 shadow-sm blur-[1px] ${size}`}>
            <span className="absolute -top-3 left-3 h-7 w-12 rounded-full bg-white/90" />
            <span className="absolute -top-2 right-3 h-6 w-10 rounded-full bg-white/85" />
          </span>
        </span>
      ))}
    </div>
  );
}

function YouBadge({ name, size = 84 }: { name?: string; size?: number }) {
  return (
    <div className="relative z-10 flex flex-col items-center">
      <div className="rtp-float relative">
        <span className="rtp-glowring pointer-events-none absolute inset-0 rounded-full ring-4 ring-amber-300" aria-hidden="true" />
        <span className="block rounded-full p-1 shadow-xl" style={{ background: "linear-gradient(180deg,#ffe082,#ffb300 60%,#ff8f00)", boxShadow: "0 10px 24px rgba(255,143,0,.45)" }}>
          <PersonAvatar variant={0} size={size} ring="#ff8f00" label={name || "You"} />
        </span>
      </div>
      <span className="rtp-shine relative z-10 -mt-3 rounded-md px-5 py-0.5 text-sm font-extrabold text-[#4e342e] shadow-md sm:text-base"
        style={{ background: "linear-gradient(180deg,#ffe082,#ffc107)", textShadow: "0 1px 0 rgba(255,255,255,.6)" }}>
        {name ? `আপনি` : "You"}
      </span>
      {name && <span className="mt-1 max-w-[180px] truncate rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#0d2b52] shadow">{name}</span>}
    </div>
  );
}

function LevelLabel({ level, className = "", delayS = 0 }: { level: number; className?: string; delayS?: number }) {
  const base = level === 1 ? "#0d2b52" : LEVEL_COLORS[level - 1];
  return (
    <div className={`rtp-slide rtp-shine rounded-xl px-2.5 py-1.5 text-center text-white shadow-lg ${className}`}
      style={{ background: `linear-gradient(160deg, ${base}, ${base}dd 55%, #0d2b52)`, boxShadow: `0 8px 18px ${base}55, inset 0 1px 0 rgba(255,255,255,.35)`, ...delay(delayS) }}>
      <p className="text-[13px] font-extrabold leading-tight sm:text-base">Level {level}</p>
      <p className="text-[9px] font-semibold leading-tight opacity-90 sm:text-[11px]">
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
  const color = LEVEL_COLORS[level - 1];
  return (
    <div className="rtp-tap rtp-shine overflow-hidden rounded-xl border-2 bg-white/95 shadow-lg backdrop-blur-sm"
      style={{ borderColor: color, boxShadow: `0 10px 22px ${color}40, inset 0 1px 0 rgba(255,255,255,.8)`, ...delay(delayS) }}>
      <p className={`px-2 text-center font-bold leading-snug text-white ${compact ? "py-1.5 text-[11px]" : "py-2 text-[13px]"}`}
        style={{ background: `linear-gradient(160deg, ${color}, ${color}dd 55%, #0d2b52)`, textShadow: "0 1px 2px rgba(0,0,0,.35)" }}>{heads[level - 1]}</p>
      <p className={`bg-gradient-to-b from-white to-amber-50 text-center font-extrabold leading-none text-red-600 ${compact ? "py-1.5 text-2xl" : "py-1.5 text-[34px]"}`}
        style={{ textShadow: "0 2px 0 rgba(255,193,7,.35)" }}>
        {shown === rate ? fmtRate(rate) : `${shown.toFixed(rate % 1 ? 1 : 0)}%`}
      </p>
    </div>
  );
}

/* Generic illustrated tree rows for the public hero. */
function HeroTree({ avatarSize = 64, clusterSize = 34 }: { avatarSize?: number; clusterSize?: number }) {
  const cols = [0, 1, 2, 3, 4];
  return (
    <div className="relative z-10 flex flex-col items-center">
      <CoinFlow />
      <YouBadge size={avatarSize + 22} />
      {/* branch lines */}
      <svg viewBox="0 0 500 34" className="w-full max-w-[560px]" aria-hidden="true">
        <path d="M250 0 V10 M50 34 V16 Q50 10 58 10 H442 Q450 10 450 16 V34 M150 34 V10 M250 34 V10 M350 34 V10"
          stroke="#f9a825" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path className="rtp-flow" d="M250 0 V10 M50 34 V16 Q50 10 58 10 H442 Q450 10 450 16 V34 M150 34 V10 M250 34 V10 M350 34 V10"
          stroke="#fff8e1" strokeWidth="2.2" strokeDasharray="2 10" fill="none" strokeLinecap="round" />
      </svg>
      <div className="grid w-full max-w-[560px] justify-items-center" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
        {cols.map((i) => (
          <span key={i} className="rtp-pop rtp-tap inline-block rounded-full" style={delay(0.15 + i * 0.12)}>
            <PersonAvatar variant={i} size={avatarSize} ring="#1565c0" />
          </span>
        ))}
      </div>
      {([2, 3, 4] as const).map((level) => (
        <div key={level} className="w-full max-w-[560px]">
          <svg viewBox="0 0 500 26" className="w-full" aria-hidden="true">
            {cols.map((i) => (
              <Fragment key={i}>
                <path d={`M${50 + i * 100} 0 V8 M${50 + i * 100} 8 L${34 + i * 100} 24 M${50 + i * 100} 8 V24 M${50 + i * 100} 8 L${66 + i * 100} 24`}
                  stroke="#f9a825" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                <path className="rtp-flow" d={`M${50 + i * 100} 0 V8 M${50 + i * 100} 8 L${34 + i * 100} 24 M${50 + i * 100} 8 V24 M${50 + i * 100} 8 L${66 + i * 100} 24`}
                  stroke="#fff8e1" strokeWidth="1.8" strokeDasharray="2 9" fill="none" strokeLinecap="round" />
              </Fragment>
            ))}
          </svg>
          <div className="grid grid-cols-5 justify-items-center">
            {cols.map((i) => (
              <span key={i} className="rtp-pop rtp-tap flex -space-x-2 rounded-full px-1 py-0.5 shadow-md"
                style={{ background: "rgba(255,255,255,.6)", border: `2px solid ${LEVEL_COLORS[level - 1]}`, backdropFilter: "blur(2px)", ...delay(0.3 + (level - 2) * 0.25 + i * 0.09) }}>
                {[0, 1, 2].map((j) => (
                  <PersonAvatar key={j} variant={i + j + level} size={level === 4 ? clusterSize - 8 : clusterSize}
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

function WoodenSign() {
  return (
    <div className="rtp-shine relative z-10 mx-auto mt-4 flex w-fit max-w-full items-center gap-2.5 rounded-2xl border-4 border-[#8d5a2b] px-4 py-2.5 shadow-xl sm:gap-3 sm:px-7 sm:py-3"
      style={{ background: "repeating-linear-gradient(93deg, rgba(141,90,43,.14) 0 3px, transparent 3px 26px), linear-gradient(180deg,#ffe9c4,#ffcc80 55%,#ffb74d)", boxShadow: "0 14px 30px rgba(141,90,43,.4), inset 0 2px 0 rgba(255,255,255,.75), inset 0 -3px 0 rgba(141,90,43,.35)" }}>
      <TrendingUp className="rtp-bounce h-8 w-8 shrink-0 text-red-600 sm:h-10 sm:w-10" />
      <p className="text-center font-extrabold leading-tight text-[#263238]">
        <span className="block text-base sm:text-2xl">Grow Your Network</span>
        <span className="block text-lg text-red-600 sm:text-3xl" style={{ textShadow: "0 2px 0 rgba(255,255,255,.55)" }}>Earn More!</span>
      </p>
    </div>
  );
}

function BottomStrip() {
  const items = [
    { icon: Handshake, text: "Build Your Team" },
    { icon: Coins, text: "Earn Commission" },
    { icon: TrendingUp, text: "Grow Together" },
    { icon: Star, text: "Be Successful" },
  ];
  return (
    <div className="relative z-10 mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
      <div className="rtp-shine grid flex-1 grid-cols-2 overflow-hidden rounded-2xl bg-white/90 shadow-lg ring-1 ring-white/70 backdrop-blur-sm lg:grid-cols-4">
        {items.map((it, i) => (
          <div key={it.text} className={`flex items-center justify-center gap-2 px-2 py-2.5 text-[12px] font-extrabold text-[#0d2b52] sm:text-sm ${i > 0 ? "border-l border-slate-200" : ""}`}>
            <it.icon className={`rtp-bounce h-5 w-5 shrink-0 ${i === 3 ? "fill-amber-400 text-amber-500" : "text-[#1565c0]"}`} style={delay(i * 0.35)} />
            {it.text}
          </div>
        ))}
      </div>
      <div className="rtp-shine flex items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-white shadow-lg" style={{ background: "linear-gradient(140deg,#123a6e,#0d2b52 60%,#081c38)", ...delay(0.8) }}>
        <ShoppingCart className="h-7 w-7 shrink-0" />
        <p className="leading-tight">
          <span className="block text-sm font-extrabold">Mega Multi Shop</span>
          <span className="block text-[11px] font-bold text-amber-300">Your Growth Partner</span>
        </p>
      </div>
    </div>
  );
}

/** Public hero — top of /reseller-program (reference image 1). */
export function ReferralTreeHero() {
  const rates = useTeamRates();
  const { ref, live } = useInView<HTMLElement>();
  return (
    <section ref={ref} aria-label="4 Generation Referral Tree"
      className={`rtp-root ${live ? "rtp-live" : ""} relative overflow-hidden rounded-3xl shadow-2xl ring-1 ring-sky-200`}
      style={{ background: "linear-gradient(180deg,#7ec8f7 0%,#b3e5fc 26%,#e1f5fe 52%,#d7f0d2 78%,#a5d6a7 100%)", boxShadow: "0 24px 48px rgba(13,71,161,.28), inset 0 1px 0 rgba(255,255,255,.8)" }}>
      <PremiumStyles />
      <Clouds />
      <Sparkles />
      <div className="relative px-3 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
        {/* Header: logo left, crown badge right */}
        <div className="relative z-20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={LOGO_192_URL} alt="Mega Multi Shop" width={56} height={56} loading="eager" decoding="async"
              onError={(e) => { const img = e.currentTarget; if (!img.dataset.fallback) { img.dataset.fallback = "1"; img.src = LOGO_HEADER_URL; } }}
              className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-white/90 object-contain p-1 text-transparent shadow sm:h-16 sm:w-16" />
            <div>
              <p className="text-xl font-extrabold leading-none drop-shadow-[0_2px_0_rgba(255,255,255,.7)] sm:text-3xl">
                <span className="text-[#0d47a1]">Mega </span>
                <span className="text-[#ef6c00]">Multi </span>
                <span className="text-[#0d47a1]">Shop</span>
              </p>
              <p className="mt-1 text-[11px] font-bold tracking-wide text-[#37474f] sm:text-sm">— Shop • Refer • Earn —</p>
            </div>
          </div>
          <div className="w-full min-w-0 max-w-full sm:ml-auto sm:w-auto sm:max-w-[430px]">
            <div className="rtp-shine flex items-center gap-2 rounded-xl px-3 py-2 text-white shadow-lg ring-1 ring-amber-300/50 sm:px-4"
              style={{ background: "linear-gradient(140deg,#16407c,#0d2b52 60%,#081c38)", boxShadow: "0 12px 26px rgba(13,43,82,.45), inset 0 1px 0 rgba(255,255,255,.35)" }}>
              <Crown className="rtp-bounce h-6 w-6 shrink-0 fill-amber-400 text-amber-400 drop-shadow-[0_2px_4px_rgba(255,179,0,.7)] sm:h-8 sm:w-8" />
              <p className="min-w-0 break-words text-sm font-extrabold leading-tight sm:text-xl" style={{ textShadow: "0 2px 4px rgba(0,0,0,.45)" }}>
                <span className="rtp-goldtext">4</span> Generation Referral Tree
              </p>
            </div>
            <p className="rtp-shine mt-1.5 whitespace-normal break-words rounded-lg px-2 py-1 text-center text-[11px] font-extrabold leading-snug text-[#4e342e] shadow-md sm:px-3 sm:text-[13px]"
              style={{ background: "linear-gradient(180deg,#ffe082,#ffca28)", ...delay(0.5) }}>
              Invite Friends / Earn Commission for 4 Levels!
            </p>
            <p className="mx-auto mt-1.5 w-fit whitespace-normal break-words rounded-full bg-white/75 px-3 py-1 text-center text-[11px] font-bold leading-snug text-[#0d2b52] shadow-sm backdrop-blur-sm">
              বন্ধুদের যোগ করুন — ৪ লেভেল পর্যন্ত কমিশন পান, সম্পূর্ণ ফ্রি
            </p>
          </div>
        </div>

        {/* Desktop: labels | tree | commission cards */}
        <div className="relative mt-2 hidden lg:grid lg:grid-cols-[150px_minmax(0,1fr)_215px] lg:items-start lg:gap-3">
          <div className="relative z-10">
            {[1, 2, 3, 4].map((l, i) => (
              <div key={l} className="absolute left-0 right-0" style={{ top: [218, 330, 402, 468][i] }}>
                <LevelLabel level={l} delayS={0.2 + i * 0.18} />
              </div>
            ))}
          </div>
          <div className="relative">
            <TreeBackdrop />
            <div className="relative px-2 pb-2 pt-1"><HeroTree avatarSize={76} clusterSize={40} /></div>
          </div>
          <div className="relative z-10 flex flex-col gap-2 pt-[196px]">
            {[1, 2, 3, 4].map((l) => <CommissionCard key={l} level={l} rate={rates[l - 1]} live={live} delayS={0.3 + (l - 1) * 0.45} />)}
          </div>
        </div>

        {/* Phone / tablet: tree full width, cards 2×2 below */}
        <div className="relative mt-1 lg:hidden">
          <TreeBackdrop />
          <div className="relative px-1 pb-1 pt-1">
            <HeroTree avatarSize={52} clusterSize={27} />
          </div>
          <div className="relative z-10 mt-3 grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((l) => <LevelLabel key={l} level={l} delayS={0.2 + (l - 1) * 0.15} />)}
          </div>
          <div className="relative z-10 mt-2 grid grid-cols-2 gap-2">
            {[1, 2, 3, 4].map((l) => <CommissionCard key={l} level={l} rate={rates[l - 1]} compact live={live} delayS={0.3 + (l - 1) * 0.45} />)}
          </div>
        </div>

        <WoodenSign />
        <BottomStrip />
        <p className="relative z-10 mx-auto mt-3 max-w-2xl rounded-xl bg-white/65 px-3 py-2 text-center text-[11px] font-semibold leading-relaxed text-[#263238] shadow-sm backdrop-blur-sm">
          টিম মেম্বারের অর্ডার ডেলিভারি সম্পন্ন হলে ডেলিভারি চার্জ বাদে প্রোডাক্টের দামের উপর
          Level 1-এ {fmtRate(rates[0])}, Level 2-এ {fmtRate(rates[1])}, Level 3-এ {fmtRate(rates[2])},
          Level 4-এ {fmtRate(rates[3])} কমিশন ওয়ালেটে জমা হয়। আয় আসল বিক্রির উপর নির্ভর করে।
        </p>
      </div>
    </section>
  );
}

/* ---------------- Dashboard (reference image 2, real data) ---------------- */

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
      className={`rtp-root ${live ? "rtp-live" : ""} overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-md`}>
      <PremiumStyles />
      <div className="rtp-shine flex flex-wrap items-center gap-3 border-b border-sky-100 bg-gradient-to-r from-sky-100 via-sky-50 to-amber-50 px-4 py-3.5 sm:px-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: "linear-gradient(150deg,#1e88e5,#0d47a1)" }}>
          <Network className="rtp-bounce h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-extrabold text-[#0d2b52] sm:text-xl">Referral Tree Dashboard</h2>
          <p className="text-[11px] text-muted-foreground sm:text-xs">আপনার রেফারেল নেটওয়ার্ক ও কমিশন — আসল তথ্য, লাইভ</p>
        </div>
        <span className="ml-auto hidden items-center gap-2 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-[#0d2b52] ring-1 ring-sky-100 sm:inline-flex">
          <PersonAvatar variant={0} size={26} ring="#ff8f00" /> {myName}
        </span>
      </div>

      <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Tree panel */}
        <div className="relative overflow-hidden rounded-2xl ring-1 ring-sky-100"
          style={{ background: "linear-gradient(180deg,#7ec8f7 0%,#b3e5fc 28%,#e1f5fe 54%,#d7f0d2 80%,#a5d6a7 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.8), 0 14px 30px rgba(13,71,161,.18)" }}>
          <Clouds />
          <Sparkles />
          <div className="relative px-2.5 pb-4 pt-3 sm:px-4">
            <div className="relative z-20 flex items-start justify-between gap-2">
              <div className="rtp-shine rounded-xl px-3 py-2 text-white shadow-lg ring-1 ring-white/40" style={{ background: "linear-gradient(150deg,#1565c0,#0d47a1 60%,#082f66)" }}>
                <p className="flex items-center gap-1.5 text-[10px] font-bold leading-tight sm:text-[11px]">
                  <Users className="h-4 w-4 shrink-0" /> Total Direct Referrals (Level 1)
                </p>
                <p className="mt-0.5 text-center text-2xl font-extrabold leading-none text-amber-300 sm:text-3xl">{fmtNum(Math.round(directShown))}</p>
              </div>
              <p className="rounded-lg bg-white/85 px-2 py-1 text-right text-[10px] font-bold leading-snug text-[#0d2b52] shadow sm:text-[11px]">
                মোট নেটওয়ার্ক: {fmtNum(Math.round(totalMembersShown))} জন
              </p>
            </div>

            <div className="relative mt-1">
              <TreeBackdrop />
              <div className="relative z-10 flex flex-col items-center px-1 pb-1 pt-1">
                <CoinFlow />
                <YouBadge name={myName} size={72} />
                <svg viewBox="0 0 500 30" className="w-full max-w-[540px]" aria-hidden="true">
                  <path d="M250 0 V8 M50 30 V14 Q50 8 58 8 H442 Q450 8 450 14 V30 M150 30 V8 M250 30 V8 M350 30 V8"
                    stroke="#f9a825" strokeWidth="5" fill="none" strokeLinecap="round" />
                  <path className="rtp-flow" d="M250 0 V8 M50 30 V14 Q50 8 58 8 H442 Q450 8 450 14 V30 M150 30 V8 M250 30 V8 M350 30 V8"
                    stroke="#fff8e1" strokeWidth="2.2" strokeDasharray="2 10" fill="none" strokeLinecap="round" />
                </svg>
                {/* Level 1 real members + inviting empty slots */}
                <div className="grid w-full max-w-[540px] justify-items-center gap-1" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
                  {l1Shown.map((m, i) => (
                    <div key={i} className="rtp-pop flex w-full min-w-0 flex-col items-center" style={delay(0.15 + i * 0.12)}>
                      <InitialAvatar name={m.shop_name || m.name} size={52} ring={LEVEL_COLORS[0]} />
                      <p className="mt-1 w-full self-stretch truncate text-center text-[10px] font-bold text-[#0d2b52]">{m.shop_name || m.name}</p>
                      <span className="rtp-pulse mt-0.5 rounded-md border border-green-600 bg-gradient-to-b from-white to-green-50 px-1.5 py-0.5 text-center text-[10px] font-extrabold leading-tight text-green-800 shadow-sm" style={delay(i * 0.3)}>
                        {fmtNum(m.joined_count ?? 0)}<span className="block text-[8px] font-bold">Joined</span>
                      </span>
                    </div>
                  ))}
                  {Array.from({ length: emptySlots }).map((_, i) => (
                    <div key={`e${i}`} className="rtp-pop flex w-full min-w-0 flex-col items-center" style={delay(0.15 + (l1Shown.length + i) * 0.12)}>
                      <span className="rtp-invite inline-flex items-center justify-center rounded-full border-[3px] border-dashed border-[#1565c0]/60 bg-white/70 text-[#1565c0]"
                        style={{ width: 52, height: 52, ...delay(i * 0.35) }} title="খালি জায়গা — বন্ধুকে যোগ করুন">
                        <Plus className="h-5 w-5" />
                      </span>
                      <p className="mt-1 w-full self-stretch truncate text-center text-[10px] font-semibold text-[#37474f]">খালি</p>
                      <span className="mt-0.5 rounded-md border border-dashed border-slate-400 bg-white/80 px-1.5 py-0.5 text-center text-[9px] font-bold leading-tight text-slate-500">
                        যোগ করুন
                      </span>
                    </div>
                  ))}
                </div>
                {direct > 5 && (
                  <p className="mt-1.5 rounded-full bg-[#0d2b52] px-3 py-0.5 text-[11px] font-bold text-white shadow">
                    আরও {fmtNum(direct - 5)} জন Level 1 মেম্বার
                  </p>
                )}

                {/* Levels 2–4 real clusters */}
                {([2, 3, 4] as const).map((level) => {
                  const list = byLevel(level);
                  const shown = list.slice(0, 15);
                  return (
                    <div key={level} className="mt-2.5 w-full max-w-[540px]">
                      <div className="flex items-center gap-2">
                        <LevelLabel level={level} className="w-[86px] shrink-0 sm:w-[104px]" delayS={0.25 + (level - 2) * 0.2} />
                        <span className="h-0 flex-1 border-t-2 border-dashed" style={{ borderColor: LEVEL_COLORS[level - 1] }} />
                        <span className="shrink-0 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-extrabold shadow" style={{ color: LEVEL_COLORS[level - 1] }}>
                          {fmtNum(levelRow(level).members)} জন
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 pl-[94px] sm:pl-[112px]">
                        {shown.length ? shown.map((m, i) => (
                          <span key={i} className="rtp-pop inline-block rounded-full" style={delay(0.35 + (level - 2) * 0.22 + i * 0.05)}>
                            <InitialAvatar name={m.shop_name || m.name} size={level === 4 ? 30 : 36} ring={LEVEL_COLORS[level - 1]} />
                          </span>
                        )) : (
                          <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-slate-500 shadow-sm">
                            এখনো কেউ নেই — টিম বাড়লেই এখানে দেখা যাবে
                          </span>
                        )}
                        {list.length > shown.length && (
                          <span className="rounded-full px-2 py-1 text-[11px] font-extrabold text-white shadow" style={{ background: LEVEL_COLORS[level - 1] }}>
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
              <p className="relative z-10 mx-auto mt-3 max-w-md rounded-xl bg-white/90 px-3 py-2 text-center text-xs font-semibold leading-relaxed text-[#37474f] shadow">
                আপনার টিম এখনো খালি। উপরের রেফারেল লিংক বা সেলার কোড শেয়ার করে প্রথম মেম্বার যোগ করুন — সম্পূর্ণ ফ্রি।
              </p>
            )}
          </div>
        </div>

        {/* Commission summary */}
        <div className="flex flex-col gap-3">
          <div className="rtp-shine overflow-hidden rounded-2xl shadow-md ring-1 ring-sky-100" style={delay(0.4)}>
            <p className="flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold text-white" style={{ background: "linear-gradient(140deg,#16407c,#0d2b52 60%,#081c38)" }}>
              <Star className="rtp-bounce h-5 w-5 fill-amber-400 text-amber-400" /> Commission Summary
            </p>
            <div className="bg-gradient-to-b from-white to-amber-50 px-4 py-3 text-center">
              <p className="text-xs font-bold text-slate-600">Total Commission Earned</p>
              <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-extrabold text-green-700">
                <Wallet className="rtp-bounce h-8 w-8 text-amber-500" style={delay(0.3)} /> {fmtTk(totalCommissionShown)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">ডেলিভারি সম্পন্ন অর্ডার থেকে ওয়ালেটে জমা</p>
            </div>
          </div>

          <div className="rtp-shine rounded-2xl border border-sky-100 bg-gradient-to-b from-white to-sky-50 px-4 py-3 shadow-sm" style={delay(1.1)}>
            <p className="text-sm font-extrabold text-[#0d2b52]">Level-wise Commission</p>
            <ul className="mt-2 space-y-2">
              {[1, 2, 3, 4].map((l) => (
                <li key={l} className="flex items-center gap-2 text-sm">
                  <span className="rtp-pulse h-3 w-3 shrink-0 rounded-full shadow" style={{ background: LEVEL_COLORS[l - 1], ...delay((l - 1) * 0.35) }} />
                  <span className="min-w-0 flex-1 font-semibold text-slate-700">
                    Level {l} ({fmtRate(rates[l - 1])})
                    <span className="block text-[10px] font-medium text-muted-foreground">{fmtNum(levelRow(l).members)} জন মেম্বার</span>
                  </span>
                  <span className="font-extrabold" style={{ color: LEVEL_COLORS[l - 1] }}>{fmtTk(levelCommissionShown[l - 1])}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rtp-shine rounded-2xl border border-green-200 bg-gradient-to-b from-green-50 to-green-100 px-4 py-3 text-center shadow-sm" style={delay(1.8)}>
            <p className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-green-900">
              <CheckCircle2 className="h-4 w-4 text-green-600" /> Total Network Members
            </p>
            <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-extrabold text-green-700">
              <Users className="rtp-bounce h-7 w-7 text-[#1565c0]" /> {fmtNum(Math.round(totalMembersShown))}
            </p>
          </div>
        </div>
      </div>

      {/* Detailed referral tree table */}
      <div className="px-3 pb-4 sm:px-4">
        <div className="overflow-hidden rounded-2xl border border-sky-100">
          <p className="rtp-shine flex items-center gap-2 bg-gradient-to-r from-sky-100 to-amber-50 px-3 py-2.5 text-sm font-extrabold text-[#0d2b52] sm:px-4" style={delay(2.2)}>
            <ListTree className="h-5 w-5 text-[#1565c0]" /> Detailed Referral Tree
            <span className="ml-auto text-[10px] font-semibold text-muted-foreground">সব সময়ের আসল হিসাব</span>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-[10px] sm:min-w-[520px] sm:text-sm">
              <colgroup><col style={{width:"15%"}}/><col style={{width:"20%"}}/><col style={{width:"14%"}}/><col style={{width:"11%"}}/><col style={{width:"16%"}}/><col style={{width:"24%"}}/></colgroup>
              <thead>
                <tr className="border-b border-sky-100 text-[9px] uppercase tracking-normal text-slate-500 sm:text-[11px] sm:tracking-wide">
                  <th className="px-1 py-2 font-bold sm:px-3">Level</th>
                  <th className="px-1 py-2 font-bold sm:px-2">Referrer</th>
                  <th className="px-1 py-2 font-bold sm:px-2">Joined<span className="hidden sm:inline"> Members</span></th>
                  <th className="px-1 py-2 font-bold sm:px-2"><span className="hidden sm:inline">Commission </span>Rate</th>
                  <th className="px-1 py-2 font-bold sm:px-2"><span className="hidden sm:inline">Commission </span>Amount</th>
                  <th className="px-1 py-2 text-right font-bold sm:px-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {referrers.map((r, i) => (
                  <Fragment key={i}>
                    <tr className="rtp-row border-b border-sky-50" style={delay(0.2 + i * 0.1)}>
                      <td className="px-1 py-2.5 sm:px-3">
                        <span className="flex items-center gap-1 font-bold leading-tight text-slate-700 sm:gap-1.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: LEVEL_COLORS[r.level - 1] }} />
                          Level {r.level}
                          <span className="hidden font-medium text-muted-foreground sm:inline">
                            {r.level === 1 ? "(Your Referrals)" : `(From Level ${r.level - 1})`}
                          </span>
                        </span>
                      </td>
                      <td className="truncate px-1 py-2.5 font-semibold text-slate-700 sm:px-2">
                        {r.level === 1 ? `You (${r.referrer_name})` : r.referrer_name}
                      </td>
                      <td className="px-1 py-2.5 font-semibold sm:px-2">{fmtNum(r.joined_members)}<span className="hidden sm:inline"> {r.joined_members === 1 ? "Member" : "Members"}</span></td>
                      <td className="px-1 py-2.5 font-semibold sm:px-2">{fmtRate(rates[r.level - 1])}</td>
                      <td className="px-1 py-2.5 font-extrabold text-green-700 sm:px-2">{fmtTk(r.commission_amount)}</td>
                      <td className="px-1 py-2.5 text-right sm:px-3">
                        <button type="button" onClick={() => setOpenRow(openRow === i ? null : i)}
                          className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg bg-[#1565c0] px-1.5 py-1.5 text-[10px] sm:text-[11px] font-bold text-white shadow-sm hover:opacity-90 sm:px-2.5">
                          <span className="hidden sm:inline">View&nbsp;</span>Details <ChevronDown className={`h-3 w-3 shrink-0 transition-transform sm:h-3.5 sm:w-3.5 ${openRow === i ? "rotate-180" : ""}`} />
                        </button>
                      </td>
                    </tr>
                    {openRow === i && (
                      <tr className="border-b border-sky-50 bg-sky-50/60">
                        <td colSpan={6} className="px-3 py-2.5">
                          {byLevel(r.level).length ? (
                            <span className="flex flex-wrap gap-1.5">
                              {byLevel(r.level).slice(0, 30).map((m, j) => (
                                <span key={j} className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-sky-100">
                                  {m.shop_name || m.name} • ডেলিভার্ড {fmtNum(m.delivered_orders)}
                                </span>
                              ))}
                              {byLevel(r.level).length > 30 && (
                                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-sky-100">
                                  +{fmtNum(byLevel(r.level).length - 30)} জন আরও
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-500">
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
          <p className="bg-white px-3 py-2 text-[10px] leading-relaxed text-muted-foreground sm:px-4">
            কমিশন শুধু ডেলিভারি সম্পন্ন অর্ডারে, ডেলিভারি চার্জ বাদে হিসাব হয়। বাতিল/রিটার্ন হলে সমন্বয় হয়ে যায়।
          </p>
        </div>
      </div>
    </section>
  );
}
