'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Printer,
  Radio,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BookingStepper } from './BookingStepper';
import { BookingTrackingMapDynamic } from './BookingTrackingMapDynamic';
import { ProblemPhotoPreview } from './ProblemPhotoPreview';
import { StartJobPinModal } from './StartJobPinModal';
import { UserAvatar } from './UserAvatar';
import type { BookingDetailModel, BookingMessageItem } from '@/lib/booking-detail-data';
import { haversineKm } from '@/lib/locations';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { UserRole } from '@/lib/schema-types';

interface LiveTrackingState {
  providerLat: number;
  providerLng: number;
  bookingLat: number;
  bookingLng: number;
  distanceKm: number;
  etaMinutes: number;
  providerIsOnline: boolean;
  providerUpdatedAt: string | null;
}

export type { BookingDetailModel, BookingMessageItem };

const QUICK_REPLIES: Record<'provider' | 'customer', { bn: string[]; en: string[] }> = {
  provider: {
    bn: [
      'আমি রওনা দিয়েছি',
      '১০ মিনিটে পৌঁছাবো',
      'বাসার গেটে আছি',
      'লোকেশনটা একটু বুঝিয়ে বলুন',
    ],
    en: [
      'I am on the way',
      'Arriving in 10 mins',
      'At the main gate',
      'Please share exact landmark',
    ],
  },
  customer: {
    bn: [
      'বাসায় আছি, চলে আসুন',
      'কতক্ষণ লাগবে?',
      'গেটে এসে কল দিন',
      'কাজ সুন্দর হয়েছে, ধন্যবাদ',
    ],
    en: [
      'I am home, please come',
      'How long will it take?',
      'Call me at the gate',
      'Great work, thank you!',
    ],
  },
};

function formatMethodLabel(method: string | null | undefined): string {
  const normalized = (method ?? 'cash').trim().toLowerCase();
  if (normalized === 'bkash') return 'bKash';
  if (normalized === 'nagad') return 'Nagad';
  if (normalized === 'cash') return 'Cash';
  return method || 'Cash';
}

export function BookingDetailClient({
  currentUserId,
  viewerRole,
  initialBooking,
  initialMessages,
}: {
  currentUserId: number;
  viewerRole: UserRole;
  initialBooking: BookingDetailModel;
  initialMessages: BookingMessageItem[];
}) {
  const { lang, t } = useAppPreferences();
  const [booking, setBooking] = useState<BookingDetailModel>(initialBooking);
  const [messages, setMessages] = useState<BookingMessageItem[]>(initialMessages);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState('');

  // Start Job OTP Modal (Provider)
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinError, setPinError] = useState('');

  // Demo Checkout State (Customer)
  const [payMethod, setPayMethod] = useState<'cash' | 'bkash' | 'nagad'>('bkash');
  const [walletNumber, setWalletNumber] = useState('');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');

  // Review state
  const [rating, setRating] = useState<number>(initialBooking.review?.rating ?? 5);
  const [reviewComment, setReviewComment] = useState<string>(initialBooking.review?.comment ?? '');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewSavedMsg, setReviewSavedMsg] = useState('');

  // Complaint state
  const [compSubject, setCompSubject] = useState('');
  const [compMsg, setCompMsg] = useState('');
  const [savingComp, setSavingComp] = useState(false);
  const [compSavedMsg, setCompSavedMsg] = useState('');

  // Post-acceptance live provider tracking state
  const [tracking, setTracking] = useState<LiveTrackingState>(() => ({
    providerLat: initialBooking.provider.lat,
    providerLng: initialBooking.provider.lng,
    bookingLat: initialBooking.customer.lat,
    bookingLng: initialBooking.customer.lng,
    distanceKm: initialBooking.distanceKm,
    etaMinutes: Math.max(2, Math.round(initialBooking.distanceKm * 4)),
    providerIsOnline: initialBooking.provider.isOnline,
    providerUpdatedAt: initialBooking.provider.locationUpdatedAt ?? null,
  }));
  const [refreshingTracking, setRefreshingTracking] = useState(false);
  const [sharingLiveGps, setSharingLiveGps] = useState(false);
  const [updatingGps, setUpdatingGps] = useState(false);
  const [simulatingApproach, setSimulatingApproach] = useState(false);
  const [trackingFeedback, setTrackingFeedback] = useState('');
  const [updatedClockLabel, setUpdatedClockLabel] = useState('');
  const lastSentGpsRef = useRef<{ lat: number; lng: number; at: number } | null>(null);

  const lastMessageIdRef = useRef<number>(
    initialMessages.length > 0 ? initialMessages[initialMessages.length - 1].id : 0
  );
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const isTrackingActive = booking.status === 'confirmed' || booking.status === 'in_progress';
  const canChat = viewerRole === 'customer' || viewerRole === 'provider';

  const otherPartyPhone =
    viewerRole === 'provider' ? booking.customer.phone : booking.provider.phone;
  const otherPartyName =
    viewerRole === 'provider' ? booking.customer.name : booking.provider.name;
  const otherPartyAvatar =
    viewerRole === 'provider' ? booking.customer.avatarUrl : booking.provider.avatarUrl;

  const backHref =
    viewerRole === 'provider'
      ? '/provider/bookings'
      : viewerRole === 'admin'
        ? '/admin'
        : '/customer/bookings';

  const refreshBooking = useCallback(async () => {
    const res = await fetch(`/api/bookings/${booking.id}`, { credentials: 'same-origin' });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      booking?: BookingDetailModel;
    } | null;
    if (res.ok && data?.ok && data.booking) {
      setBooking(data.booking);
      setTracking({
        providerLat: data.booking.provider.lat,
        providerLng: data.booking.provider.lng,
        bookingLat: data.booking.customer.lat,
        bookingLng: data.booking.customer.lng,
        distanceKm: data.booking.distanceKm,
        etaMinutes: Math.max(2, Math.round(data.booking.distanceKm * 4)),
        providerIsOnline: data.booking.provider.isOnline,
        providerUpdatedAt: data.booking.provider.locationUpdatedAt ?? null,
      });
    }
  }, [booking.id]);

  const fetchTracking = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!silent) {
        setRefreshingTracking(true);
      }
      try {
        const res = await fetch(`/api/bookings/${booking.id}/tracking`, {
          credentials: 'same-origin',
          signal,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          status?: BookingDetailModel['status'];
          providerLat?: number;
          providerLng?: number;
          bookingLat?: number;
          bookingLng?: number;
          distanceKm?: number;
          etaMinutes?: number;
          providerIsOnline?: boolean;
          providerUpdatedAt?: string | null;
        } | null;
        if (signal?.aborted) return;
        if (res.ok && data?.ok && typeof data.providerLat === 'number' && typeof data.providerLng === 'number') {
          setTracking({
            providerLat: data.providerLat,
            providerLng: data.providerLng,
            bookingLat: data.bookingLat ?? booking.customer.lat,
            bookingLng: data.bookingLng ?? booking.customer.lng,
            distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : booking.distanceKm,
            etaMinutes:
              typeof data.etaMinutes === 'number'
                ? data.etaMinutes
                : Math.max(2, Math.round((data.distanceKm ?? booking.distanceKm) * 4)),
            providerIsOnline: Boolean(data.providerIsOnline),
            providerUpdatedAt: data.providerUpdatedAt ?? null,
          });
          if (data.status && data.status !== booking.status) {
            void refreshBooking();
          }
        }
      } catch {
        // Ignore abort / transient background fetch failures.
      } finally {
        if (!signal?.aborted) {
          setRefreshingTracking(false);
        }
      }
    },
    [booking.id, booking.status, booking.customer.lat, booking.customer.lng, booking.distanceKm, refreshBooking]
  );

  // Format updated timestamp client-side to guarantee zero SSR hydration mismatch.
  useEffect(() => {
    if (!tracking.providerUpdatedAt) {
      setUpdatedClockLabel('');
      return;
    }
    const dt = new Date(tracking.providerUpdatedAt);
    if (Number.isNaN(dt.getTime())) {
      setUpdatedClockLabel('');
      return;
    }
    setUpdatedClockLabel(
      dt.toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    );
  }, [tracking.providerUpdatedAt, lang]);

  // Customer side: gentle 10-second live tracking poll (pauses when tab is hidden).
  useEffect(() => {
    if (viewerRole !== 'customer' || !isTrackingActive) return;

    let disposed = false;
    let activeController: AbortController | null = null;

    const pollTracking = () => {
      if (disposed || document.hidden) return;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      void fetchTracking(true, controller.signal);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        pollTracking();
      }
    };

    const timer = window.setInterval(pollTracking, 10_000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      activeController?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [viewerRole, isTrackingActive, fetchTracking]);

  const sendProviderCoords = useCallback(
    async (
      payload: { lat: number; lng: number } | { mode: 'simulate_approach' },
      source: 'watch' | 'gps' | 'simulate'
    ) => {
      try {
        const res = await fetch(`/api/bookings/${booking.id}/tracking`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          providerLat?: number;
          providerLng?: number;
          bookingLat?: number;
          bookingLng?: number;
          distanceKm?: number;
          etaMinutes?: number;
          providerIsOnline?: boolean;
          providerUpdatedAt?: string | null;
        } | null;

        if (!res.ok || !data?.ok || typeof data.providerLat !== 'number' || typeof data.providerLng !== 'number') {
          if (source !== 'watch') {
            setTrackingFeedback(data?.error || 'Could not update live GPS location.');
          }
          return;
        }

        lastSentGpsRef.current = {
          lat: data.providerLat,
          lng: data.providerLng,
          at: Date.now(),
        };

        setTracking({
          providerLat: data.providerLat,
          providerLng: data.providerLng,
          bookingLat: data.bookingLat ?? tracking.bookingLat,
          bookingLng: data.bookingLng ?? tracking.bookingLng,
          distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : tracking.distanceKm,
          etaMinutes:
            typeof data.etaMinutes === 'number'
              ? data.etaMinutes
              : Math.max(2, Math.round((data.distanceKm ?? tracking.distanceKm) * 4)),
          providerIsOnline: true,
          providerUpdatedAt: data.providerUpdatedAt ?? new Date().toISOString(),
        });

        if (source === 'simulate') {
          setTrackingFeedback(t('Simulated technician move 30% closer to customer pin.'));
        } else if (source === 'gps') {
          setTrackingFeedback(t('Live GPS position updated!'));
        }
      } catch {
        if (source !== 'watch') {
          setTrackingFeedback('Network error updating live tracking.');
        }
      }
    },
    [booking.id, tracking.bookingLat, tracking.bookingLng, tracking.distanceKm, t]
  );

  // Provider side: Share Live GPS watchPosition throttled to >=10s or >=30m movement.
  useEffect(() => {
    if (viewerRole !== 'provider' || !isTrackingActive || !sharingLiveGps) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSharingLiveGps(false);
      setTrackingFeedback(t('Geolocation is not supported on this browser.'));
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        const now = Date.now();
        const prev = lastSentGpsRef.current;
        const elapsedOk = !prev || now - prev.at >= 10_000;
        const movedMeters = prev ? haversineKm(prev.lat, prev.lng, nextLat, nextLng) * 1000 : Infinity;

        if (elapsedOk || movedMeters >= 30) {
          void sendProviderCoords({ lat: nextLat, lng: nextLng }, 'watch');
        }
      },
      () => {
        setSharingLiveGps(false);
        setTrackingFeedback(t('Location permission denied. Use Update GPS Now or Simulate Approach.'));
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [viewerRole, isTrackingActive, sharingLiveGps, sendProviderCoords, t]);

  function handleUpdateGpsNow() {
    if (updatingGps || simulatingApproach) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setTrackingFeedback(t('Geolocation is not supported on this browser.'));
      return;
    }
    setTrackingFeedback('');
    setUpdatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await sendProviderCoords(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          'gps'
        );
        setUpdatingGps(false);
      },
      () => {
        setUpdatingGps(false);
        setTrackingFeedback(t('Location permission denied. Use Simulate Approach for demo.'));
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 0 }
    );
  }

  async function handleSimulateApproach() {
    if (simulatingApproach || updatingGps) return;
    setTrackingFeedback('');
    setSimulatingApproach(true);
    try {
      await sendProviderCoords({ mode: 'simulate_approach' }, 'simulate');
    } finally {
      setSimulatingApproach(false);
    }
  }

  // Lightweight 6-second incremental polling only while tab is visible.
  useEffect(() => {
    if (booking.status === 'cancelled' || booking.status === 'rejected') {
      return;
    }

    let disposed = false;
    let activeController: AbortController | null = null;

    const poll = async () => {
      if (disposed || document.hidden) return;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const after = lastMessageIdRef.current;
        const res = await fetch(`/api/bookings/${booking.id}/messages?after_id=${after}`, {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          messages?: BookingMessageItem[];
        } | null;
        if (!disposed && res.ok && data?.ok && Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const added = data.messages!.filter((m) => !seen.has(m.id));
            if (added.length === 0) return prev;
            const merged = [...prev, ...added];
            lastMessageIdRef.current = merged[merged.length - 1].id;
            return merged;
          });
        }
      } catch {
        // Silent background poll skip on abort or transient disconnect.
      }
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        void poll();
      }
    };

    const timer = window.setInterval(poll, 6000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      disposed = true;
      activeController?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [booking.id, booking.status]);

  useEffect(() => {
    const box = chatScrollRef.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }, [messages.length]);

  async function handleProviderAction(
    action: 'accept' | 'decline' | 'start' | 'complete',
    otp?: string
  ) {
    if (busyAction) return;
    setActionError('');
    setPinError('');
    setBusyAction(true);
    try {
      const res = await fetch(`/api/provider/bookings/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(otp ? { action, otp } : { action }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        const msg = json?.error || 'Could not update booking.';
        if (action === 'start' && pinModalOpen) {
          setPinError(msg);
        } else {
          setActionError(msg);
        }
      } else {
        setPinModalOpen(false);
        await refreshBooking();
      }
    } catch {
      const netMsg = 'Network error while updating booking.';
      if (action === 'start' && pinModalOpen) {
        setPinError(netMsg);
      } else {
        setActionError(netMsg);
      }
    } finally {
      setBusyAction(false);
    }
  }

  function handleProviderStartClick() {
    if (booking.requiresOtp) {
      setPinError('');
      setPinModalOpen(true);
      return;
    }
    void handleProviderAction('start');
  }

  async function handleCompletePayment(e: React.FormEvent) {
    e.preventDefault();
    if (paying) return;
    setPayError('');
    setPaying(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          method: payMethod,
          walletNumber: payMethod === 'cash' ? '' : walletNumber.trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setPayError(json?.error || 'Could not complete payment.');
      } else {
        await refreshBooking();
      }
    } catch {
      setPayError('Network error while confirming payment.');
    } finally {
      setPaying(false);
    }
  }

  async function handleCustomerCancel() {
    if (busyAction) return;
    setActionError('');
    setBusyAction(true);
    try {
      const res = await fetch(`/api/customer/bookings/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'cancel' }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setActionError(json?.error || 'Could not cancel booking.');
      } else {
        await refreshBooking();
      }
    } catch {
      setActionError('Network error while cancelling.');
    } finally {
      setBusyAction(false);
    }
  }

  async function sendChatMessage(rawText: string, clearInput = false) {
    const trimmed = rawText.trim();
    if (!trimmed || sendingChat || !canChat) return;
    setSendingChat(true);
    setActionError('');
    try {
      const res = await fetch(`/api/bookings/${booking.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ message: trimmed }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: BookingMessageItem;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.message) {
        setActionError(data?.error || 'Could not send message.');
      } else {
        if (clearInput) {
          setChatInput('');
        }
        setMessages((prev) => {
          const next = [...prev, data.message!];
          lastMessageIdRef.current = data.message!.id;
          return next;
        });
      }
    } catch {
      setActionError('Network error while sending message.');
    } finally {
      setSendingChat(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    await sendChatMessage(chatInput, true);
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (savingReview) return;
    setSavingReview(true);
    setReviewSavedMsg('');
    setActionError('');
    try {
      const res = await fetch(`/api/bookings/${booking.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ rating, comment: reviewComment }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setActionError(data?.error || 'Could not submit review.');
      } else {
        setReviewSavedMsg(t('Review saved! Thank you for your feedback.'));
        await refreshBooking();
      }
    } catch {
      setActionError('Network error while submitting review.');
    } finally {
      setSavingReview(false);
    }
  }

  async function handleSubmitComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (savingComp) return;
    setSavingComp(true);
    setCompSavedMsg('');
    setActionError('');
    try {
      const res = await fetch(`/api/bookings/${booking.id}/complaint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ subject: compSubject, message: compMsg }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setActionError(data?.error || 'Could not submit issue.');
      } else {
        setCompSubject('');
        setCompMsg('');
        setCompSavedMsg(t('Your report was submitted. Admin will review it shortly.'));
        await refreshBooking();
      }
    } catch {
      setActionError('Network error while submitting complaint.');
    } finally {
      setSavingComp(false);
    }
  }

  const activeQuickReplies =
    viewerRole === 'provider' ? QUICK_REPLIES.provider[lang] : QUICK_REPLIES.customer[lang];
  const isChatOpenForQuickReply =
    canChat && booking.status !== 'cancelled' && booking.status !== 'rejected';
  const receiptDateLabel =
    toDatePart(booking.payment?.createdAt) ||
    toDatePart(booking.completedAt) ||
    toDatePart(booking.bookingDate);

  return (
    <div className="space-y-5">
      {/* Top Booking Header + Stepper + Primary Role Action */}
      <section className="print:hidden space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-2xl dark:bg-blue-500/20">
              {booking.service.icon}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
                  {booking.service.name}
                </h1>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  #{booking.id}
                </span>
                {booking.isUrgent && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                    ⚡ {t('Urgent')}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {toDatePart(booking.bookingDate)} · {toTimePart(booking.bookingTime)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {booking.address}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-100 px-3.5 py-1 text-base font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
              ৳{Math.round(booking.estimatedPrice)}
            </span>
            <Link
              href={backHref}
              className="inline-flex min-h-[42px] items-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
            >
              ← {t('Bookings')}
            </Link>
          </div>
        </div>

        <BookingStepper status={booking.status} />

        {/* Customer / Admin 4-Digit Home-Safety Start PIN Banner */}
        {(viewerRole === 'customer' || viewerRole === 'admin') &&
          booking.status === 'confirmed' &&
          booking.startOtp && (
            <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-4 dark:border-blue-800/60 dark:from-blue-950/60 dark:to-indigo-950/40 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                  <KeyRound className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-extrabold text-blue-950 dark:text-blue-100">
                    {t('Job Start PIN')}
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-blue-800 dark:text-blue-300">
                    {t('Share this PIN with the technician when they arrive.')}
                  </p>
                </div>
              </div>
              <div className="self-start rounded-2xl border border-blue-200 bg-white px-5 py-2 font-mono text-2xl font-extrabold tracking-[0.35em] text-blue-700 shadow-sm dark:border-blue-700 dark:bg-slate-900 dark:text-blue-300 sm:self-auto">
                {booking.startOtp}
              </div>
            </div>
          )}

        {booking.problemPhotoUrl && (
          <div className="flex flex-wrap items-center gap-3">
            <ProblemPhotoPreview photoUrl={booking.problemPhotoUrl} />
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Primary Role Action */}
        {viewerRole === 'provider' && booking.status === 'pending' && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleProviderAction('accept')}
              className="inline-flex min-h-[52px] items-center justify-center rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {busyAction ? <Loader2 className="h-5 w-5 animate-spin" /> : `✓ ${t('Accept')}`}
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleProviderAction('decline')}
              className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {`✕ ${t('Decline')}`}
            </button>
          </div>
        )}

        {viewerRole === 'provider' && booking.status === 'confirmed' && (
          <button
            type="button"
            disabled={busyAction}
            onClick={handleProviderStartClick}
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-md hover:brightness-110 disabled:opacity-60"
          >
            {busyAction ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              `🚀 ${t('On the Way')} / ${t('Start Job')}`
            )}
          </button>
        )}

        {viewerRole === 'provider' && booking.status === 'in_progress' && (
          <button
            type="button"
            disabled={busyAction}
            onClick={() => handleProviderAction('complete')}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-3 text-base font-extrabold text-white shadow-md hover:brightness-110 disabled:opacity-60"
          >
            {busyAction ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <CheckCircle2 className="h-5 w-5" />
                <span>{t('Mark Done')}</span>
              </>
            )}
          </button>
        )}

        {viewerRole === 'customer' &&
          (booking.status === 'pending' || booking.status === 'confirmed') && (
            <button
              type="button"
              disabled={busyAction}
              onClick={handleCustomerCancel}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-5 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {busyAction ? t('Cancelling...') : t('Cancel Booking')}
            </button>
          )}
      </section>

      {/* Customer Checkout Card OR Paid Digital Receipt */}
      {viewerRole === 'customer' &&
        booking.status === 'completed' &&
        booking.paymentStatus === 'unpaid' && (
          <section className="print:hidden rounded-3xl border-2 border-emerald-200 bg-white p-5 shadow-soft dark:border-emerald-800/60 dark:bg-navy-900 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  💳 {t('Complete Payment')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('Choose Cash, bKash, or Nagad to settle your completed service bill.')}
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-3.5 py-1 text-base font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                ৳{Math.round(booking.estimatedPrice)}
              </span>
            </div>

            <form onSubmit={handleCompletePayment} className="mt-4 space-y-4">
              {payError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{t(payError)}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPayMethod('cash')}
                  className={`flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                    payMethod === 'cash'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-sm dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Banknote className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('Cash')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPayMethod('bkash')}
                  className={`flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                    payMethod === 'bkash'
                      ? 'border-pink-600 bg-pink-50 text-pink-900 shadow-sm dark:border-pink-500 dark:bg-pink-950/40 dark:text-pink-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Smartphone className="h-5 w-5 text-pink-600 dark:text-pink-400" />
                  <span>{t('bKash (Demo)')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPayMethod('nagad')}
                  className={`flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                    payMethod === 'nagad'
                      ? 'border-orange-500 bg-orange-50 text-orange-900 shadow-sm dark:border-orange-400 dark:bg-orange-950/40 dark:text-orange-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Smartphone className="h-5 w-5 text-orange-500 dark:text-orange-400" />
                  <span>{t('Nagad (Demo)')}</span>
                </button>
              </div>

              {(payMethod === 'bkash' || payMethod === 'nagad') && (
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="demo-wallet-number"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      {t('Mobile Wallet Number (Optional)')}
                    </label>
                    <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
                      {t('Demo Checkout')}
                    </span>
                  </div>
                  <input
                    id="demo-wallet-number"
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    value={walletNumber}
                    onChange={(e) => setWalletNumber(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={paying}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-3 text-base font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
              >
                {paying ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="h-5 w-5" />
                    <span>
                      {t('Confirm Payment')} · ৳{Math.round(booking.estimatedPrice)}
                    </span>
                  </>
                )}
              </button>
            </form>
          </section>
        )}

      {booking.paymentStatus === 'paid' && booking.payment && (
        <section
          id="digital-receipt"
          className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-soft dark:border-emerald-800/50 dark:bg-navy-900 print:rounded-none print:border-slate-300 print:bg-white print:text-slate-900 print:shadow-none sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 print:border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#006A4E] to-[#10B981] text-xs font-extrabold text-white">
                  LF
                </span>
                <div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    LocalFix · {t('Digital Receipt')}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {t('Receipt No')}: {booking.payment.invoiceNo}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold uppercase text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t('PAID')}</span>
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="print:hidden inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t('Print / Save PDF')}</span>
              </button>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 md:grid-cols-4">
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
              <dt className="font-semibold text-slate-500 dark:text-slate-400">{t('Transaction ID')}</dt>
              <dd className="mt-0.5 break-all font-mono font-bold text-slate-900 dark:text-white">
                {booking.payment.transactionRef || booking.payment.invoiceNo}
              </dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
              <dt className="font-semibold text-slate-500 dark:text-slate-400">{t('Date')}</dt>
              <dd className="mt-0.5 font-bold text-slate-900 dark:text-white">{receiptDateLabel}</dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
              <dt className="font-semibold text-slate-500 dark:text-slate-400">{t('Payment Method')}</dt>
              <dd className="mt-0.5 font-bold text-slate-900 dark:text-white">
                {formatMethodLabel(booking.payment.method)}
              </dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
              <dt className="font-semibold text-slate-500 dark:text-slate-400">{t('Service')}</dt>
              <dd className="mt-0.5 font-bold text-slate-900 dark:text-white">
                {booking.service.name} (#{booking.id})
              </dd>
            </div>
          </dl>

          <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
              <span className="font-semibold text-slate-500 dark:text-slate-400">{t('Customer')}: </span>
              <span className="font-bold text-slate-900 dark:text-white">{booking.customer.name}</span>
            </div>
            <div className="rounded-2xl border border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
              <span className="font-semibold text-slate-500 dark:text-slate-400">{t('Provider')}: </span>
              <span className="font-bold text-slate-900 dark:text-white">{booking.provider.name}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>{t('Service Amount')}</span>
              <span className="font-bold text-slate-900 dark:text-white">
                ৳{Math.round(booking.payment.amount)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>{t('Platform Fee')}</span>
              <span>{t('10% included')}</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-emerald-700 dark:border-slate-800 dark:text-emerald-300">
              <span>{t('Total Paid')}</span>
              <span>৳{Math.round(booking.payment.amount)}</span>
            </div>
          </div>
        </section>
      )}

      {/* Main Split Grid: Live Dual-Pin Map + Booking Call & Chat Inbox */}
      <div className="print:hidden grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {isTrackingActive && (
            <section
              id="live-map"
              className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <MapPin className="h-4 w-4 text-[#006A4E] dark:text-emerald-400" />
                  <span>{t('Live Map & Tracking')}</span>
                  {tracking.providerIsOnline && (
                    <span className="live-radar-ping ml-1 inline-flex h-2 w-2 rounded-full bg-emerald-500 text-emerald-500" />
                  )}
                </h2>

                <button
                  type="button"
                  onClick={() => void fetchTracking(false)}
                  disabled={refreshingTracking}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshingTracking ? 'animate-spin' : ''}`} />
                  <span>{t('Refresh')}</span>
                </button>
              </div>

              {/* Prominent Live Distance & ETA Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/35">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#006A4E] px-2.5 py-1 text-xs font-extrabold text-white shadow-xs">
                    <span className="live-radar-ping inline-flex h-2 w-2 rounded-full bg-emerald-300 text-emerald-300" />
                    <span>
                      {tracking.distanceKm < 1
                        ? `${Math.max(10, Math.round(tracking.distanceKm * 1000))} ${t('m away')}`
                        : `${tracking.distanceKm.toFixed(1)} ${t('km away')}`}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-extrabold text-slate-800 shadow-xs dark:bg-slate-900 dark:text-slate-100">
                    <Clock className="h-3.5 w-3.5 text-[#006A4E] dark:text-emerald-400" />
                    <span>
                      ~{tracking.etaMinutes} {t('min ETA')}
                    </span>
                  </span>
                </div>

                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {updatedClockLabel
                    ? `${t('Updated')} ${updatedClockLabel}`
                    : viewerRole === 'customer'
                      ? t('Auto-syncs every 10s')
                      : t('Live tracking ready')}
                </span>
              </div>

              {/* Provider Live GPS & Single-Laptop Demo Controls */}
              {viewerRole === 'provider' && (
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTrackingFeedback('');
                        setSharingLiveGps((v) => !v);
                      }}
                      aria-pressed={sharingLiveGps}
                      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                        sharingLiveGps
                          ? 'border-[#006A4E] bg-[#006A4E] text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <Radio className={`h-3.5 w-3.5 ${sharingLiveGps ? 'animate-pulse' : 'text-[#006A4E] dark:text-emerald-400'}`} />
                      <span>{sharingLiveGps ? t('Sharing Live GPS') : t('Share Live GPS')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUpdateGpsNow}
                      disabled={updatingGps || simulatingApproach}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-extrabold text-blue-800 transition hover:bg-blue-100 disabled:opacity-60 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-200"
                    >
                      {updatingGps ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Navigation className="h-3.5 w-3.5" />
                      )}
                      <span>{t('Update GPS Now')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSimulateApproach}
                      disabled={simulatingApproach || updatingGps}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      {simulatingApproach ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>{t('Simulate Approach (Demo)')}</span>
                    </button>
                  </div>

                  {trackingFeedback && (
                    <p className="text-[11px] font-bold text-[#006A4E] dark:text-emerald-300">
                      {trackingFeedback}
                    </p>
                  )}
                </div>
              )}

              <BookingTrackingMapDynamic
                customerLat={tracking.bookingLat}
                customerLng={tracking.bookingLng}
                customerLabel={booking.customer.name.split(' ')[0]}
                providerLat={tracking.providerLat}
                providerLng={tracking.providerLng}
                providerLabel={booking.provider.name.split(' ')[0]}
                providerOnline={tracking.providerIsOnline}
              />
            </section>
          )}

          {/* Secondary Details & Help (Collapsible Clean Accordion) */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <details open={!isTrackingActive}>
              <summary className="cursor-pointer list-none text-base font-extrabold text-slate-900 dark:text-white">
                <span>📋 {t('Details & Support')} ▾</span>
              </summary>

              <div className="mt-4 space-y-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                {/* Summary Info */}
                <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
                  <div className="flex items-center gap-2.5 rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
                    <UserAvatar
                      name={booking.customer.name}
                      avatarUrl={booking.customer.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t('Customer')}
                      </dt>
                      <dd className="mt-0.5 truncate font-bold text-slate-900 dark:text-white">
                        {booking.customer.name}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
                    <UserAvatar
                      name={booking.provider.name}
                      avatarUrl={booking.provider.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t('Provider')}
                      </dt>
                      <dd className="mt-0.5 truncate font-bold text-slate-900 dark:text-white">
                        {booking.provider.name}
                      </dd>
                      {booking.provider.isSkillVerified && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            <span>{t('NID & Skill Verified')}</span>
                          </span>
                          {(booking.provider.completedCount ?? 0) > 0 && (
                            <span className="text-slate-500 dark:text-slate-400">
                              • {booking.provider.completedCount} {t('jobs done')}
                            </span>
                          )}
                          {(booking.provider.experienceYears ?? 0) > 0 && (
                            <span className="text-slate-500 dark:text-slate-400">
                              • {booking.provider.experienceYears} {t('yrs exp')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  {booking.problemDescription && (
                    <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60 sm:col-span-2">
                      <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t('Notes (optional)')}
                      </dt>
                      <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                        {booking.problemDescription}
                      </dd>
                    </div>
                  )}
                </dl>

                {/* Payment / Invoice Summary */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <Receipt className="h-4 w-4 text-emerald-600" />
                      <span>{t('Payment Summary')}</span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase ${
                        booking.paymentStatus === 'paid'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {t(booking.paymentStatus === 'paid' ? 'Paid' : booking.paymentStatus === 'refunded' ? 'Refunded' : 'Unpaid')}
                    </span>
                  </div>
                  {booking.payment && (
                    <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Invoice: <strong>{booking.payment.invoiceNo}</strong> · {booking.payment.method ?? 'Cash'} · ৳
                      {Math.round(booking.payment.amount)}
                    </div>
                  )}
                </div>

                {/* Customer Star Review Form (Completed Bookings) */}
                {viewerRole === 'customer' && booking.status === 'completed' && (
                  <form
                    onSubmit={handleSubmitReview}
                    className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-800/50 dark:bg-amber-950/20"
                  >
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      ★ {t('Rate Service Provider')}
                    </div>

                    {reviewSavedMsg && (
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {reviewSavedMsg}
                      </div>
                    )}

                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          key={starVal}
                          type="button"
                          onClick={() => setRating(starVal)}
                          aria-label={`${starVal} stars`}
                          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                            starVal <= rating
                              ? 'border-amber-400 bg-amber-400 text-white'
                              : 'border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          <Star className="h-5 w-5 fill-current" />
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={t('Share how the service went...')}
                      className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />

                    <button
                      type="submit"
                      disabled={savingReview}
                      className="inline-flex min-h-[46px] items-center justify-center rounded-2xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-white hover:bg-amber-600 disabled:opacity-60"
                    >
                      {savingReview ? t('Saving...') : booking.review ? t('Update Review') : t('Submit Review')}
                    </button>
                  </form>
                )}

                {booking.review && viewerRole !== 'customer' && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
                    <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                      Customer Review: ★ {booking.review.rating}/5
                    </div>
                    {booking.review.comment && (
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                        {booking.review.comment}
                      </p>
                    )}
                  </div>
                )}

                {booking.complaints.length > 0 && (
                  <div className="space-y-2">
                    {booking.complaints.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-rose-200/80 bg-rose-50/60 p-3.5 text-xs dark:border-rose-800/50 dark:bg-rose-950/30"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900 dark:text-white">
                            #{c.id} · {c.subject}
                          </span>
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold capitalize text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                            {t(
                              c.status === 'resolved'
                                ? 'Resolved'
                                : c.status === 'investigating'
                                  ? 'Investigating'
                                  : 'Open'
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700 dark:text-slate-200">{c.message}</p>
                        {c.adminResponse && (
                          <div className="mt-2 rounded-xl bg-white/80 p-2 text-slate-700 dark:bg-slate-900/80 dark:text-slate-200">
                            <strong>{t('Admin Note')}:</strong> {c.adminResponse}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Report Issue / Complaint Form */}
                {(viewerRole === 'customer' || viewerRole === 'provider') && (
                  <form
                    onSubmit={handleSubmitComplaint}
                    className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                      <AlertTriangle className="h-4 w-4 text-rose-500" />
                      <span>{t('Report Issue / Dispute')}</span>
                    </div>

                    {compSavedMsg && (
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {compSavedMsg}
                      </div>
                    )}

                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={200}
                      value={compSubject}
                      onChange={(e) => setCompSubject(e.target.value)}
                      placeholder={t('Short issue subject')}
                      className="min-h-[46px] w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />

                    <textarea
                      rows={2}
                      required
                      minLength={5}
                      maxLength={2000}
                      value={compMsg}
                      onChange={(e) => setCompMsg(e.target.value)}
                      placeholder={t('Describe the problem...')}
                      className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />

                    <button
                      type="submit"
                      disabled={savingComp}
                      className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      {savingComp ? t('Submitting...') : t('Submit Report')}
                    </button>
                  </form>
                )}
              </div>
            </details>
          </section>
        </div>

        {/* Right Column: Booking Inbox (One-Tap Call + Chat) */}
        <section
          id="inbox"
          className="flex flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-2.5">
              <UserAvatar name={otherPartyName} avatarUrl={otherPartyAvatar} size="md" />
              <div className="min-w-0">
                <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                  <MessageCircle className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>{t('Booking Inbox')}</span>
                </h2>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {otherPartyName}
                </p>
              </div>
            </div>

            {otherPartyPhone ? (
              <a
                href={`tel:${otherPartyPhone}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
              >
                <Phone className="h-4 w-4" />
                <span>
                  {t('Call')} · {otherPartyPhone}
                </span>
              </a>
            ) : (
              <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {t('Phone shown after accept')}
              </span>
            )}
          </div>

          {/* Chat Bubbles */}
          <div
            ref={chatScrollRef}
            className="my-3 flex h-[320px] flex-col gap-2.5 overflow-y-auto rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/70"
          >
            {messages.length === 0 ? (
              <div className="m-auto text-center text-xs font-medium text-slate-400">
                {t('No messages yet. Say hello or share arrival instructions!')}
              </div>
            ) : (
              messages.map((m) => {
                const mine = m.senderId === currentUserId;
                return (
                  <div
                    key={m.id}
                    className={`flex max-w-[85%] flex-col ${
                      mine ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <span className="mb-0.5 px-1 text-[10px] font-bold text-slate-400">
                      {mine ? t('You') : m.senderName}
                    </span>
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm leading-snug shadow-xs ${
                        mine
                          ? 'rounded-br-sm bg-blue-600 text-white'
                          : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-navy-900 dark:text-white'
                      }`}
                    >
                      {m.message}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {canChat && (
            <div className="mt-auto space-y-2">
              {isChatOpenForQuickReply && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {activeQuickReplies.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={sendingChat}
                      onClick={() => void sendChatMessage(chip)}
                      className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={1000}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t('Type a message...')}
                  className="min-h-[48px] flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={sendingChat || chatInput.trim() === ''}
                  aria-label={t('Send')}
                  className="inline-flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {sendingChat ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          )}
        </section>
      </div>

      {pinModalOpen && (
        <StartJobPinModal
          bookingId={booking.id}
          customerName={booking.customer.name}
          serviceName={booking.service.name}
          busy={busyAction}
          error={pinError}
          onClose={() => {
            if (!busyAction) {
              setPinModalOpen(false);
              setPinError('');
            }
          }}
          onSubmit={(otp) => handleProviderAction('start', otp)}
        />
      )}
    </div>
  );
}
