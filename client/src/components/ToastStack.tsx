import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, Sparkles, X } from 'lucide-react';

export type ToastTone = 'mint' | 'amber' | 'danger' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  fixHint?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastContextValue {
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toasts: [],
      pushToast: () => '',
      dismissToast: () => {},
      clearToasts: () => {},
    };
  }
  return ctx;
}

const TONE_STYLES: Record<
  ToastTone,
  { border: string; bg: string; iconColor: string; Icon: typeof Info }
> = {
  mint: {
    border: 'border-[#32E6C5]/60',
    bg: 'bg-[#0F1B19]/95',
    iconColor: 'text-[#32E6C5]',
    Icon: CheckCircle2,
  },
  amber: {
    border: 'border-[#E8A838]/60',
    bg: 'bg-[#1D180F]/95',
    iconColor: 'text-[#E8A838]',
    Icon: Sparkles,
  },
  danger: {
    border: 'border-[#F26457]/65',
    bg: 'bg-[#211212]/95',
    iconColor: 'text-[#F26457]',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-[#38BDF8]/55',
    bg: 'bg-[#101A20]/95',
    iconColor: 'text-[#38BDF8]',
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const reducedMotion = useReducedMotion();

  const dismissToast = useCallback((id: string) => {
    const t = timersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = toast.durationMs ?? 3800;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, durationMs);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    []
  );

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, pushToast, dismissToast, clearToasts }}>
      {children}
      {/* Stacked Toast Viewport with Swipe-Action Dismiss & Delete-Collapse Exit */}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed top-4 right-4 z-[9500] flex flex-col gap-2 w-[min(92vw,360px)]"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast, idx) => {
            const tone = toast.tone ?? 'mint';
            const style = TONE_STYLES[tone];
            const Icon = style.Icon;

            return (
              <motion.div
                key={toast.id}
                layout={!reducedMotion}
                drag={reducedMotion ? false : 'x'}
                dragConstraints={{ left: -160, right: 160 }}
                dragElastic={0.45}
                onDragEnd={(_, info) => {
                  if (Math.abs(info.offset.x) > 70 || Math.abs(info.velocity.x) > 350) {
                    dismissToast(toast.id);
                  }
                }}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.94 }}
                animate={
                  reducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 1,
                        y: 0,
                        scale: 1 - idx * 0.02,
                      }
                }
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: 64, height: 0, marginTop: 0, marginBottom: 0, overflow: 'hidden' }
                }
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className={`pointer-events-auto cursor-grab active:cursor-grabbing rounded-[14px] ${style.bg} backdrop-blur-md border ${style.border} px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.55)] flex items-start gap-2.5 text-left`}
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconColor}`} aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-[#F3F6F5] leading-snug">{toast.title}</div>
                  {toast.fixHint && (
                    <div className="text-[11px] text-[#B7C2BF] mt-0.5 leading-snug">
                      {toast.fixHint}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="shrink-0 p-1 rounded-lg text-[#8C9895] hover:text-[#F3F6F5] hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
