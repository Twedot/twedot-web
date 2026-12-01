"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  IoArrowBack,
  IoChevronForward,
  IoGlobeOutline,
  IoLockClosedOutline,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoStorefrontOutline,
  IoRefreshOutline,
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

function ShopifyIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none">
      <path d="M37.2 10.8c-.1-.5-.5-.8-1-.8h-.1l-3.5-.3-2.4-2.4c-.3-.3-.7-.3-1-.2l-1.5.5C26.9 5.5 25.5 4 23.5 4c-.2 0-.4 0-.5.1C22.3 3.3 21.5 3 20.7 3c-3.2 0-6.3 4-7.8 9.6l-3.4 1.1c-1 .3-1.1.4-1.2 1.4L6 36.5 28.6 41l12.3-3L37.2 10.8z" fill="#95BF47"/>
      <path d="M32.6 9.7l-3.5-.3-2.4-2.4c-.1-.1-.3-.2-.4-.2v33.7L40.9 38l-3.7-27.2c-.1-.5-.5-.8-1-.8l-3.6-.3z" fill="#5E8E3E"/>
      <path d="M23.5 16.5l-1.7 5s-1.5-.8-3.3-.8c-2.7 0-2.8 1.7-2.8 2.1 0 2.3 6 3.2 6 8.6 0 4.3-2.7 7-6.3 7a8.6 8.6 0 01-4.6-1.3l.8-3.2s1.6 1.1 3 1.1c.9 0 1.6-.6 1.6-1.6 0-2.8-4.9-2.9-4.9-8.1 0-4.2 3-8.2 9-8.2 2.4 0 3.2.7 3.2.7z" fill="white"/>
    </svg>
  );
}

function WooIcon() {
  return (
    <svg width="40" height="28" viewBox="0 0 120 70" fill="none">
      <rect width="120" height="70" rx="14" fill="#7F54B3"/>
      <text x="60" y="47" textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="34" fill="white" letterSpacing="-1">Woo</text>
    </svg>
  );
}

export default function ConnectNewStorePage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<Step>("platform");
  const [form, setForm] = useState<FormState>(INITIAL);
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

  return (
    <div className="h-[calc(100vh-3.5rem)] overflow-y-auto">
      <div className="mx-auto max-w-[600px] px-5 py-6 md:px-8">

        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <button onClick={() => {
            if (step === "platform") router.push("/connect");
            else if (step === "url") setStep("platform");
            else if (step === "credentials") setStep("url");
            else if (step === "checkout") setStep("credentials");
            else router.push("/connect");
          }} className="flex items-center justify-center rounded-full hover:bg-feed-bg transition-colors" style={{ width: 36, height: 36 }}>
            <IoArrowBack size={20} className="text-text" />
          </button>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--text)" }}>Connect a Store</h1>
            <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 2 }}>
              {step === "platform" && "Choose your platform"}
              {step === "url" && "Enter your store details"}
              {step === "credentials" && "API credentials"}
              {step === "checkout" && "Checkout preferences"}
              {step === "verifying" && "Verifying connection..."}
              {step === "done" && "Store connected!"}
            </p>
          </div>
        </div>

        {/* Progress bar */}
        {step !== "done" && (
          <div className="flex gap-1.5 mb-8">
            {["platform", "url", "credentials", "checkout"].map((s, i) => (
              <div key={s} className="flex-1 h-1 rounded-full transition-colors" style={{
                background: ["platform", "url", "credentials", "checkout"].indexOf(step === "verifying" ? "checkout" : step) >= i ? "#6B4EFF" : "var(--border)",
              }} />
            ))}
          </div>
        )}

        {/* ═══ Step 1: Platform ═══ */}
        {step === "platform" && (
          <div className="space-y-3">
            <button
              onClick={() => { set("platform", "custom_api"); setStep("url"); }}
              className="group w-full flex items-center gap-4 rounded-2xl border border-border bg-background px-5 py-5 text-left transition-all hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
            >
              <div className="flex items-center justify-center rounded-xl" style={{ width: 56, height: 56, background: "#EDE9FE" }}>
                <IoGlobeOutline size={28} style={{ color: "#6B4EFF" }} />
              </div>
              <div className="flex-1 min-w-0">
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>Custom Website</p>
                <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 2 }}>Connect any website with an API</p>
              </div>
              <IoChevronForward size={18} className="text-light-text group-hover:text-primary transition-colors" />
            </button>

            <button
              onClick={() => { set("platform", "shopify"); setStep("url"); }}
              className="group w-full flex items-center gap-4 rounded-2xl border border-border bg-background px-5 py-5 text-left transition-all hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
            >
              <div className="flex items-center justify-center" style={{ width: 56, height: 56 }}>
                <ShopifyIcon />
              </div>
              <div className="flex-1 min-w-0">
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>Shopify</p>
                <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 2 }}>Connect your Shopify store</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full px-2.5 py-0.5" style={{ fontSize: 10, fontWeight: 600, background: "rgba(107,78,255,0.1)", color: "#6B4EFF" }}>Coming Soon</span>
                <IoChevronForward size={18} className="text-light-text" />
              </div>
            </button>

            <button
              onClick={() => { set("platform", "woocommerce"); setStep("url"); }}
              className="group w-full flex items-center gap-4 rounded-2xl border border-border bg-background px-5 py-5 text-left transition-all hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
            >
              <div className="flex items-center justify-center" style={{ width: 56, height: 56 }}>
                <WooIcon />
              </div>
              <div className="flex-1 min-w-0">
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>WooCommerce</p>
                <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 2 }}>Connect your WooCommerce store</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full px-2.5 py-0.5" style={{ fontSize: 10, fontWeight: 600, background: "rgba(107,78,255,0.1)", color: "#6B4EFF" }}>Coming Soon</span>
                <IoChevronForward size={18} className="text-light-text" />
              </div>
            </button>
          </div>
        )}

        {/* ═══ Step 2: Store URL ═══ */}
        {step === "url" && (
          <div className="space-y-5">
            <div>
              <label className="block mb-1.5" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Store Name</label>
              <input
                type="text"
                placeholder="e.g. My Fashion Store"
                value={form.storeName}
                onChange={e => set("storeName", e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-text placeholder:text-light-text/50 focus:border-primary focus:outline-none transition-colors"
              />
              <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 4 }}>Optional — we&apos;ll use your website name if left blank</p>
            </div>

            <div>
              <label className="block mb-1.5" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Store URL <span className="text-red-400">*</span></label>
              <input
                type="url"
                placeholder="https://yourstore.com"
                value={form.storeUrl}
                onChange={e => set("storeUrl", e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-text placeholder:text-light-text/50 focus:border-primary focus:outline-none transition-colors"
              />
            </div>

            {form.platform === "custom_api" && (
              <div>
                <label className="block mb-1.5" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>API Base URL</label>
                <input
                  type="url"
                  placeholder="https://yourstore.com/api/twedot/v1"
                  value={form.apiBaseUrl}
                  onChange={e => set("apiBaseUrl", e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-text placeholder:text-light-text/50 focus:border-primary focus:outline-none transition-colors"
                />
                <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 4 }}>Defaults to your store URL + /api/twedot/v1 if left blank</p>
              </div>
            )}

            {error && <p className="text-red-400 text-sm">{error}</p>}

            <button
              onClick={() => {
                if (!canProceedUrl) { setError("Please enter a valid store URL"); return; }
                setError("");
                setStep("credentials");
              }}
              disabled={!canProceedUrl}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-white font-semibold transition-opacity disabled:opacity-40"
              style={{ background: "#1a1a2e", fontSize: 14 }}
            >
              Continue
              <IoChevronForward size={16} />
            </button>
          </div>
        )}

        {/* ═══ Step 3: Credentials ═══ */}
        {step === "credentials" && (
          <div className="space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <IoLockClosedOutline size={18} className="flex-shrink-0 mt-0.5" style={{ color: "#6B4EFF" }} />
              <p style={{ fontSize: 12, lineHeight: 1.5, color: "var(--text)" }}>
                Your credentials are encrypted and stored securely. They are used only to retrieve your products from your store.
              </p>
            </div>

            <div>
              <label className="block mb-1.5" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>API Key <span className="text-red-400">*</span></label>
              <input
                type="text"
                placeholder="Your API key"
                value={form.apiKey}
                onChange={e => set("apiKey", e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-text placeholder:text-light-text/50 focus:border-primary focus:outline-none transition-colors font-mono"
              />
            </div>

            <div>
              <label className="block mb-1.5" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>API Secret</label>
              <input
                type="password"
                placeholder="Your API secret (optional)"
                value={form.apiSecret}
                onChange={e => set("apiSecret", e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-text placeholder:text-light-text/50 focus:border-primary focus:outline-none transition-colors font-mono"
              />
              <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 4 }}>Required only if your API uses key+secret authentication</p>
            </div>

            {verifyError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3">
                <IoCloseCircle size={16} className="text-red-400 flex-shrink-0" />
                <p style={{ fontSize: 12, color: "var(--text)" }}>{verifyError}</p>
              </div>
            )}

            <button
              onClick={() => {
                if (!canProceedCreds) return;
                setStep("checkout");
              }}
              disabled={!canProceedCreds}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-white font-semibold transition-opacity disabled:opacity-40"
              style={{ background: "#1a1a2e", fontSize: 14 }}
            >
              Continue
              <IoChevronForward size={16} />
            </button>
          </div>
        )}

        {/* ═══ Step 4: Checkout Config ═══ */}
        {step === "checkout" && (
          <div className="space-y-5">
            <p style={{ fontSize: 13, color: "var(--light-text)", lineHeight: 1.6 }}>
              Choose how buyers can pay for your products on Twedot.
            </p>

            {/* Twedot Checkout */}
            <label className="flex items-center gap-4 rounded-2xl border border-border bg-background px-5 py-4 cursor-pointer transition-all hover:border-primary/30">
              <input
                type="checkbox"
                checked={form.twedotCheckout}
                onChange={e => set("twedotCheckout", e.target.checked)}
                className="accent-[#6B4EFF] w-4 h-4"
              />
              <div className="flex-1">
                <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>Twedot Checkout</p>
                <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 2 }}>Buyers pay through Twedot&apos;s escrow system. Funds are held safely and released on delivery confirmation.</p>
              </div>
            </label>

            {/* External Checkout */}
            <label className="flex items-center gap-4 rounded-2xl border border-border bg-background px-5 py-4 cursor-pointer transition-all hover:border-primary/30">
              <input
                type="checkbox"
                checked={form.externalCheckout}
                onChange={e => set("externalCheckout", e.target.checked)}
                className="accent-[#6B4EFF] w-4 h-4"
              />
              <div className="flex-1">
                <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>External Checkout</p>
                <p style={{ fontSize: 11, color: "var(--light-text)", marginTop: 2 }}>Buyers are redirected to your website&apos;s own checkout page to complete payment.</p>
              </div>
            </label>

            {form.twedotCheckout && form.externalCheckout && (
              <div>
                <label className="block mb-1.5" style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Default Checkout Method</label>
                <div className="flex gap-3">
                  <button
                    onClick={() => set("defaultCheckout", "twedot")}
                    className="flex-1 rounded-xl border px-4 py-3 text-sm font-semibold transition-all"
                    style={{
                      borderColor: form.defaultCheckout === "twedot" ? "#6B4EFF" : "var(--border)",
                      background: form.defaultCheckout === "twedot" ? "rgba(107,78,255,0.08)" : "transparent",
                      color: form.defaultCheckout === "twedot" ? "#6B4EFF" : "var(--text)",
                    }}
                  >
                    Twedot
                  </button>
                  <button
                    onClick={() => set("defaultCheckout", "external")}
                    className="flex-1 rounded-xl border px-4 py-3 text-sm font-semibold transition-all"
                    style={{
                      borderColor: form.defaultCheckout === "external" ? "#6B4EFF" : "var(--border)",
                      background: form.defaultCheckout === "external" ? "rgba(107,78,255,0.08)" : "transparent",
                      color: form.defaultCheckout === "external" ? "#6B4EFF" : "var(--text)",
                    }}
                  >
                    External
                  </button>
                </div>
              </div>
            )}

            {!form.twedotCheckout && !form.externalCheckout && (
              <p className="text-red-400 text-sm">At least one checkout method must be enabled.</p>
            )}

            <button
              onClick={handleConnect}
              disabled={!form.twedotCheckout && !form.externalCheckout}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-white font-semibold transition-opacity disabled:opacity-40"
              style={{ background: "#6B4EFF", fontSize: 14 }}
            >
              Connect Store
              <IoStorefrontOutline size={16} />
            </button>
          </div>
        )}

        {/* ═══ Verifying ═══ */}
        {step === "verifying" && (
          <div className="flex flex-col items-center justify-center py-20 gap-5">
            <div className="animate-spin">
              <IoRefreshOutline size={40} style={{ color: "#6B4EFF" }} />
            </div>
            <div className="text-center">
              <p style={{ fontSize: 16, fontWeight: 600, color: "var(--text)" }}>Connecting to your store...</p>
              <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 4 }}>Verifying credentials and retrieving products</p>
            </div>
          </div>
        )}

        {/* ═══ Done ═══ */}
        {step === "done" && (
          <div className="flex flex-col items-center justify-center py-16 gap-5">
            <div className="flex items-center justify-center rounded-full" style={{ width: 80, height: 80, background: "rgba(34,197,94,0.1)" }}>
              <IoCheckmarkCircle size={48} style={{ color: "#22C55E" }} />
            </div>
            <div className="text-center">
              <p style={{ fontSize: 20, fontWeight: 700, color: "var(--text)" }}>Store Connected!</p>
              <p style={{ fontSize: 13, color: "var(--light-text)", marginTop: 6, maxWidth: 340, lineHeight: 1.6 }}>
                Your store is now connected to Twedot. Your products will begin appearing in the feed as people discover them.
              </p>
            </div>
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => router.push("/connect")}
                className="rounded-xl px-6 py-3 text-sm font-semibold transition-colors"
                style={{ background: "#1a1a2e", color: "white" }}
              >
                View Connected Stores
              </button>
              <button
                onClick={() => { setForm(INITIAL); setStep("platform"); }}
                className="rounded-xl border border-border px-6 py-3 text-sm font-semibold transition-colors hover:bg-feed-bg"
                style={{ color: "var(--text)" }}
              >
                Connect Another
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
