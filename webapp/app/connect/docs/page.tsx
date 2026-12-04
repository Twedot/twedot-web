"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  IoArrowBack,
  IoCodeSlashOutline,
  IoKeyOutline,
  IoShieldCheckmarkOutline,
  IoNotificationsOutline,
  IoCartOutline,
  IoCheckmarkCircle,
  IoCopyOutline,
  IoChevronDown,
  IoChevronUp,
  IoRocketOutline,
  IoLinkOutline,
  IoStorefrontOutline,
} from "react-icons/io5";

const C = {
  red: "#FF4757",
  green: "#2ED573",
  blue: "#1E90FF",
  orange: "#FFA502",
  dark: "#1a1a2e",
  accent: "#6B4EFF",
};

function CodeBlock({ title, lang, code }: { title?: string; lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="rounded-xl overflow-hidden border border-border my-4">
      {title && (
        <div className="flex items-center justify-between px-4 py-2 bg-feed-bg border-b border-border">
          <span className="text-[11px] font-semibold text-light-text uppercase tracking-wider">{title}</span>
          <span className="text-[10px] text-light-text">{lang}</span>
        </div>
      )}
      <div className="relative">
        <pre className="p-4 text-[12px] leading-[1.6] overflow-x-auto bg-[#0d0d1a]">
          <code className="text-[#e0e0e0] whitespace-pre">{code}</code>
        </pre>
        <button
          onClick={copy}
          className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/60 hover:text-white transition-colors"
        >
          {copied ? <IoCheckmarkCircle size={14} /> : <IoCopyOutline size={14} />}
        </button>
      </div>
    </div>
  );
}

function Section({
  id,
  icon,
  iconColor,
  title,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  iconColor: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${iconColor}20` }}>
          <span style={{ color: iconColor }}>{icon}</span>
        </div>
        <h2 className="text-[20px] font-bold text-text">{title}</h2>
      </div>
      <div className="text-[14px] text-light-text leading-[1.7] space-y-4">{children}</div>
    </section>
  );
}

function Accordion({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button onClick={() => setOpen(!open)} className="flex items-center justify-between w-full px-4 py-3 text-left hover:bg-feed-bg transition-colors">
        <span className="text-[13px] font-semibold text-text">{title}</span>
        {open ? <IoChevronUp size={16} className="text-light-text" /> : <IoChevronDown size={16} className="text-light-text" />}
      </button>
      {open && <div className="px-4 pb-4 text-[13px] text-light-text leading-[1.6] space-y-3 border-t border-border pt-3">{children}</div>}
    </div>
  );
}

function Badge({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: `${color}20`, color }}>
      {label}
    </span>
  );
}

function EndpointRow({ method, path, desc }: { method: string; path: string; desc: string }) {
  const methodColor = method === "POST" ? C.green : method === "GET" ? C.blue : method === "DELETE" ? C.red : C.orange;
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="shrink-0 inline-block rounded-md px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: methodColor, minWidth: 52, textAlign: "center" }}>
        {method}
      </span>
      <div className="min-w-0">
        <code className="text-[12px] text-text font-semibold break-all">{path}</code>
        <p className="text-[11px] text-light-text mt-0.5">{desc}</p>
      </div>
    </div>
  );
}

const NAV = [
  { id: "overview", label: "Overview" },
  { id: "quickstart", label: "Quick Start" },
  { id: "auth", label: "Authentication" },
  { id: "verification", label: "Verification" },
  { id: "webhooks", label: "Webhooks" },
  { id: "events", label: "Event Reference" },
  { id: "checkout", label: "Checkout" },
  { id: "api", label: "API Reference" },
  { id: "security", label: "Security" },
  { id: "faq", label: "FAQ" },
];

export default function ConnectDocsPage() {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState("overview");

  return (
    <div className="min-h-screen bg-background text-text">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => router.push("/connect")} className="p-1.5 rounded-lg hover:bg-feed-bg text-light-text hover:text-text transition-colors">
            <IoArrowBack size={20} />
          </button>
          <div className="flex items-center gap-2">
            <IoStorefrontOutline size={20} style={{ color: C.accent }} />
            <span className="text-[16px] font-bold text-text">Twedot Connect</span>
            <Badge color={C.blue} label="Docs" />
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 flex gap-8 py-8">
        {/* Sidebar nav */}
        <nav className="hidden lg:block w-48 shrink-0 sticky top-20 self-start">
          <ul className="space-y-1">
            {NAV.map((n) => (
              <li key={n.id}>
                <a
                  href={`#${n.id}`}
                  onClick={() => setActiveNav(n.id)}
                  className={`block px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                    activeNav === n.id ? "bg-primary/10 text-[#6B4EFF]" : "text-light-text hover:text-text hover:bg-feed-bg"
                  }`}
                >
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Content */}
        <div className="flex-1 min-w-0 max-w-3xl space-y-12">
          {/* Overview */}
          <Section id="overview" icon={<IoStorefrontOutline size={18} />} iconColor={C.accent} title="Overview">
            <p className="text-text text-[15px] font-medium">
              Twedot Connect lets any online store list products on Twedot&apos;s social marketplace. Your store pushes product data to Twedot via webhooks — no polling, no scraping.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
              {[
                { icon: <IoRocketOutline size={18} />, color: C.blue, title: "Push Model", desc: "Your store sends events when products change" },
                { icon: <IoShieldCheckmarkOutline size={18} />, color: C.green, title: "Secure", desc: "HMAC-signed webhooks with replay protection" },
                { icon: <IoCartOutline size={18} />, color: C.orange, title: "Flexible Checkout", desc: "Twedot checkout, your checkout, or both" },
              ].map((c, i) => (
                <div key={i} className="rounded-xl border border-border p-4">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-2" style={{ background: `${c.color}20`, color: c.color }}>
                    {c.icon}
                  </div>
                  <p className="text-[13px] font-semibold text-text">{c.title}</p>
                  <p className="text-[11px] text-light-text mt-1">{c.desc}</p>
                </div>
              ))}
            </div>
          </Section>

          {/* Quick Start */}
          <Section id="quickstart" icon={<IoRocketOutline size={18} />} iconColor={C.green} title="Quick Start">
            <div className="space-y-4">
              {[
                { step: "1", title: "Connect your store", desc: "Go to Connect → Add Store. Enter your store URL and configure checkout preferences. You'll receive your API credentials." },
                { step: "2", title: "Add verification file", desc: "Create a file at your-store.com/.well-known/twedot-connect.json — this proves you own the domain." },
                { step: "3", title: "Send product webhooks", desc: "When you add, update, or remove products, send a webhook to Twedot. Products appear on the marketplace automatically." },
              ].map((s) => (
                <div key={s.step} className="flex gap-4 items-start">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[14px] font-bold text-white" style={{ background: C.green }}>
                    {s.step}
                  </div>
                  <div>
                    <p className="text-[14px] font-semibold text-text">{s.title}</p>
                    <p className="text-[12px] text-light-text mt-0.5">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          {/* Authentication */}
          <Section id="auth" icon={<IoKeyOutline size={18} />} iconColor={C.orange} title="Authentication">
            <p>When you connect a store, Twedot generates three credentials:</p>
            <div className="space-y-2 mt-2">
              <div className="rounded-lg border border-border p-3">
                <p className="text-[13px] font-semibold text-text">API Key <code className="text-[11px] ml-1 px-1.5 py-0.5 rounded bg-feed-bg text-orange-400">twc_...</code></p>
                <p className="text-[11px] text-light-text mt-1">Identifies your store. Sent in every request as the <code className="bg-feed-bg px-1 rounded">x-twedot-api-key</code> header.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-[13px] font-semibold text-text">API Secret <code className="text-[11px] ml-1 px-1.5 py-0.5 rounded bg-feed-bg text-red-400">twcs_...</code></p>
                <p className="text-[11px] text-light-text mt-1">Used for future authenticated API calls. Keep it safe — shown only once at setup.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-[13px] font-semibold text-text">Webhook Secret <code className="text-[11px] ml-1 px-1.5 py-0.5 rounded bg-feed-bg text-green-400">twcs_...</code></p>
                <p className="text-[11px] text-light-text mt-1">Used to sign webhook payloads with HMAC-SHA256. Twedot verifies every incoming webhook.</p>
              </div>
            </div>
            <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
              <p className="text-[12px] text-red-400 font-semibold">Important: Credentials are shown only once after setup. If lost, use the &ldquo;Reconnect&rdquo; button to generate new ones — this invalidates the old credentials immediately.</p>
            </div>
          </Section>

          {/* Verification */}
          <Section id="verification" icon={<IoShieldCheckmarkOutline size={18} />} iconColor={C.blue} title="Domain Verification">
            <p>To prove you own the store domain, serve a JSON file at:</p>
            <CodeBlock
              title="Verification endpoint"
              lang="URL"
              code="https://your-store.com/.well-known/twedot-connect.json"
            />
            <p>The file should contain:</p>
            <CodeBlock
              title="twedot-connect.json"
              lang="JSON"
              code={`{
  "twedot_connect": true
}`}
            />
            <p>After placing the file, click <strong className="text-text">&ldquo;Verify&rdquo;</strong> in your store dashboard. Twedot fetches the file and marks your store as verified.</p>
          </Section>

          {/* Webhooks */}
          <Section id="webhooks" icon={<IoNotificationsOutline size={18} />} iconColor={C.accent} title="Sending Webhooks">
            <p>Your store sends product/order events to Twedot&apos;s webhook endpoint:</p>
            <CodeBlock
              title="Webhook endpoint"
              lang="URL"
              code="POST https://prodapi.twedot.com/api/v1/integrations/webhook"
            />
            <p className="text-text font-semibold">Required headers:</p>
            <div className="rounded-lg border border-border overflow-hidden">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-feed-bg border-b border-border">
                    <th className="text-left px-3 py-2 font-semibold text-text">Header</th>
                    <th className="text-left px-3 py-2 font-semibold text-text">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr><td className="px-3 py-2"><code>x-twedot-api-key</code></td><td className="px-3 py-2">Your API key</td></tr>
                  <tr><td className="px-3 py-2"><code>x-twedot-signature</code></td><td className="px-3 py-2">HMAC-SHA256 hex signature</td></tr>
                  <tr><td className="px-3 py-2"><code>x-twedot-timestamp</code></td><td className="px-3 py-2">Unix timestamp in ms (for replay protection)</td></tr>
                  <tr><td className="px-3 py-2"><code>Content-Type</code></td><td className="px-3 py-2">application/json</td></tr>
                </tbody>
              </table>
            </div>

            <p className="text-text font-semibold mt-4">Signing the request:</p>
            <CodeBlock
              title="Node.js signing example"
              lang="JavaScript"
              code={`const crypto = require("crypto");

const WEBHOOK_SECRET = "twcs_your_webhook_secret";
const API_KEY = "twc_your_api_key";

function sendWebhook(event, payload) {
  const timestamp = Date.now().toString();
  const body = JSON.stringify({ event, payload });

  // Sign: timestamp + "." + body
  const signature = crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(timestamp + "." + body)
    .digest("hex");

  return fetch("https://prodapi.twedot.com/api/v1/integrations/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-twedot-api-key": API_KEY,
      "x-twedot-signature": signature,
      "x-twedot-timestamp": timestamp,
    },
    body,
  });
}`}
            />

            <CodeBlock
              title="Python signing example"
              lang="Python"
              code={`import hmac, hashlib, json, time, requests

WEBHOOK_SECRET = "twcs_your_webhook_secret"
API_KEY = "twc_your_api_key"

def send_webhook(event, payload):
    timestamp = str(int(time.time() * 1000))
    body = json.dumps({"event": event, "payload": payload})

    signature = hmac.new(
        WEBHOOK_SECRET.encode(),
        f"{timestamp}.{body}".encode(),
        hashlib.sha256
    ).hexdigest()

    return requests.post(
        "https://prodapi.twedot.com/api/v1/integrations/webhook",
        headers={
            "Content-Type": "application/json",
            "x-twedot-api-key": API_KEY,
            "x-twedot-signature": signature,
            "x-twedot-timestamp": timestamp,
        },
        data=body,
    )`}
            />

            <CodeBlock
              title="PHP signing example"
              lang="PHP"
              code={`<?php
$webhookSecret = "twcs_your_webhook_secret";
$apiKey = "twc_your_api_key";

function sendWebhook($event, $payload) {
    global $webhookSecret, $apiKey;

    $timestamp = (string)(time() * 1000);
    $body = json_encode(["event" => $event, "payload" => $payload]);

    $signature = hash_hmac("sha256", $timestamp . "." . $body, $webhookSecret);

    $ch = curl_init("https://prodapi.twedot.com/api/v1/integrations/webhook");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => [
            "Content-Type: application/json",
            "x-twedot-api-key: " . $apiKey,
            "x-twedot-signature: " . $signature,
            "x-twedot-timestamp: " . $timestamp,
        ],
        CURLOPT_RETURNTRANSFER => true,
    ]);
    $response = curl_exec($ch);
    curl_close($ch);
    return $response;
}`}
            />
          </Section>

          {/* Events */}
          <Section id="events" icon={<IoCodeSlashOutline size={18} />} iconColor={C.red} title="Event Reference">
            <p>Send these events when your store data changes:</p>
            <div className="space-y-3 mt-2">
              <Accordion title="product.created">
                <p>Send when a new product is added to your store.</p>
                <CodeBlock lang="JSON" code={`{
  "event": "product.created",
  "payload": {
    "external_id": "prod_12345",
    "name": "Wireless Headphones",
    "description": "Premium noise-cancelling headphones",
    "price": 79.99,
    "currency": "USD",
    "images": [
      "https://your-store.com/images/headphones-1.jpg",
      "https://your-store.com/images/headphones-2.jpg"
    ],
    "url": "https://your-store.com/products/wireless-headphones",
    "category": "Electronics",
    "in_stock": true,
    "quantity": 50,
    "variants": [
      { "name": "Color", "values": ["Black", "White", "Blue"] }
    ]
  }
}`} />
              </Accordion>
              <Accordion title="product.updated">
                <p>Send when product details, price, or stock changes.</p>
                <CodeBlock lang="JSON" code={`{
  "event": "product.updated",
  "payload": {
    "external_id": "prod_12345",
    "price": 69.99,
    "in_stock": true,
    "quantity": 42
  }
}`} />
              </Accordion>
              <Accordion title="product.deleted">
                <p>Send when a product is removed from your store.</p>
                <CodeBlock lang="JSON" code={`{
  "event": "product.deleted",
  "payload": {
    "external_id": "prod_12345"
  }
}`} />
              </Accordion>
              <Accordion title="order.created">
                <p>Send when a new order is placed through Twedot checkout.</p>
                <CodeBlock lang="JSON" code={`{
  "event": "order.created",
  "payload": {
    "order_id": "ord_abc123",
    "items": [
      { "external_id": "prod_12345", "quantity": 1, "price": 69.99 }
    ],
    "total": 69.99,
    "currency": "USD",
    "customer": {
      "name": "John D.",
      "shipping_address": "..."
    }
  }
}`} />
              </Accordion>
              <Accordion title="order.status_updated">
                <p>Send when an order status changes (processing, shipped, delivered).</p>
                <CodeBlock lang="JSON" code={`{
  "event": "order.status_updated",
  "payload": {
    "order_id": "ord_abc123",
    "status": "shipped",
    "tracking_number": "1Z999AA10123456784",
    "tracking_url": "https://track.example.com/1Z999AA10123456784"
  }
}`} />
              </Accordion>
              <Accordion title="inventory.updated">
                <p>Send for bulk inventory/stock level changes.</p>
                <CodeBlock lang="JSON" code={`{
  "event": "inventory.updated",
  "payload": {
    "items": [
      { "external_id": "prod_12345", "quantity": 42 },
      { "external_id": "prod_67890", "quantity": 0 }
    ]
  }
}`} />
              </Accordion>
            </div>
          </Section>

          {/* Checkout */}
          <Section id="checkout" icon={<IoCartOutline size={18} />} iconColor={C.orange} title="Checkout Options">
            <p>When connecting your store, you choose how customers check out:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
              <div className="rounded-xl border border-border p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: `${C.accent}20` }}>
                    <IoStorefrontOutline size={14} style={{ color: C.accent }} />
                  </div>
                  <span className="text-[13px] font-bold text-text">Twedot Checkout</span>
                </div>
                <p className="text-[11px] text-light-text">Customers buy directly on Twedot. We handle payment and send you the order via webhook. You fulfill and ship.</p>
              </div>
              <div className="rounded-xl border border-border p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: `${C.orange}20` }}>
                    <IoLinkOutline size={14} style={{ color: C.orange }} />
                  </div>
                  <span className="text-[13px] font-bold text-text">External Checkout</span>
                </div>
                <p className="text-[11px] text-light-text">Customers click through to your website to complete purchase. You handle everything — Twedot is the discovery layer.</p>
              </div>
            </div>
            <p className="mt-3">You can enable both and set a default. This can be changed anytime from your store dashboard.</p>
          </Section>

          {/* API Reference */}
          <Section id="api" icon={<IoCodeSlashOutline size={18} />} iconColor={C.blue} title="API Reference">
            <p className="text-text font-semibold">Base URL</p>
            <code className="block mt-1 px-3 py-2 rounded-lg bg-feed-bg text-[12px] text-text">https://prodapi.twedot.com/api/v1/integrations</code>

            <p className="text-text font-semibold mt-6">Webhook (public — API key auth)</p>
            <EndpointRow method="POST" path="/webhook" desc="Receive product/order events from your store" />

            <p className="text-text font-semibold mt-6">Store Management (requires Twedot login)</p>
            <EndpointRow method="GET" path="/" desc="List your connected stores" />
            <EndpointRow method="GET" path="/:id" desc="Get a single store's details" />
            <EndpointRow method="POST" path="/connect" desc="Connect a new store" />
            <EndpointRow method="PATCH" path="/:id" desc="Update checkout configuration" />
            <EndpointRow method="POST" path="/:id/verify" desc="Trigger domain verification" />
            <EndpointRow method="POST" path="/:id/reconnect" desc="Regenerate API credentials" />
            <EndpointRow method="DELETE" path="/:id" desc="Disconnect a store" />

            <p className="text-text font-semibold mt-6">Rate Limits</p>
            <div className="rounded-lg border border-border overflow-hidden">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-feed-bg border-b border-border">
                    <th className="text-left px-3 py-2 font-semibold text-text">Endpoint</th>
                    <th className="text-left px-3 py-2 font-semibold text-text">Limit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr><td className="px-3 py-2">Webhook ingest</td><td className="px-3 py-2">120 requests/minute per API key</td></tr>
                  <tr><td className="px-3 py-2">All other endpoints</td><td className="px-3 py-2">2,000 requests/15 min (global)</td></tr>
                </tbody>
              </table>
            </div>
          </Section>

          {/* Security */}
          <Section id="security" icon={<IoShieldCheckmarkOutline size={18} />} iconColor={C.green} title="Security">
            <div className="space-y-3">
              <div className="flex gap-3 items-start">
                <IoCheckmarkCircle size={16} className="shrink-0 mt-0.5" style={{ color: C.green }} />
                <div>
                  <p className="text-[13px] font-semibold text-text">HMAC-SHA256 Signatures</p>
                  <p className="text-[11px] text-light-text">Every webhook must be signed. Twedot verifies the signature using timing-safe comparison to prevent timing attacks.</p>
                </div>
              </div>
              <div className="flex gap-3 items-start">
                <IoCheckmarkCircle size={16} className="shrink-0 mt-0.5" style={{ color: C.green }} />
                <div>
                  <p className="text-[13px] font-semibold text-text">Replay Protection</p>
                  <p className="text-[11px] text-light-text">Include a <code className="bg-feed-bg px-1 rounded">x-twedot-timestamp</code> header. Twedot rejects webhooks older than 5 minutes.</p>
                </div>
              </div>
              <div className="flex gap-3 items-start">
                <IoCheckmarkCircle size={16} className="shrink-0 mt-0.5" style={{ color: C.green }} />
                <div>
                  <p className="text-[13px] font-semibold text-text">Hashed Secrets</p>
                  <p className="text-[11px] text-light-text">API secrets are stored as SHA-256 hashes. Even if the database is compromised, your raw secrets aren&apos;t exposed.</p>
                </div>
              </div>
              <div className="flex gap-3 items-start">
                <IoCheckmarkCircle size={16} className="shrink-0 mt-0.5" style={{ color: C.green }} />
                <div>
                  <p className="text-[13px] font-semibold text-text">Domain Verification</p>
                  <p className="text-[11px] text-light-text">Stores must prove domain ownership via <code className="bg-feed-bg px-1 rounded">.well-known/twedot-connect.json</code> before full activation.</p>
                </div>
              </div>
              <div className="flex gap-3 items-start">
                <IoCheckmarkCircle size={16} className="shrink-0 mt-0.5" style={{ color: C.green }} />
                <div>
                  <p className="text-[13px] font-semibold text-text">Rate Limiting</p>
                  <p className="text-[11px] text-light-text">Webhook endpoint is rate-limited per API key (120/min) to prevent abuse.</p>
                </div>
              </div>
              <div className="flex gap-3 items-start">
                <IoCheckmarkCircle size={16} className="shrink-0 mt-0.5" style={{ color: C.green }} />
                <div>
                  <p className="text-[13px] font-semibold text-text">SSRF Protection</p>
                  <p className="text-[11px] text-light-text">Verification probes reject private/localhost URLs and do not follow redirects.</p>
                </div>
              </div>
            </div>
          </Section>

          {/* FAQ */}
          <Section id="faq" icon={<IoCodeSlashOutline size={18} />} iconColor={C.accent} title="FAQ">
            <div className="space-y-3">
              <Accordion title="What if I lose my API credentials?">
                <p>Go to your store dashboard on Twedot and click <strong>&ldquo;Reconnect&rdquo;</strong>. This generates new credentials and invalidates the old ones. Update your integration with the new keys.</p>
              </Accordion>
              <Accordion title="How fast do products appear on Twedot?">
                <p>Products appear within seconds of receiving the webhook. There is no batch processing delay.</p>
              </Accordion>
              <Accordion title="Can I connect multiple stores?">
                <p>Yes, up to 10 stores per account. Each store gets its own API credentials.</p>
              </Accordion>
              <Accordion title="Do I need HTTPS?">
                <p>HTTPS is strongly recommended. While HTTP URLs are accepted for development, production stores should always use HTTPS.</p>
              </Accordion>
              <Accordion title="What happens if my webhook fails?">
                <p>Twedot returns an error response with details. Currently there are no automatic retries — your integration should handle retries. We plan to add retry queues in a future update.</p>
              </Accordion>
              <Accordion title="Can I use this with Shopify or WooCommerce?">
                <p>Native Shopify and WooCommerce integrations with OAuth are coming soon. For now, you can use the Custom API integration with any platform by sending webhooks from your backend.</p>
              </Accordion>
            </div>
          </Section>

          {/* CTA */}
          <div className="rounded-2xl p-8 text-center" style={{ background: `linear-gradient(135deg, ${C.accent}15, ${C.blue}15)` }}>
            <h3 className="text-[18px] font-bold text-text mb-2">Ready to connect your store?</h3>
            <p className="text-[13px] text-light-text mb-4">Set up takes less than 5 minutes.</p>
            <button
              onClick={() => router.push("/connect/new?platform=custom_api")}
              className="px-6 py-2.5 rounded-full text-white text-[13px] font-semibold transition-opacity hover:opacity-90"
              style={{ background: C.accent }}
            >
              Get Started
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
