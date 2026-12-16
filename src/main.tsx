import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";

// Step 15 — register the PWA service worker (public/sw.js) in
// production only: offline shell/image caching + Web Push handling.
// Dev keeps the network-only behaviour it has always had.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("Service worker registration failed:", err);
    });
  });
}

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Fade out the instant splash (index.html) once React has painted.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    const splash = document.getElementById("app-splash");
    if (!splash) return;
    // Real readiness: progress bar completes, then smooth fade.
    // Pointer events off immediately — page is usable during the fade.
    splash.classList.add("done");
    splash.style.opacity = "0";
    splash.style.pointerEvents = "none";
    window.setTimeout(() => splash.remove(), 380);
  });
});
