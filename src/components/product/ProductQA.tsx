import { useState } from "react";
import { MessageCircleQuestion, Send, Loader2, CornerDownRight } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";

type Question = {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  question: string;
  answer: string | null;
  status: string;
  created_at: string;
  answered_at: string | null;
};

/**
 * Roadmap step 6 — product Q&A on the product page.
 * Shows approved questions + admin answers; signed-in customers can ask.
 * New questions start 'pending' (hidden until an admin approves or
 * answers them in the admin Reviews moderation view).
 */
export default function ProductQA({ productId }: { productId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["product-questions", productId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("product_questions")
        .select("*")
        .eq("product_id", productId)
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      return (data || []) as Question[];
    },
    staleTime: 2 * 60 * 1000,
  });

  const handleAsk = async () => {
    if (!user) {
      toast.error("প্রশ্ন করতে লগইন করুন");
      return;
    }
    const text = question.trim();
    if (!text) {
      toast.error("প্রশ্নটি লিখুন");
      return;
    }
    if (text.length > 1000) {
      toast.error("প্রশ্নটি ১০০০ অক্ষরের মধ্যে রাখুন");
      return;
    }
    setSubmitting(true);
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", user.id)
      .single();

    const { error } = await (supabase as any).from("product_questions").insert({
      product_id: productId,
      user_id: user.id,
      user_name: profile?.full_name || user.email?.split("@")[0] || "Customer",
      question: text,
    });

    setSubmitting(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("প্রশ্ন জমা হয়েছে — অ্যাডমিন অনুমোদনের পর দেখা যাবে");
      setQuestion("");
      queryClient.invalidateQueries({ queryKey: ["product-questions", productId] });
    }
  };

  return (
    <section className="mb-5">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-display font-bold text-foreground">
        <MessageCircleQuestion className="h-5 w-5 text-primary" />
        প্রশ্নোত্তর ({questions.length})
      </h2>

      {/* Ask a question */}
      <div className="mb-4 w-full rounded-lg border border-border bg-card p-4">
        <p className="mb-2 text-sm font-medium text-foreground">এই প্রোডাক্ট সম্পর্কে প্রশ্ন করুন</p>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="যেমন: ডেলিভারি কতদিনে হবে? সাইজ কেমন হবে?..."
          rows={2}
          maxLength={1000}
          className="mb-3 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          onClick={handleAsk}
          disabled={submitting || !question.trim()}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          প্রশ্ন করুন
        </button>
        {!user && (
          <p className="mt-2 text-xs text-muted-foreground">প্রশ্ন করতে লগইন করতে হবে।</p>
        )}
      </div>

      {/* Q&A list */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-lg border border-border bg-card p-4">
              <div className="mb-2 h-4 w-1/3 rounded bg-muted" />
              <div className="h-3 w-3/4 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <p className="py-3 text-center text-sm text-muted-foreground">এখনো কোনো প্রশ্ন নেই। প্রথম প্রশ্নটি আপনিই করুন!</p>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => (
            <div key={q.id} className="min-w-0 rounded-lg border border-border bg-card p-4">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="min-w-0 break-words text-sm font-medium text-foreground">{q.user_name}</span>
                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  প্রশ্ন
                </span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {new Date(q.created_at).toLocaleDateString("bn-BD")}
                </span>
              </div>
              <p className="break-words text-sm text-foreground">{q.question}</p>
              {q.answer ? (
                <div className="mt-3 rounded-lg bg-muted/60 p-3">
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <CornerDownRight className="h-3.5 w-3.5" />
                    অ্যাডমিনের উত্তর
                    {q.answered_at && (
                      <span className="font-normal text-muted-foreground">
                        • {new Date(q.answered_at).toLocaleDateString("bn-BD")}
                      </span>
                    )}
                  </p>
                  <p className="break-words text-sm text-foreground">{q.answer}</p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">উত্তরের অপেক্ষায় আছে…</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
