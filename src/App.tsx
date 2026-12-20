import { Suspense, useEffect, useState } from "react";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { CartProvider } from "@/context/CartContext";
import CartSync from "@/components/cart/CartSync";
import { CurrencyProvider } from "@/context/CurrencyContext";
import SubscriptionReminderRunner from "@/components/account/SubscriptionReminderRunner";
import AnalyticsTracker from "@/components/analytics/AnalyticsTracker";
import { CompareProvider } from "@/context/CompareContext";
import { AuthProvider } from "@/context/AuthContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useReferralClick } from "@/hooks/useReferralClick";

import Header from "@/components/layout/Header";
import BottomNav from "@/components/layout/BottomNav";
const Footer = lazy(() => import("@/components/layout/Footer"));
import InstallPrompt from "@/components/layout/InstallPrompt";
import UpdateBanner from "@/components/layout/UpdateBanner";
import OfflineIndicator from "@/components/pwa/OfflineIndicator";
const ChatBot = lazy(() => import("@/components/chat/ChatBot"));

import Index from "./pages/Index";
const Products = lazy(() => import("./pages/Products"));
const Categories = lazy(() => import("./pages/Categories"));
const Brands = lazy(() => import("./pages/Brands"));
const BrandPage = lazy(() => import("./pages/BrandPage"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Compare = lazy(() => import("./pages/Compare"));
const CompareTray = lazy(() => import("@/components/product/CompareTray"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Login = lazy(() => import("./pages/Login"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const ResellerDashboard = lazy(() => import("./pages/ResellerDashboard"));
const ResellerRegister = lazy(() => import("./pages/ResellerRegister"));
const ResellerProgram = lazy(() => import("./pages/ResellerProgram"));
const ResellerStorefront = lazy(() => import("./pages/ResellerStorefront"));
const TrackOrder = lazy(() => import("./pages/TrackOrder"));
const MyAccount = lazy(() => import("./pages/MyAccount"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Wishlist = lazy(() => import("./pages/Wishlist"));
const GiftCards = lazy(() => import("./pages/GiftCards"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const ContactUs = lazy(() => import("./pages/ContactUs"));
const ShopPage = lazy(() => import("./pages/ShopPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const SharedReport = lazy(() => import("./pages/SharedReport"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsConditions = lazy(() => import("./pages/TermsConditions"));
const ReturnPolicy = lazy(() => import("./pages/ReturnPolicy"));
const ShippingPolicy = lazy(() => import("./pages/ShippingPolicy"));
const CancellationPolicy = lazy(() => import("./pages/CancellationPolicy"));
const FAQ = lazy(() => import("./pages/FAQ"));
const Disclaimer = lazy(() => import("./pages/Disclaimer"));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } },
});

/** Prefetch the main navigation chunks once the browser is idle so
 *  tapping প্রোডাক্ট / shop / account feels instant. */
function IdleRoutePrefetch() {
  useEffect(() => {
    const prefetch = () => {
      const conn = (navigator as any).connection;
      if (conn && (conn.saveData || /2g|3g/.test(conn.effectiveType || ""))) return;
      import("./pages/Products").catch(() => {});
      import("./pages/Categories").catch(() => {});
      import("./pages/ProductDetail").catch(() => {});
    };
    const ric = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout: number }) => number)
      | undefined;
    if (ric) { const id = ric(prefetch, { timeout: 4000 }); return () => (window as any).cancelIdleCallback?.(id); }
    const t = window.setTimeout(prefetch, 3000);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}

/** Chat widget (168 KB + jsPDF chain) loads after idle/first
 *  interaction so it never competes with first paint/LCP. */
function DeferredChatBot() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const go = () => setReady(true);
    const t = window.setTimeout(go, 12000);
    // click, not pointerdown: pointerdown fires on first scroll-touch and
    // loading the 229 KB chat chunk mid-scroll janks low-end phones.
    window.addEventListener("click", go, { once: true, passive: true });
    window.addEventListener("keydown", go, { once: true });
    return () => { window.clearTimeout(t); window.removeEventListener("click", go); window.removeEventListener("keydown", go); };
  }, []);
  if (!ready) return null;
  return (<Suspense fallback={null}><ChatBot /></Suspense>);
}

function PageLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div className={`flex items-center justify-center ${fullScreen ? "min-h-screen bg-background" : "min-h-[60vh] bg-background"}`}>
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
        Loading...
      </div>
    </div>
  );
}

/** Newsletter band + footer live on the homepage only (owner's rule,
 *  2026-12-20). Every other page ends after its own content; a small
 *  spacer keeps the fixed mobile bottom nav from covering the last
 *  content, replacing the clearance the footer's pb-16 used to give. */
function HomeOnlyFooter() {
  const { pathname } = useLocation();
  if (pathname !== "/") return <div className="h-16 lg:hidden" aria-hidden />;
  return (
    <Suspense fallback={<div className="min-h-[24rem]" aria-hidden />}>
      <Footer />
    </Suspense>
  );
}

/** Logs one reseller click per session+product on ?ref= product landings. */
function ReferralClickTracker() {
  useReferralClick();
  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AnalyticsTracker />
        <ReferralClickTracker />
        <AuthProvider>
          <CartProvider>
            <CartSync />
            <SubscriptionReminderRunner />
            <CurrencyProvider>
            <CompareProvider>
            {/* Mobile: lift toasts above the bottom nav (64px) + chat FAB so
                they never cover nav, FAB, or page CTAs. Desktop unchanged. */}
            <Sonner mobileOffset={{ bottom: 152, left: 12, right: 12 }} />
            <InstallPrompt />
            <UpdateBanner />
            <OfflineIndicator />
            <DeferredChatBot />
            <IdleRoutePrefetch />
            <Routes>

              <Route
                path="/share/:token"
                element={
                  <Suspense fallback={<PageLoader fullScreen />}>
                    <SharedReport />
                  </Suspense>
                }
              />
              <Route
                path="/admin"
                element={
                  <Suspense fallback={<PageLoader fullScreen />}>
                    <ProtectedRoute require="admin">
                      <AdminDashboard />
                    </ProtectedRoute>
                  </Suspense>
                }
              />
              <Route
                path="/reseller"
                element={
                  <Suspense fallback={<PageLoader fullScreen />}>
                    <ProtectedRoute require="reseller">
                      <ResellerDashboard />
                    </ProtectedRoute>
                  </Suspense>
                }
              />
              <Route
                path="*"
                element={
                  <Suspense fallback={<PageLoader fullScreen />}>
                    <>
                      <Header />
                      <main className="min-h-[60vh]">
                        <Routes>
                          <Route path="/" element={<Index />} />
                          <Route path="/products" element={<Products />} />
                          <Route path="/categories" element={<Categories />} />
                          <Route path="/category/:slug" element={<Products />} />
          <Route path="/brands" element={<Brands />} />
          <Route path="/brand/:slug" element={<BrandPage />} />
                          <Route path="/product/:slug" element={<ProductDetail />} />
                          <Route path="/products/:slug" element={<ProductDetail />} />
                          <Route path="/compare" element={<Compare />} />
                          <Route path="/cart" element={<Cart />} />
                          <Route path="/checkout" element={<Checkout />} />
                          <Route path="/login" element={<Login />} />
                          <Route path="/register" element={<Login />} />
                          <Route path="/forgot-password" element={<ForgotPassword />} />
                          <Route path="/reset-password" element={<ResetPassword />} />
                          <Route path="/become-reseller" element={<ResellerRegister />} />
                          <Route path="/reseller-program" element={<ResellerProgram />} />
                          <Route path="/reseller/:username" element={<ResellerStorefront />} />
                          <Route path="/track-order" element={<TrackOrder />} />
                          <Route
                            path="/my-account"
                            element={
                              <ProtectedRoute>
                                <MyAccount />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/account"
                            element={
                              <ProtectedRoute>
                                <MyAccount />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/dashboard"
                            element={
                              <ProtectedRoute>
                                <Dashboard />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/dashboard/:section"
                            element={
                              <ProtectedRoute>
                                <Dashboard />
                              </ProtectedRoute>
                            }
                          />
                          <Route path="/wishlist" element={<Wishlist />} />
                          <Route path="/gift-cards" element={<GiftCards />} />

                          <Route path="/about" element={<AboutUs />} />
                          <Route path="/contact" element={<ContactUs />} />
                          <Route path="/shop/:shopname" element={<ShopPage />} />
                          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                          <Route path="/terms" element={<TermsConditions />} />
                          <Route path="/return-policy" element={<ReturnPolicy />} />
                          <Route path="/shipping-policy" element={<ShippingPolicy />} />
                          <Route path="/cancellation-policy" element={<CancellationPolicy />} />
                          <Route path="/faq" element={<FAQ />} />
                          <Route path="/disclaimer" element={<Disclaimer />} />
                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </main>
                      <HomeOnlyFooter />
                      <BottomNav />
                      <Suspense fallback={null}><CompareTray /></Suspense>
                    </>

                  </Suspense>
                }
              />
            </Routes>
            </CompareProvider>
            </CurrencyProvider>
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
