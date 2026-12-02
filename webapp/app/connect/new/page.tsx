"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  IoArrowBack,
  IoChevronForward,
  IoGlobeOutline,
  IoLockClosedOutline,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoStorefrontOutline,
  IoRefreshOutline,
  IoLinkOutline,
  IoKeyOutline,
  IoWalletOutline,
  IoOpenOutline,
  IoShieldCheckmarkOutline,
  IoFlashOutline,
  IoRocketOutline,
  IoImageOutline,
  IoBagHandleOutline,
  IoStarOutline,
  IoHeartOutline,
  IoCartOutline,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { apiPost } from "@/lib/api";

type Step = "platform" | "setup" | "credentials" | "checkout" | "verifying" | "done";
type Platform = "custom_api" | "shopify" | "woocommerce";
type CheckoutDefault = "twedot" | "external";

interface FormState {
  platform: Platform;
  storeUrl: string;
  storeName: string;
  apiBaseUrl: string;
  apiKey: string;
  apiSecret: string;
  twedotCheckout: boolean;
  externalCheckout: boolean;
  defaultCheckout: CheckoutDefault;
}

const INITIAL: FormState = {
  platform: "custom_api",
  storeUrl: "",
  storeName: "",
  apiBaseUrl: "",
  apiKey: "",
  apiSecret: "",
  twedotCheckout: true,
  externalCheckout: true,
  defaultCheckout: "twedot",
};

const C = {
  red: "#FF4757",
  green: "#2ED573",
  blue: "#1E90FF",
  orange: "#FFA502",
  dark: "#1a1a2e",
  accent: "#6B4EFF",
};

function ShopifyIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 48 48" fill="none">
      <path d="M37.2 10.8c-.1-.5-.5-.8-1-.8h-.1l-3.5-.3-2.4-2.4c-.3-.3-.7-.3-1-.2l-1.5.5C26.9 5.5 25.5 4 23.5 4c-.2 0-.4 0-.5.1C22.3 3.3 21.5 3 20.7 3c-3.2 0-6.3 4-7.8 9.6l-3.4 1.1c-1 .3-1.1.4-1.2 1.4L6 36.5 28.6 41l12.3-3L37.2 10.8z" fill="#95BF47"/>
      <path d="M32.6 9.7l-3.5-.3-2.4-2.4c-.1-.1-.3-.2-.4-.2v33.7L40.9 38l-3.7-27.2c-.1-.5-.5-.8-1-.8l-3.6-.3z" fill="#5E8E3E"/>
      <path d="M23.5 16.5l-1.7 5s-1.5-.8-3.3-.8c-2.7 0-2.8 1.7-2.8 2.1 0 2.3 6 3.2 6 8.6 0 4.3-2.7 7-6.3 7a8.6 8.6 0 01-4.6-1.3l.8-3.2s1.6 1.1 3 1.1c.9 0 1.6-.6 1.6-1.6 0-2.8-4.9-2.9-4.9-8.1 0-4.2 3-8.2 9-8.2 2.4 0 3.2.7 3.2.7z" fill="white"/>
    </svg>
  );
}

function WooIcon() {
  return (
    <svg width="36" height="22" viewBox="0 0 120 70" fill="none">
      <rect width="120" height="70" rx="14" fill="#7F54B3"/>
      <text x="60" y="47" textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="34" fill="white" letterSpacing="-1">Woo</text>
    </svg>
  );
}

/* ── Live Store Preview Card ─────────────────────────────────────── */
function StorePreview({ name, url }: { name: string; url: string }) {
  const displayName = name || "Your Store";
  const displayUrl = url ? url.replace(/^https?:\/\//, "") : "yourstore.com";

  return (
    <div className="rounded-2xl border border-border overflow-hidden" style={{ background: "var(--background)" }}>
      {/* Store header banner */}
      <div className="relative" style={{ height: 100, background: `linear-gradient(135deg, ${C.blue}25, ${C.accent}18, ${C.green}15)` }}>
        <div className="absolute -bottom-6 left-5">
          <div
            className="flex items-center justify-center rounded-2xl border-4"
            style={{ width: 56, height: 56, background: "var(--background)", borderColor: "var(--background)" }}
          >
            <IoStorefrontOutline size={26} style={{ color: C.blue }} />
          </div>
        </div>
      </div>

      <div className="pt-8 px-5 pb-4">
        <div className="flex items-center gap-2">
          <p style={{ fontSize: 16, fontWeight: 800, color: "var(--text)" }}>{displayName}</p>
          <IoCheckmarkCircle size={16} style={{ color: C.green }} />
        </div>
        <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 2 }}>{displayUrl}</p>

        {/* Mock product grid */}
        <div className="grid grid-cols-2 gap-2.5 mt-4">
          {[0, 1, 2, 3].map(i => {
            const cardColors = [C.blue, C.orange, C.green, C.red];
            return (
            <div key={i} className="rounded-xl overflow-hidden border border-border" style={{ background: "var(--feed-bg)" }}>
              <div className="relative" style={{ height: 72, background: `linear-gradient(135deg, var(--feed-bg), ${cardColors[i]}08)` }}>
                <div className="flex items-center justify-center h-full">
                  {i === 0 && <IoBagHandleOutline size={24} style={{ color: cardColors[i], opacity: 0.35 }} />}
                  {i === 1 && <IoImageOutline size={24} style={{ color: cardColors[i], opacity: 0.35 }} />}
                  {i === 2 && <IoCartOutline size={24} style={{ color: cardColors[i], opacity: 0.35 }} />}
                  {i === 3 && <IoStarOutline size={24} style={{ color: cardColors[i], opacity: 0.35 }} />}
                </div>
                <button className="absolute top-1.5 right-1.5 flex items-center justify-center rounded-full" style={{ width: 22, height: 22, background: "rgba(255,255,255,0.8)" }}>
                  <IoHeartOutline size={12} style={{ color: "var(--light-text)" }} />
                </button>
              </div>
              <div className="px-2.5 py-2">
                <div className="h-2 rounded-full" style={{ width: "70%", background: "var(--border)" }} />
                <div className="h-1.5 rounded-full mt-1.5" style={{ width: "40%", background: "var(--border)" }} />
                <div className="flex items-center justify-between mt-2">
                  <div className="h-2 rounded-full" style={{ width: 28, background: cardColors[i], opacity: 0.4 }} />
                  <div className="rounded-full" style={{ width: 18, height: 18, background: `${cardColors[i]}15` }}>
                    <div className="flex items-center justify-center h-full">
                      <IoCartOutline size={10} style={{ color: cardColors[i] }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between mt-4 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-3">
            <div className="text-center">
              <p style={{ fontSize: 14, fontWeight: 800, color: "var(--text)" }}>0</p>
              <p style={{ fontSize: 9, color: "var(--light-text)" }}>Products</p>
            </div>
            <div className="text-center">
              <p style={{ fontSize: 14, fontWeight: 800, color: "var(--text)" }}>0</p>
              <p style={{ fontSize: 9, color: "var(--light-text)" }}>Followers</p>
            </div>
          </div>
          <div className="rounded-full px-3 py-1" style={{ background: C.blue, fontSize: 10, fontWeight: 700, color: "white" }}>
            Follow
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main Content ────────────────────────────────────────────────── */
function ConnectNewStoreContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPlatform = searchParams.get("platform") as Platform | null;

  const [step, setStep] = useState<Step>(preselectedPlatform ? "setup" : "platform");
  const [form, setForm] = useState<FormState>({
    ...INITIAL,
    platform: preselectedPlatform || "custom_api",
  });
  const [error, setError] = useState("");
  const [verifyError, setVerifyError] = useState("");

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const canProceedSetup = form.storeUrl.trim().length > 3;
  const canProceedCreds = form.apiKey.trim().length > 0;

  const handleConnect = async () => {
    setStep("verifying");
    setVerifyError("");
    try {
      await apiPost("/integrations/connect", {
        platform: form.platform,
        storeName: form.storeName.trim() || undefined,
        storeUrl: form.storeUrl.trim(),
        apiBaseUrl: form.apiBaseUrl.trim() || undefined,
        apiKey: form.apiKey.trim(),
        apiSecret: form.apiSecret.trim() || undefined,
        checkoutConfiguration: {
          twedotEnabled: form.twedotCheckout,
          externalEnabled: form.externalCheckout,
          defaultCheckout: form.defaultCheckout,
        },
      });
      setStep("done");
    } catch (err: unknown) {
      setVerifyError(err instanceof Error ? err.message : "Connection failed");
      setStep("credentials");
    }
  };

  if (!isAuthenticated) return null;

  const goBack = () => {
    if (step === "platform") router.push("/connect");
    else if (step === "setup") preselectedPlatform ? router.push("/connect") : setStep("platform");
    else if (step === "credentials") setStep("setup");
    else if (step === "checkout") setStep("credentials");
    else router.push("/connect");
  };

  return (
    <div className="h-[calc(100vh-3.5rem)] overflow-y-auto" style={{ background: "var(--background)" }}>
      <div className="mx-auto max-w-[1100px] px-5 py-6 md:px-8">

        {/* ── HEADER ──────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={goBack}
            className="flex items-center justify-center rounded-full border border-border transition-colors hover:bg-feed-bg"
            style={{ width: 38, height: 38 }}
          >
            <IoArrowBack size={16} className="text-text" />
          </button>
          <h1 style={{ fontSize: 20, fontWeight: 800, color: "var(--text)" }}>
            {step === "platform" ? "Connect a Store" :
             step === "setup" ? "Set Up Your Store" :
             step === "credentials" ? "Connect API" :
             step === "checkout" ? "Checkout Settings" :
             step === "verifying" ? "Connecting..." : "Store Connected!"}
          </h1>
        </div>

        {/* ── STEP 1: PLATFORM ───────────────────────────────────── */}
        {step === "platform" && (
          <div>
            {/* Hero banner */}
            <div
              className="rounded-2xl overflow-hidden mb-6"
              style={{ background: `linear-gradient(135deg, ${C.blue}15, ${C.accent}10, ${C.orange}08)` }}
            >
              <div className="flex items-center gap-6 p-6">
                <div className="flex-1">
                  <span className="inline-block rounded-full px-3 py-1 mb-3" style={{ fontSize: 11, fontWeight: 700, background: `${C.blue}20`, color: C.blue }}>
                    Twedot Connect
                  </span>
                  <h2 style={{ fontSize: 22, fontWeight: 800, color: "var(--text)", lineHeight: 1.3 }}>
                    Bring your products<br />to millions of users
                  </h2>
                  <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 8, lineHeight: 1.6 }}>
                    Connect your store and start selling on Twedot&apos;s social marketplace.
                  </p>
                </div>
                {/* Mini illustration */}
                <div className="hidden sm:flex flex-col items-center gap-2 flex-shrink-0">
                  <div className="flex items-center justify-center rounded-2xl" style={{ width: 80, height: 80, background: `${C.blue}15` }}>
                    <IoStorefrontOutline size={40} style={{ color: C.blue }} />
                  </div>
                  <div className="flex gap-1.5">
                    <div className="rounded-full" style={{ width: 6, height: 6, background: C.red }} />
                    <div className="rounded-full" style={{ width: 6, height: 6, background: C.green }} />
                    <div className="rounded-full" style={{ width: 6, height: 6, background: C.orange }} />
                  </div>
                </div>
              </div>
            </div>

            <p className="mb-3" style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Choose Platform</p>

            {/* Platform cards */}
            <div className="space-y-3">
              <button
                onClick={() => { set("platform", "custom_api"); setStep("setup"); }}
                className="group w-full flex items-center gap-4 rounded-2xl border border-border p-4 text-left transition-all hover:border-blue-400/40 hover:shadow-lg"
                style={{ background: "var(--background)" }}
              >
                <div className="flex items-center justify-center rounded-xl flex-shrink-0" style={{ width: 52, height: 52, background: `${C.blue}12` }}>
                  <IoGlobeOutline size={26} style={{ color: C.blue }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>Custom Website</p>
                    <span className="rounded-full px-2 py-0.5" style={{ fontSize: 9, fontWeight: 700, background: `${C.green}15`, color: C.green }}>Available</span>
                  </div>
                  <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 2 }}>Connect any store with an API</p>
                </div>
                <div className="flex items-center justify-center rounded-full flex-shrink-0 transition-all group-hover:scale-110" style={{ width: 36, height: 36, background: C.blue }}>
                  <IoChevronForward size={16} style={{ color: "white" }} />
                </div>
              </button>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-3 rounded-2xl border border-border p-4 opacity-50" style={{ background: "var(--background)" }}>
                  <div className="flex items-center justify-center rounded-xl flex-shrink-0" style={{ width: 44, height: 44, background: "#95BF4712" }}>
                    <ShopifyIcon />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>Shopify</p>
                    <span style={{ fontSize: 10, fontWeight: 600, color: C.orange }}>Coming Soon</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-border p-4 opacity-50" style={{ background: "var(--background)" }}>
                  <div className="flex items-center justify-center rounded-xl flex-shrink-0" style={{ width: 44, height: 44, background: "#7F54B312" }}>
                    <WooIcon />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>WooCommerce</p>
                    <span style={{ fontSize: 10, fontWeight: 600, color: C.orange }}>Coming Soon</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 2: STORE SETUP (Split layout: form + preview) ── */}
        {step === "setup" && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Left: form area */}
            <div className="lg:col-span-3 space-y-5">
              {/* Store Name — inline edit style */}
              <div className="rounded-2xl border border-border p-5" style={{ background: "var(--background)" }}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: `${C.orange}12` }}>
                    <IoStorefrontOutline size={18} style={{ color: C.orange }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>Store Name</p>
                    <p style={{ fontSize: 11, color: "var(--light-text)" }}>This is how your store appears on Twedot</p>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="e.g. My Fashion Store"
                  value={form.storeName}
                  onChange={e => set("storeName", e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-[15px] font-semibold outline-none transition-all"
                  style={{ background: "var(--feed-bg)", border: "1.5px solid transparent", color: "var(--text)" }}
                  onFocus={e => e.currentTarget.style.borderColor = C.orange}
                  onBlur={e => e.currentTarget.style.borderColor = "transparent"}
                />
              </div>

              {/* Store URL */}
              <div className="rounded-2xl border border-border p-5" style={{ background: "var(--background)" }}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: `${C.blue}12` }}>
                    <IoLinkOutline size={18} style={{ color: C.blue }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>Website URL <span style={{ fontSize: 10, color: C.red, fontWeight: 600 }}>Required</span></p>
                    <p style={{ fontSize: 11, color: "var(--light-text)" }}>Your store&apos;s web address</p>
                  </div>
                </div>
                <div className="flex items-center rounded-xl overflow-hidden" style={{ background: "var(--feed-bg)", border: "1.5px solid transparent" }}>
                  <span className="px-3 text-[13px] font-mono" style={{ color: "var(--light-text)" }}>https://</span>
                  <input
                    type="text"
                    placeholder="yourstore.com"
                    value={form.storeUrl.replace(/^https?:\/\//, "")}
                    onChange={e => set("storeUrl", e.target.value.includes("://") ? e.target.value : `https://${e.target.value}`)}
                    className="flex-1 py-3 pr-4 text-[14px] outline-none"
                    style={{ background: "transparent", color: "var(--text)" }}
                  />
                </div>
              </div>

              {/* API Base URL (optional) */}
              {form.platform === "custom_api" && (
                <div className="rounded-2xl border border-border p-5" style={{ background: "var(--background)" }}>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: `${C.green}12` }}>
                      <IoOpenOutline size={18} style={{ color: C.green }} />
                    </div>
                    <div>
                      <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>API Endpoint <span style={{ fontSize: 10, color: "var(--light-text)", fontWeight: 400 }}>Optional</span></p>
                      <p style={{ fontSize: 11, color: "var(--light-text)" }}>Custom API base URL if different from store URL</p>
                    </div>
                  </div>
                  <input
                    type="url"
                    placeholder="https://yourstore.com/api/twedot/v1"
                    value={form.apiBaseUrl}
                    onChange={e => set("apiBaseUrl", e.target.value)}
                    className="w-full rounded-xl px-4 py-3 text-[13px] font-mono outline-none transition-all"
                    style={{ background: "var(--feed-bg)", border: "1.5px solid transparent", color: "var(--text)" }}
                    onFocus={e => e.currentTarget.style.borderColor = C.green}
                    onBlur={e => e.currentTarget.style.borderColor = "transparent"}
                  />
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: `${C.red}0A`, border: `1px solid ${C.red}20` }}>
                  <IoCloseCircle size={16} style={{ color: C.red, flexShrink: 0 }} />
                  <p style={{ fontSize: 12, color: "var(--text)" }}>{error}</p>
                </div>
              )}

              <button
                onClick={() => {
                  if (!canProceedSetup) { setError("Please enter your store URL"); return; }
                  setError("");
                  setStep("credentials");
                }}
                disabled={!canProceedSetup}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-white font-bold transition-all disabled:opacity-30"
                style={{ background: C.blue, fontSize: 15 }}
              >
                Continue
                <IoChevronForward size={16} />
              </button>
            </div>

            {/* Right: live preview */}
            <div className="lg:col-span-2">
              <p className="mb-3" style={{ fontSize: 12, fontWeight: 700, color: "var(--light-text)", textTransform: "uppercase", letterSpacing: 0.5 }}>Preview</p>
              <StorePreview name={form.storeName} url={form.storeUrl} />
            </div>
          </div>
        )}

        {/* ── STEP 3: CREDENTIALS ────────────────────────────────── */}
        {step === "credentials" && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-5">
              {/* Security card */}
              <div className="flex items-center gap-3 rounded-2xl p-4" style={{ background: `${C.green}08`, border: `1px solid ${C.green}20` }}>
                <div className="flex items-center justify-center rounded-xl flex-shrink-0" style={{ width: 36, height: 36, background: `${C.green}15` }}>
                  <IoShieldCheckmarkOutline size={18} style={{ color: C.green }} />
                </div>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Encrypted & Secure</p>
                  <p style={{ fontSize: 11, color: "var(--light-text)" }}>Credentials are encrypted and never shared with anyone.</p>
                </div>
              </div>

              {/* API Key */}
              <div className="rounded-2xl border border-border p-5" style={{ background: "var(--background)" }}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: `${C.orange}12` }}>
                    <IoKeyOutline size={18} style={{ color: C.orange }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>API Key <span style={{ fontSize: 10, color: C.red, fontWeight: 600 }}>Required</span></p>
                    <p style={{ fontSize: 11, color: "var(--light-text)" }}>Your store&apos;s API authentication key</p>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Paste your API key here"
                  value={form.apiKey}
                  onChange={e => set("apiKey", e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-[13px] font-mono outline-none transition-all"
                  style={{ background: "var(--feed-bg)", border: "1.5px solid transparent", color: "var(--text)" }}
                  onFocus={e => e.currentTarget.style.borderColor = C.orange}
                  onBlur={e => e.currentTarget.style.borderColor = "transparent"}
                />
              </div>

              {/* API Secret */}
              <div className="rounded-2xl border border-border p-5" style={{ background: "var(--background)" }}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: `${C.red}12` }}>
                    <IoLockClosedOutline size={18} style={{ color: C.red }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>API Secret <span style={{ fontSize: 10, color: "var(--light-text)", fontWeight: 400 }}>Optional</span></p>
                    <p style={{ fontSize: 11, color: "var(--light-text)" }}>Only if your API uses key + secret auth</p>
                  </div>
                </div>
                <input
                  type="password"
                  placeholder="Your API secret"
                  value={form.apiSecret}
                  onChange={e => set("apiSecret", e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-[13px] font-mono outline-none transition-all"
                  style={{ background: "var(--feed-bg)", border: "1.5px solid transparent", color: "var(--text)" }}
                  onFocus={e => e.currentTarget.style.borderColor = C.red}
                  onBlur={e => e.currentTarget.style.borderColor = "transparent"}
                />
              </div>

              {verifyError && (
                <div className="flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: `${C.red}0A`, border: `1px solid ${C.red}20` }}>
                  <IoCloseCircle size={16} style={{ color: C.red, flexShrink: 0 }} />
                  <p style={{ fontSize: 12, color: "var(--text)" }}>{verifyError}</p>
                </div>
              )}

              <button
                onClick={() => { if (canProceedCreds) setStep("checkout"); }}
                disabled={!canProceedCreds}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-white font-bold transition-all disabled:opacity-30"
                style={{ background: C.orange, fontSize: 15 }}
              >
                Continue
                <IoChevronForward size={16} />
              </button>
            </div>

            {/* Right: preview */}
            <div className="lg:col-span-2">
              <p className="mb-3" style={{ fontSize: 12, fontWeight: 700, color: "var(--light-text)", textTransform: "uppercase", letterSpacing: 0.5 }}>Preview</p>
              <StorePreview name={form.storeName} url={form.storeUrl} />
            </div>
          </div>
        )}

        {/* ── STEP 4: CHECKOUT ───────────────────────────────────── */}
        {step === "checkout" && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-4">
              <p style={{ fontSize: 13, color: "var(--light-text)", lineHeight: 1.5 }}>
                Choose how buyers pay for products from <strong style={{ color: "var(--text)" }}>{form.storeName || "your store"}</strong>.
              </p>

              {/* Twedot Checkout */}
              <label
                className="flex items-start gap-4 rounded-2xl border p-5 cursor-pointer transition-all"
                style={{
                  background: "var(--background)",
                  borderColor: form.twedotCheckout ? C.green : "var(--border)",
                }}
              >
                <div className="pt-0.5">
                  <div
                    className="flex items-center justify-center rounded-full transition-all"
                    style={{
                      width: 22, height: 22,
                      background: form.twedotCheckout ? C.green : "transparent",
                      border: form.twedotCheckout ? "none" : "2px solid var(--border)",
                    }}
                  >
                    {form.twedotCheckout && <IoCheckmarkCircle size={22} style={{ color: "white" }} />}
                  </div>
                  <input type="checkbox" checked={form.twedotCheckout} onChange={e => set("twedotCheckout", e.target.checked)} className="hidden" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <IoWalletOutline size={18} style={{ color: C.green }} />
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>Twedot Checkout</p>
                    <span className="rounded-full px-2 py-0.5" style={{ fontSize: 9, fontWeight: 700, background: `${C.green}15`, color: C.green }}>Recommended</span>
                  </div>
                  <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 4, lineHeight: 1.6 }}>
                    Escrow-protected payments. Funds released on delivery confirmation.
                  </p>
                </div>
              </label>

              {/* External Checkout */}
              <label
                className="flex items-start gap-4 rounded-2xl border p-5 cursor-pointer transition-all"
                style={{
                  background: "var(--background)",
                  borderColor: form.externalCheckout ? C.accent : "var(--border)",
                }}
              >
                <div className="pt-0.5">
                  <div
                    className="flex items-center justify-center rounded-full transition-all"
                    style={{
                      width: 22, height: 22,
                      background: form.externalCheckout ? C.accent : "transparent",
                      border: form.externalCheckout ? "none" : "2px solid var(--border)",
                    }}
                  >
                    {form.externalCheckout && <IoCheckmarkCircle size={22} style={{ color: "white" }} />}
                  </div>
                  <input type="checkbox" checked={form.externalCheckout} onChange={e => set("externalCheckout", e.target.checked)} className="hidden" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <IoOpenOutline size={18} style={{ color: C.accent }} />
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>External Checkout</p>
                  </div>
                  <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 4, lineHeight: 1.6 }}>
                    Redirect buyers to your own checkout page and payment gateway.
                  </p>
                </div>
              </label>

              {/* Default method */}
              {form.twedotCheckout && form.externalCheckout && (
                <div className="rounded-2xl border border-border p-4" style={{ background: "var(--background)" }}>
                  <p className="mb-2.5" style={{ fontSize: 12, fontWeight: 700, color: "var(--text)" }}>Default Method</p>
                  <div className="flex gap-2">
                    {(["twedot", "external"] as const).map(m => (
                      <button
                        key={m}
                        onClick={() => set("defaultCheckout", m)}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition-all"
                        style={{
                          border: `2px solid ${form.defaultCheckout === m ? (m === "twedot" ? C.green : C.accent) : "var(--border)"}`,
                          background: form.defaultCheckout === m ? `${m === "twedot" ? C.green : C.accent}08` : "transparent",
                          color: form.defaultCheckout === m ? (m === "twedot" ? C.green : C.accent) : "var(--text)",
                        }}
                      >
                        {m === "twedot" ? <IoWalletOutline size={14} /> : <IoOpenOutline size={14} />}
                        {m === "twedot" ? "Twedot" : "External"}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!form.twedotCheckout && !form.externalCheckout && (
                <div className="flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: `${C.red}0A`, border: `1px solid ${C.red}20` }}>
                  <IoCloseCircle size={16} style={{ color: C.red, flexShrink: 0 }} />
                  <p style={{ fontSize: 12, color: "var(--text)" }}>Enable at least one checkout method.</p>
                </div>
              )}

              <button
                onClick={handleConnect}
                disabled={!form.twedotCheckout && !form.externalCheckout}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-white font-bold transition-all disabled:opacity-30"
                style={{ background: C.accent, fontSize: 15 }}
              >
                <IoRocketOutline size={18} />
                Connect Store
              </button>
            </div>

            {/* Right: preview */}
            <div className="lg:col-span-2">
              <p className="mb-3" style={{ fontSize: 12, fontWeight: 700, color: "var(--light-text)", textTransform: "uppercase", letterSpacing: 0.5 }}>Preview</p>
              <StorePreview name={form.storeName} url={form.storeUrl} />
            </div>
          </div>
        )}

        {/* ── VERIFYING ──────────────────────────────────────────── */}
        {step === "verifying" && (
          <div className="flex flex-col items-center justify-center py-24 gap-6">
            <div className="flex items-center justify-center rounded-full" style={{ width: 80, height: 80, background: `${C.blue}10` }}>
              <div className="animate-spin">
                <IoRefreshOutline size={36} style={{ color: C.blue }} />
              </div>
            </div>
            <div className="text-center">
              <p style={{ fontSize: 20, fontWeight: 800, color: "var(--text)" }}>Connecting your store...</p>
              <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 6 }}>Verifying credentials and syncing products</p>
            </div>
          </div>
        )}

        {/* ── DONE ───────────────────────────────────────────────── */}
        {step === "done" && (
          <div className="flex flex-col items-center justify-center py-16 gap-6">
            <div className="flex items-center justify-center rounded-full" style={{ width: 88, height: 88, background: `${C.green}12` }}>
              <IoCheckmarkCircle size={52} style={{ color: C.green }} />
            </div>
            <div className="text-center">
              <p style={{ fontSize: 26, fontWeight: 800, color: "var(--text)" }}>Store Connected!</p>
              <p style={{ fontSize: 14, color: "var(--light-text)", marginTop: 6, maxWidth: 400, lineHeight: 1.65 }}>
                <strong style={{ color: "var(--text)" }}>{form.storeName || "Your store"}</strong> is now live on Twedot. Products will appear in the feed as people discover them.
              </p>
            </div>

            {/* Success preview */}
            <div style={{ width: "100%", maxWidth: 320 }}>
              <StorePreview name={form.storeName} url={form.storeUrl} />
            </div>

            <div className="flex gap-3 mt-2">
              <button
                onClick={() => router.push("/connect")}
                className="flex items-center gap-2 rounded-xl px-6 py-3 text-white text-sm font-bold"
                style={{ background: C.blue }}
              >
                <IoStorefrontOutline size={16} />
                View Stores
              </button>
              <button
                onClick={() => { setForm(INITIAL); setStep("platform"); }}
                className="flex items-center gap-2 rounded-xl border border-border px-6 py-3 text-sm font-bold transition-colors hover:bg-feed-bg"
                style={{ color: "var(--text)" }}
              >
                <IoFlashOutline size={16} />
                Connect Another
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

/* ── Page wrapper with Suspense ──────────────────────────────────── */
export default function ConnectNewStorePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)]">
        <IoRefreshOutline size={32} className="animate-spin" style={{ color: "#6B4EFF" }} />
      </div>
    }>
      <ConnectNewStoreContent />
    </Suspense>
  );
}
