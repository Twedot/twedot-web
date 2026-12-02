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
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { apiPost } from "@/lib/api";

type Step = "platform" | "url" | "credentials" | "checkout" | "verifying" | "done";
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

const COLORS = {
  red: "#FF4757",
  green: "#2ED573",
  blue: "#1E90FF",
  orange: "#FFA502",
};

function ShopifyIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 48 48" fill="none">
      <path d="M37.2 10.8c-.1-.5-.5-.8-1-.8h-.1l-3.5-.3-2.4-2.4c-.3-.3-.7-.3-1-.2l-1.5.5C26.9 5.5 25.5 4 23.5 4c-.2 0-.4 0-.5.1C22.3 3.3 21.5 3 20.7 3c-3.2 0-6.3 4-7.8 9.6l-3.4 1.1c-1 .3-1.1.4-1.2 1.4L6 36.5 28.6 41l12.3-3L37.2 10.8z" fill="#95BF47"/>
      <path d="M32.6 9.7l-3.5-.3-2.4-2.4c-.1-.1-.3-.2-.4-.2v33.7L40.9 38l-3.7-27.2c-.1-.5-.5-.8-1-.8l-3.6-.3z" fill="#5E8E3E"/>
      <path d="M23.5 16.5l-1.7 5s-1.5-.8-3.3-.8c-2.7 0-2.8 1.7-2.8 2.1 0 2.3 6 3.2 6 8.6 0 4.3-2.7 7-6.3 7a8.6 8.6 0 01-4.6-1.3l.8-3.2s1.6 1.1 3 1.1c.9 0 1.6-.6 1.6-1.6 0-2.8-4.9-2.9-4.9-8.1 0-4.2 3-8.2 9-8.2 2.4 0 3.2.7 3.2.7z" fill="white"/>
    </svg>
  );
}

function WooIcon() {
  return (
    <svg width="40" height="24" viewBox="0 0 120 70" fill="none">
      <rect width="120" height="70" rx="14" fill="#7F54B3"/>
      <text x="60" y="47" textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="34" fill="white" letterSpacing="-1">Woo</text>
    </svg>
  );
}

export default function ConnectNewStorePage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-[calc(100vh-3.5rem)]"><IoRefreshOutline size={32} className="animate-spin" style={{ color: "#1E90FF" }} /></div>}>
      <ConnectNewStoreContent />
    </Suspense>
  );
}

function ConnectNewStoreContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPlatform = searchParams.get("platform") as Platform | null;

  const [step, setStep] = useState<Step>(preselectedPlatform ? "url" : "platform");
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

  const canProceedUrl = form.storeUrl.trim().length > 3;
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

  const steps = ["platform", "url", "credentials", "checkout"] as const;
  const stepIndex = steps.indexOf(
    (step === "verifying" || step === "done") ? "checkout" : step as typeof steps[number]
  );

  const goBack = () => {
    if (step === "platform") router.push("/connect");
    else if (step === "url") preselectedPlatform ? router.push("/connect") : setStep("platform");
    else if (step === "credentials") setStep("url");
    else if (step === "checkout") setStep("credentials");
    else router.push("/connect");
  };

  return (
    <div className="h-[calc(100vh-3.5rem)] overflow-y-auto" style={{ background: "var(--background)" }}>
      <div className="mx-auto max-w-[920px] px-5 py-8 md:px-8">

        {/* ── HEADER ─────────────────────────────────────────────────── */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={goBack}
            className="flex items-center justify-center rounded-xl border border-border transition-colors hover:bg-feed-bg"
            style={{ width: 42, height: 42 }}
          >
            <IoArrowBack size={18} className="text-text" />
          </button>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text)", letterSpacing: -0.5 }}>
              Connect a Store
            </h1>
            <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 2 }}>
              {step === "platform" ? "Choose your platform" :
               step === "url" ? "Enter your store details" :
               step === "credentials" ? "Secure your connection" :
               step === "checkout" ? "Set up checkout" :
               step === "verifying" ? "Connecting..." : "All done!"}
            </p>
          </div>
        </div>

        {/* ── PROGRESS BAR ───────────────────────────────────────────── */}
        {step !== "done" && step !== "verifying" && (
          <div className="flex items-center gap-1 mb-10">
            {steps.map((s, i) => (
              <div key={s} className="flex items-center gap-1 flex-1">
                <div
                  className="h-1.5 flex-1 rounded-full transition-all"
                  style={{
                    background: i <= stepIndex
                      ? `linear-gradient(90deg, ${COLORS.blue}, ${COLORS.green})`
                      : "var(--feed-bg)",
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {/* ── STEP 1: PLATFORM SELECT ────────────────────────────────── */}
        {step === "platform" && (
          <div>
            {/* Featured: Custom Website — big hero card */}
            <button
              onClick={() => { set("platform", "custom_api"); setStep("url"); }}
              className="group relative w-full overflow-hidden rounded-3xl border border-border text-left transition-all hover:border-blue-400/40 hover:shadow-xl hover:shadow-blue-500/5"
              style={{ background: "var(--background)" }}
            >
              <div className="flex items-center gap-6 p-7">
                <div
                  className="flex items-center justify-center rounded-2xl flex-shrink-0"
                  style={{ width: 72, height: 72, background: `linear-gradient(135deg, ${COLORS.blue}18, ${COLORS.green}18)` }}
                >
                  <IoGlobeOutline size={34} style={{ color: COLORS.blue }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p style={{ fontSize: 18, fontWeight: 800, color: "var(--text)" }}>Custom Website</p>
                    <span
                      className="rounded-full px-2.5 py-0.5"
                      style={{ fontSize: 10, fontWeight: 700, background: `${COLORS.green}18`, color: COLORS.green }}
                    >
                      Available
                    </span>
                  </div>
                  <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 4, lineHeight: 1.6 }}>
                    Connect any website or online store that exposes a product API. Full control over your integration.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {["Any Platform", "Full API Access", "Custom Checkout"].map(tag => (
                      <span
                        key={tag}
                        className="rounded-full px-2.5 py-1"
                        style={{ fontSize: 10, fontWeight: 600, background: "var(--feed-bg)", color: "var(--light-text)" }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div
                  className="flex items-center justify-center rounded-xl flex-shrink-0 transition-all group-hover:scale-110"
                  style={{ width: 44, height: 44, background: COLORS.blue, boxShadow: `0 8px 20px ${COLORS.blue}40` }}
                >
                  <IoChevronForward size={20} style={{ color: "white" }} />
                </div>
              </div>
              {/* Gradient bottom accent */}
              <div style={{ height: 3, background: `linear-gradient(90deg, ${COLORS.blue}, ${COLORS.green})` }} />
            </button>

            {/* Coming Soon: Shopify + WooCommerce */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
              {/* Shopify */}
              <div
                className="relative flex items-center gap-4 rounded-2xl border border-border p-5 opacity-50"
                style={{ background: "var(--background)" }}
              >
                <div
                  className="flex items-center justify-center rounded-xl flex-shrink-0"
                  style={{ width: 56, height: 56, background: "#95BF4715" }}
                >
                  <ShopifyIcon />
                </div>
                <div className="flex-1 min-w-0">
                  <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>Shopify</p>
                  <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 2 }}>One-click Shopify integration</p>
                </div>
                <span
                  className="rounded-full px-3 py-1 flex-shrink-0"
                  style={{ fontSize: 10, fontWeight: 700, background: `${COLORS.orange}18`, color: COLORS.orange }}
                >
                  Coming Soon
                </span>
              </div>

              {/* WooCommerce */}
              <div
                className="relative flex items-center gap-4 rounded-2xl border border-border p-5 opacity-50"
                style={{ background: "var(--background)" }}
              >
                <div
                  className="flex items-center justify-center rounded-xl flex-shrink-0"
                  style={{ width: 56, height: 56, background: "#7F54B315" }}
                >
                  <WooIcon />
                </div>
                <div className="flex-1 min-w-0">
                  <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>WooCommerce</p>
                  <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 2 }}>WordPress WooCommerce stores</p>
                </div>
                <span
                  className="rounded-full px-3 py-1 flex-shrink-0"
                  style={{ fontSize: 10, fontWeight: 700, background: `${COLORS.orange}18`, color: COLORS.orange }}
                >
                  Coming Soon
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 2: STORE DETAILS ──────────────────────────────────── */}
        {step === "url" && (
          <div>
            {/* Info banner */}
            <div
              className="flex items-center gap-3 rounded-2xl px-5 py-4 mb-6"
              style={{ background: `${COLORS.blue}0A`, border: `1px solid ${COLORS.blue}20` }}
            >
              <div
                className="flex items-center justify-center rounded-xl flex-shrink-0"
                style={{ width: 36, height: 36, background: `${COLORS.blue}15` }}
              >
                <IoStorefrontOutline size={18} style={{ color: COLORS.blue }} />
              </div>
              <p style={{ fontSize: 13, color: "var(--light-text)", lineHeight: 1.5 }}>
                Enter your store&apos;s details so we can establish a connection and start syncing products.
              </p>
            </div>

            {/* Form card */}
            <div className="rounded-2xl border border-border overflow-hidden" style={{ background: "var(--background)" }}>
              <div className="p-6 space-y-6">
                {/* Store Name */}
                <div>
                  <label className="flex items-center gap-2 mb-2.5">
                    <div
                      className="flex items-center justify-center rounded-lg"
                      style={{ width: 24, height: 24, background: `${COLORS.orange}15` }}
                    >
                      <IoStorefrontOutline size={13} style={{ color: COLORS.orange }} />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Store Name</span>
                    <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 400 }}>Optional</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. My Fashion Store"
                    value={form.storeName}
                    onChange={e => set("storeName", e.target.value)}
                    className="w-full rounded-xl px-4 py-3.5 text-[14px] outline-none transition-all"
                    style={{
                      background: "var(--feed-bg)",
                      border: "1.5px solid var(--border)",
                      color: "var(--text)",
                    }}
                    onFocus={e => e.currentTarget.style.borderColor = COLORS.blue}
                    onBlur={e => e.currentTarget.style.borderColor = "var(--border)"}
                  />
                </div>

                {/* Store URL */}
                <div>
                  <label className="flex items-center gap-2 mb-2.5">
                    <div
                      className="flex items-center justify-center rounded-lg"
                      style={{ width: 24, height: 24, background: `${COLORS.blue}15` }}
                    >
                      <IoLinkOutline size={13} style={{ color: COLORS.blue }} />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Store URL</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: COLORS.red }}>Required</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://yourstore.com"
                    value={form.storeUrl}
                    onChange={e => set("storeUrl", e.target.value)}
                    className="w-full rounded-xl px-4 py-3.5 text-[14px] outline-none transition-all"
                    style={{
                      background: "var(--feed-bg)",
                      border: "1.5px solid var(--border)",
                      color: "var(--text)",
                    }}
                    onFocus={e => e.currentTarget.style.borderColor = COLORS.blue}
                    onBlur={e => e.currentTarget.style.borderColor = "var(--border)"}
                  />
                </div>

                {/* API Base URL */}
                {form.platform === "custom_api" && (
                  <div>
                    <label className="flex items-center gap-2 mb-2.5">
                      <div
                        className="flex items-center justify-center rounded-lg"
                        style={{ width: 24, height: 24, background: `${COLORS.green}15` }}
                      >
                        <IoOpenOutline size={13} style={{ color: COLORS.green }} />
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>API Base URL</span>
                      <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 400 }}>Optional</span>
                    </label>
                    <input
                      type="url"
                      placeholder="https://yourstore.com/api/twedot/v1"
                      value={form.apiBaseUrl}
                      onChange={e => set("apiBaseUrl", e.target.value)}
                      className="w-full rounded-xl px-4 py-3.5 text-[14px] outline-none transition-all"
                      style={{
                        background: "var(--feed-bg)",
                        border: "1.5px solid var(--border)",
                        color: "var(--text)",
                      }}
                      onFocus={e => e.currentTarget.style.borderColor = COLORS.green}
                      onBlur={e => e.currentTarget.style.borderColor = "var(--border)"}
                    />
                    <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 6 }}>
                      Defaults to store URL + /api/twedot/v1 if left blank
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <div className="mx-6 mb-4 flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: `${COLORS.red}0A`, border: `1px solid ${COLORS.red}20` }}>
                  <IoCloseCircle size={16} style={{ color: COLORS.red, flexShrink: 0 }} />
                  <p style={{ fontSize: 12, color: "var(--text)" }}>{error}</p>
                </div>
              )}

              <div className="border-t px-6 py-4 flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                <p style={{ fontSize: 12, color: "var(--light-text)" }}>Step 2 of 4</p>
                <button
                  onClick={() => {
                    if (!canProceedUrl) { setError("Please enter a valid store URL"); return; }
                    setError("");
                    setStep("credentials");
                  }}
                  disabled={!canProceedUrl}
                  className="flex items-center gap-2 rounded-xl px-7 py-3 text-white font-semibold transition-all disabled:opacity-30"
                  style={{ background: COLORS.blue, fontSize: 14, boxShadow: `0 6px 20px ${COLORS.blue}30` }}
                >
                  Continue
                  <IoChevronForward size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 3: CREDENTIALS ────────────────────────────────────── */}
        {step === "credentials" && (
          <div>
            {/* Security banner */}
            <div
              className="flex items-center gap-3 rounded-2xl px-5 py-4 mb-6"
              style={{ background: `${COLORS.green}0A`, border: `1px solid ${COLORS.green}20` }}
            >
              <div
                className="flex items-center justify-center rounded-xl flex-shrink-0"
                style={{ width: 36, height: 36, background: `${COLORS.green}15` }}
              >
                <IoShieldCheckmarkOutline size={18} style={{ color: COLORS.green }} />
              </div>
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Secure & Encrypted</p>
                <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 1 }}>
                  Your credentials are encrypted at rest and never shared.
                </p>
              </div>
            </div>

            {/* Form card */}
            <div className="rounded-2xl border border-border overflow-hidden" style={{ background: "var(--background)" }}>
              <div className="p-6 space-y-6">
                {/* API Key */}
                <div>
                  <label className="flex items-center gap-2 mb-2.5">
                    <div
                      className="flex items-center justify-center rounded-lg"
                      style={{ width: 24, height: 24, background: `${COLORS.orange}15` }}
                    >
                      <IoKeyOutline size={13} style={{ color: COLORS.orange }} />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>API Key</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: COLORS.red }}>Required</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Your API key"
                    value={form.apiKey}
                    onChange={e => set("apiKey", e.target.value)}
                    className="w-full rounded-xl px-4 py-3.5 text-[14px] font-mono outline-none transition-all"
                    style={{
                      background: "var(--feed-bg)",
                      border: "1.5px solid var(--border)",
                      color: "var(--text)",
                    }}
                    onFocus={e => e.currentTarget.style.borderColor = COLORS.orange}
                    onBlur={e => e.currentTarget.style.borderColor = "var(--border)"}
                  />
                </div>

                {/* API Secret */}
                <div>
                  <label className="flex items-center gap-2 mb-2.5">
                    <div
                      className="flex items-center justify-center rounded-lg"
                      style={{ width: 24, height: 24, background: `${COLORS.red}12` }}
                    >
                      <IoLockClosedOutline size={13} style={{ color: COLORS.red }} />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>API Secret</span>
                    <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 400 }}>Optional</span>
                  </label>
                  <input
                    type="password"
                    placeholder="Your API secret"
                    value={form.apiSecret}
                    onChange={e => set("apiSecret", e.target.value)}
                    className="w-full rounded-xl px-4 py-3.5 text-[14px] font-mono outline-none transition-all"
                    style={{
                      background: "var(--feed-bg)",
                      border: "1.5px solid var(--border)",
                      color: "var(--text)",
                    }}
                    onFocus={e => e.currentTarget.style.borderColor = COLORS.red}
                    onBlur={e => e.currentTarget.style.borderColor = "var(--border)"}
                  />
                  <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 6 }}>
                    Required only if your API uses key + secret authentication
                  </p>
                </div>
              </div>

              {verifyError && (
                <div className="mx-6 mb-4 flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: `${COLORS.red}0A`, border: `1px solid ${COLORS.red}20` }}>
                  <IoCloseCircle size={16} style={{ color: COLORS.red, flexShrink: 0 }} />
                  <p style={{ fontSize: 12, color: "var(--text)" }}>{verifyError}</p>
                </div>
              )}

              <div className="border-t px-6 py-4 flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                <p style={{ fontSize: 12, color: "var(--light-text)" }}>Step 3 of 4</p>
                <button
                  onClick={() => { if (canProceedCreds) setStep("checkout"); }}
                  disabled={!canProceedCreds}
                  className="flex items-center gap-2 rounded-xl px-7 py-3 text-white font-semibold transition-all disabled:opacity-30"
                  style={{ background: COLORS.orange, fontSize: 14, boxShadow: `0 6px 20px ${COLORS.orange}30` }}
                >
                  Continue
                  <IoChevronForward size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 4: CHECKOUT CONFIG ────────────────────────────────── */}
        {step === "checkout" && (
          <div>
            {/* Checkout cards */}
            <div className="space-y-4">
              {/* Twedot Checkout */}
              <label
                className="flex items-start gap-4 rounded-2xl border p-5 cursor-pointer transition-all hover:shadow-lg"
                style={{
                  background: "var(--background)",
                  borderColor: form.twedotCheckout ? COLORS.green : "var(--border)",
                  boxShadow: form.twedotCheckout ? `0 4px 20px ${COLORS.green}15` : "none",
                }}
              >
                <div className="pt-0.5">
                  <div
                    className="flex items-center justify-center rounded-lg transition-all"
                    style={{
                      width: 22, height: 22,
                      background: form.twedotCheckout ? COLORS.green : "var(--feed-bg)",
                      border: form.twedotCheckout ? "none" : "2px solid var(--border)",
                    }}
                  >
                    {form.twedotCheckout && <IoCheckmarkCircle size={22} style={{ color: "white" }} />}
                  </div>
                  <input type="checkbox" checked={form.twedotCheckout} onChange={e => set("twedotCheckout", e.target.checked)} className="hidden" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex items-center justify-center rounded-lg"
                      style={{ width: 32, height: 32, background: `${COLORS.green}15` }}
                    >
                      <IoWalletOutline size={16} style={{ color: COLORS.green }} />
                    </div>
                    <div>
                      <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>Twedot Checkout</p>
                      <p style={{ fontSize: 11, color: "var(--light-text)" }}>Recommended</p>
                    </div>
                  </div>
                  <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 8, lineHeight: 1.6 }}>
                    Buyers pay through Twedot&apos;s secure escrow system. Funds are held safely and released when delivery is confirmed.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {[
                      { label: "Escrow Protection", color: COLORS.green },
                      { label: "In-App Payment", color: COLORS.blue },
                      { label: "Dispute Resolution", color: COLORS.orange },
                    ].map(tag => (
                      <span
                        key={tag.label}
                        className="rounded-full px-2.5 py-0.5"
                        style={{ fontSize: 10, fontWeight: 600, background: `${tag.color}12`, color: tag.color }}
                      >
                        {tag.label}
                      </span>
                    ))}
                  </div>
                </div>
              </label>

              {/* External Checkout */}
              <label
                className="flex items-start gap-4 rounded-2xl border p-5 cursor-pointer transition-all hover:shadow-lg"
                style={{
                  background: "var(--background)",
                  borderColor: form.externalCheckout ? COLORS.blue : "var(--border)",
                  boxShadow: form.externalCheckout ? `0 4px 20px ${COLORS.blue}15` : "none",
                }}
              >
                <div className="pt-0.5">
                  <div
                    className="flex items-center justify-center rounded-lg transition-all"
                    style={{
                      width: 22, height: 22,
                      background: form.externalCheckout ? COLORS.blue : "var(--feed-bg)",
                      border: form.externalCheckout ? "none" : "2px solid var(--border)",
                    }}
                  >
                    {form.externalCheckout && <IoCheckmarkCircle size={22} style={{ color: "white" }} />}
                  </div>
                  <input type="checkbox" checked={form.externalCheckout} onChange={e => set("externalCheckout", e.target.checked)} className="hidden" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex items-center justify-center rounded-lg"
                      style={{ width: 32, height: 32, background: `${COLORS.blue}15` }}
                    >
                      <IoOpenOutline size={16} style={{ color: COLORS.blue }} />
                    </div>
                    <div>
                      <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>External Checkout</p>
                      <p style={{ fontSize: 11, color: "var(--light-text)" }}>Your own checkout</p>
                    </div>
                  </div>
                  <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 8, lineHeight: 1.6 }}>
                    Buyers are redirected to your website&apos;s own checkout page to complete payment using your existing payment gateway.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {[
                      { label: "Your Gateway", color: COLORS.blue },
                      { label: "Full Control", color: COLORS.orange },
                      { label: "Your Branding", color: COLORS.red },
                    ].map(tag => (
                      <span
                        key={tag.label}
                        className="rounded-full px-2.5 py-0.5"
                        style={{ fontSize: 10, fontWeight: 600, background: `${tag.color}12`, color: tag.color }}
                      >
                        {tag.label}
                      </span>
                    ))}
                  </div>
                </div>
              </label>
            </div>

            {/* Default method toggle */}
            {form.twedotCheckout && form.externalCheckout && (
              <div className="mt-5 rounded-2xl border border-border p-5" style={{ background: "var(--background)" }}>
                <p className="mb-3" style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Default Checkout Method</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => set("defaultCheckout", "twedot")}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all"
                    style={{
                      border: `2px solid ${form.defaultCheckout === "twedot" ? COLORS.green : "var(--border)"}`,
                      background: form.defaultCheckout === "twedot" ? `${COLORS.green}08` : "transparent",
                      color: form.defaultCheckout === "twedot" ? COLORS.green : "var(--text)",
                    }}
                  >
                    <IoWalletOutline size={16} /> Twedot
                  </button>
                  <button
                    onClick={() => set("defaultCheckout", "external")}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all"
                    style={{
                      border: `2px solid ${form.defaultCheckout === "external" ? COLORS.blue : "var(--border)"}`,
                      background: form.defaultCheckout === "external" ? `${COLORS.blue}08` : "transparent",
                      color: form.defaultCheckout === "external" ? COLORS.blue : "var(--text)",
                    }}
                  >
                    <IoOpenOutline size={16} /> External
                  </button>
                </div>
              </div>
            )}

            {!form.twedotCheckout && !form.externalCheckout && (
              <div className="mt-4 flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: `${COLORS.red}0A`, border: `1px solid ${COLORS.red}20` }}>
                <IoCloseCircle size={16} style={{ color: COLORS.red, flexShrink: 0 }} />
                <p style={{ fontSize: 12, color: "var(--text)" }}>At least one checkout method must be enabled.</p>
              </div>
            )}

            <div className="mt-6 flex items-center justify-between">
              <p style={{ fontSize: 12, color: "var(--light-text)" }}>Step 4 of 4</p>
              <button
                onClick={handleConnect}
                disabled={!form.twedotCheckout && !form.externalCheckout}
                className="flex items-center gap-2 rounded-xl px-8 py-3.5 text-white font-bold transition-all disabled:opacity-30"
                style={{
                  background: `linear-gradient(135deg, ${COLORS.green}, ${COLORS.blue})`,
                  fontSize: 15,
                  boxShadow: `0 8px 24px ${COLORS.green}30`,
                }}
              >
                <IoRocketOutline size={18} />
                Connect Store
              </button>
            </div>
          </div>
        )}

        {/* ── VERIFYING ──────────────────────────────────────────────── */}
        {step === "verifying" && (
          <div className="flex flex-col items-center justify-center py-24 gap-6">
            <div
              className="flex items-center justify-center rounded-full"
              style={{ width: 88, height: 88, background: `${COLORS.blue}10` }}
            >
              <div className="animate-spin">
                <IoRefreshOutline size={40} style={{ color: COLORS.blue }} />
              </div>
            </div>
            <div className="text-center">
              <p style={{ fontSize: 20, fontWeight: 800, color: "var(--text)" }}>Connecting to your store...</p>
              <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 6, lineHeight: 1.6, maxWidth: 340 }}>
                Verifying credentials and checking your product catalogue
              </p>
            </div>
            {/* Progress dots */}
            <div className="flex gap-2 mt-2">
              {[COLORS.red, COLORS.green, COLORS.blue, COLORS.orange].map((c, i) => (
                <div
                  key={i}
                  className="rounded-full animate-pulse"
                  style={{ width: 8, height: 8, background: c, animationDelay: `${i * 200}ms` }}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── DONE ───────────────────────────────────────────────────── */}
        {step === "done" && (
          <div className="flex flex-col items-center justify-center py-20 gap-6">
            <div
              className="flex items-center justify-center rounded-full"
              style={{ width: 96, height: 96, background: `${COLORS.green}12` }}
            >
              <IoCheckmarkCircle size={56} style={{ color: COLORS.green }} />
            </div>
            <div className="text-center">
              <p style={{ fontSize: 28, fontWeight: 800, color: "var(--text)", letterSpacing: -0.5 }}>Store Connected!</p>
              <p style={{ fontSize: 14, color: "var(--light-text)", marginTop: 8, maxWidth: 420, lineHeight: 1.65 }}>
                Your store is live on Twedot. Products will start appearing in the feed as people discover them.
              </p>
            </div>
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => router.push("/connect")}
                className="flex items-center gap-2 rounded-xl px-7 py-3 text-white text-sm font-bold transition-all"
                style={{ background: `linear-gradient(135deg, ${COLORS.blue}, ${COLORS.green})`, boxShadow: `0 6px 20px ${COLORS.blue}25` }}
              >
                <IoStorefrontOutline size={16} />
                View Stores
              </button>
              <button
                onClick={() => { setForm(INITIAL); setStep("platform"); }}
                className="flex items-center gap-2 rounded-xl border border-border px-7 py-3 text-sm font-bold transition-colors hover:bg-feed-bg"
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
