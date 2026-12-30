import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { waitForServer } from '@/lib/api-client';

interface WelcomeLoadingScreenProps {
  onComplete?: () => void;
  minDuration?: number; // minimum time in ms to show the welcome splash (default 1800ms)
}

export default function WelcomeLoadingScreen({ onComplete, minDuration = 1800 }: WelcomeLoadingScreenProps) {
  const [progress, setProgress] = useState(15);
  const [isDone, setIsDone] = useState(false);
  const [showExit, setShowExit] = useState(false);
  const [waking, setWaking] = useState(false);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const startTime = Date.now();

    // Smooth simulated progress while waiting for the cloud backend
    const interval = setInterval(() => {
      setProgress((prev) => (prev < 90 ? Math.min(prev + Math.floor(Math.random() * 6) + 2, 90) : prev));
    }, 900);

    // After a few seconds without an answer the server is asleep: tell the user, keep waiting.
    const wakingTimer = setTimeout(() => setWaking(true), 6000);
    // A cold start never takes this long: something else is wrong, so say so instead of spinning forever.
    const stuckTimer = setTimeout(() => setStuck(true), 90000);

    // Never gives up: resolves only once the backend actually answers.
    waitForServer().then(() => {
      if (cancelled) return;
      setTimeout(() => {
        if (cancelled) return;
        clearInterval(interval);
        clearTimeout(stuckTimer);
        setStuck(false);
        setWaking(false);
        setProgress(100);
        setIsDone(true);
        setTimeout(() => {
          if (cancelled) return;
          setShowExit(true);
          setTimeout(() => onComplete?.(), 500);
        }, 400);
      }, Math.max(0, minDuration - (Date.now() - startTime)));
    });

    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(wakingTimer);
      clearTimeout(stuckTimer);
    };
  }, [minDuration, onComplete]);

  if (showExit) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 1.02 }}
        transition={{ duration: 0.5, ease: 'easeInOut' }}
        className="fixed inset-0 z-[99999] flex flex-col items-center justify-center p-4 bg-[#F5F2EB] select-none"
        dir="rtl"
      >
        {/* Calm Harmonious Green Card on Plain Beige Background */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 12 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="w-full max-w-md px-8 py-10 sm:px-10 sm:py-12 rounded-3xl bg-[#243B2C] border border-[#35523F] shadow-[0_20px_50px_rgba(36,59,44,0.18)] text-center flex flex-col items-center gap-7"
        >
          {/* 1. System Name */}
          <h1 className="font-display text-4xl sm:text-5xl font-black tracking-wider text-[#FAF7EF] drop-shadow-sm">
            QUEEN ONE
          </h1>

          {/* 2. Loading Bar */}
          <div className="w-full">
            <div className="relative w-full h-3 bg-[#17271D] rounded-full p-0.5 border border-[#3A5944] overflow-hidden shadow-inner">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-[#5E9C76] to-[#D4A344] relative overflow-hidden shadow-[0_0_12px_rgba(94,156,118,0.4)]"
                style={{ width: `${progress}%` }}
                transition={{ ease: 'easeOut', duration: 0.4 }}
              >
                {/* Fast animated shimmer highlight wave */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-fast" />
              </motion.div>
            </div>
          </div>

          {/* 3. STACK Copyright Notice - Prominent, Clear & Centered */}
          <p className="text-xs sm:text-sm font-extrabold text-[#E2DAC5] tracking-wide pt-1">
            جميع الحقوق محفوظة لـ STACK © 2026
          </p>

          {stuck && !isDone ? (
            <div className="flex flex-col items-center gap-3" role="alert">
              <p className="text-xs text-red-200 font-semibold leading-relaxed">
                مش قادر أوصل للسيرفر. اتأكد من النت، ولو المشكلة مستمرة جرّب تحدّث الصفحة تاني.
              </p>
              <button
                type="button"
                onClick={async () => {
                  // Drop the PWA cache too, so a stale bundle can't keep the old behaviour alive.
                  for (const r of await navigator.serviceWorker?.getRegistrations() ?? []) await r.unregister();
                  for (const k of await caches.keys()) await caches.delete(k);
                  location.reload();
                }}
                className="px-4 py-1.5 rounded-lg bg-[#D4A344] text-[#17271D] text-xs font-bold"
              >
                تحديث الصفحة
              </button>
            </div>
          ) : (
            waking && !isDone && (
            <p className="text-xs text-amber-200/90 font-semibold leading-relaxed" role="status">
              السيرفر بيصحى من النوم، ممكن ياخد لحد دقيقة.. هيفتح لوحده أول ما يجهز
            </p>
            )
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
