import { COURIER_ZONES, type CourierZoneKey } from "@/lib/delivery";

/**
 * ShopBase-style courier charge block for reseller order forms
 * (owner screenshot 2026-12-15): zone select, editable courier
 * charge with the regular-charge note, advance-taken হ্যাঁ/না radio
 * with its explanation. Address field + comment stay in the parent
 * form; the pink address note is exported for reuse there.
 */

export const ADDRESS_NOTE_BN =
  "কাস্টমার ঠিকানা স্পষ্ট এবং সঠিক করে লিখুন, অস্পষ্ট ঠিকানা দিলে ডেলিভারি লেট হয়।";
export const COURIER_CHARGE_NOTE_BN =
  "রেগুলার চার্জঃ ঢাকা সিটি ৭০ টাকা, সাব ঢাকা ১০০ টাকা এবং ঢাকার বাহিরে ১২০ টাকা।";
export const ADVANCE_NOTE_BN =
  "আপনি যদি ডেলিভারি চার্জ অগ্রিম নিয়ে থাকেন, তাহলে আমরা চার্জ বাদ দিয়ে কাস্টমারের কাছ থেকে শুধু প্রোডাক্টের দাম কালেক্ট করব।";

const pinkNote = "mt-1.5 text-[13px] font-medium leading-relaxed text-pink-600";

export function AddressNote() {
  return <p className={pinkNote}>{ADDRESS_NOTE_BN}</p>;
}

export default function CourierChargeFields({
  zone,
  onZoneChange,
  chargeDraft,
  onChargeChange,
  advance,
  onAdvanceChange,
  inputCls,
}: {
  zone: CourierZoneKey;
  onZoneChange: (z: CourierZoneKey) => void;
  chargeDraft: string;
  onChargeChange: (v: string) => void;
  advance: boolean;
  onAdvanceChange: (v: boolean) => void;
  inputCls: string;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="mb-1 block text-sm font-semibold text-foreground">
          ডেলিভারি এলাকা <span className="text-pink-600">*</span>
        </label>
        <select
          value={zone}
          onChange={(e) => onZoneChange(e.target.value as CourierZoneKey)}
          className={inputCls}
          aria-label="ডেলিভারি এলাকা"
        >
          {COURIER_ZONES.map((z) => (
            <option key={z.key} value={z.key}>
              {z.name} (৳{z.charge})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-semibold text-foreground">
          কুরিয়ার চার্জ <span className="text-pink-600">*</span>
        </label>
        <input
          value={chargeDraft}
          onChange={(e) => onChargeChange(e.target.value.replace(/[^\d.]/g, ""))}
          className={inputCls}
          inputMode="decimal"
          aria-label="কুরিয়ার চার্জ"
        />
        <p className={pinkNote}>{COURIER_CHARGE_NOTE_BN}</p>
      </div>

      <div>
        <span className="mb-1 block text-sm font-semibold text-foreground">
          চার্জ অগ্রিম নিয়েছেন? <span className="text-pink-600">*</span>
        </span>
        <div className="flex items-center gap-5" role="radiogroup" aria-label="চার্জ অগ্রিম নিয়েছেন?">
          {[
            { value: true, label: "হ্যাঁ" },
            { value: false, label: "না" },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              role="radio"
              aria-checked={advance === opt.value}
              onClick={() => onAdvanceChange(opt.value)}
              className="flex min-h-[44px] items-center gap-2 text-base font-medium text-foreground"
            >
              <span
                className={`grid h-7 w-7 place-items-center rounded-full border-2 ${
                  advance === opt.value ? "border-green-600" : "border-muted-foreground/50"
                }`}
              >
                {advance === opt.value && <span className="h-3.5 w-3.5 rounded-full bg-green-600" />}
              </span>
              {opt.label}
            </button>
          ))}
        </div>
        <p className={pinkNote}>{ADVANCE_NOTE_BN}</p>
      </div>
    </div>
  );
}
