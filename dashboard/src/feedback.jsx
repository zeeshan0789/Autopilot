import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button, inputClass } from "./components.jsx";

// ---------- Toasts: a short message after an action ----------

const ToastContext = createContext({ success: () => {}, error: () => {} });
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (kind, message) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { id, kind, message }]);
      setTimeout(() => dismiss(id), kind === "error" ? 6000 : 3500);
    },
    [dismiss],
  );

  const value = useMemo(
    () => ({
      success: (message) => push("success", String(message)),
      error: (error) => push("error", error?.message ?? String(error)),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto animate-pop rounded-xl border px-4 py-3 text-sm shadow-soft ${
              t.kind === "error"
                ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
                : "border-slate-200 bg-white text-slate-800"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <span>{t.message}</span>
              <button onClick={() => dismiss(t.id)} className="text-slate-400 transition hover:text-slate-700" aria-label="Dismiss">
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// ---------- Dialogs: confirm() and ask(), with promises, instead of window.confirm and window.prompt ----------

const DialogContext = createContext({ confirm: async () => false, ask: async () => null });
export const useDialog = () => useContext(DialogContext);

function DialogView({ dialog, onClose }) {
  const [value, setValue] = useState(dialog.defaultValue ?? "");
  const cancelled = dialog.kind === "ask" ? null : false;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose(cancelled);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, cancelled]);

  function submit(event) {
    event.preventDefault();
    onClose(dialog.kind === "ask" ? value : true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <div className="absolute inset-0 animate-fade bg-black/40" onClick={() => onClose(cancelled)} />
      <form onSubmit={submit} className="relative w-full max-w-sm animate-pop rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
        <h2 id="dialog-title" className="text-lg font-semibold text-slate-900">
          {dialog.title}
        </h2>
        {dialog.message && <p className="mt-1 text-sm text-slate-600">{dialog.message}</p>}
        {dialog.kind === "ask" && (
          <input autoFocus className={`${inputClass} mt-3`} type={dialog.type ?? "text"} value={value} onChange={(e) => setValue(e.target.value)} />
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" autoFocus={Boolean(dialog.danger)} onClick={() => onClose(cancelled)}>
            Cancel
          </Button>
          <Button type="submit" variant={dialog.danger ? "danger" : "primary"} autoFocus={dialog.kind === "confirm" && !dialog.danger}>
            {dialog.confirmLabel ?? "OK"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const current = useRef(null);
  current.current = dialog;

  const open = useCallback((spec) => new Promise((resolve) => setDialog({ ...spec, resolve })), []);
  const close = useCallback((result) => {
    current.current?.resolve(result);
    setDialog(null);
  }, []);

  const value = useMemo(
    () => ({
      confirm: (spec) => open({ kind: "confirm", ...spec }),
      ask: (spec) => open({ kind: "ask", ...spec }),
    }),
    [open],
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
      {dialog && <DialogView key={dialog.title} dialog={dialog} onClose={close} />}
    </DialogContext.Provider>
  );
}