'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

const STATEMENT_EN =
  'Every LocalFix technician clears our 3-step verification — NID identity check, trade certificate review, and practical skill evaluation — and every confirmed visit starts only after your 4-digit Job Start PIN.';

const STATEMENT_BN =
  'LocalFix-এর প্রতিটি টেকনিশিয়ান ৩-ধাপের যাচাই — NID পরিচয় পরীক্ষা, প্রশিক্ষণ সনদ ও ব্যবহারিক দক্ষতা টেস্ট — অতিক্রম করেন এবং আপনার ৪-অঙ্কের কাজ শুরুর পিন ছাড়া কোনো কাজ শুরু হয় না।';

export function ScrollRevealBand() {
  const { lang, t } = useAppPreferences();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState<number>(0.28);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setProgress(1);
      return;
    }

    let inView = false;
    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Smoothly sweeps 0 -> 1 while the section rises from 88% viewport height to 30%
      const startY = vh * 0.9;
      const endY = vh * 0.28;
      const raw = (startY - rect.top) / Math.max(1, startY - endY);
      const clamped = Math.max(0.18, Math.min(1, raw));
      setProgress(clamped);
    };

    const scheduleMeasure = () => {
      if (!inView || rafId !== 0) return;
      rafId = window.requestAnimationFrame(measure);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        inView = Boolean(entry?.isIntersecting);
        if (inView) {
          scheduleMeasure();
        }
      },
      { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] }
    );

    observer.observe(el);
    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  const text = lang === 'bn' ? STATEMENT_BN : STATEMENT_EN;
  const words = text.split(' ');
  const totalWords = Math.max(1, words.length);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden rounded-3xl border border-emerald-900/15 bg-gradient-to-br from-[#022C22] via-[#0B1120] to-[#064E3B] p-6 text-white shadow-xl sm:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#F42A41]/15 blur-3xl"
      />

      <div className="relative z-10 max-w-4xl space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-extrabold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{t('Trust & Safety Standard')}</span>
        </div>

        <p className="text-xl font-extrabold leading-snug tracking-tight sm:text-3xl sm:leading-snug">
          {words.map((word, idx) => {
            const start = (idx / totalWords) * 0.85;
            const span = 0.18;
            const factor = Math.max(0, Math.min(1, (progress - start) / span));
            const opacity = Number((0.22 + 0.78 * factor).toFixed(3));
            return (
              <span
                key={`${idx}-${word}`}
                style={{ opacity }}
                className="transition-opacity duration-150"
              >
                {word}
                {idx < totalWords - 1 ? ' ' : ''}
              </span>
            );
          })}
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-emerald-100">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            <span>{t('NID & Certificate Checked')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-emerald-100">
            <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            <span>{t('Practical Trade Test')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-amber-100">
            <KeyRound className="h-4 w-4 text-amber-300" />
            <span>{t('4-Digit Start PIN Security')}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
