import { useEffect, useRef } from "react";

/**
 * Scroll-reveal for section headings (owner request 2026-12-14: texts
 * should appear with animation). The hidden state is applied by JS
 * only, so no-JS / prerender shells always show the text; the reveal
 * runs once when the element enters the viewport. Transform/opacity
 * only — no layout shift. CSS lives in index.css (.reveal/.reveal-in)
 * and is disabled under prefers-reduced-motion.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    el.classList.add("reveal");
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.classList.add("reveal-in");
            io.disconnect();
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
    );
    io.observe(el);
    // Safety: never leave a heading hidden if IO misbehaves.
    const fallback = window.setTimeout(() => el.classList.add("reveal-in"), 2500);
    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  return ref;
}
