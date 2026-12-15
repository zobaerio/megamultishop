import { useState } from "react";
import { CheckCircle2, Download, MoreVertical, Share, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useInstallApp } from "@/hooks/useInstallApp";
import { LOGO_192_URL } from "@/lib/brandAssets";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

interface Props {
  className?: string;
  label?: string;
  /** "card" = prominent drawer row with app icon; "button" = compact pill. */
  variant?: "button" | "card";
  /** In standalone mode show "অ্যাপ ইনস্টল করা আছে" instead of hiding. */
  showInstalled?: boolean;
}

export default function AppDownloadButton({
  className = "",
  label = "অ্যাপ ডাউনলোড",
  variant = "button",
  showInstalled = false,
}: Props) {
  const { canInstall, promptInstall, isStandalone, isIOS } = useInstallApp();
  const [stepsOpen, setStepsOpen] = useState(false);

  const handleClick = async () => {
    if (isStandalone) return;
    if (canInstall) {
      const accepted = await promptInstall();
      if (accepted) toast.success("অ্যাপ ইনস্টল হয়ে গেছে! 🎉");
      return;
    }
    // No native prompt (iOS / already dismissed / unsupported browser):
    // show step-by-step instructions instead of a dead-end toast.
    setStepsOpen(true);
  };

  const stepsModal = (
    <Dialog open={stepsOpen} onOpenChange={setStepsOpen}>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-3xl sm:max-w-sm">
        <div className="flex flex-col items-center text-center">
          <img
            src={LOGO_192_URL}
            alt="MegaMultiShop অ্যাপ"
            width={72}
            height={72}
            className="h-[72px] w-[72px] rounded-2xl shadow-elevated"
          />
          <DialogTitle className="mt-3 text-lg font-bold">
            MegaMultiShop অ্যাপ ইনস্টল করুন
          </DialogTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            ফোনের হোম স্ক্রিন থেকে এক ট্যাপেই শপ খুলবে — দ্রুত ও সহজ।
          </p>
        </div>

        <div className={`mt-4 rounded-2xl border p-4 ${!isIOS ? "border-primary/50 bg-primary/5" : "border-border"}`}>
          <p className="flex items-center gap-2 text-sm font-bold">
            <Smartphone className="h-4 w-4 text-primary" /> Android (Chrome)
          </p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              ব্রাউজারের উপরে ডানদিকে <MoreVertical className="inline h-4 w-4 align-text-bottom" /> (তিন ডট) মেনুতে চাপ দিন
            </li>
            <li>
              <span className="font-semibold text-foreground">“Install app”</span> বা{" "}
              <span className="font-semibold text-foreground">“Add to Home screen”</span> সিলেক্ট করুন
            </li>
            <li>
              <span className="font-semibold text-foreground">Install</span> চাপলেই অ্যাপ হোম স্ক্রিনে যোগ হয়ে যাবে
            </li>
          </ol>
        </div>

        <div className={`mt-3 rounded-2xl border p-4 ${isIOS ? "border-primary/50 bg-primary/5" : "border-border"}`}>
          <p className="flex items-center gap-2 text-sm font-bold">
            <Share className="h-4 w-4 text-primary" /> iPhone (Safari)
          </p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              নিচের <Share className="inline h-4 w-4 align-text-bottom" /> Share বাটনে চাপ দিন
            </li>
            <li>
              <span className="font-semibold text-foreground">“Add to Home Screen”</span> সিলেক্ট করুন
            </li>
            <li>
              <span className="font-semibold text-foreground">Add</span> চাপলেই অ্যাপ হোম স্ক্রিনে যোগ হয়ে যাবে
            </li>
          </ol>
        </div>

        <button
          onClick={() => setStepsOpen(false)}
          className="mt-4 w-full rounded-xl bg-gradient-primary px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
        >
          বুঝেছি
        </button>
      </DialogContent>
    </Dialog>
  );

  if (variant === "card") {
    return (
      <>
        <button
          onClick={handleClick}
          disabled={isStandalone}
          className="mx-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] px-3.5 py-3 text-left text-white shadow-md shadow-orange-500/30 transition-opacity hover:opacity-95 disabled:opacity-90"
        >
          <img
            src={LOGO_192_URL}
            alt=""
            width={44}
            height={44}
            className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain"
          />
          <span className="min-w-0 flex-1">
            <span className="block whitespace-nowrap text-[15px] font-bold leading-tight">
              {isStandalone ? "অ্যাপ ইনস্টল করা আছে" : "অ্যাপ ডাউনলোড করুন"}
            </span>
            <span className="block text-xs leading-tight text-white/85">
              {isStandalone
                ? "হোম স্ক্রিন থেকেই শপ ব্যবহার করছেন ✓"
                : "ফোনে অ্যাপের মতো দ্রুত শপিং করুন"}
            </span>
          </span>
          {isStandalone ? (
            <CheckCircle2 className="h-6 w-6 shrink-0" />
          ) : (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#f32d45]">
              <Download className="h-3.5 w-3.5" /> ডাউনলোড
            </span>
          )}
        </button>
        {stepsModal}
      </>
    );
  }

  if (isStandalone) {
    if (!showInstalled) return null;
    return (
      <span className={className || "inline-flex items-center gap-1.5 px-3 py-2 text-sm font-bold"}>
        <CheckCircle2 className="h-4 w-4" />
        অ্যাপ ইনস্টল করা আছে
      </span>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        className={
          className ||
          "flex items-center gap-1.5 rounded-lg bg-gradient-primary px-3 py-2 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
        }
      >
        <Download className="h-4 w-4" />
        {label}
      </button>
      {stepsModal}
    </>
  );
}
