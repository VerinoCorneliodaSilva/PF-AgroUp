import { produce, type Draft } from "immer";
import { useSyncExternalStore } from "react";
import type { DB } from "../data/types";
import { createSeed, DB_VERSION } from "../data/seed";

const KEY = "agroupp.db";
const SESSION_KEY = "agroupp.session";

type Listener = () => void;
const listeners = new Set<Listener>();
let storageError: string | null = null;

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === DB_VERSION) return parsed;
    }
  } catch {
    /* ignore corrupted storage */
  }
  const fresh = createSeed(Date.now());
  persist(fresh);
  return fresh;
}

function persist(s: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    storageError = null;
  } catch {
    storageError =
      "O armazenamento local do navegador está cheio. As alterações mais recentes podem não ficar guardadas após atualizar a página.";
  }
}

let state: DB = load();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getDB() {
  return state;
}

export function getStorageError() {
  return storageError;
}

export function update(recipe: (d: Draft<DB>) => void) {
  state = produce(state, recipe);
  persist(state);
  emit();
}

export function useDB(): DB {
  return useSyncExternalStore(subscribe, getDB, getDB);
}

export function resetDemo() {
  state = createSeed(Date.now());
  persist(state);
  emit();
}

// Keep several browser tabs (e.g. buyer in one tab, transporter in another) in sync.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && e.newValue) {
      try {
        const next = JSON.parse(e.newValue) as DB;
        if (next.version === DB_VERSION) {
          state = next;
          emit();
        }
      } catch {
        /* ignore */
      }
    }
  });
}

export function nextId(d: Draft<DB>, prefix: string, pad = 6) {
  const n = (d.counters[prefix] ?? 0) + 1;
  d.counters[prefix] = n;
  return `${prefix}-${String(n).padStart(pad, "0")}`;
}

// ---------------- Session (per browser tab) ----------------
const sessionListeners = new Set<Listener>();
let sessionUserId: string | null = (() => {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
})();

export function getSession() {
  return sessionUserId;
}

export function setSession(id: string | null) {
  sessionUserId = id;
  try {
    if (id) sessionStorage.setItem(SESSION_KEY, id);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
  sessionListeners.forEach((l) => l());
}

export function useSession() {
  return useSyncExternalStore(
    (l) => {
      sessionListeners.add(l);
      return () => sessionListeners.delete(l);
    },
    getSession,
    getSession,
  );
}

// ---------------- Toasts ----------------
export interface Toast {
  id: number;
  text: string;
  tone: "success" | "error" | "info" | "warning";
}
let toasts: Toast[] = [];
let toastSeq = 0;
const toastListeners = new Set<Listener>();

export function toast(text: string, tone: Toast["tone"] = "success") {
  const id = ++toastSeq;
  toasts = [...toasts, { id, text, tone }];
  toastListeners.forEach((l) => l());
  setTimeout(() => dismissToast(id), tone === "error" ? 6000 : 4000);
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  toastListeners.forEach((l) => l());
}

export function useToasts() {
  return useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toasts,
    () => toasts,
  );
}
