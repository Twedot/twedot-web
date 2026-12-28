"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { apiGet, apiPatch, apiPost } from "./api";
import { AuthStorage } from "./authStorage";
import { getDeviceId, getOrCreateDeviceId } from "./deviceId";
import { useChatStore } from "./chatStore";
import type { UserProfile, VerifyOtpResult } from "./types";

interface CompleteProfilePayload {
  name: string;
  occupation: string;
  city?: string;
  country?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  register: (phoneNumber: string, countryCode: string, email?: string) => Promise<void>;
  resendOtp: (phoneNumber: string) => Promise<void>;
  resendOtpViaEmail: (phoneNumber: string, email: string) => Promise<void>;
  verifyOtp: (phoneNumber: string, otp: string) => Promise<VerifyOtpResult>;
  completeProfile: (payload: CompleteProfilePayload) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = AuthStorage.getProfile();
    if (stored) {
      const profileComplete = !!(stored.name && stored.name.trim().length > 0);
      setUser({ ...stored, profileComplete });
      setIsLoading(false);
      return;
    }

    // localStorage was cleared (e.g. Safari ITP after 7 days) but the HttpOnly cookie
    // may still be valid. Try a silent restore before showing the login screen.
    apiGet<UserProfile>("/users/me")
      .then((fresh) => {
        const profileComplete = !!(fresh.name && fresh.name.trim().length > 0);
        const profile = { ...fresh, profileComplete };
        AuthStorage.setProfile(profile);
        setUser(profile);
      })
      .catch(() => {
        // Cookie also gone — normal logged-out state.
      })
      .finally(() => setIsLoading(false));
  }, []);

  const register = useCallback(async (phoneNumber: string, countryCode: string, email?: string) => {
    await apiPost("/users/auth/register", { phone_number: phoneNumber, country_code: countryCode, email }, { auth: false });
  }, []);

  const resendOtp = useCallback(async (phoneNumber: string) => {
    await apiPost("/users/auth/resend-otp", { phone_number: phoneNumber }, { auth: false });
  }, []);

  const resendOtpViaEmail = useCallback(async (phoneNumber: string, email: string) => {
    await apiPost(
      "/users/auth/resend-otp-email",
      { phone_number: phoneNumber, email },
      { auth: false }
    );
  }, []);

  const verifyOtp = useCallback(async (phoneNumber: string, otp: string) => {
    const result = await apiPost<VerifyOtpResult>(
      "/users/auth/verify-otp",
      { phone_number: phoneNumber, otp, device_id: getOrCreateDeviceId() },
      { auth: false }
    );
    const profile = { ...result.user, profileComplete: result.profileComplete };
    AuthStorage.setToken(result.token);
    AuthStorage.setProfile(profile);
    setUser(profile);
    return result;
  }, []);

  const completeProfile = useCallback(async (payload: CompleteProfilePayload) => {
    // Backend returns { user: UserProfile, updated: boolean }
    const res = await apiPatch<{ user: UserProfile; updated: boolean }>("/users/complete-profile", payload);
    const profile = { ...res.user, profileComplete: true };
    AuthStorage.setProfile(profile);
    setUser(profile);
  }, []);

  const refreshUser = useCallback(async () => {
    const fresh = await apiGet<UserProfile>("/users/me");
    // Derive profileComplete from whether the user has a name — the backend
    // doesn't return this flag on /users/me, so we infer it here.
    const profileComplete = !!(fresh.name && fresh.name.trim().length > 0);
    const profile = { ...fresh, profileComplete };
    AuthStorage.setProfile(profile);
    setUser(profile);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost("/users/auth/logout", { device_id: getDeviceId() });
    } catch {
      // best-effort — clear local state regardless
    }
    AuthStorage.clear();
    useChatStore.getState().clearAll();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        register,
        resendOtp,
        resendOtpViaEmail,
        verifyOtp,
        completeProfile,
        refreshUser,
        logout,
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
