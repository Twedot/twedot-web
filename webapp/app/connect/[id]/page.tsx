"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  IoArrowBack,
  IoCheckmarkCircle,
  IoTimeOutline,
  IoStorefrontOutline,
  IoOpenOutline,
  IoWalletOutline,
  IoRefreshOutline,
  IoTrashOutline,
  IoLinkOutline,
  IoAlertCircleOutline,
  IoCartOutline,
  IoShieldCheckmarkOutline,
  IoFlashOutline,
  IoCubeOutline,
  IoTrendingUpOutline,
  IoSettingsOutline,
  IoCodeSlashOutline,
  IoChevronForward,
  IoEllipsisHorizontal,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api";

const C = {
  red: "#FF4757",
  green: "#2ED573",
  blue: "#1E90FF",
  orange: "#FFA502",
  purple: "#6B4EFF",
  pink: "#FF6B9D",
  dark: "#1a1a2e",
};

interface ConnectedStore {
  id: string;
  platform: string;
  store_name: string | null;
  store_url: string;
  external_store_id?: string;
  connection_status: "active" | "pending" | "error" | "expired" | "disconnected";
  checkout_configuration: {
    twedotEnabled: boolean;
    externalEnabled: boolean;
    defaultCheckout: "twedot" | "external";
  } | null;
  product_count?: number;
  last_synced_at?: string | null;
  store_image_url?: string | null;
  verified?: boolean;
  created_at: string;
  updated_at?: string;
}

function timeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return "Never";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function ManageStorePage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const storeId = params.id as string;

  const [store, setStore] = useState<ConnectedStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showDisconnect, setShowDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [savingCheckout, setSavingCheckout] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const [twedotEnabled, setTwedotEnabled] = useState(true);
  const [externalEnabled, setExternalEnabled] = useState(true);
  const [defaultCheckout, setDefaultCheckout] = useState<"twedot" | "external">("twedot");

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  const loadStore = useCallback(async () => {
    try {
      const res = await apiGet<ConnectedStore>(`/integrations/${storeId}`);
      setStore(res);
      if (res.checkout_configuration) {
        setTwedotEnabled(res.checkout_configuration.twedotEnabled);
        setExternalEnabled(res.checkout_configuration.externalEnabled);
        setDefaultCheckout(res.checkout_configuration.defaultCheckout);
      }
    } catch {
      router.replace("/connect");
    }
  }, [storeId, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    setLoading(true);
    loadStore().finally(() => setLoading(false));
  }, [isAuthenticated, loadStore]);

  const handleVerify = async () => {
    setSyncing(true);
    try {
      await apiPost(`/integrations/${storeId}/verify`);
      await loadStore();
    } catch {}
    setSyncing(false);
  };

  const handleReconnect = async () => {
    setSyncing(true);
    try {
      await apiPost(`/integrations/${storeId}/reconnect`);
      await loadStore();
    } catch {}
    setSyncing(false);
  };

  const handleSaveCheckout = async () => {
    setSavingCheckout(true);
    try {
      await apiPatch(`/integrations/${storeId}`, {
        checkoutConfiguration: { twedotEnabled, externalEnabled, defaultCheckout },
      });
      await loadStore();
    } catch {}
    setSavingCheckout(false);
    setShowSettings(false);
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await apiDelete(`/integrations/${storeId}`);
      router.replace("/connect");
    } catch {
      setDisconnecting(false);
    }
  };

  if (!isAuthenticated) return null;

  if (loading) {
    return (
      <div className="h-[calc(100vh-3.5rem)] overflow-y-auto bg-background">
        <div className="mx-auto max-w-[900px] px-4 py-6">
          <div className="h-[200px] rounded-3xl animate-pulse bg-feed-bg" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
            {[0,1,2,3].map(i => <div key={i} className="h-24 rounded-2xl animate-pulse bg-feed-bg" />)}
          </div>
        </div>
      </div>
    );
  }

  if (!store) return null;
  const domain = store.store_url.replace(/^https?:\/\//, "");
  const isOk = store.connection_status === "active";
  const isError = store.connection_status === "error" || store.connection_status === "expired";

  const placeholderProducts = [
    { color: C.blue, name: "Product", price: "—" },
    { color: C.orange, name: "Product", price: "—" },
    { color: C.green, name: "Product", price: "—" },
    { color: C.pink, name: "Product", price: "—" },
    { color: C.purple, name: "Product", price: "—" },
  ];

  return (
    <div className="h-[calc(100vh-3.5rem)] overflow-y-auto bg-background">
      <div className="mx-auto max-w-[900px] px-4 py-5 md:px-8">

        {/* Back button */}
        <button onClick={() => router.push("/connect")} className="flex items-center gap-2 mb-4 text-light-text hover:text-text transition-colors text-[13px]">
          <IoArrowBack size={16} />
          Back to stores
        </button>

        {/* ── Hero Banner ─────────────────────────────────────── */}
        <div className="rounded-3xl overflow-hidden relative" style={{ background: `linear-gradient(135deg, ${C.purple}, ${C.blue}, ${C.green})` }}>
          {/* Decorative shapes */}
          <div className="absolute top-0 right-0 w-40 h-40 rounded-full opacity-20" style={{ background: C.orange, transform: "translate(30%, -40%)" }} />
          <div className="absolute bottom-0 left-0 w-32 h-32 rounded-full opacity-15" style={{ background: C.pink, transform: "translate(-20%, 40%)" }} />
          <div className="absolute top-1/2 right-1/4 w-20 h-20 rounded-2xl opacity-10 rotate-12" style={{ background: "white" }} />

          <div className="relative px-6 py-7 md:px-10 md:py-9 flex items-center gap-6">
            {/* Store icon */}
            <div className="shrink-0 flex items-center justify-center rounded-2xl shadow-lg" style={{ width: 72, height: 72, background: "rgba(255,255,255,0.95)" }}>
              {store.store_image_url ? (
                <img src={store.store_image_url} alt="" className="w-full h-full rounded-2xl object-cover" />
              ) : (
                <IoStorefrontOutline size={32} style={{ color: C.purple }} />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-white truncate" style={{ fontSize: 26, fontWeight: 800 }}>{store.store_name || domain}</h1>
                {store.verified && (
                  <div className="flex items-center gap-1 rounded-full px-2.5 py-0.5" style={{ background: "rgba(255,255,255,0.2)", backdropFilter: "blur(4px)" }}>
                    <IoShieldCheckmarkOutline size={12} className="text-white" />
                    <span className="text-[10px] font-bold text-white">Verified</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1.5">
                <a href={store.store_url} target="_blank" rel="noopener noreferrer" className="text-white/80 hover:text-white text-[12px] flex items-center gap-1 transition-colors">
                  <IoOpenOutline size={12} />
                  {domain}
                </a>
                <span className="text-white/40">·</span>
                <span className="text-white/60 text-[12px]">Connected {formatDate(store.created_at)}</span>
              </div>
              {/* Status pill */}
              <div className="mt-3 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold" style={{
                  background: isOk ? "rgba(46,213,115,0.2)" : isError ? "rgba(255,71,87,0.2)" : "rgba(255,165,2,0.2)",
                  color: "white",
                }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: isOk ? C.green : isError ? C.red : C.orange }} />
                  {isOk ? "Live" : isError ? "Error" : "Pending"}
                </span>
                <span className="text-white/50 text-[11px] capitalize">{store.platform.replace("_", " ")}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="hidden md:flex flex-col gap-2 shrink-0">
              <button onClick={handleVerify} disabled={syncing} className="flex items-center gap-2 rounded-xl px-4 py-2 text-[12px] font-bold text-white transition-all hover:scale-105 disabled:opacity-50" style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(4px)" }}>
                <IoRefreshOutline size={14} className={syncing ? "animate-spin" : ""} />
                Verify
              </button>
              <button onClick={() => setShowSettings(true)} className="flex items-center gap-2 rounded-xl px-4 py-2 text-[12px] font-bold text-white transition-all hover:scale-105" style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(4px)" }}>
                <IoSettingsOutline size={14} />
                Settings
              </button>
            </div>
          </div>
        </div>

        {/* Error banner */}
        {isError && (
          <div className="flex items-center gap-3 rounded-2xl mt-4 px-5 py-4" style={{ background: `${C.red}10`, border: `1px solid ${C.red}25` }}>
            <IoAlertCircleOutline size={20} style={{ color: C.red }} className="shrink-0" />
            <p className="flex-1 text-[12px]" style={{ color: C.red }}>
              {store.connection_status === "expired" ? "Credentials expired." : "Connection error."} Reconnect to resume syncing.
            </p>
            <button onClick={handleReconnect} disabled={syncing} className="shrink-0 rounded-full px-4 py-1.5 text-[11px] font-bold text-white disabled:opacity-50" style={{ background: C.red }}>
              Reconnect
            </button>
          </div>
        )}

        {/* ── Stat Cards ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          {/* Products */}
          <div className="rounded-2xl p-4 relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${C.blue}18, ${C.blue}08)`, border: `1px solid ${C.blue}20` }}>
            <div className="absolute top-0 right-0 w-16 h-16 rounded-full opacity-20" style={{ background: C.blue, transform: "translate(30%, -40%)" }} />
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${C.blue}20` }}>
                <IoCubeOutline size={14} style={{ color: C.blue }} />
              </div>
            </div>
            <p style={{ fontSize: 28, fontWeight: 800, color: "var(--text)" }}>{store.product_count ?? 0}</p>
            <p style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600, marginTop: 2 }}>Products</p>
          </div>

          {/* Last Synced */}
          <div className="rounded-2xl p-4 relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${C.green}18, ${C.green}08)`, border: `1px solid ${C.green}20` }}>
            <div className="absolute top-0 right-0 w-16 h-16 rounded-full opacity-20" style={{ background: C.green, transform: "translate(30%, -40%)" }} />
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${C.green}20` }}>
                <IoTimeOutline size={14} style={{ color: C.green }} />
              </div>
            </div>
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--text)", marginTop: 8 }}>{timeAgo(store.last_synced_at)}</p>
            <p style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600, marginTop: 2 }}>Last Sync</p>
          </div>

          {/* Orders */}
          <div className="rounded-2xl p-4 relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${C.orange}18, ${C.orange}08)`, border: `1px solid ${C.orange}20` }}>
            <div className="absolute top-0 right-0 w-16 h-16 rounded-full opacity-20" style={{ background: C.orange, transform: "translate(30%, -40%)" }} />
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${C.orange}20` }}>
                <IoCartOutline size={14} style={{ color: C.orange }} />
              </div>
            </div>
            <p style={{ fontSize: 28, fontWeight: 800, color: "var(--text)" }}>0</p>
            <p style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600, marginTop: 2 }}>Orders</p>
          </div>

          {/* Revenue */}
          <div className="rounded-2xl p-4 relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${C.purple}18, ${C.purple}08)`, border: `1px solid ${C.purple}20` }}>
            <div className="absolute top-0 right-0 w-16 h-16 rounded-full opacity-20" style={{ background: C.purple, transform: "translate(30%, -40%)" }} />
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${C.purple}20` }}>
                <IoTrendingUpOutline size={14} style={{ color: C.purple }} />
              </div>
            </div>
            <p style={{ fontSize: 28, fontWeight: 800, color: "var(--text)" }}>$0</p>
            <p style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600, marginTop: 2 }}>Revenue</p>
          </div>
        </div>

        {/* ── Latest Products ────────────────────────────────── */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "var(--text)" }}>Latest Products</h2>
            {(store.product_count ?? 0) > 5 && (
              <button className="text-[12px] font-semibold flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: C.purple }}>
                View all <IoChevronForward size={12} />
              </button>
            )}
          </div>

          {(store.product_count ?? 0) === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center">
              <div className="flex justify-center mb-3">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: `${C.purple}10` }}>
                  <IoCubeOutline size={28} style={{ color: C.purple, opacity: 0.5 }} />
                </div>
              </div>
              <p className="text-[14px] font-bold text-text">No products yet</p>
              <p className="text-[12px] text-light-text mt-1 max-w-xs mx-auto">
                Send your first <code className="px-1.5 py-0.5 rounded bg-feed-bg text-[11px]">product.created</code> webhook to see products here.
              </p>
              <button onClick={() => router.push("/connect/docs#webhooks")} className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[12px] font-bold text-white" style={{ background: C.purple }}>
                <IoCodeSlashOutline size={14} />
                View Docs
              </button>
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
              {placeholderProducts.map((p, i) => (
                <div key={i} className="shrink-0 rounded-2xl overflow-hidden border border-border" style={{ width: 155 }}>
                  <div className="relative" style={{ height: 120, background: `linear-gradient(135deg, ${p.color}15, ${p.color}08)` }}>
                    <div className="flex items-center justify-center h-full">
                      <IoCubeOutline size={36} style={{ color: p.color, opacity: 0.3 }} />
                    </div>
                    <div className="absolute top-2 right-2 rounded-full px-2 py-0.5 text-[9px] font-bold text-white" style={{ background: p.color }}>
                      NEW
                    </div>
                  </div>
                  <div className="p-3 bg-background">
                    <div className="h-2.5 rounded-full bg-border" style={{ width: "75%" }} />
                    <div className="h-2 rounded-full bg-border mt-2" style={{ width: "50%" }} />
                    <div className="flex items-center justify-between mt-3">
                      <div className="h-3 rounded-full" style={{ width: 40, background: `${p.color}30` }} />
                      <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: `${p.color}15` }}>
                        <IoCartOutline size={12} style={{ color: p.color }} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Quick Actions Row ──────────────────────────────── */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
          <button onClick={handleVerify} disabled={syncing} className="rounded-2xl border border-border p-4 text-left hover:border-blue-400/40 transition-all group disabled:opacity-50">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ background: `${C.blue}15` }}>
              <IoRefreshOutline size={18} className={syncing ? "animate-spin" : ""} style={{ color: C.blue }} />
            </div>
            <p className="text-[12px] font-bold text-text">Verify</p>
            <p className="text-[10px] text-light-text mt-0.5">Test connection</p>
          </button>

          <button onClick={() => window.open(store.store_url, "_blank")} className="rounded-2xl border border-border p-4 text-left hover:border-green-400/40 transition-all group">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ background: `${C.green}15` }}>
              <IoOpenOutline size={18} style={{ color: C.green }} />
            </div>
            <p className="text-[12px] font-bold text-text">Visit Store</p>
            <p className="text-[10px] text-light-text mt-0.5">Open in new tab</p>
          </button>

          <button onClick={() => router.push("/connect/docs")} className="rounded-2xl border border-border p-4 text-left hover:border-purple-400/40 transition-all group">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ background: `${C.purple}15` }}>
              <IoCodeSlashOutline size={18} style={{ color: C.purple }} />
            </div>
            <p className="text-[12px] font-bold text-text">API Docs</p>
            <p className="text-[10px] text-light-text mt-0.5">Integration guide</p>
          </button>

          <button onClick={() => setShowDisconnect(true)} className="rounded-2xl border border-border p-4 text-left hover:border-red-400/40 transition-all group">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ background: `${C.red}15` }}>
              <IoTrashOutline size={18} style={{ color: C.red }} />
            </div>
            <p className="text-[12px] font-bold text-text">Disconnect</p>
            <p className="text-[10px] text-light-text mt-0.5">Remove store</p>
          </button>
        </div>

        {/* ── Mobile Action Buttons ──────────────────────────── */}
        <div className="flex md:hidden gap-2 mt-5">
          <button onClick={handleVerify} disabled={syncing} className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-[12px] font-bold text-white disabled:opacity-50" style={{ background: C.blue }}>
            <IoRefreshOutline size={14} className={syncing ? "animate-spin" : ""} /> Verify
          </button>
          <button onClick={() => setShowSettings(true)} className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-[12px] font-bold text-white" style={{ background: C.purple }}>
            <IoSettingsOutline size={14} /> Settings
          </button>
        </div>

        <div className="h-8" />
      </div>

      {/* ── Settings Modal ──────────────────────────────────── */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 px-4" onClick={() => setShowSettings(false)}>
          <div className="rounded-t-3xl md:rounded-3xl bg-background border border-border w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text)" }}>Checkout Settings</h3>
              <button onClick={() => setShowSettings(false)} className="text-light-text hover:text-text">
                <IoEllipsisHorizontal size={20} />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={twedotEnabled} onChange={e => setTwedotEnabled(e.target.checked)} className="accent-[#6B4EFF] w-4 h-4" />
                <div>
                  <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Twedot Checkout</p>
                  <p style={{ fontSize: 11, color: "var(--light-text)" }}>Escrow-protected payments through Twedot</p>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={externalEnabled} onChange={e => setExternalEnabled(e.target.checked)} className="accent-[#6B4EFF] w-4 h-4" />
                <div>
                  <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>External Checkout</p>
                  <p style={{ fontSize: 11, color: "var(--light-text)" }}>Redirect buyers to your website checkout</p>
                </div>
              </label>

              {twedotEnabled && externalEnabled && (
                <div>
                  <p className="mb-2" style={{ fontSize: 12, fontWeight: 600, color: "var(--text)" }}>Default method</p>
                  <div className="flex gap-2">
                    <button onClick={() => setDefaultCheckout("twedot")} className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-all flex items-center gap-2" style={{ borderColor: defaultCheckout === "twedot" ? C.purple : "var(--border)", background: defaultCheckout === "twedot" ? `${C.purple}10` : "transparent", color: defaultCheckout === "twedot" ? C.purple : "var(--text)" }}>
                      <IoWalletOutline size={14} /> Twedot
                    </button>
                    <button onClick={() => setDefaultCheckout("external")} className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-all flex items-center gap-2" style={{ borderColor: defaultCheckout === "external" ? C.purple : "var(--border)", background: defaultCheckout === "external" ? `${C.purple}10` : "transparent", color: defaultCheckout === "external" ? C.purple : "var(--text)" }}>
                      <IoOpenOutline size={14} /> External
                    </button>
                  </div>
                </div>
              )}

              <button onClick={handleSaveCheckout} disabled={savingCheckout} className="w-full rounded-xl py-3 text-sm font-bold text-white transition-opacity disabled:opacity-50" style={{ background: C.purple }}>
                {savingCheckout ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Disconnect Modal ────────────────────────────────── */}
      {showDisconnect && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={() => setShowDisconnect(false)}>
          <div className="rounded-3xl bg-background border border-border p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-center mb-4">
              <div className="flex items-center justify-center rounded-2xl" style={{ width: 56, height: 56, background: `${C.red}12` }}>
                <IoTrashOutline size={26} style={{ color: C.red }} />
              </div>
            </div>
            <h3 className="text-center" style={{ fontSize: 18, fontWeight: 700, color: "var(--text)" }}>
              Disconnect {store.store_name || domain}?
            </h3>
            <p className="text-center mt-2" style={{ fontSize: 13, color: "var(--light-text)", lineHeight: 1.5 }}>
              Products will stop appearing in the Twedot feed. You can reconnect anytime.
            </p>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowDisconnect(false)} className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold transition-colors hover:bg-feed-bg" style={{ color: "var(--text)" }}>
                Cancel
              </button>
              <button onClick={handleDisconnect} disabled={disconnecting} className="flex-1 rounded-xl py-3 text-sm font-semibold text-white transition-opacity disabled:opacity-50" style={{ background: C.red }}>
                {disconnecting ? "Disconnecting..." : "Disconnect"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
