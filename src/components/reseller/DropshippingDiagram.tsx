/**
 * Dropshipping model diagrams (owner request 2026-12-17) — original
 * SVG/CSS recreation in MegaMultiShop orange branding with Bangla
 * labels and ৳ coins. No third-party artwork or logo.
 *
 * variant "wide":   full flow for /reseller-program how-it-works.
 * variant "square": compact 1-2-3 cycle for /become-reseller.
 */

const INK = "#263238";
const ORANGE = "#FF5722";
const PEACH = "#FFE3D3";
const CREAM = "#FFF7F2";

function CustomerIcon({ className = "h-14 w-14 sm:h-20 sm:w-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} role="img" aria-label="কাস্টমার">
      <circle cx="42" cy="20" r="10" fill={INK} />
      <path d="M42 32c-9 0-14 6-14 15v14h7V47h3v34h8V58h4v23h8V47h3v12l12-6-3-6-9 5c-2-12-8-20-19-20z" fill={ORANGE} />
      <rect x="66" y="34" width="13" height="22" rx="2.5" fill={INK} transform="rotate(14 72 45)" />
      <rect x="69" y="38" width="7" height="12" rx="1" fill="#fff" transform="rotate(14 72 45)" />
      <path d="M30 86h16M52 86h14" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function ShopIcon({ className = "h-14 w-14 sm:h-20 sm:w-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} role="img" aria-label="রিসেলারের শপ">
      <path d="M14 34l5-16h58l5 16c0 6-4 9-9 9s-8-3-9-7c-1 4-4 7-9 7s-8-3-9-7c-1 4-4 7-9 7s-8-3-9-7c-1 4-5 7-9 7s-5-3-5-9z" fill={ORANGE} />
      <path d="M25 18l3 18M40 18l2 18M56 18l-2 18M71 18l-3 18" stroke="#fff" strokeWidth="4" />
      <rect x="20" y="46" width="56" height="38" fill={CREAM} stroke={INK} strokeWidth="3" />
      <rect x="41" y="56" width="15" height="28" fill={ORANGE} stroke={INK} strokeWidth="3" />
      <rect x="25" y="54" width="11" height="14" fill={PEACH} stroke={INK} strokeWidth="2.5" />
      <rect x="61" y="54" width="11" height="14" fill={PEACH} stroke={INK} strokeWidth="2.5" />
    </svg>
  );
}

function WarehouseIcon({ className = "h-14 w-14 sm:h-20 sm:w-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} role="img" aria-label="MegaMultiShop গুদাম">
      <path d="M8 38L48 14l40 24z" fill={INK} />
      <rect x="14" y="38" width="68" height="46" fill={CREAM} stroke={INK} strokeWidth="3" />
      <rect x="20" y="48" width="13" height="36" fill={INK} />
      <rect x="41" y="48" width="14" height="36" fill={ORANGE} stroke={INK} strokeWidth="2.5" />
      <rect x="63" y="48" width="13" height="36" fill={INK} />
      <path d="M41 58h14M41 68h14" stroke="#fff" strokeWidth="3" />
    </svg>
  );
}

function TruckIcon({ className = "h-10 w-16 sm:h-12 sm:w-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 72" className={className} role="img" aria-label="ডেলিভারি">
      <rect x="6" y="10" width="62" height="42" rx="4" fill="#fff" stroke={INK} strokeWidth="3" />
      <path d="M68 24h22l16 16v12H68z" fill={PEACH} stroke={INK} strokeWidth="3" />
      <path d="M76 28h12l10 10H76z" fill={INK} />
      <rect x="16" y="20" width="18" height="18" fill={ORANGE} />
      <rect x="38" y="20" width="18" height="18" fill={PEACH} stroke={INK} strokeWidth="2" />
      <circle cx="28" cy="56" r="8" fill={INK} /><circle cx="28" cy="56" r="3.5" fill="#fff" />
      <circle cx="88" cy="56" r="8" fill={INK} /><circle cx="88" cy="56" r="3.5" fill="#fff" />
    </svg>
  );
}

function TakaCoin() {
  return (
    <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#263238] bg-white text-base font-extrabold text-[#FF5722] shadow sm:h-11 sm:w-11 sm:text-lg">
      ৳
    </span>
  );
}

function FlowArrow() {
  return (
    <div className="flex min-w-0 flex-1 items-center" aria-hidden>
      <span className="h-0 flex-1 border-t-[3px] border-dotted border-[#263238]/50" />
      <TakaCoin />
      <span className="h-0 flex-1 border-t-[3px] border-dotted border-[#263238]/50" />
      <span className="h-0 w-0 border-y-[6px] border-l-[9px] border-y-transparent border-l-[#263238]" />
    </div>
  );
}

function Node({
  icon,
  title,
  sub,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
}) {
  return (
    <div className="flex w-[24%] shrink-0 flex-col items-center text-center sm:w-auto">
      <div className="flex items-center justify-center rounded-3xl bg-[#FFF1E8] p-2 sm:p-4">
        {icon}
      </div>
      <p className="mt-2 font-display text-sm font-extrabold leading-tight text-[#263238] sm:text-lg">
        {title}
      </p>
      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground sm:text-sm">{sub}</p>
    </div>
  );
}

export function DropshippingDiagramWide() {
  return (
    <figure className="overflow-hidden rounded-3xl border border-orange-100 bg-[linear-gradient(135deg,#FFF7F2,#FFEDE3)] p-4 shadow-card sm:p-7">
      <figcaption className="text-center font-display text-lg font-extrabold text-[#263238] sm:text-2xl">
        ড্রপশিপিং কিভাবে কাজ করে?
      </figcaption>
      <div className="mt-5 flex items-start justify-between gap-1 sm:gap-3">
        <Node icon={<CustomerIcon />} title="কাস্টমার" sub="আপনার শপ থেকে অর্ডার করেন" />
        <div className="mt-8 flex-1 sm:mt-12"><FlowArrow /></div>
        <Node icon={<ShopIcon />} title="রিসেলার" sub="আপনার শপ — স্টক রাখতে হয় না" />
        <div className="mt-8 flex-1 sm:mt-12"><FlowArrow /></div>
        <Node icon={<WarehouseIcon />} title="গুদাম" sub="সাপ্লায়ার প্যাকেজিং করে" />
      </div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-dashed border-[#FF5722]/40 bg-white/80 px-4 py-3">
        <TruckIcon />
        <p className="text-[13px] leading-relaxed text-[#263238] sm:text-sm">
          <span className="font-bold text-[#e64a19]">MegaMultiShop থেকে ডেলিভারি সরাসরি কাস্টমারের কাছে</span>{" "}
          — ক্যাশ অন ডেলিভারিতে টাকা উঠলে আপনার লাভ ওয়ালেটে জমা হয়।
        </p>
        <span className="ml-auto hidden shrink-0 text-2xl text-[#FF5722] sm:block" aria-hidden>↩</span>
      </div>
    </figure>
  );
}

const squareSteps = [
  { n: "১", icon: <CustomerIcon className="h-12 w-12" />, title: "কাস্টমার অর্ডার করেন", sub: "আপনার শপের লিংক থেকে" },
  { n: "২", icon: <ShopIcon className="h-12 w-12" />, title: "রিসেলার বিক্রি করেন", sub: "স্টক ছাড়াই, নিজের দামে — লাভ আপনার" },
  { n: "৩", icon: <WarehouseIcon className="h-12 w-12" />, title: "গুদাম থেকে ডেলিভারি", sub: "MegaMultiShop প্যাকেজিং ও ডেলিভারি করে" },
];

export function DropshippingDiagramSquare() {
  return (
    <figure className="overflow-hidden rounded-3xl border border-orange-100 bg-[linear-gradient(160deg,#FFF7F2,#FFEDE3)] p-5 shadow-card">
      <figcaption className="text-center font-display text-base font-extrabold tracking-wide text-[#263238] sm:text-lg">
        ড্রপশিপিং মডেল
      </figcaption>
      <div className="relative mt-4 space-y-4">
        <span className="absolute bottom-6 left-[52px] top-6 border-l-[3px] border-dashed border-[#FF5722]/40" aria-hidden />
        {squareSteps.map((s) => (
          <div key={s.n} className="relative flex items-center gap-3">
            <span className="z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FF5722] text-sm font-extrabold text-white shadow">
              {s.n}
            </span>
            <span className="flex shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm">
              {s.icon}
            </span>
            <span className="min-w-0">
              <span className="block font-display text-sm font-bold leading-tight text-[#263238] sm:text-base">
                {s.title}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground sm:text-[13px]">
                {s.sub}
              </span>
            </span>
            {s.n !== "৩" && (
              <span className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#263238] bg-white text-sm font-extrabold text-[#FF5722]">
                ৳
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-xl bg-white/80 px-3 py-2 text-center text-xs leading-relaxed text-muted-foreground">
        ডেলিভারি সম্পন্ন হলে লাভ <span className="font-bold text-[#e64a19]">৳ ওয়ালেটে</span> জমা হয়
      </p>
    </figure>
  );
}
