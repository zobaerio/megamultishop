import { Suspense, useEffect, useState } from "react";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { LOGO_WIDE_URL } from "@/lib/brandAssets";
import { Link, useNavigate } from "react-router-dom";
import {
  ShoppingCart,
  Search,
  Menu,
  X,
  ChevronDown,
  Heart,
  Camera,
  ShoppingBag,
  Phone,
  PackageSearch,
  LogIn,
  LogOut,
  LayoutDashboard,
  User,
  Globe,
  Gift,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useGoHome } from "@/hooks/useGoHome";
import { useAuth } from "@/context/AuthContext";
import { RESELLER_ICON_URL } from "@/lib/brandAssets";
import { useCurrency } from "@/context/CurrencyContext";
import type { DisplayCurrency } from "@/lib/enterprise";
import { categories } from "@/data/categories";
const ImageSearchDialog = lazy(() => import("@/components/search/ImageSearchDialog"));
import AppDownloadButton from "@/components/layout/AppDownloadButton";

export default function Header() {
  const { totalItems } = useCart();
  const { currency, setCurrency, available } = useCurrency();
  const { user, isAdmin, isReseller, signOut } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [catDropdown, setCatDropdown] = useState(false);
  const [imgDialogOpen, setImgDialogOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const goHome = useGoHome();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchQuery.trim();
    const q = raw.toLowerCase();
    if (q === "admin" && isAdmin) {
      navigate("/admin");
      setSearchQuery("");
      return;
    }
    // Detect tracking ID (e.g. MMS-XXXXXXXX) and redirect to track order page
    if (/^mms-[a-z0-9]{4,}$/i.test(raw)) {
      navigate(`/track-order?tid=${encodeURIComponent(raw.toUpperCase())}`);
      setSearchQuery("");
      return;
    }
    if (q) {
      navigate(`/products?search=${encodeURIComponent(raw)}`);
      setSearchQuery("");
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  const searchBox = (id: string, mobile = false) => (
    <form onSubmit={handleSearch} className={mobile ? "flex min-w-0 flex-1 lg:hidden" : "hidden min-w-0 flex-1 lg:flex"}>
      <div
        className={`flex w-full items-center rounded-full border bg-muted/60 transition-all focus-within:border-primary focus-within:bg-card focus-within:shadow-hover ${
          mobile ? "border-primary/30" : "border-border"
        }`}
      >
        {!mobile && <Search className="ml-3.5 h-4 w-4 shrink-0 text-muted-foreground" />}
        <input
          id={id}
          type="text"
          placeholder={mobile ? "প্রোডাক্ট খুঁজুন..." : "Search products, brands, categories..."}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className={
            mobile
              ? "min-w-0 flex-1 bg-transparent py-1.5 pl-3 pr-1 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
              : "min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          }
        />
        <button
          type="button"
          onClick={() => setImgDialogOpen(true)}
          className="shrink-0 rounded-full p-1.5 text-primary transition-colors hover:bg-primary/10"
          title="ছবি দিয়ে সার্চ"
          aria-label="ছবি দিয়ে সার্চ"
        >
          <Camera className="h-5 w-5" />
        </button>
        <button
          type="submit"
          className={`mr-1 shrink-0 rounded-full bg-gradient-primary font-bold text-white shadow-hover transition-opacity hover:opacity-90 ${
            mobile ? "px-2.5 py-1.5 text-[11px] sm:px-3.5 sm:text-xs" : "px-3.5 py-1.5 text-xs"
          }`}
        >
          Search
        </button>
      </div>
    </form>
  );

  return (
    <header className="sticky top-0 z-40">
      {/* Utility strip */}
      <div className="hidden bg-gradient-dark text-white lg:block">
        <div className="container flex items-center justify-between gap-4 whitespace-nowrap py-0.5 text-xs">
          <p className="flex items-center gap-1.5 font-medium text-white/85">
            <Phone className="h-3.5 w-3.5 text-amber-400" />
            হটলাইন: +880 1623-334842
            <span className="mx-1 text-white/30">|</span>
            সারাদেশে ক্যাশ অন ডেলিভারি
          </p>
          <div className="flex items-center gap-4 font-medium">
            {available.length > 1 && (
              <label className="flex items-center gap-1 text-white/85" title="শুধু দাম দেখার জন্য — পেমেন্ট সবসময় ৳ টাকায়">
                <Globe className="h-3.5 w-3.5" />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as DisplayCurrency)}
                  className="rounded bg-white/10 px-1 py-0.5 text-xs text-white focus:outline-none [&>option]:text-foreground"
                  aria-label="Display currency"
                >
                  {available.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            )}
            <Link to="/gift-cards" className="flex items-center gap-1 text-white/85 transition-colors hover:text-white">
              <Gift className="h-3.5 w-3.5" /> Gift Cards
            </Link>
            <Link to="/track-order" className="flex items-center gap-1 text-white/85 transition-colors hover:text-white">
              <PackageSearch className="h-3.5 w-3.5" /> Track Order
            </Link>
            <Link to="/about" className="text-white/85 transition-colors hover:text-white">About Us</Link>
            <Link to="/contact" className="text-white/85 transition-colors hover:text-white">Contact Us</Link>
            {user ? (
              <button onClick={handleLogout} className="flex items-center gap-1 text-white/85 transition-colors hover:text-white">
                <LogOut className="h-3.5 w-3.5" /> Logout
              </button>
            ) : (
              <Link to="/login" className="flex items-center gap-1 text-white transition-colors hover:text-amber-300">
                <LogIn className="h-3.5 w-3.5" /> Login / Register
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main header */}
      <div className={`border-b border-border bg-card/95 backdrop-blur transition-shadow ${scrolled ? "shadow-elevated" : "shadow-card"}`}>
        <div className="container flex items-center gap-1 px-2 py-[9px] sm:gap-3 sm:px-4 lg:py-0.5">
          <button
            className="-ml-1 rounded-lg p-1.5 transition-colors hover:bg-muted lg:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>

          <Link to="/" onClick={goHome} className="flex shrink-0 items-center" aria-label="Mega Multi Shop — হোম">
            <img
              src={LOGO_WIDE_URL}
              alt="MegaMultiShop"
              width={1240}
              height={232}
              fetchPriority="high"
              className="h-6 w-auto object-contain sm:h-9 lg:h-[42px]"
            />
          </Link>

          {searchBox("header-search-mobile", true)}
          {searchBox("header-search")}

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2 lg:ml-0">
            <AppDownloadButton className="hidden items-center gap-1.5 rounded-full bg-gradient-primary px-3 py-2 text-xs font-bold text-white shadow-hover transition-opacity hover:opacity-90 xl:flex" />
            {user && (
              <>
                <Link
                  to="/my-account"
                  className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted md:flex"
                  title="আমার অ্যাকাউন্ট"
                >
                  <User className="h-5 w-5" />
                  <span className="hidden lg:inline">আমার অ্যাকাউন্ট</span>
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted md:flex"
                    title="Admin Panel"
                  >
                    <LayoutDashboard className="h-5 w-5" />
                    <span className="hidden lg:inline">Admin Panel</span>
                  </Link>
                )}
                <Link
                  to="/wishlist"
                  className="relative hidden rounded-full p-2 transition-colors hover:bg-muted lg:block"
                  title="Wishlist"
                  aria-label="Wishlist"
                >
                  <Heart className="h-5 w-5 text-foreground" />
                </Link>
              </>
            )}
            {!user && (
              <Link
                to="/login"
                className="hidden items-center gap-1.5 rounded-full border border-primary/40 px-3.5 py-2 text-sm font-bold text-primary transition-colors hover:bg-primary/10 sm:flex"
              >
                <User className="h-4 w-4" />
                Login
              </Link>
            )}
            <Link to="/cart" className="relative -mr-1 rounded-full p-1.5 transition-colors hover:bg-muted lg:mr-0 lg:p-2" aria-label="Cart">
              <ShoppingCart className="h-6 w-6 text-foreground" />
              {totalItems > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1 text-[11px] font-bold text-white shadow">
                  {totalItems > 99 ? "99+" : totalItems}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>

      {/* Category nav */}
      <nav className="hidden border-b border-border bg-card lg:block">
        <div className="container">
          <div className="flex items-center gap-1">
            <Link to="/" onClick={goHome} className="px-3 py-0.5 text-sm font-semibold text-primary transition-colors hover:underline">
              Home
            </Link>
            <Link to="/categories" className="whitespace-nowrap px-3 py-0.5 text-sm font-semibold text-primary transition-colors hover:underline">
              প্রোডাক্ট
            </Link>
            <div
              className="relative"
              onMouseEnter={() => setCatDropdown(true)}
              onMouseLeave={() => setCatDropdown(false)}
            >
              <button className="flex items-center gap-1 rounded-lg px-3 py-0.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted hover:text-primary">
                All Categories <ChevronDown className={`h-3.5 w-3.5 transition-transform ${catDropdown ? "rotate-180" : ""}`} />
              </button>
              {catDropdown && (
                <div className="absolute left-0 top-full z-50 w-72 overflow-hidden rounded-2xl border border-border bg-card py-2 shadow-elevated">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/products?category=${cat.slug}`}
                      className="flex items-center gap-3 px-4 py-0.5 text-sm transition-colors hover:bg-muted"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-base">
                        {cat.icon}
                      </span>
                      <span className="flex-1 font-medium">{cat.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {cat.productCount.toLocaleString("bn-BD")}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {categories.slice(0, 6).map((cat, i) => (
              <Link
                key={cat.id}
                to={`/products?category=${cat.slug}`}
                className={`whitespace-nowrap px-2 py-0.5 text-sm text-muted-foreground transition-colors hover:text-primary xl:px-2.5 ${i >= 4 ? "hidden xl:block" : ""}`}
              >
                {cat.name}
              </Link>
            ))}
            <Link to="/products" className="whitespace-nowrap px-3 py-0.5 text-sm font-semibold text-primary transition-colors hover:underline">
              View All →
            </Link>
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="max-h-[calc(100vh-56px)] overflow-y-auto border-b border-border bg-card shadow-elevated lg:hidden">
          <div className="py-2">
            <Link
              to="/"
              onClick={(e) => { setMobileMenuOpen(false); goHome(e); }}
              className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-muted"
            >
              🏠 Home
            </Link>
            <div className="py-2">
              <AppDownloadButton variant="card" />
            </div>
            <div className="mx-4 my-2 border-t border-border" />
            <p className="px-4 pb-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Categories
            </p>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/products?category=${cat.slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-base">
                  {cat.icon}
                </span>
                <span className="flex-1 font-medium">{cat.name}</span>
                <span className="text-xs text-muted-foreground">
                  {cat.productCount.toLocaleString("bn-BD")}টি
                </span>
              </Link>
            ))}
            <div className="mx-4 my-2 border-t border-border" />
            <div className="space-y-1 px-4 py-1">
              <Link to="/track-order" onClick={() => setMobileMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted">
                📦 Track Order
              </Link>
              {user && (isReseller || isAdmin) ? (
                <Link to="/reseller" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] px-3 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/30">
                  <img src={RESELLER_ICON_URL} alt="" className="h-6 w-6 object-contain" />
                  রিসেলার ড্যাশবোর্ড
                </Link>
              ) : (
                <Link to="/become-reseller" onClick={() => setMobileMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted">
                  💰 Become a Reseller
                </Link>
              )}
              {user ? (
                <>
                  <Link to="/my-account" onClick={() => setMobileMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted">
                    👤 আমার অ্যাকাউন্ট
                  </Link>
                  {isAdmin && (
                    <Link to="/admin" onClick={() => setMobileMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted">
                      🛠️ Admin Panel
                    </Link>
                  )}
                  <button onClick={() => { setMobileMenuOpen(false); handleLogout(); }} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-destructive transition-colors hover:bg-muted">
                    Logout
                  </button>
                </>
              ) : (
                <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="block rounded-lg bg-gradient-primary px-3 py-2.5 text-center text-sm font-bold text-white">
                  Login / Register
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
      {imgDialogOpen && (
        <Suspense fallback={null}>
          <ImageSearchDialog
            open={imgDialogOpen}
            onClose={() => setImgDialogOpen(false)}
            onKeywords={(kw) => setSearchQuery(kw)}
          />
        </Suspense>
      )}
    </header>
  );
}
