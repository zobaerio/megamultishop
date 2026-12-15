import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";
import { normalizeBdMobile } from "@/lib/authValidation";

type AppRole = "admin" | "super_admin" | "user" | "reseller";

export interface UserProfile {
  full_name: string | null;
  phone: string | null;
  address: string | null;
  avatar_url: string | null;
  date_of_birth: string | null;
  gender: string | null;
  area: string | null;
  district: string | null;
  division: string | null;
  postal_code: string | null;
  shop_name?: string | null;
  phone_verified_at?: string | null;
  phone_verified_number?: string | null;
}

const PROFILE_FIELDS =
  "full_name, phone, address, avatar_url, date_of_birth, gender, area, district, division, postal_code, shop_name, phone_verified_at, phone_verified_number";

interface SignUpDetails {
  fullName: string;
  phone?: string;
  avatarUrl?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  rolesLoaded: boolean;
  roles: AppRole[];
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isReseller: boolean;
  profile: UserProfile | null;
  signUp: (email: string, password: string, details: SignUpDetails | string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signInWithGoogle: () => Promise<{ error: any }>;
  requestPasswordReset: (email: string) => Promise<{ error: any }>;
  updatePassword: (newPassword: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);


// Record a login event (device/browser/OS from UA) once per browser
// session, for the account page login-history section. Best-effort.
async function recordLoginEvent(userId: string) {
  try {
    const key = `mms_login_recorded_${userId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    const ua = navigator.userAgent || "";
    const os = /Android/i.test(ua) ? "Android"
      : /iPhone|iPad|iPod/i.test(ua) ? "iOS"
      : /Windows/i.test(ua) ? "Windows"
      : /Mac OS/i.test(ua) ? "macOS"
      : /Linux/i.test(ua) ? "Linux" : "অজানা";
    const browser = /Edg\//i.test(ua) ? "Edge"
      : /OPR\/|Opera/i.test(ua) ? "Opera"
      : /Chrome\//i.test(ua) ? "Chrome"
      : /Firefox\//i.test(ua) ? "Firefox"
      : /Safari\//i.test(ua) ? "Safari" : "ব্রাউজার";
    const device = /iPhone/i.test(ua) ? "iPhone"
      : /iPad/i.test(ua) ? "iPad"
      : /Android/i.test(ua) ? (/Mobile/i.test(ua) ? "Android ফোন" : "Android ট্যাবলেট")
      : /Windows|Mac OS|Linux/i.test(ua) ? "কম্পিউটার" : "ডিভাইস";
    await (supabase as any).from("login_events").insert({
      user_id: userId,
      device_label: device,
      browser,
      os,
      user_agent: ua.slice(0, 300),
    });
  } catch { /* best effort */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const fetchRoles = async (userId: string) => {
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);

    setRoles(data ? data.map((r: any) => r.role as AppRole) : []);
    setRolesLoaded(true);
  };

  const fetchProfile = async (userId: string) => {
    const { data } = await (supabase as any)
      .from("profiles")
      .select(PROFILE_FIELDS)
      .eq("user_id", userId)
      .maybeSingle();

    setProfile((data as UserProfile) ?? null);
  };

  const hydrateAuthState = async (nextSession: Session | null) => {
    setSession(nextSession);
    setUser(nextSession?.user ?? null);

    if (!nextSession?.user) {
      setRoles([]);
      setRolesLoaded(true);
      setProfile(null);
      return;
    }

    setRolesLoaded(false);
    await Promise.all([
      fetchRoles(nextSession.user.id),
      fetchProfile(nextSession.user.id),
    ]);
  };

  const refreshRoles = async () => {
    if (user) await fetchRoles(user.id);
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id);
  };

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      await hydrateAuthState(session);
      if (mounted) setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "INITIAL_SESSION") return;
      if (event === "SIGNED_IN" && nextSession?.user) void recordLoginEvent(nextSession.user.id);
      void hydrateAuthState(nextSession);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = async (email: string, password: string, details: SignUpDetails | string) => {
    const info: SignUpDetails =
      typeof details === "string" ? { fullName: details } : details;

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: info.fullName.trim().slice(0, 100),
          phone: info.phone ? normalizeBdMobile(info.phone) : null,
          avatar_url: info.avatarUrl ?? null,
        },
        emailRedirectTo: window.location.origin,
      },
    });

    // Store extra profile fields when a session exists (auto-confirm on).
    if (!error && data.session?.user) {
      await supabase
        .from("profiles")
        .update({
          full_name: info.fullName.trim().slice(0, 100),
          phone: info.phone ? normalizeBdMobile(info.phone) : null,
          avatar_url: info.avatarUrl ?? null,
        })
        .eq("user_id", data.session.user.id);
    }

    return { error };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return { error };
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    return { error };
  };

  const requestPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error };
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRoles([]);
    setRolesLoaded(true);
    setProfile(null);
  };

  const isSuperAdmin = roles.includes("super_admin");
  const isAdmin = roles.includes("admin") || isSuperAdmin;
  const isReseller = roles.includes("reseller");

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        rolesLoaded,
        roles,
        isAdmin,
        isSuperAdmin,
        isReseller,
        profile,
        signUp,
        signIn,
        signInWithGoogle,
        requestPasswordReset,
        updatePassword,
        signOut,
        refreshRoles,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
