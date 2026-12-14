'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BookingStepper } from './BookingStepper';
import { BookingTrackingMapDynamic } from './BookingTrackingMapDynamic';
import { UserAvatar } from './UserAvatar';
import type { BookingStatus, ComplaintStatus, PaymentStatus, UserRole } from '@/lib/schema-types';

export interface BookingMessageItem {
  id: number;
  senderId: number;
  senderName: string;
  senderRole: string;
  message: string;
  createdAt: string;
}

export interface BookingDetailModel {
  id: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  bookingDate: string;
  bookingTime: string;
  address: string;
  problemDescription: string | null;
  estimatedPrice: number;
  providerNote: string | null;
  cancelReason: string | null;
  service: {
    id: number;
    name: string;
    durationMinutes: number;
    categoryName: string;
    icon: string;
  };
  customer: {
    id: number;
    name: string;
    phone: string | null;
    avatarUrl?: string | null;
    lat: number;
    lng: number;
  };
  provider: {
    id: number;
    userId: number;
    name: string;
    phone: string | null;
    avatarUrl?: string | null;
    area: string;
    isOnline: boolean;
    experienceYears?: number;
    certificateTitle?: string | null;
    completedCount?: number;
    isSkillVerified?: boolean;
    lat: number;
    lng: number;
  };
  distanceKm: number;
  payment: {
    invoiceNo: string;
    method: string | null;
    amount: number;
    transactionRef: string | null;
    status: string | null;
  } | null;
  review: {
    id: number;
    rating: number;
    comment: string | null;
  } | null;
  complaints: Array<{
    id: number;
    subject: string;
    message: string;
    status: ComplaintStatus;
    adminResponse: string | null;
  }>;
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
  const { t } = useAppPreferences();
  const [booking, setBooking] = useState<BookingDetailModel>(initialBooking);
  const [messages, setMessages] = useState<BookingMessageItem[]>(initialMessages);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState('');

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
    }
  }, [booking.id]);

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

  async function handleProviderAction(action: 'accept' | 'decline' | 'start' | 'complete') {
    if (busyAction) return;
    setActionError('');
    setBusyAction(true);
    try {
      const res = await fetch(`/api/provider/bookings/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setActionError(json?.error || 'Could not update booking.');
      } else {
        await refreshBooking();
      }
    } catch {
      setActionError('Network error while updating booking.');
    } finally {
      setBusyAction(false);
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

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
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
        setChatInput('');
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

  return (
    <div className="space-y-5">
      {/* Top Booking Header + Stepper + Primary Role Action */}
      <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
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
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {booking.bookingDate} · {booking.bookingTime}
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
            onClick={() => handleProviderAction('start')}
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-md hover:brightness-110 disabled:opacity-60"
          >
            {busyAction ? <Loader2 className="h-5 w-5 animate-spin" /> : `🚀 ${t('On the Way')}`}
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

      {/* Main Split Grid: Live Dual-Pin Map + Booking Call & Chat Inbox */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {isTrackingActive && (
            <section
              id="live-map"
              className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>{t('Live Map & Tracking')}</span>
                </h2>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                  {booking.distanceKm.toFixed(1)} {t('km apart')}
                </span>
              </div>

              <BookingTrackingMapDynamic
                customerLat={booking.customer.lat}
                customerLng={booking.customer.lng}
                customerLabel={booking.customer.name.split(' ')[0]}
                providerLat={booking.provider.lat}
                providerLng={booking.provider.lng}
                providerLabel={booking.provider.name.split(' ')[0]}
                providerOnline={booking.provider.isOnline}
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
            <form onSubmit={handleSendMessage} className="mt-auto flex items-center gap-2">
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
          )}
        </section>
      </div>
    </div>
  );
}
