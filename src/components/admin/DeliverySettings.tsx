import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Search, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  fetchDeliveryConfigAdmin,
  type DeliveryDistrict,
  type DeliveryZone,
} from "@/lib/delivery";

const db = supabase as any;

/**
 * Step 12: admin delivery settings — zones (charge + ETA window) and
 * district → zone assignment. Everything saved here is what Checkout
 * charges and quotes, live: no deploy needed. If the delivery tables
 * do not exist yet (migration 20261208330000 not applied) this tab
 * says so instead of breaking, and checkout keeps the legacy
 * built-in ৳70 / ৳100 / ৳120 behaviour.
 */
export default function DeliverySettings() {
  const [zones, setZones] = useState<DeliveryZone[] | null>(null);
  const [districts, setDistricts] = useState<DeliveryDistrict[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [districtQuery, setDistrictQuery] = useState("");
  const [newZone, setNewZone] = useState({ name: "", nameEn: "", charge: "150", etaMin: "3", etaMax: "5", cityKey: "outside-dhaka" });
  const [adding, setAdding] = useState(false);

  const load = async () => {
    const cfg = await fetchDeliveryConfigAdmin();
    if (!cfg) {
      setLoadFailed(true);
      setZones([]);
      return;
    }
    setZones(cfg.zones);
    setDistricts(cfg.districts);
  };

  useEffect(() => {
    load();
  }, []);

  const patchZone = (id: string, patch: Partial<DeliveryZone>) =>
    setZones((prev) => (prev || []).map((z) => (z.id === id ? { ...z, ...patch } : z)));

  const saveZone = async (zone: DeliveryZone) => {
    if (!zone.name.trim()) return toast.error("জোনের নাম লিখুন");
    if (!(zone.charge >= 0)) return toast.error("ডেলিভারি চার্জ সঠিকভাবে লিখুন");
    if (zone.etaMinDays < 0 || zone.etaMaxDays < zone.etaMinDays)
      return toast.error("ETA দিন ঠিক করুন (সর্বোচ্চ ≥ সর্বনিম্ন)");
    const { error } = await db
      .from("delivery_zones")
      .update({
        name: zone.name.trim(),
        name_en: zone.nameEn?.trim() || null,
        city_key: zone.cityKey,
        charge: zone.charge,
        eta_min_days: zone.etaMinDays,
        eta_max_days: zone.etaMaxDays,
        is_active: zone.isActive,
        sort_order: zone.sortOrder,
      })
      .eq("id", zone.id);
    if (error) return toast.error(error.message);
    toast.success(`"${zone.name}" জোন সংরক্ষিত হয়েছে`);
  };

  const addZone = async () => {
    const charge = Number(newZone.charge);
    const etaMin = Number(newZone.etaMin);
    const etaMax = Number(newZone.etaMax);
    if (!newZone.name.trim()) return toast.error("জোনের নাম লিখুন");
    if (!Number.isFinite(charge) || charge < 0) return toast.error("ডেলিভারি চার্জ সঠিকভাবে লিখুন");
    if (!Number.isFinite(etaMin) || !Number.isFinite(etaMax) || etaMin < 0 || etaMax < etaMin)
      return toast.error("ETA দিন ঠিক করুন (সর্বোচ্চ ≥ সর্বনিম্ন)");
    setAdding(true);
    const { error } = await db.from("delivery_zones").insert({
      name: newZone.name.trim(),
      name_en: newZone.nameEn.trim() || null,
      city_key: newZone.cityKey,
      charge,
      eta_min_days: etaMin,
      eta_max_days: etaMax,
      sort_order: (zones?.length || 0) + 1,
    });
    setAdding(false);
    if (error) return toast.error(error.message);
    setNewZone({ name: "", nameEn: "", charge: "150", etaMin: "3", etaMax: "5", cityKey: "outside-dhaka" });
    toast.success("নতুন জোন যোগ হয়েছে");
    load();
  };

  const assignDistrict = async (district: DeliveryDistrict, zoneId: string) => {
    const { error } = await db
      .from("delivery_districts")
      .update({ zone_id: zoneId || null })
      .eq("id", district.id);
    if (error) return toast.error(error.message);
    setDistricts((prev) =>
      prev.map((d) => (d.id === district.id ? { ...d, zoneId: zoneId || null } : d))
    );
    toast.success(`${district.name} — জোন আপডেট হয়েছে`);
  };

  const filteredDistricts = useMemo(() => {
    const q = districtQuery.trim().toLowerCase();
    if (!q) return districts;
    return districts.filter(
      (d) => d.name.toLowerCase().includes(q) || (d.nameBn || "").includes(districtQuery.trim())
    );
  }, [districts, districtQuery]);

  if (zones === null) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        ডেলিভারি জোন টেবিল এখনো তৈরি হয়নি — মাইগ্রেশন{" "}
        <span className="font-mono text-foreground">20261208330000_delivery.sql</span>{" "}
        প্রয়োগ হলে এই ট্যাব চালু হবে। ততক্ষণ চেকআউটে বিল্ট-ইন নিয়মে (ঢাকা সিটি ৳৭০ / সাব ঢাকা ৳১০০ / বাইরে ৳১২০) চার্জ হচ্ছে।
      </div>
    );
  }

  const inputCls =
    "w-full min-w-0 rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-base font-display font-bold text-foreground sm:text-lg">
          <Truck className="h-5 w-5 text-primary" /> Delivery Zones & Districts
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          জোনের চার্জ ও আনুমানিক ডেলিভারি সময় (ETA) চেকআউটে সরাসরি প্রযোজ্য হয়। ETA একটি আনুমানিক
          ধারণা — কাস্টমারকে কখনো নিশ্চিত প্রতিশ্রুতি হিসেবে দেখানো হয় না।
        </p>
      </div>

      {/* Zones */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-foreground">ডেলিভারি জোন ({zones.length})</h3>
        {zones.map((zone) => (
          <div key={zone.id} className="rounded-lg border border-border bg-card p-3 sm:p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <label className="col-span-2 block sm:col-span-1">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">জোনের নাম</span>
                <input value={zone.name} onChange={(e) => patchZone(zone.id, { name: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">English</span>
                <input value={zone.nameEn || ""} onChange={(e) => patchZone(zone.id, { nameEn: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">চার্জ (৳)</span>
                <input type="number" min="0" value={zone.charge}
                  onChange={(e) => patchZone(zone.id, { charge: Number(e.target.value) })} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">ETA দিন (থেকে–পর্যন্ত)</span>
                <span className="flex items-center gap-1">
                  <input type="number" min="0" value={zone.etaMinDays}
                    onChange={(e) => patchZone(zone.id, { etaMinDays: Number(e.target.value) })} className={inputCls} />
                  <span className="text-muted-foreground">–</span>
                  <input type="number" min="0" value={zone.etaMaxDays}
                    onChange={(e) => patchZone(zone.id, { etaMaxDays: Number(e.target.value) })} className={inputCls} />
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">City Key (পুরনো হিসাব)</span>
                <select value={zone.cityKey}
                  onChange={(e) => patchZone(zone.id, { cityKey: e.target.value as DeliveryZone["cityKey"] })}
                  className={inputCls}>
                  <option value="dhaka">dhaka</option>
                  <option value="outside-dhaka">outside-dhaka</option>
                </select>
              </label>
              <div className="flex items-end gap-2 pb-0.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <input type="checkbox" checked={zone.isActive}
                    onChange={(e) => patchZone(zone.id, { isActive: e.target.checked })}
                    className="h-4 w-4 accent-primary" />
                  চালু
                </label>
                <button onClick={() => saveZone(zone)}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90">
                  Save
                </button>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              এই জোনে {districts.filter((d) => d.zoneId === zone.id).length}টি জেলা আছে
            </p>
          </div>
        ))}

        {/* Add zone */}
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 sm:p-4">
          <p className="mb-2 text-xs font-bold text-foreground">নতুন জোন যোগ করুন</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <input placeholder="নাম (বাংলা)" value={newZone.name}
              onChange={(e) => setNewZone({ ...newZone, name: e.target.value })} className={inputCls} />
            <input placeholder="Name (English)" value={newZone.nameEn}
              onChange={(e) => setNewZone({ ...newZone, nameEn: e.target.value })} className={inputCls} />
            <input placeholder="চার্জ ৳" type="number" min="0" value={newZone.charge}
              onChange={(e) => setNewZone({ ...newZone, charge: e.target.value })} className={inputCls} />
            <span className="flex items-center gap-1">
              <input placeholder="ETA থেকে" type="number" min="0" value={newZone.etaMin}
                onChange={(e) => setNewZone({ ...newZone, etaMin: e.target.value })} className={inputCls} />
              <span className="text-muted-foreground">–</span>
              <input placeholder="পর্যন্ত" type="number" min="0" value={newZone.etaMax}
                onChange={(e) => setNewZone({ ...newZone, etaMax: e.target.value })} className={inputCls} />
            </span>
            <select value={newZone.cityKey}
              onChange={(e) => setNewZone({ ...newZone, cityKey: e.target.value })} className={inputCls}>
              <option value="dhaka">dhaka</option>
              <option value="outside-dhaka">outside-dhaka</option>
            </select>
            <button onClick={addZone} disabled={adding}
              className="inline-flex items-center justify-center gap-1 rounded bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" /> {adding ? "..." : "যোগ করুন"}
            </button>
          </div>
        </div>
      </section>

      {/* Districts */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-foreground">জেলা → জোন ({districts.length}টি জেলা)</h3>
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={districtQuery} onChange={(e) => setDistrictQuery(e.target.value)}
            placeholder="জেলা খুঁজুন..."
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDistricts.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <span className="min-w-0 truncate text-sm text-foreground">
                {d.nameBn ? `${d.nameBn} ` : ""}<span className="text-muted-foreground">({d.name})</span>
              </span>
              <select
                value={d.zoneId || ""}
                onChange={(e) => assignDistrict(d, e.target.value)}
                className="w-32 shrink-0 rounded border border-input bg-background px-1.5 py-1 text-xs text-foreground"
              >
                <option value="">— জোন নেই —</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name} (৳{z.charge})</option>
                ))}
              </select>
            </div>
          ))}
          {filteredDistricts.length === 0 && (
            <p className="text-sm text-muted-foreground">কোনো জেলা পাওয়া যায়নি</p>
          )}
        </div>
      </section>
    </div>
  );
}
