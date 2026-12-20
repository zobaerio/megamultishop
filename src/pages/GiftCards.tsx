import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Gift, Loader2, Search, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";
import { useAuth } from "@/context/AuthContext";
import { getPaymentSettings, type PaymentSettings } from "@/lib/siteSettings";
import {
  fetchMyGiftCards,
  purchaseGiftCard,
  quoteGiftCard,
  type GiftCard,
  type GiftCardQuote,
} from "@/lib/enterprise";

const PRESET_AMOUNTS = [500, 1000, 2000, 5000];

const CARD_STATUS_LABELS: Record<GiftCard["status"], string> = {
  pending_payment: "পেমেন্ট যাচাই বাকি",
  active: "চালু আছে",
  deactivated: "বন্ধ",
};

/**
 * Step 16 gift cards. Buying is a MANUAL-payment flow, exactly like a
 * prepaid order: the customer sends money by bKash/Nagad/bank, submits
 * the TrxID, and the card is created with ZERO balance. An admin
 * verifies the payment and activates the card — only then can it be
 * spent at checkout. The copy below never promises instant activation.
 */
export default function GiftCards() {
  const { user } = useAuth();
  const [paySettings, setPaySettings] = useState<PaymentSettings | null>(null);
  const [myCards, setMyCards] = useState<GiftCard[]>([]);
  const [amount, setAmount] = useState<number>(1000);
  const [customAmount, setCustomAmount] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [message, setMessage] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"bkash" | "nagad" | "bank">("bkash");
  const [txnId, setTxnId] = useState("");
  const [senderNumber, setSenderNumber] = useState("");
  const [buying, setBuying] = useState(false);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [checkCode, setCheckCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [quote, setQuote] = useState<GiftCardQuote | null>(null);

  const loadMine = useCallback(async () => {
    if (user) setMyCards(await fetchMyGiftCards(user.id));
  }, [user]);

  useEffect(() => {
    getPaymentSettings().then(setPaySettings);
    loadMine();
  }, [loadMine]);

  const effectiveAmount = customAmount ? Number(customAmount) || 0 : amount;

  const handleBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBuying(true);
    try {
      const code = await purchaseGiftCard({
        amount: effectiveAmount,
        recipientName,
        recipientPhone,
        message,
        paymentMethod,
        txnId,
        senderNumber,
      });
      setIssuedCode(code);
      setTxnId("");
      setSenderNumber("");
      toast.success("গিফট কার্ডের অনুরোধ তৈরি হয়েছে — পেমেন্ট যাচাই হলে কার্ড চালু হবে");
      loadMine();
    } catch (err: any) {
      toast.error(err.message || "গিফট কার্ড তৈরি করা যায়নি");
    } finally {
      setBuying(false);
    }
  };

  const handleCheck = async () => {
    if (!checkCode.trim()) return;
    setChecking(true);
    setQuote(null);
    const q = await quoteGiftCard(checkCode);
    setChecking(false);
    if (!q) return toast.error("এখন ব্যালেন্স যাচাই করা যাচ্ছে না");
    setQuote(q);
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="container max-w-3xl py-6">
      <SEO title="Gift Cards — গিফট কার্ড" description="Mega Multi Shop গিফট কার্ড কিনুন প্রিয়জনের জন্য।" path="/gift-cards" />
      <BackButton />
      <h1 className="mb-2 flex items-center gap-2 font-display text-2xl font-bold text-foreground">
        <Gift className="h-6 w-6 text-primary" /> গিফট কার্ড
      </h1>
      <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
        প্রিয়জনের জন্য গিফট কার্ড কিনুন — কার্ডের কোডটি চেকআউটে ব্যবহার করলেই অর্ডারের
        মূল্য থেকে সেই পরিমাণ কমে যাবে। কেনার ধাপ: নিচে পরিমাণ বেছে bKash/Nagad/ব্যাংকে টাকা
        পাঠিয়ে TrxID দিন। <strong className="text-foreground">আমরা পেমেন্ট যাচাই করার পর
        কার্ডটি চালু করব</strong> — তার আগে কার্ডে কোনো ব্যালেন্স থাকবে না।
      </p>

      {issuedCode && (
        <div className="mb-6 rounded-xl border border-success/30 bg-success/10 p-4">
          <p className="text-sm font-semibold text-foreground">আপনার গিফট কার্ডের কোড (সংরক্ষণ করুন):</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-background px-3 py-2 font-mono text-base font-bold tracking-wider text-foreground">
              {issuedCode}
            </code>
            <button
              type="button"
              onClick={() => copyCode(issuedCode)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:border-primary"
            >
              {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
              কপি
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            স্ট্যাটাস: পেমেন্ট যাচাই বাকি। যাচাই শেষ হলে এই কোডেই ব্যালেন্স যোগ হবে —
            নিচে "ব্যালেন্স যাচাই" দিয়ে দেখতে পারবেন।
          </p>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
        {/* Buy */}
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-4 font-display text-base font-bold text-foreground">কার্ড কিনুন</h2>
          {user ? (
            <form onSubmit={handleBuy} className="space-y-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">পরিমাণ (৳)</label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_AMOUNTS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => { setAmount(a); setCustomAmount(""); }}
                      className={`rounded-lg border px-3 py-2 text-sm font-bold ${
                        !customAmount && amount === a
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:border-primary"
                      }`}
                    >
                      ৳{a.toLocaleString("en-IN")}
                    </button>
                  ))}
                  <input
                    type="number"
                    min="0"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="অন্য পরিমাণ"
                    className="w-28 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>
              <input
                type="text" value={recipientName} onChange={(e) => setRecipientName(e.target.value)}
                placeholder="যার জন্য কিনছেন — নাম (ঐচ্ছিক)" maxLength={100}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <input
                type="tel" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="প্রাপকের মোবাইল (ঐচ্ছিক)" maxLength={11}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <textarea
                value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="শুভেচ্ছা বার্তা (ঐচ্ছিক)" rows={2} maxLength={300}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">পেমেন্ট মাধ্যম *</label>
                <div className="space-y-2">
                  {(["bkash", "nagad", "bank"] as const).map((m) => (
                    <button
                      key={m} type="button" onClick={() => setPaymentMethod(m)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left text-sm font-medium ${
                        paymentMethod === m ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"
                      }`}
                    >
                      {m === "bkash" ? "📱 bKash (Send Money)" : m === "nagad" ? "📱 Nagad (Send Money)" : "🏦 Bank Transfer"}
                    </button>
                  ))}
                </div>
                <div className="mt-2 rounded-lg bg-muted/50 p-3 text-sm">
                  {paymentMethod === "bkash" && <p>bKash: <strong>{paySettings?.bkashNumber || "…"}</strong></p>}
                  {paymentMethod === "nagad" && <p>Nagad: <strong>{paySettings?.nagadNumber || "…"}</strong></p>}
                  {paymentMethod === "bank" && (
                    <pre className="whitespace-pre-wrap font-sans text-xs">{paySettings?.bankDetails || "…"}</pre>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    পাঠানোর পরিমাণ: <strong className="text-foreground">৳{effectiveAmount.toLocaleString("en-IN")}</strong>
                  </p>
                </div>
              </div>
              <input
                type="text" value={txnId} onChange={(e) => setTxnId(e.target.value)}
                placeholder="Transaction ID / TrxID *" maxLength={60} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              {paymentMethod !== "bank" && (
                <input
                  type="tel" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="যে নম্বর থেকে পাঠিয়েছেন *" maxLength={11} required
                  className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
              <button
                type="submit" disabled={buying || effectiveAmount <= 0}
                className="w-full rounded-lg bg-gradient-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {buying ? "তৈরি হচ্ছে…" : `৳${effectiveAmount.toLocaleString("en-IN")} এর গিফট কার্ড কিনুন`}
              </button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              গিফট কার্ড কিনতে <Link to="/login" className="font-medium text-primary underline">লগইন করুন</Link> —
              কেনা কার্ডগুলো আপনার অ্যাকাউন্টে সংরক্ষিত থাকবে।
            </p>
          )}
        </section>

        {/* Balance check + my cards */}
        <section className="space-y-6">
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 font-display text-base font-bold text-foreground">ব্যালেন্স যাচাই</h2>
            <div className="flex gap-2">
              <input
                type="text" value={checkCode} onChange={(e) => setCheckCode(e.target.value)}
                placeholder="MMS-XXXX-XXXX-XXXX" maxLength={20}
                className="flex-1 rounded-lg border border-input bg-background px-3 py-2.5 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <button
                type="button" onClick={handleCheck} disabled={checking}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
              >
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                যাচাই
              </button>
            </div>
            {quote && (
              <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                {quote.status === "active" && (
                  <>✅ কার্ড চালু আছে — ব্যালেন্স: <strong>৳{quote.balance.toLocaleString("en-IN")}</strong>
                    {quote.expiresAt && <> • মেয়াদ: {new Date(quote.expiresAt).toLocaleDateString("bn-BD")}</>}</>
                )}
                {quote.status === "pending" && "⏳ এই কার্ডের পেমেন্ট এখনো যাচাই হয়নি — চালু হলে ব্যালেন্স দেখা যাবে।"}
                {quote.status === "expired" && "❌ এই কার্ডের মেয়াদ শেষ হয়ে গেছে।"}
                {quote.status === "deactivated" && "❌ এই কার্ডটি বন্ধ করা হয়েছে।"}
                {quote.status === "invalid" && "❌ কোডটি সঠিক নয়।"}
              </p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              ব্যবহার: কেনাকাটার সময় চেকআউট পেজে কোডটি বসালেই ব্যালেন্স থেকে মূল্য কাটা হবে।
            </p>
          </div>

          {user && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-3 font-display text-base font-bold text-foreground">আমার কেনা কার্ড</h2>
              {myCards.length === 0 ? (
                <p className="text-sm text-muted-foreground">এখনো কোনো কার্ড কেনেননি।</p>
              ) : (
                <div className="space-y-2">
                  {myCards.map((card) => (
                    <div key={card.id} className="rounded-lg border border-border px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="font-mono text-sm font-bold tracking-wide">{card.code}</code>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          card.status === "active" ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                        }`}>
                          {CARD_STATUS_LABELS[card.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        মূল্য ৳{card.initialValue.toLocaleString("en-IN")}
                        {card.status === "active" && <> • ব্যালেন্স ৳{card.balance.toLocaleString("en-IN")}</>}
                        {card.recipientName && <> • প্রাপক: {card.recipientName}</>}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
