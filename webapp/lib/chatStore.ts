"use client";

import { create } from "zustand";
import type { ChatMessage, ProductInquiryMeta } from "./chatSocket";

export interface ProductContext {
  productId: string;
  productName: string;
  productPrice: number;
  productImage?: string;
  postImage?: string;
  sellerId: string;
  statusId?: string;
}

export interface ChatContact {
  userId: string;
  name: string;
  photo: string | null;
  occupation?: string | null;
  activityScore?: number;
}

export interface ChatThread {
  contact: ChatContact;
  messages: ChatMessage[];
  lastMessage: ChatMessage | null;
  unreadCount: number;
  isTyping: boolean;
  isOnline: boolean;
  requestStatus?: "pending" | "accepted" | null;
  isRequester?: boolean;
  productContext?: ProductContext | null;
}

const CONTACTS_KEY = "twedot_chat_contacts";
const OPEN_IDS_KEY = "twedot_chat_open";
const MESSAGES_KEY = "twedot_chat_messages";
const OWNER_KEY = "twedot_chat_owner";
const MAX_STORED_MSGS = 100;

function loadSavedMessages(): Map<string, ChatMessage[]> {
  const map = new Map<string, ChatMessage[]>();
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    if (raw) {
      const obj: Record<string, ChatMessage[]> = JSON.parse(raw);
      for (const [uid, msgs] of Object.entries(obj)) map.set(uid, msgs);
    }
  } catch {}
  return map;
}

function saveMessages(threads: Map<string, ChatThread>) {
  try {
    const obj: Record<string, ChatMessage[]> = {};
    for (const [uid, t] of threads.entries()) {
      const msgs = t.messages.slice(-MAX_STORED_MSGS).filter((m) => !m.content?.startsWith("data:"));
      if (msgs.length > 0) obj[uid] = msgs;
    }
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(obj));
  } catch {}
}

function loadSavedContacts(): Map<string, ChatThread> {
  const threads = new Map<string, ChatThread>();
  const savedMessages = loadSavedMessages();
  try {
    const raw = localStorage.getItem(CONTACTS_KEY);
    if (raw) {
      const contacts: ChatContact[] = JSON.parse(raw);
      for (const c of contacts) {
        const messages = savedMessages.get(c.userId) ?? [];
        threads.set(c.userId, { contact: c, messages, lastMessage: messages[messages.length - 1] ?? null, unreadCount: 0, isTyping: false, isOnline: false });
      }
    }
  } catch {}
  return threads;
}

function loadOpenIds(): string[] {
  try {
    const raw = localStorage.getItem(OPEN_IDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveContacts(threads: Map<string, ChatThread>) {
  try {
    const contacts = Array.from(threads.values()).map((t) => t.contact);
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
  } catch {}
}

function saveOpenIds(ids: string[]) {
  try { localStorage.setItem(OPEN_IDS_KEY, JSON.stringify(ids)); } catch {}
}

interface ChatState {
  threads: Map<string, ChatThread>;
  openChatIds: string[];
  minimizedChatIds: string[];

  getThread: (userId: string) => ChatThread | undefined;
  addMessage: (chatUserId: string, msg: ChatMessage, isMine: boolean) => void;
  setContact: (contact: ChatContact) => void;
  setTyping: (userId: string, isTyping: boolean) => void;
  setOnline: (userId: string, online: boolean) => void;
  markRead: (userId: string) => void;
  markMessageRead: (peerId: string, messageId: string) => void;
  loadHistory: (userId: string, messages: ChatMessage[], hasMore: boolean) => void;
  setRequestThread: (contact: ChatContact) => void;
  acceptRequest: (userId: string) => void;
  openChat: (contact: ChatContact) => void;
  openChatWithProduct: (contact: ChatContact, product: ProductContext) => void;
  clearProductContext: (userId: string) => void;
  closeChat: (userId: string) => void;
  removeMessage: (chatUserId: string, messageId: string) => void;
  removeThread: (userId: string) => void;
  minimizeChat: (userId: string) => void;
  restoreChat: (userId: string) => void;
  ensureOwner: (userId: string) => void;
  clearAll: () => void;
}

const initialThreads = typeof window !== "undefined" ? loadSavedContacts() : new Map<string, ChatThread>();
const initialOpenIds = typeof window !== "undefined" ? loadOpenIds() : [];

export const useChatStore = create<ChatState>((set, get) => ({
  threads: initialThreads,
  openChatIds: initialOpenIds,
  minimizedChatIds: [],

  getThread: (userId) => get().threads.get(userId),

  addMessage: (chatUserId, msg, isMine) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(chatUserId);
    let messages = existing?.messages ?? [];
    if (messages.some((m) => m.id === msg.id)) return state;
    if (msg.clientMessageId && messages.some((m) => m.clientMessageId === msg.clientMessageId && m.id !== msg.id)) {
      messages = messages.filter((m) => !(m.clientMessageId === msg.clientMessageId && m.id !== msg.id));
    }
    const updated = [...messages, msg].sort((a, b) => {
      const ta = typeof a.timestamp === "number" ? a.timestamp : new Date(a.timestamp).getTime();
      const tb = typeof b.timestamp === "number" ? b.timestamp : new Date(b.timestamp).getTime();
      return ta - tb;
    });
    const fallbackContact: ChatContact = isMine
      ? { userId: chatUserId, name: "Unknown", photo: null }
      : { userId: chatUserId, name: msg.senderName ?? "Unknown", photo: msg.senderPhoto ?? null };
    const contact = existing?.contact
      ? (!isMine && msg.senderName && (existing.contact.name === "Unknown" || existing.contact.name !== msg.senderName)
          ? { ...existing.contact, name: msg.senderName, photo: msg.senderPhoto ?? existing.contact.photo }
          : existing.contact)
      : fallbackContact;
    const thread: ChatThread = {
      contact,
      messages: updated,
      lastMessage: updated[updated.length - 1],
      unreadCount: isMine ? (existing?.unreadCount ?? 0) : (existing?.unreadCount ?? 0) + 1,
      isTyping: existing?.isTyping ?? false,
      isOnline: existing?.isOnline ?? false,
      productContext: existing?.productContext,
      requestStatus: existing?.requestStatus,
      isRequester: existing?.isRequester,
    };
    threads.set(chatUserId, thread);
    if (!existing || thread.contact !== existing.contact) saveContacts(threads);
    saveMessages(threads);
    return { threads };
  }),

  setContact: (contact) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(contact.userId);
    threads.set(contact.userId, {
      contact,
      messages: existing?.messages ?? [],
      lastMessage: existing?.lastMessage ?? null,
      unreadCount: existing?.unreadCount ?? 0,
      isTyping: existing?.isTyping ?? false,
      isOnline: existing?.isOnline ?? false,
      productContext: existing?.productContext,
      requestStatus: existing?.requestStatus,
      isRequester: existing?.isRequester,
    });
    saveContacts(threads);
    return { threads };
  }),

  setTyping: (userId, isTyping) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(userId);
    if (!existing) return state;
    threads.set(userId, { ...existing, isTyping });
    return { threads };
  }),

  setOnline: (userId, online) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(userId);
    if (!existing) return state;
    threads.set(userId, { ...existing, isOnline: online });
    return { threads };
  }),

  markRead: (userId) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(userId);
    if (!existing || existing.unreadCount === 0) return state;
    threads.set(userId, { ...existing, unreadCount: 0 });
    return { threads };
  }),

  markMessageRead: (peerId, messageId) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(peerId);
    if (!existing) return state;
    const targetIdx = existing.messages.findIndex((m) => m.id === messageId);
    if (targetIdx === -1) {
      // Message not found — mark ALL own messages as read (the peer read everything)
      const messages = existing.messages.map((m) =>
        m.senderId !== peerId && m.status !== "read" ? { ...m, status: "read" } : m,
      );
      threads.set(peerId, { ...existing, messages });
      saveMessages(threads);
      return { threads };
    }
    const messages = existing.messages.map((m, i) =>
      i <= targetIdx && m.senderId !== peerId && m.status !== "read" ? { ...m, status: "read" } : m,
    );
    threads.set(peerId, { ...existing, messages });
    saveMessages(threads);
    return { threads };
  }),

  loadHistory: (userId, messages, _hasMore) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(userId);
    const existingMsgs = existing?.messages ?? [];
    const existingById = new Map(existingMsgs.map((m) => [m.id, m]));
    const existingByClient = new Map(existingMsgs.filter((m) => m.clientMessageId).map((m) => [m.clientMessageId!, m]));
    const statusRank: Record<string, number> = { sent: 0, sending: 0, delivered: 1, read: 2 };
    const serverStatusById = new Map<string, string>();
    const newMsgs: ChatMessage[] = [];
    for (const m of messages) {
      const local = existingById.get(m.id) ?? (m.clientMessageId ? existingByClient.get(m.clientMessageId) : undefined);
      if (local) {
        if ((statusRank[m.status ?? ""] ?? -1) > (statusRank[local.status ?? ""] ?? -1)) {
          serverStatusById.set(local.id, m.status!);
        }
      } else {
        newMsgs.push(m);
      }
    }
    const updatedExisting = serverStatusById.size > 0
      ? existingMsgs.map((m) => serverStatusById.has(m.id) ? { ...m, status: serverStatusById.get(m.id)! } : m)
      : existingMsgs;
    if (newMsgs.length === 0 && serverStatusById.size > 0) {
      const thread: ChatThread = { ...existing!, messages: updatedExisting, lastMessage: updatedExisting[updatedExisting.length - 1] };
      threads.set(userId, thread);
      saveMessages(threads);
      return { threads };
    }
    if (newMsgs.length === 0) return state;
    const rawMerged = [...newMsgs, ...updatedExisting].sort((a, b) => {
      const ta = typeof a.timestamp === "number" ? a.timestamp : new Date(a.timestamp).getTime();
      const tb = typeof b.timestamp === "number" ? b.timestamp : new Date(b.timestamp).getTime();
      return ta - tb;
    });
    const seenIds = new Set<string>();
    const merged = rawMerged.filter((m) => { if (seenIds.has(m.id)) return false; seenIds.add(m.id); return true; });
    const thread: ChatThread = {
      contact: existing?.contact ?? { userId, name: "Unknown", photo: null },
      messages: merged,
      lastMessage: merged[merged.length - 1],
      unreadCount: existing?.unreadCount ?? 0,
      isTyping: existing?.isTyping ?? false,
      isOnline: existing?.isOnline ?? false,
      productContext: existing?.productContext,
      requestStatus: existing?.requestStatus,
      isRequester: existing?.isRequester,
    };
    threads.set(userId, thread);
    saveMessages(threads);
    return { threads };
  }),

  setRequestThread: (contact) => set((state) => {
    const threads = new Map(state.threads);
    if (threads.has(contact.userId)) return state;
    threads.set(contact.userId, {
      contact,
      messages: [],
      lastMessage: null,
      unreadCount: 1,
      isTyping: false,
      isOnline: false,
      requestStatus: "pending",
      isRequester: false,
    });
    saveContacts(threads);
    return { threads };
  }),

  acceptRequest: (userId) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(userId);
    if (!existing) return state;
    threads.set(userId, { ...existing, requestStatus: "accepted" });
    return { threads };
  }),

  openChat: (contact) => set((state) => {
    const threads = new Map(state.threads);
    if (!threads.has(contact.userId)) {
      threads.set(contact.userId, {
        contact,
        messages: [],
        lastMessage: null,
        unreadCount: 0,
        isTyping: false,
        isOnline: false,
      });
    } else {
      const t = threads.get(contact.userId)!;
      threads.set(contact.userId, { ...t, contact });
    }
    saveContacts(threads);
    const openChatIds = state.openChatIds.filter((id) => id !== contact.userId);
    openChatIds.push(contact.userId);
    if (openChatIds.length > 3) openChatIds.shift();
    const minimizedChatIds = state.minimizedChatIds.filter((id) => id !== contact.userId);
    saveOpenIds(openChatIds);
    return { threads, openChatIds, minimizedChatIds };
  }),

  openChatWithProduct: (contact, product) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(contact.userId);
    if (!existing) {
      threads.set(contact.userId, {
        contact,
        messages: [],
        lastMessage: null,
        unreadCount: 0,
        isTyping: false,
        isOnline: false,
        productContext: product,
      });
    } else {
      threads.set(contact.userId, { ...existing, contact, productContext: product });
    }
    saveContacts(threads);
    const openChatIds = state.openChatIds.filter((id) => id !== contact.userId);
    openChatIds.push(contact.userId);
    if (openChatIds.length > 3) openChatIds.shift();
    const minimizedChatIds = state.minimizedChatIds.filter((id) => id !== contact.userId);
    saveOpenIds(openChatIds);
    return { threads, openChatIds, minimizedChatIds };
  }),

  clearProductContext: (userId) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(userId);
    if (!existing?.productContext) return state;
    threads.set(userId, { ...existing, productContext: null });
    return { threads };
  }),

  closeChat: (userId) => set((state) => {
    const openChatIds = state.openChatIds.filter((id) => id !== userId);
    saveOpenIds(openChatIds);
    return { openChatIds, minimizedChatIds: state.minimizedChatIds.filter((id) => id !== userId) };
  }),

  removeMessage: (chatUserId, messageId) => set((state) => {
    const threads = new Map(state.threads);
    const existing = threads.get(chatUserId);
    if (!existing) return state;
    const messages = existing.messages.filter((m) => m.id !== messageId);
    if (messages.length === existing.messages.length) return state;
    threads.set(chatUserId, {
      ...existing,
      messages,
      lastMessage: messages[messages.length - 1] ?? null,
    });
    saveMessages(threads);
    return { threads };
  }),

  removeThread: (userId) => set((state) => {
    const threads = new Map(state.threads);
    threads.delete(userId);
    saveContacts(threads);
    saveMessages(threads);
    const openChatIds = state.openChatIds.filter((id) => id !== userId);
    saveOpenIds(openChatIds);
    return { threads, openChatIds, minimizedChatIds: state.minimizedChatIds.filter((id) => id !== userId) };
  }),

  minimizeChat: (userId) => set((state) => {
    const openChatIds = state.openChatIds.filter((id) => id !== userId);
    saveOpenIds(openChatIds);
    return { openChatIds, minimizedChatIds: [...state.minimizedChatIds.filter((id) => id !== userId), userId] };
  }),

  restoreChat: (userId) => set((state) => {
    const openChatIds = [...state.openChatIds.filter((id) => id !== userId), userId];
    if (openChatIds.length > 3) openChatIds.shift();
    saveOpenIds(openChatIds);
    return {
      openChatIds,
      minimizedChatIds: state.minimizedChatIds.filter((id) => id !== userId),
    };
  }),

  ensureOwner: (userId: string) => {
    try {
      const stored = localStorage.getItem(OWNER_KEY);
      if (stored && stored !== userId) {
        localStorage.removeItem(CONTACTS_KEY);
        localStorage.removeItem(MESSAGES_KEY);
        localStorage.removeItem(OPEN_IDS_KEY);
        useChatStore.setState({ threads: new Map(), openChatIds: [], minimizedChatIds: [] });
      }
      localStorage.setItem(OWNER_KEY, userId);
    } catch {}
  },

  clearAll: () => set(() => {
    try {
      localStorage.removeItem(CONTACTS_KEY);
      localStorage.removeItem(MESSAGES_KEY);
      localStorage.removeItem(OPEN_IDS_KEY);
      localStorage.removeItem(OWNER_KEY);
    } catch {}
    return { threads: new Map(), openChatIds: [], minimizedChatIds: [] };
  }),
}));
