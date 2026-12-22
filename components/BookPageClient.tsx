'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Heart,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Radio,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { CustomerOpenJobsTracker } from './CustomerOpenJobsTracker';
import { LiveProviderMapDynamic } from './LiveProviderMapDynamic';
import { UserAvatar } from './UserAvatar';
import { compressImageToJpeg } from '@/lib/image-client';
import { DHAKA_AREAS, DHAKA_CENTER } from '@/lib/locations';
import type { SessionUser } from '@/lib/schema-types';

export interface BookServiceOption {
  id: number;
  categoryId: number;
  name: string;
  categoryName: string;
  icon: string;
  basePrice: number;
}

export interface BookCategoryOption {
  id: number;
  name: string;
  icon: string;
}

export interface NearbyProviderItem {
  id: number;
  name: string;
  phone: string | null;
  avatarUrl?: string | null;
  bio: string | null;
  experienceYears: number;
  certificateTitle?: string | null;
  nidVerified?: boolean;
  certificateVerified?: boolean;
  tradeTestPassed?: boolean;
  isSkillVerified?: boolean;
  area: string;
  city: string;
  isOnline: boolean;
  lat: number;
  lng: number;
  distanceKm: number;
  rating: number;
  reviewCount: number;
  completedCount: number;
  displayPrice: number;
  defaultServiceId: number | null;
  defaultServiceName: string | null;
  services: Array<{
    serviceId: number;
    serviceName: string;
    price: number;
    categoryId: number;
    categoryName: string;
    icon: string;
  }>;
  isFavorite: boolean;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function BookPageClient({
  user,
  categories,
  services,
  initialCategoryId,
  initialServiceId,
  initialProviderId,
  initialMode = 'direct',
  savedAddress,
  savedPhone,
}: {
  user: SessionUser | null;
  categories: BookCategoryOption[];
  services: BookServiceOption[];
  initialCategoryId: number;
  initialServiceId: number;
  initialProviderId: number;
  initialMode?: 'direct' | 'open';
  savedAddress: string;
  savedPhone: string;
}) {
  const router = useRouter();
  const { lang, t } = useAppPreferences();

  const [bookingMode, setBookingMode] = useState<'direct' | 'open'>(initialMode);
  const [origin, setOrigin] = useState<{ lat: number; lng: number }>(DHAKA_CENTER);
  const [activeArea, setActiveArea] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number>(initialCategoryId);
  const [selectedServiceId, setSelectedServiceId] = useState<number>(initialServiceId);
  const [urgentOnly, setUrgentOnly] = useState<boolean>(false);

  // Open Job ("Name Your Budget") state
  const defaultOpenService = useMemo(() => {
    if (initialServiceId > 0) {
      const exact = services.find((s) => s.id === initialServiceId);
      if (exact) return exact;
    }
    if (initialCategoryId > 0) {
      const inCat = services.find((s) => s.categoryId === initialCategoryId);
      if (inCat) return inCat;
    }
    return services[0] ?? null;
  }, [initialCategoryId, initialServiceId, services]);

  const [openCategoryId, setOpenCategoryId] = useState<number>(
    defaultOpenService?.categoryId ?? initialCategoryId
  );
  const [openServiceId, setOpenServiceId] = useState<number>(defaultOpenService?.id ?? 0);
  const [openBudget, setOpenBudget] = useState<number>(() =>
    Math.max(100, Math.round(defaultOpenService?.basePrice ?? 500))
  );
  const [openDescription, setOpenDescription] = useState<string>('');
  const [openAllowInstantAccept, setOpenAllowInstantAccept] = useState<boolean>(true);
  const [openSubmitting, setOpenSubmitting] = useState<boolean>(false);
  const [openSubmitError, setOpenSubmitError] = useState<string>('');
  const [openSubmitSuccess, setOpenSubmitSuccess] = useState<string>('');
  const [openTrackerSignal, setOpenTrackerSignal] = useState<number>(0);

  const [providers, setProviders] = useState<NearbyProviderItem[]>([]);
  const [loadingProviders, setLoadingProviders] = useState<boolean>(true);
  const [locating, setLocating] = useState<boolean>(false);
  const [geoWarning, setGeoWarning] = useState<string>('');

  const [selectedProviderId, setSelectedProviderId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [preselectHandled, setPreselectHandled] = useState<boolean>(false);

  // Booking form state (zero timing barriers; avoid SSR UTC vs Dhaka date mismatch)
  const [modalServiceId, setModalServiceId] = useState<number>(0);
  const [bookingDate, setBookingDate] = useState<string>('');
  const [bookingTime, setBookingTime] = useState<string>('11:00');

  useEffect(() => {
    setBookingDate((prev) => prev || getTodayDateString());
  }, []);
  const [address, setAddress] = useState<string>(savedAddress || 'Dhaka');
  const [phone, setPhone] = useState<string>(savedPhone || user?.phone || '');
  const [notes, setNotes] = useState<string>('');
  const [problemPhotoUrl, setProblemPhotoUrl] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState<boolean>(false);
  const [isUrgentBooking, setIsUrgentBooking] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const fetchNearby = useCallback(
    async (
      lat: number,
      lng: number,
      svcId: number,
      catId: number,
      signal?: AbortSignal
    ) => {
      setLoadingProviders(true);
      try {
        const qs = new URLSearchParams({
          lat: String(lat),
          lng: String(lng),
        });
        if (svcId > 0) qs.set('service_id', String(svcId));
        else if (catId > 0) qs.set('category_id', String(catId));

        const res = await fetch(`/api/providers/nearby?${qs.toString()}`, {
          credentials: 'same-origin',
          signal,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          providers?: NearbyProviderItem[];
        } | null;

        if (signal?.aborted) return;

        if (data?.ok && Array.isArray(data.providers)) {
          setProviders(data.providers);
        } else {
          setProviders([]);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setProviders([]);
      } finally {
        if (!signal?.aborted) {
          setLoadingProviders(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchNearby(
      origin.lat,
      origin.lng,
      selectedServiceId,
      selectedCategoryId,
      controller.signal
    );
    return () => controller.abort();
  }, [fetchNearby, origin.lat, origin.lng, selectedServiceId, selectedCategoryId]);

  const openBookingForProvider = useCallback(
    (provider: NearbyProviderItem) => {
      setSelectedProviderId(provider.id);
      const preferredSvc =
        selectedServiceId > 0 && provider.services.some((s) => s.serviceId === selectedServiceId)
          ? selectedServiceId
          : provider.defaultServiceId ?? provider.services[0]?.serviceId ?? 0;
      setModalServiceId(preferredSvc);
      if (activeArea && (!address || address === 'Dhaka')) {
        setAddress(`${activeArea}, Dhaka`);
      }
      setIsUrgentBooking(urgentOnly);
      setProblemPhotoUrl(null);
      setSubmitError('');
      setDrawerOpen(true);
    },
    [activeArea, address, selectedServiceId, urgentOnly]
  );

  useEffect(() => {
    if (!preselectHandled && initialProviderId > 0 && providers.length > 0) {
      const target = providers.find((p) => p.id === initialProviderId);
      setPreselectHandled(true);
      if (target) {
        openBookingForProvider(target);
      }
    }
  }, [initialProviderId, openBookingForProvider, preselectHandled, providers]);

  const visibleProviders = useMemo(
    () => (urgentOnly ? providers.filter((p) => p.isOnline) : providers),
    [providers, urgentOnly]
  );

  const activeProvider = useMemo(
    () => providers.find((p) => p.id === selectedProviderId) ?? null,
    [providers, selectedProviderId]
  );

  const selectedModalService = useMemo(() => {
    if (!activeProvider) return null;
    return (
      activeProvider.services.find((s) => s.serviceId === modalServiceId) ??
      activeProvider.services[0] ??
      null
    );
  }, [activeProvider, modalServiceId]);

  const filteredServicesDropdown = useMemo(() => {
    if (selectedCategoryId <= 0) return services;
    return services.filter((s) => s.categoryId === selectedCategoryId);
  }, [services, selectedCategoryId]);

  const openServicesDropdown = useMemo(() => {
    if (openCategoryId <= 0) return services;
    return services.filter((s) => s.categoryId === openCategoryId);
  }, [services, openCategoryId]);

  const selectedOpenService = useMemo(
    () => services.find((s) => s.id === openServiceId) ?? openServicesDropdown[0] ?? null,
    [services, openServiceId, openServicesDropdown]
  );

  async function handlePostOpenJob(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOpenService || openSubmitting) return;
    if (!user) {
      router.push('/login');
      return;
    }
    if (user.role !== 'customer') {
      setOpenSubmitError(t('Customer account required to post open jobs.'));
      return;
    }
    if (!bookingDate || !bookingTime) {
      setOpenSubmitError('Please select a valid date and time.');
      return;
    }

    setOpenSubmitError('');
    setOpenSubmitSuccess('');
    setOpenSubmitting(true);

    try {
      const res = await fetch('/api/open-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          serviceId: selectedOpenService.id,
          budgetBdt: openBudget,
          description: openDescription,
          address,
          area: activeArea || 'Dhaka',
          lat: origin.lat,
          lng: origin.lng,
          preferredDate: bookingDate,
          preferredTime: bookingTime,
          allowInstantAccept: openAllowInstantAccept,
          phone,
        }),
      });

      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setOpenSubmitError(data?.error || 'Could not post open job request.');
      } else {
        setOpenDescription('');
        setOpenSubmitSuccess(t('Open job broadcast live! Nearby technicians can see your budget now.'));
        setOpenTrackerSignal((n) => n + 1);
      }
    } catch {
      setOpenSubmitError('Network error. Please retry.');
    } finally {
      setOpenSubmitting(false);
    }
  }

  function handleLocateMe() {
    if (!navigator.geolocation) {
      setGeoWarning(t('Location permission denied. Pick a Dhaka area chip instead.'));
      return;
    }
    setLocating(true);
    setGeoWarning('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setActiveArea('');
        setOrigin({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        if (!savedAddress) {
          setAddress('My current location, Dhaka');
        }
      },
      () => {
        setLocating(false);
        setGeoWarning(t('Location permission denied. Pick a Dhaka area chip instead.'));
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  }

  function handleSelectArea(area: { name: string; lat: number; lng: number }) {
    setGeoWarning('');
    setActiveArea(area.name);
    setOrigin({ lat: area.lat, lng: area.lng });
    if (!savedAddress) {
      setAddress(`${area.name}, Dhaka`);
    }
  }

  async function handleToggleFavorite(providerId: number) {
    if (!user) {
      router.push('/login');
      return;
    }
    if (user.role !== 'customer') return;

    setProviders((prev) =>
      prev.map((p) => (p.id === providerId ? { ...p, isFavorite: !p.isFavorite } : p))
    );

    try {
      const res = await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ providerId }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; saved?: boolean } | null;
      if (data?.ok) {
        setProviders((prev) =>
          prev.map((p) => (p.id === providerId ? { ...p, isFavorite: Boolean(data.saved) } : p))
        );
      }
    } catch {
      // Revert gracefully if network fails.
      setProviders((prev) =>
        prev.map((p) => (p.id === providerId ? { ...p, isFavorite: !p.isFavorite } : p))
      );
    }
  }

  async function handleProblemPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setSubmitError(t('Please choose a JPG, PNG, or WebP photo.'));
      return;
    }
    setSubmitError('');
    setCompressingPhoto(true);
    try {
      const dataUrl = await compressImageToJpeg(file, {
        maxSide: 720,
        quality: 0.75,
        maxDataUrlLength: 140_000,
      });
      setProblemPhotoUrl(dataUrl);
    } catch {
      setSubmitError(t('Could not process the selected photo.'));
    } finally {
      setCompressingPhoto(false);
    }
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProvider || !selectedModalService || submitting) return;
    if (!bookingDate || !bookingTime) {
      setSubmitError('Please select a valid booking date.');
      return;
    }

    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          providerId: activeProvider.id,
          serviceId: selectedModalService.serviceId,
          bookingDate,
          bookingTime,
          address,
          latitude: origin.lat,
          longitude: origin.lng,
          phone,
          problemDescription: notes,
          problemPhotoUrl,
          isUrgent: isUrgentBooking,
        }),
      });

      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setSubmitError(data?.error || 'Could not complete your booking.');
        setSubmitting(false);
        return;
      }

      setDrawerOpen(false);
      router.push('/customer/bookings?booked=1');
      router.refresh();
    } catch {
      setSubmitError('Network error. Please retry.');
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Dual-Mode Liquid Glass Mode Switcher */}
      <div className="liquid-glass rounded-3xl p-2 shadow-soft">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setBookingMode('direct')}
            aria-pressed={bookingMode === 'direct'}
            className={`flex min-h-[58px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition ${
              bookingMode === 'direct'
                ? 'bg-gradient-to-r from-[#006A4E] to-[#10B981] text-white shadow-md'
                : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800/70'
            }`}
          >
            <div>
              <div className="text-sm font-extrabold sm:text-base">
                🔧 {t('Direct Hire')}
              </div>
              <div
                className={`text-[11px] font-medium ${
                  bookingMode === 'direct' ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t('Pick a verified technician & fixed rate')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setBookingMode('open')}
            aria-pressed={bookingMode === 'open'}
            className={`flex min-h-[58px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition ${
              bookingMode === 'open'
                ? 'bg-gradient-to-r from-[#006A4E] to-[#10B981] text-white shadow-md'
                : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800/70'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold sm:text-base">
                <span>📡 {t('Post Open Job (Name Your Budget)')}</span>
              </div>
              <div
                className={`text-[11px] font-medium ${
                  bookingMode === 'open' ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t('Get instant accepts or counter-offers from nearby pros')}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                bookingMode === 'open'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-100 text-[#F42A41] dark:bg-rose-500/20 dark:text-rose-300'
              }`}
            >
              {t('Live Radar')}
            </span>
          </button>
        </div>
      </div>

      {bookingMode === 'direct' ? (
        <>
          {/* Pathao-Style Discovery Controls */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              {t('Find & Book Nearby Pro')}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
              {t('Tap a location or area to see available technicians around you.')}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="btn-specular inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-2.5 text-sm font-bold text-white shadow-md disabled:opacity-70"
          >
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Navigation className="h-4 w-4" />
            )}
            <span>{locating ? t('Locating...') : `📍 ${t('Use My Location')}`}</span>
          </button>
        </div>

        {geoWarning && (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{geoWarning}</span>
          </div>
        )}

        {/* Quick Dhaka Area Chips */}
        <div className="flex flex-wrap gap-2">
          {DHAKA_AREAS.map((area) => {
            const isSelected = activeArea === area.name;
            return (
              <button
                key={area.name}
                type="button"
                onClick={() => handleSelectArea(area)}
                className={`min-h-[40px] rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-500 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {lang === 'bn' ? area.bnName : area.name}
              </button>
            );
          })}
        </div>

        {/* Category + Service Selector */}
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            aria-label={t('All Categories')}
            value={selectedCategoryId}
            onChange={(e) => {
              const nextCat = Number(e.target.value);
              setSelectedCategoryId(nextCat);
              setSelectedServiceId(0);
            }}
            className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value={0}>{t('All Categories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {t(c.name)}
              </option>
            ))}
          </select>

          <select
            aria-label={t('Service')}
            value={selectedServiceId}
            onChange={(e) => setSelectedServiceId(Number(e.target.value))}
            className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value={0}>{t('All services')}</option>
            {filteredServicesDropdown.map((s) => (
              <option key={s.id} value={s.id}>
                {s.icon} {s.name} (৳{Math.round(s.basePrice)})
              </option>
            ))}
          </select>
        </div>

        {/* Express Urgent (Online Only) Toggle Chip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setUrgentOnly((v) => !v)}
            aria-pressed={urgentOnly}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
              urgentOnly
                ? 'border-emerald-600 bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-sm'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            <Zap className="h-4 w-4" />
            <span>⚡ {t('Urgent (Online Only)')}</span>
          </button>

          {urgentOnly && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {visibleProviders.length} {t('online pros ready now')}
            </span>
          )}
        </div>
      </section>

      {/* Interactive Map + Nearby Provider Cards */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <LiveProviderMapDynamic
            origin={origin}
            providers={visibleProviders.map((p) => ({
              id: p.id,
              name: p.name,
              area: p.area,
              isOnline: p.isOnline,
              lat: p.lat,
              lng: p.lng,
              distanceKm: p.distanceKm,
              rating: p.rating,
              displayPrice: p.displayPrice,
            }))}
            selectedProviderId={selectedProviderId}
            onSelectProvider={(id) => {
              const found = visibleProviders.find((p) => p.id === id);
              if (found) openBookingForProvider(found);
            }}
            onPickLocation={(lat, lng) => {
              setActiveArea('');
              setOrigin({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
            }}
          />
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t('Nearby Technicians')} ({visibleProviders.length})
            </h2>
            {loadingProviders && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
          </div>

          {!loadingProviders && visibleProviders.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-soft dark:border-slate-800 dark:bg-navy-900">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {t('No providers matched this filter. Try clearing the service or area filter.')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId(0);
                  setSelectedServiceId(0);
                  setUrgentOnly(false);
                  setActiveArea('');
                  setOrigin(DHAKA_CENTER);
                }}
                className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white"
              >
                {t('Clear filters')}
              </button>
            </div>
          ) : (
            <div className="grid max-h-[540px] gap-3 overflow-y-auto pr-0.5">
              {visibleProviders.map((p) => {
                const isSelected = p.id === selectedProviderId;
                return (
                  <div
                    key={p.id}
                    className={`card-hover-lift rounded-2xl border bg-white p-4 shadow-sm dark:bg-navy-900 ${
                      isSelected
                        ? 'border-[#006A4E] ring-2 ring-emerald-500/25 dark:border-emerald-400'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-3">
                        <UserAvatar name={p.name} avatarUrl={p.avatarUrl} size="md" className="mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-base font-extrabold text-slate-900 dark:text-white">
                              {p.name}
                            </h3>
                            {p.isOnline ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                                <span className="live-radar-ping h-1.5 w-1.5 rounded-full bg-emerald-500 text-emerald-500" />
                                {t('Online')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
                                {t('Verified')}
                              </span>
                            )}
                            {p.isSkillVerified && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                <ShieldCheck className="h-3 w-3" />
                                <span>{t('NID & Skill Verified')}</span>
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                              {p.distanceKm.toFixed(1)} {t('km away')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <Star className="h-3.5 w-3.5 fill-current" />
                              {p.reviewCount > 0 ? `${p.rating.toFixed(1)} (${p.reviewCount})` : t('New pro')}
                            </span>
                            <span>
                              • {p.completedCount} {t('jobs done')}
                            </span>
                            {p.experienceYears > 0 && (
                              <span>
                                • {p.experienceYears} {t('yrs exp')}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                            {p.area}
                          </p>
                        </div>
                      </div>

                      {(!user || user.role === 'customer') && (
                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(p.id)}
                          aria-label={p.isFavorite ? t('Saved') : t('Save')}
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                            p.isFavorite
                              ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-700/60 dark:bg-rose-950/50 dark:text-rose-400'
                              : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-800'
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${p.isFavorite ? 'fill-current' : ''}`} />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div>
                        <span className="text-[11px] font-semibold uppercase text-slate-400">
                          {p.defaultServiceName ?? t('From')}
                        </span>
                        <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                          ৳{Math.round(p.displayPrice)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openBookingForProvider(p)}
                        className="btn-specular inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-4 py-2 text-sm font-bold text-white shadow-sm"
                      >
                        {t('Select & Book')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
        </>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Open Job Form */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6 lg:col-span-7">
              <div className="mb-4 flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                  <Radio className="h-5 w-5" />
                </span>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
                    {t('Post Open Job (Name Your Budget)')}
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
                    {t('Nearby technicians can accept your budget instantly or send a counter-offer.')}
                  </p>
                </div>
              </div>

              {openSubmitError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{openSubmitError}</span>
                </div>
              )}

              {openSubmitSuccess && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-[#006A4E] dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{openSubmitSuccess}</span>
                </div>
              )}

              <form onSubmit={handlePostOpenJob} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t('Category')}
                    </label>
                    <select
                      value={openCategoryId}
                      onChange={(e) => {
                        const nextCat = Number(e.target.value);
                        setOpenCategoryId(nextCat);
                        const firstMatch =
                          nextCat > 0
                            ? services.find((s) => s.categoryId === nextCat)
                            : services[0];
                        if (firstMatch) {
                          setOpenServiceId(firstMatch.id);
                          setOpenBudget(Math.max(100, Math.round(firstMatch.basePrice || 500)));
                        }
                      }}
                      className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value={0}>{t('All Categories')}</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.icon} {t(c.name)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t('Service')}
                    </label>
                    <select
                      value={selectedOpenService?.id ?? 0}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        setOpenServiceId(nextId);
                        const found = services.find((s) => s.id === nextId);
                        if (found) {
                          setOpenBudget(Math.max(100, Math.round(found.basePrice || 500)));
                        }
                      }}
                      required
                      className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {openServicesDropdown.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.icon} {s.name} (৳{Math.round(s.basePrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Custom Budget Input + Quick Adjustment Chips */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="open-job-budget"
                      className="text-xs font-extrabold uppercase tracking-wide text-[#006A4E] dark:text-emerald-300"
                    >
                      {t('Your Offer Budget (৳ BDT)')}
                    </label>
                    {selectedOpenService && (
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('Typical base rate')}: ৳{Math.round(selectedOpenService.basePrice)}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[160px] flex-1">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-extrabold text-[#006A4E] dark:text-emerald-400">
                        ৳
                      </span>
                      <input
                        id="open-job-budget"
                        type="number"
                        min={100}
                        max={100000}
                        step={50}
                        required
                        value={openBudget}
                        onChange={(e) => setOpenBudget(Math.max(0, Number(e.target.value)))}
                        className="min-h-[50px] w-full rounded-2xl border border-emerald-300 bg-white pl-9 pr-4 text-lg font-extrabold text-slate-900 outline-none focus:border-[#006A4E] dark:border-emerald-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setOpenBudget((prev) => Math.max(100, prev - 100))}
                      className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      -৳100
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenBudget(
                          Math.max(100, Math.round(selectedOpenService?.basePrice ?? 500))
                        )
                      }
                      className="min-h-[46px] rounded-xl border border-emerald-300 bg-emerald-100 px-3.5 text-xs font-extrabold text-[#006A4E] hover:bg-emerald-200 dark:border-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                    >
                      {t('Base')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenBudget((prev) => Math.min(100000, prev + 100))}
                      className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      +৳100
                    </button>
                  </div>
                </div>

                {/* Problem Description */}
                <div>
                  <label
                    htmlFor="open-job-desc"
                    className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                  >
                    {t('Describe your issue')}
                  </label>
                  <textarea
                    id="open-job-desc"
                    rows={3}
                    required
                    minLength={5}
                    maxLength={1200}
                    value={openDescription}
                    onChange={(e) => setOpenDescription(e.target.value)}
                    placeholder={t('Explain what needs fixing, appliance model, or urgency...')}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                {/* Zero-Barrier Preferred Date & Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t('Date')}
                    </label>
                    <input
                      type="date"
                      required
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t('Time')}
                    </label>
                    <input
                      type="time"
                      required
                      value={bookingTime}
                      onChange={(e) => setBookingTime(e.target.value)}
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                {/* Address & Contact Phone */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t('Service Address')}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={300}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t('House, Road, Flat number...')}
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t('Phone Number')}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                {/* Allow Instant Accept Toggle */}
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-950/60">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                      <Zap className="h-4 w-4 text-amber-500" />
                      <span>{t('Allow Instant Accept')}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {openAllowInstantAccept
                        ? t('Verified pros nearby can accept your budget immediately without waiting.')
                        : t('Collect counter-offers first before selecting a technician.')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={openAllowInstantAccept}
                    onChange={(e) => setOpenAllowInstantAccept(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 accent-[#006A4E]"
                  />
                </label>

                {!user ? (
                  <Link
                    href="/login"
                    className="btn-specular inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-3 text-base font-extrabold text-white shadow-md"
                  >
                    {t('Sign in as Customer to Post')}
                  </Link>
                ) : user.role !== 'customer' ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-center text-xs font-bold text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                    {t('Customer account required to post open jobs.')}
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={openSubmitting || !selectedOpenService}
                    className="btn-specular inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-6 py-3 text-base font-extrabold text-white shadow-lg disabled:opacity-60"
                  >
                    {openSubmitting ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>{t('Broadcasting Open Job...')}</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-5 w-5" />
                        <span>{t('Broadcast Open Job Request')}</span>
                      </>
                    )}
                  </button>
                )}
              </form>
            </section>

            {/* Open Job Location Pin Picker */}
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-5 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    📍 {t('Pin Service Location')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('Pick an area chip or tap the map to place your job pin.')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleLocateMe}
                  disabled={locating}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#006A4E] px-3.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#00523C] disabled:opacity-70"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Navigation className="h-3.5 w-3.5" />
                  )}
                  <span>{t('Use My Location')}</span>
                </button>
              </div>

              {geoWarning && (
                <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{geoWarning}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {DHAKA_AREAS.map((area) => {
                  const isSelected = activeArea === area.name;
                  return (
                    <button
                      key={area.name}
                      type="button"
                      onClick={() => handleSelectArea(area)}
                      className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-bold transition ${
                        isSelected
                          ? 'border-[#006A4E] bg-[#006A4E] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {lang === 'bn' ? area.bnName : area.name}
                    </button>
                  );
                })}
              </div>

              <LiveProviderMapDynamic
                origin={origin}
                providers={[]}
                selectedProviderId={null}
                onSelectProvider={() => {}}
                onPickLocation={(lat, lng) => {
                  setActiveArea('');
                  setOrigin({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
                }}
              />

              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
                <span>
                  {activeArea || t('Pinned Location')}: {origin.lat.toFixed(4)}, {origin.lng.toFixed(4)}
                </span>
              </div>
            </section>
          </div>

          <CustomerOpenJobsTracker user={user} refreshSignal={openTrackerSignal} />
        </div>
      )}

      {/* 2-Tap Mobile-Friendly Booking Drawer / Modal */}
      {drawerOpen && activeProvider && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h2
                  id="book-modal-title"
                  className="text-lg font-extrabold text-slate-900 dark:text-white"
                >
                  {t('Confirm Booking')}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {activeProvider.name} · {activeProvider.distanceKm.toFixed(1)} {t('km away')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('Close')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmBooking} className="mt-4 space-y-4">
              {/* Service selector */}
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t('Service')}
                </label>
                <select
                  value={selectedModalService?.serviceId ?? 0}
                  onChange={(e) => setModalServiceId(Number(e.target.value))}
                  required
                  className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {activeProvider.services.map((s) => (
                    <option key={s.serviceId} value={s.serviceId}>
                      {s.icon} {s.serviceName} — ৳{Math.round(s.price)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Zero-barrier Date & Time */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t('Date')} &amp; {t('Time')}
                  </span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    ✓ {t('Book any date or time — no slot restrictions.')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      required
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="time"
                      required
                      value={bookingTime}
                      onChange={(e) => setBookingTime(e.target.value)}
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Address */}
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t('Service address')}
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={500}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={t('Enter house, road, flat or landmark')}
                  className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {/* Phone & Notes */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t('Contact phone')}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t('Notes (optional)')}
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t('Describe the issue briefly...')}
                    className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Optional Problem Photo Uploader & Express Urgent Switch */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-extrabold text-blue-800 transition hover:bg-blue-100 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-200">
                    {compressingPhoto ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                    <span>
                      {compressingPhoto
                        ? t('Uploading...')
                        : t('Attach Problem Photo (Optional)')}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleProblemPhotoChange}
                      className="sr-only"
                    />
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={isUrgentBooking}
                      onChange={(e) => setIsUrgentBooking(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-400 text-amber-600"
                    />
                    <span>⚡ {t('Urgent Request')}</span>
                  </label>
                </div>

                {problemPhotoUrl && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-navy-900">
                    <div className="flex items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={problemPhotoUrl}
                        alt={t('Attached Problem Photo')}
                        className="h-12 w-12 rounded-lg object-cover"
                      />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        ✓ {t('Photo attached')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProblemPhotoUrl(null)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('Remove')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Price Summary Bar */}
              <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-800/60 dark:bg-emerald-950/40">
                <span className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                  {t('Estimated price')}
                </span>
                <span className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  ৳{Math.round(selectedModalService?.price ?? activeProvider.displayPrice)}
                </span>
              </div>

              {!user ? (
                <Link
                  href="/login"
                  className="inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-md"
                >
                  {t('Sign in to Confirm')}
                </Link>
              ) : user.role !== 'customer' ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-center text-xs font-bold text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
                  Sign in with a customer account to submit bookings.
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={submitting || !selectedModalService}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-3 text-base font-extrabold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>{t('Sending request...')}</span>
                    </>
                  ) : (
                    <span>{t('Confirm & Request Pro')}</span>
                  )}
                </button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
