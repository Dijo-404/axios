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

const KIND_STYLE: Record<ToastKind, string> = {
  success: "border-l-green-600",
  error: "border-l-red-600",
  info: "border-l-sky-600",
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
          className={`pointer-events-auto flex items-start gap-3 rounded-md border border-border border-l-4 bg-surface p-3 text-sm shadow-lg ${KIND_STYLE[t.kind]}`}
        >
          <div className="min-w-0 flex-1 break-words">
            <p>{t.text}</p>
            {t.href && (
              <a
                href={t.href}
                target="_blank"
                rel="noreferrer"
                className="text-sky-600 underline"
              >
                {t.linkText ?? "View on Solana Explorer"}
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss"
            className="text-muted hover:text-foreground"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
