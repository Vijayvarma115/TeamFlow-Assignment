import { create } from 'zustand';

export const useToastStore = create((set) => ({
  toasts: [],
  push: (toast) =>
    set((s) => {
      const id = Date.now() + Math.random();
      setTimeout(() => set((s2) => ({ toasts: s2.toasts.filter((t) => t.id !== id) })), 6000);
      return { toasts: [...s.toasts, { id, ...toast }] };
    }),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function ToastHost() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] flex-col gap-2 sm:w-auto" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.variant === 'error' ? 'alert' : 'status'}
          className={`max-w-sm rounded-md border px-4 py-3 text-sm shadow-lg ${
            t.variant === 'warning'
              ? 'border-yellow-300 bg-yellow-50 text-yellow-900'
              : t.variant === 'error'
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-border bg-surface text-text'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <p>{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-xs text-text-muted">
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
