"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ToastKind = "success" | "error" | "info";

export interface ToastInput {
  kind: ToastKind;
  text: string;
  /** Optional link, e.g. an explorer URL. */
  href?: string;
  linkText?: string;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface ToastActions {
  toast: (t: ToastInput) => void;
  dismiss: (id: number) => void;
}

const TOAST_MS = 8000;
let nextId = 0;

// Split so useToast() callers do not re-render on every new toast.
const ActionsCtx = createContext<ToastActions | null>(null);
const ListCtx = createContext<ToastItem[]>([]);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (t: ToastInput) => {
      const id = nextId++;
      setToasts((ts) => [...ts, { ...t, id }]);
      setTimeout(() => dismiss(id), TOAST_MS);
    },
    [dismiss],
  );

  const actions = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ActionsCtx.Provider value={actions}>
      <ListCtx.Provider value={toasts}>{children}</ListCtx.Provider>
    </ActionsCtx.Provider>
  );
}

export function useToast(): ToastActions {
  const ctx = useContext(ActionsCtx);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

// Icon + border tint per kind: the role (alert/status) and the icon carry the kind, not colour alone.
const KIND_STYLE: Record<ToastKind, { tone: string; icon: string }> = {
  success: { tone: "border-positive/40 text-positive", icon: "M3.5 8.5l3 3 6-7" },
  error: { tone: "border-error/45 text-error", icon: "M8 3.5v5.5M8 11.75v.01" },
  info: { tone: "border-ember-soft/40 text-ember-soft", icon: "M8 7.5V11.5M8 4.75v.01" },
};

export function Toaster() {
  const toasts = useContext(ListCtx);
  const { dismiss } = useToast();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className={`pointer-events-auto flex items-start gap-3 rounded-2xl border bg-ink-raised/90 p-3.5 text-sm shadow-lg backdrop-blur-md ${KIND_STYLE[t.kind].tone}`}
        >
          <svg aria-hidden viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="8" cy="8" r="6.75" strokeWidth="1.25" />
            <path d={KIND_STYLE[t.kind].icon} />
          </svg>
          <div className="min-w-0 flex-1 break-words text-fg">
            <p>{t.text}</p>
            {t.href && (
              <a
                href={t.href}
                target="_blank"
                rel="noreferrer"
                className="text-ember-soft underline"
              >
                {t.linkText ?? "View on Solana Explorer"}
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss"
            className="-m-1 grid size-6 place-items-center rounded-full text-muted hover:bg-fg/8 hover:text-fg"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
