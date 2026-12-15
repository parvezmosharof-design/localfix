'use client';

import React from 'react';
import { MapPin, ShieldCheck, Star } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

interface NeighborhoodReview {
  id: string;
  authorEn: string;
  authorBn: string;
  areaKey: string;
  serviceKey: string;
  quoteEn: string;
  quoteBn: string;
  rating: number;
}

const DHAKA_REVIEWS: NeighborhoodReview[] = [
  {
    id: 'r1',
    authorEn: 'Sadia Islam',
    authorBn: 'সাদিয়া ইসলাম',
    areaKey: 'Dhanmondi',
    serviceKey: 'Electrical',
    quoteEn: 'Switchboard trip fixed within 45 minutes. Loved the 4-digit PIN safety check!',
    quoteBn: '৪৫ মিনিটের মধ্যেই সুইচবোর্ড ঠিক করে দিয়েছেন। ৪-অঙ্কের পিন সিস্টেমটা খুব ভালো লেগেছে।',
    rating: 5,
  },
  {
    id: 'r2',
    authorEn: 'Mahmudul Hasan',
    authorBn: 'মাহমুদুল হাসান',
    areaKey: 'Gulshan',
    serviceKey: 'AC Repair',
    quoteEn: 'Split AC servicing was spotless and the exact bKash rate matched the app estimate.',
    quoteBn: 'স্প্লিট এসি সার্ভিসিং দারুণ হয়েছে, আর অ্যাপের দাম অনুযায়ী বিকাশে পেমেন্ট করেছি।',
    rating: 5,
  },
  {
    id: 'r3',
    authorEn: 'Nadia Rahman',
    authorBn: 'নাদিয়া রহমান',
    areaKey: 'Uttara',
    serviceKey: 'Plumbing',
    quoteEn: 'Found an online plumber 1.2 km away at night without calling five middlemen.',
    quoteBn: 'রাতেই ১.২ কিমি দূরে অনলাইন প্লাম্বার পেয়ে গেছি, কোনো দালাল বা ঝামেলা ছাড়াই।',
    rating: 5,
  },
  {
    id: 'r4',
    authorEn: 'Faisal Karim',
    authorBn: 'ফয়সাল করিম',
    areaKey: 'Mirpur',
    serviceKey: 'Cleaning',
    quoteEn: 'Deep cleaning team showed up right after PIN verification. Clear digital receipt too.',
    quoteBn: 'পিন যাচাই করেই ডিপ ক্লিনিং টিম কাজ শুরু করেছে, শেষে ডিজিটাল রসিদও পেয়েছি।',
    rating: 5,
  },
  {
    id: 'r5',
    authorEn: 'Tasnim Chowdhury',
    authorBn: 'তাসনিম চৌধুরী',
    areaKey: 'Banani',
    serviceKey: 'Carpentry',
    quoteEn: 'Uploaded a photo of our wardrobe hinge and the carpenter brought exact replacement parts.',
    quoteBn: 'আলমারির কব্জার ছবি দেওয়ায় কার্পেন্টার একদম সঠিক পার্টস সাথে নিয়ে এসেছিলেন।',
    rating: 5,
  },
  {
    id: 'r6',
    authorEn: 'Imran Kabir',
    authorBn: 'ইমরান কবির',
    areaKey: 'Mohammadpur',
    serviceKey: 'Painting',
    quoteEn: 'Very transparent BDT pricing and polite verified painters for our living room.',
    quoteBn: 'স্বচ্ছ বাংলা-ইংরেজি রেট কার্ড এবং যাচাইকৃত রঙমিস্ত্রি — বসার ঘর খুব সুন্দর হয়েছে।',
    rating: 5,
  },
];

export function ReviewsMarquee() {
  const { lang, t } = useAppPreferences();
  const loopItems = [...DHAKA_REVIEWS, ...DHAKA_REVIEWS];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
            ★ {t('Trusted across Dhaka neighborhoods')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {t('Real feedback from households in Dhanmondi, Gulshan, Uttara, Mirpur & Banani.')}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-extrabold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>4.9/5 Avg</span>
        </span>
      </div>

      <div className="relative overflow-hidden py-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#F4F7FB] to-transparent dark:from-[#0B1120] sm:w-14"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#F4F7FB] to-transparent dark:from-[#0B1120] sm:w-14"
        />

        <div className="marquee-track gap-4">
          {loopItems.map((rev, idx) => {
            const isClone = idx >= DHAKA_REVIEWS.length;
            return (
              <article
                key={`${rev.id}-${idx}`}
                aria-hidden={isClone || undefined}
                className="liquid-glass card-hover-lift flex w-[290px] shrink-0 flex-col justify-between rounded-3xl p-4 sm:w-[330px] sm:p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5 text-[#D97706]">
                      {Array.from({ length: rev.rating }).map((_, starIdx) => (
                        <Star key={starIdx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-extrabold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      <span>{t(rev.serviceKey)}</span>
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 sm:text-sm">
                    “{lang === 'bn' ? rev.quoteBn : rev.quoteEn}”
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs dark:border-slate-700/70">
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {lang === 'bn' ? rev.authorBn : rev.authorEn}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                    <MapPin className="h-3 w-3 text-[#F42A41]" />
                    <span>{t(rev.areaKey)}</span>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
