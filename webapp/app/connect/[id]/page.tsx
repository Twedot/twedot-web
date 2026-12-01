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
  IoSettingsOutline,
  IoCartOutline,
  IoEllipseOutline,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api";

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

function StatusBadge({ status }: { status: string }) {
  const color = status === "active" ? "#22C55E" : status === "pending" ? "#EAB308" : "#EF4444";
  const label = status === "active" ? "Connected" : status === "pending" ? "Pending" : status === "expired" ? "Expired" : status === "error" ? "Error" : "Disconnected";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1" style={{ background: `${color}15`, fontSize: 12, fontWeight: 600, color }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, display: "inline-block" }} />
      {label}
    </span>
  );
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

  const handleSync = async () => {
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
      <div className="h-[calc(100vh-3.5rem)] overflow-y-auto">
        <div className="mx-auto max-w-[800px] px-5 py-6 md:px-8">
          <div className="flex items-center gap-3 mb-8">
            <div className="h-9 w-9 rounded-full animate-pulse bg-feed-bg" />
            <div className="space-y-2">
              <div className="h-5 w-48 rounded animate-pulse bg-feed-bg" />
              <div className="h-3 w-32 rounded animate-pulse bg-feed-bg" />
            </div>
          </div>
          <div className="h-48 rounded-2xl animate-pulse bg-feed-bg" />
        </div>
      </div>
    );
  }

  if (!store) return null;
  const domain = store.store_url.replace(/^https?:\/\//, "");

  return (
    <div className="h-[calc(100vh-3.5rem)] overflow-y-auto">
      <div className="mx-auto max-w-[800px] px-5 py-6 md:px-8">

        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <button onClick={() => router.push("/connect")} className="flex items-center justify-center rounded-full hover:bg-feed-bg transition-colors" style={{ width: 36, height: 36 }}>
            <IoArrowBack size={20} className="text-text" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--text)" }} className="truncate">{store.store_name || domain}</h1>
              <StatusBadge status={store.connection_status} />
            </div>
            <div className="flex items-center gap-1.5 mt-1" style={{ fontSize: 12, color: "var(--light-text)" }}>
              <IoOpenOutline size={12} />
              <a href={store.store_url} target="_blank" rel="noopener noreferrer" className="hover:underline truncate">{domain}</a>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          <div className="rounded-2xl border border-border bg-background px-4 py-4">
            <div className="flex items-center gap-2 mb-2">
              <IoCartOutline size={16} style={{ color: "#6B4EFF" }} />
              <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600 }}>Products</span>
            </div>
            <p style={{ fontSize: 24, fontWeight: 700, color: "var(--text)" }}>{store.product_count ?? "—"}</p>
          </div>
          <div className="rounded-2xl border border-border bg-background px-4 py-4">
            <div className="flex items-center gap-2 mb-2">
              <IoTimeOutline size={16} style={{ color: "#6B4EFF" }} />
              <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600 }}>Last Synced</span>
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", marginTop: 4 }}>{timeAgo(store.last_synced_at)}</p>
          </div>
          <div className="rounded-2xl border border-border bg-background px-4 py-4">
            <div className="flex items-center gap-2 mb-2">
              <IoLinkOutline size={16} style={{ color: "#6B4EFF" }} />
              <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600 }}>Platform</span>
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", marginTop: 4, textTransform: "capitalize" }}>{store.platform.replace("_", " ")}</p>
          </div>
          <div className="rounded-2xl border border-border bg-background px-4 py-4">
            <div className="flex items-center gap-2 mb-2">
              <IoEllipseOutline size={16} style={{ color: "#6B4EFF" }} />
              <span style={{ fontSize: 11, color: "var(--light-text)", fontWeight: 600 }}>Connected</span>
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", marginTop: 4 }}>{timeAgo(store.created_at)}</p>
          </div>
        </div>

        {/* Error / Expired Banner */}
        {(store.connection_status === "error" || store.connection_status === "expired") && (
          <div className="flex items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 px-5 py-4 mb-6">
            <IoAlertCircleOutline size={22} className="text-red-400 flex-shrink-0" />
            <div className="flex-1">
              <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>
                {store.connection_status === "expired" ? "Connection expired" : "Connection error"}
              </p>
              <p style={{ fontSize: 12, color: "var(--light-text)", marginTop: 2 }}>
                {store.connection_status === "expired"
                  ? "Your API credentials have expired. Reconnect to resume product syncing."
                  : "There was an error communicating with your store. Try reconnecting."}
              </p>
            </div>
            <button onClick={handleReconnect} disabled={syncing} className="flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-50" style={{ background: "#6B4EFF" }}>
              <IoRefreshOutline size={14} className={syncing ? "animate-spin" : ""} />
              Reconnect
            </button>
          </div>
        )}

        {/* Checkout Settings */}
        <section className="rounded-2xl border border-border bg-background overflow-hidden mb-6">
          <div className="flex items-center gap-3 px-6 py-4 border-b border-border">
            <IoSettingsOutline size={18} style={{ color: "#6B4EFF" }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "var(--text)" }}>Checkout Settings</h2>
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
                  <button onClick={() => setDefaultCheckout("twedot")} className="rounded-lg border px-4 py-2 text-xs font-semibold transition-all" style={{ borderColor: defaultCheckout === "twedot" ? "#6B4EFF" : "var(--border)", background: defaultCheckout === "twedot" ? "rgba(107,78,255,0.08)" : "transparent", color: defaultCheckout === "twedot" ? "#6B4EFF" : "var(--text)" }}>
                    <IoWalletOutline size={14} className="inline mr-1" /> Twedot
                  </button>
                  <button onClick={() => setDefaultCheckout("external")} className="rounded-lg border px-4 py-2 text-xs font-semibold transition-all" style={{ borderColor: defaultCheckout === "external" ? "#6B4EFF" : "var(--border)", background: defaultCheckout === "external" ? "rgba(107,78,255,0.08)" : "transparent", color: defaultCheckout === "external" ? "#6B4EFF" : "var(--text)" }}>
                    <IoOpenOutline size={14} className="inline mr-1" /> External
                  </button>
                </div>
              </div>
            )}

            <button onClick={handleSaveCheckout} disabled={savingCheckout} className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-50" style={{ background: "#6B4EFF" }}>
              {savingCheckout ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </section>

        {/* Actions */}
        <section className="rounded-2xl border border-border bg-background overflow-hidden mb-6">
          <div className="flex items-center gap-3 px-6 py-4 border-b border-border">
            <IoStorefrontOutline size={18} style={{ color: "#6B4EFF" }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "var(--text)" }}>Actions</h2>
          </div>
          <div className="px-6 py-4 space-y-2">
            <button onClick={handleSync} disabled={syncing} className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-feed-bg transition-colors">
              <IoRefreshOutline size={18} className={`flex-shrink-0 ${syncing ? "animate-spin" : ""}`} style={{ color: "#6B4EFF" }} />
              <div>
                <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Verify Connection</p>
                <p style={{ fontSize: 11, color: "var(--light-text)" }}>Test the connection and refresh product count</p>
              </div>
            </button>

            <button onClick={() => window.open(store.store_url, "_blank")} className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-feed-bg transition-colors">
              <IoOpenOutline size={18} className="flex-shrink-0" style={{ color: "#6B4EFF" }} />
              <div>
                <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Visit Store</p>
                <p style={{ fontSize: 11, color: "var(--light-text)" }}>Open your store in a new tab</p>
              </div>
            </button>

            <button onClick={() => setShowDisconnect(true)} className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-red-500/5 transition-colors">
              <IoTrashOutline size={18} className="flex-shrink-0 text-red-400" />
              <div>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#EF4444" }}>Disconnect Store</p>
                <p style={{ fontSize: 11, color: "var(--light-text)" }}>Remove this store from Twedot. Products will stop appearing in the feed.</p>
              </div>
            </button>
          </div>
        </section>

        {/* Disconnect Confirmation Modal */}
        {showDisconnect && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
            <div className="rounded-2xl bg-background border border-border p-6 max-w-sm w-full">
              <div className="flex items-center justify-center mb-4">
                <div className="flex items-center justify-center rounded-full" style={{ width: 56, height: 56, background: "rgba(239,68,68,0.1)" }}>
                  <IoTrashOutline size={28} className="text-red-400" />
                </div>
              </div>
              <h3 className="text-center" style={{ fontSize: 18, fontWeight: 700, color: "var(--text)" }}>Disconnect {store.store_name || domain}?</h3>
              <p className="text-center mt-2" style={{ fontSize: 13, color: "var(--light-text)", lineHeight: 1.5 }}>
                This will immediately stop your products from appearing in the Twedot feed. You can reconnect anytime.
              </p>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setShowDisconnect(false)} className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold transition-colors hover:bg-feed-bg" style={{ color: "var(--text)" }}>
                  Cancel
                </button>
                <button onClick={handleDisconnect} disabled={disconnecting} className="flex-1 rounded-xl py-3 text-sm font-semibold text-white transition-opacity disabled:opacity-50" style={{ background: "#EF4444" }}>
                  {disconnecting ? "Disconnecting..." : "Disconnect"}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
