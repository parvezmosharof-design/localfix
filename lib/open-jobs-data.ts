import crypto from 'node:crypto';
import { dbQuery, ensureCoreExtensions } from './db';
import { DHAKA_AREAS, haversineKm, resolveProviderCoords, toFiniteCoord } from './locations';
import { getOrCreateProviderProfile } from './provider-helpers';
import { toDatePart, toIsoStringSafe, toTimePart } from './validation';

export type OpenJobStatus = 'open' | 'matched' | 'cancelled';
export type OpenJobOfferStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';

export interface OpenJobOfferItem {
  id: number;
  requestId: number;
  providerId: number;
  providerName: string;
  providerAvatarUrl: string | null;
  providerArea: string;
  isSkillVerified: boolean;
  experienceYears: number;
  rating: number;
  reviewCount: number;
  completedCount: number;
  offeredPriceBdt: number;
  etaMinutes: number;
  note: string;
  status: OpenJobOfferStatus;
  createdAt: string;
}

export interface OpenJobMyOfferSummary {
  id: number;
  offeredPriceBdt: number;
  etaMinutes: number;
  note: string;
  status: OpenJobOfferStatus;
  createdAt: string;
}

export interface OpenJobRequestItem {
  id: number;
  customerId: number;
  customerName: string;
  serviceId: number;
  serviceName: string;
  categoryId: number;
  categoryName: string;
  serviceIcon: string;
  basePriceBdt: number;
  budgetBdt: number;
  description: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  preferredDate: string;
  preferredTime: string;
  allowInstantAccept: boolean;
  status: OpenJobStatus;
  matchedBookingId: number | null;
  createdAt: string;
  updatedAt: string;
  distanceKm?: number;
  offerCount: number;
  offers?: OpenJobOfferItem[];
  myOffer?: OpenJobMyOfferSummary | null;
}

export interface NearbyOpenJobsResult {
  providerId: number;
  providerLat: number;
  providerLng: number;
  providerArea: string;
  isOnline: boolean;
  verificationStatus: string;
  jobs: OpenJobRequestItem[];
}

export function generateStartOtp(): string {
  return crypto.randomInt(1000, 10000).toString();
}

export function normalizePreferredTime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed);
  if (!match) return null;
  return `${match[1]}:${match[2]}`;
}

export function resolveAreaCenter(areaName: unknown): { area: string; lat: number; lng: number } {
  const clean = typeof areaName === 'string' ? areaName.trim() : '';
  if (clean) {
    const lower = clean.toLowerCase();
    const matched = DHAKA_AREAS.find(
      (a) => a.name.toLowerCase() === lower || a.bnName === clean
    );
    if (matched) {
      return { area: matched.name, lat: matched.lat, lng: matched.lng };
    }
    return { area: clean, lat: 23.8103, lng: 90.4125 };
  }
  return { area: 'Dhaka', lat: 23.8103, lng: 90.4125 };
}

function normalizeJobStatus(raw: string): OpenJobStatus {
  if (raw === 'matched' || raw === 'cancelled') return raw;
  return 'open';
}

function normalizeOfferStatus(raw: string): OpenJobOfferStatus {
  if (raw === 'accepted' || raw === 'rejected' || raw === 'withdrawn') return raw;
  return 'pending';
}

export async function loadCustomerOpenJobs(customerId: number): Promise<OpenJobRequestItem[]> {
  await ensureCoreExtensions();

  const reqRes = await dbQuery<{
    id: number;
    customer_id: number;
    customer_name: string;
    service_id: number;
    service_name: string;
    category_id: number;
    category_name: string;
    service_icon: string;
    base_price: string;
    budget_bdt: number;
    description: string;
    address: string;
    area: string;
    lat: number;
    lng: number;
    preferred_date: unknown;
    preferred_time: unknown;
    allow_instant_accept: boolean;
    status: string;
    matched_booking_id: number | null;
    created_at: unknown;
    updated_at: unknown;
  }>(
    `SELECT r.id,
            r.customer_id,
            u.name AS customer_name,
            r.service_id,
            s.name AS service_name,
            s.category_id,
            c.name AS category_name,
            COALESCE(c.icon, '🔧') AS service_icon,
            s.base_price,
            r.budget_bdt,
            r.description,
            r.address,
            r.area,
            r.lat,
            r.lng,
            r.preferred_date,
            r.preferred_time,
            r.allow_instant_accept,
            r.status,
            r.matched_booking_id,
            r.created_at,
            r.updated_at
       FROM public.open_job_requests r
       JOIN public.users u ON u.id = r.customer_id
       JOIN public.services s ON s.id = r.service_id
       JOIN public.service_categories c ON c.id = s.category_id
      WHERE r.customer_id = $1
      ORDER BY CASE WHEN r.status = 'open' THEN 0 WHEN r.status = 'matched' THEN 1 ELSE 2 END,
               r.created_at DESC
      LIMIT 20`,
    [customerId]
  );

  if (reqRes.rows.length === 0) {
    return [];
  }

  const requestIds = reqRes.rows.map((r) => r.id);

  const offersRes = await dbQuery<{
    id: number;
    request_id: number;
    provider_id: number;
    provider_name: string;
    provider_avatar_url: string | null;
    provider_area: string | null;
    nid_verified: boolean | null;
    certificate_verified: boolean | null;
    trade_test_passed: boolean | null;
    experience_years: number | null;
    offered_price_bdt: number;
    eta_minutes: number;
    note: string | null;
    status: string;
    created_at: unknown;
    avg_rating: string | null;
    review_count: number;
    completed_count: number;
  }>(
    `SELECT o.id,
            o.request_id,
            o.provider_id,
            pu.name AS provider_name,
            pu.avatar_url AS provider_avatar_url,
            COALESCE(NULLIF(pp.service_area, ''), COALESCE(NULLIF(pp.city, ''), 'Dhaka')) AS provider_area,
            pp.nid_verified,
            pp.certificate_verified,
            pp.trade_test_passed,
            COALESCE(pp.experience_years, 0) AS experience_years,
            o.offered_price_bdt,
            o.eta_minutes,
            COALESCE(o.note, '') AS note,
            o.status,
            o.created_at,
            COALESCE(rev.avg_rating, 0) AS avg_rating,
            COALESCE(rev.review_count, 0) AS review_count,
            COALESCE(bk.completed_count, 0) AS completed_count
       FROM public.open_job_offers o
       JOIN public.provider_profiles pp ON pp.id = o.provider_id
       JOIN public.users pu ON pu.id = pp.user_id
       LEFT JOIN (
         SELECT provider_id,
                AVG(rating)::numeric(3,2) AS avg_rating,
                COUNT(*)::int AS review_count
           FROM public.reviews
          GROUP BY provider_id
       ) rev ON rev.provider_id = pp.id
       LEFT JOIN (
         SELECT provider_id,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count
           FROM public.bookings
          GROUP BY provider_id
       ) bk ON bk.provider_id = pp.id
      WHERE o.request_id = ANY($1::int[])
      ORDER BY o.offered_price_bdt ASC, o.eta_minutes ASC, o.created_at DESC`,
    [requestIds]
  );

  const offersByRequest = new Map<number, OpenJobOfferItem[]>();
  for (const row of offersRes.rows) {
    const list = offersByRequest.get(row.request_id) ?? [];
    list.push({
      id: row.id,
      requestId: row.request_id,
      providerId: row.provider_id,
      providerName: row.provider_name,
      providerAvatarUrl: row.provider_avatar_url,
      providerArea: row.provider_area || 'Dhaka',
      isSkillVerified: Boolean(
        row.nid_verified && row.certificate_verified && row.trade_test_passed
      ),
      experienceYears: Number(row.experience_years) || 0,
      rating: Number(row.avg_rating) || 0,
      reviewCount: Number(row.review_count) || 0,
      completedCount: Number(row.completed_count) || 0,
      offeredPriceBdt: Number(row.offered_price_bdt) || 0,
      etaMinutes: Number(row.eta_minutes) || 30,
      note: row.note ?? '',
      status: normalizeOfferStatus(row.status),
      createdAt: toIsoStringSafe(row.created_at),
    });
    offersByRequest.set(row.request_id, list);
  }

  return reqRes.rows.map((r) => {
    const offers = offersByRequest.get(r.id) ?? [];
    const pendingCount = offers.filter((o) => o.status === 'pending').length;
    return {
      id: r.id,
      customerId: r.customer_id,
      customerName: r.customer_name,
      serviceId: r.service_id,
      serviceName: r.service_name,
      categoryId: r.category_id,
      categoryName: r.category_name,
      serviceIcon: r.service_icon || '🔧',
      basePriceBdt: Math.round(Number(r.base_price) || 0),
      budgetBdt: Number(r.budget_bdt) || 0,
      description: r.description,
      address: r.address,
      area: r.area || 'Dhaka',
      lat: Number(r.lat),
      lng: Number(r.lng),
      preferredDate: toDatePart(r.preferred_date),
      preferredTime: toTimePart(r.preferred_time),
      allowInstantAccept: Boolean(r.allow_instant_accept),
      status: normalizeJobStatus(r.status),
      matchedBookingId: r.matched_booking_id ?? null,
      createdAt: toIsoStringSafe(r.created_at),
      updatedAt: toIsoStringSafe(r.updated_at),
      offerCount: pendingCount,
      offers,
    };
  });
}

export async function loadNearbyOpenJobsForProvider(
  providerUserId: number,
  overrideLat?: unknown,
  overrideLng?: unknown
): Promise<NearbyOpenJobsResult> {
  await ensureCoreExtensions();

  const profile = await getOrCreateProviderProfile(providerUserId);
  const fallbackCoords = resolveProviderCoords({
    providerId: profile.id,
    currentLat: profile.current_lat,
    currentLng: profile.current_lng,
    baseLat: profile.latitude,
    baseLng: profile.longitude,
    serviceArea: profile.service_area,
    city: profile.city,
    address: profile.address,
  });
  const providerLat = toFiniteCoord(overrideLat, -90, 90) ?? fallbackCoords.lat;
  const providerLng = toFiniteCoord(overrideLng, -180, 180) ?? fallbackCoords.lng;

  const res = await dbQuery<{
    id: number;
    customer_id: number;
    customer_name: string;
    service_id: number;
    service_name: string;
    category_id: number;
    category_name: string;
    service_icon: string;
    base_price: string;
    budget_bdt: number;
    description: string;
    address: string;
    area: string;
    lat: number;
    lng: number;
    preferred_date: unknown;
    preferred_time: unknown;
    allow_instant_accept: boolean;
    status: string;
    matched_booking_id: number | null;
    created_at: unknown;
    updated_at: unknown;
    offer_count: number;
    my_offer_id: number | null;
    my_offer_price: number | null;
    my_offer_eta: number | null;
    my_offer_note: string | null;
    my_offer_status: string | null;
    my_offer_created_at: unknown;
  }>(
    `SELECT r.id,
            r.customer_id,
            u.name AS customer_name,
            r.service_id,
            s.name AS service_name,
            s.category_id,
            c.name AS category_name,
            COALESCE(c.icon, '🔧') AS service_icon,
            s.base_price,
            r.budget_bdt,
            r.description,
            r.address,
            r.area,
            r.lat,
            r.lng,
            r.preferred_date,
            r.preferred_time,
            r.allow_instant_accept,
            r.status,
            r.matched_booking_id,
            r.created_at,
            r.updated_at,
            (
              SELECT COUNT(*)::int
                FROM public.open_job_offers o2
               WHERE o2.request_id = r.id
                 AND o2.status = 'pending'
            ) AS offer_count,
            myo.id AS my_offer_id,
            myo.offered_price_bdt AS my_offer_price,
            myo.eta_minutes AS my_offer_eta,
            myo.note AS my_offer_note,
            myo.status AS my_offer_status,
            myo.created_at AS my_offer_created_at
       FROM public.open_job_requests r
       JOIN public.users u ON u.id = r.customer_id
       JOIN public.services s ON s.id = r.service_id
       JOIN public.service_categories c ON c.id = s.category_id
       LEFT JOIN public.open_job_offers myo
         ON myo.request_id = r.id
        AND myo.provider_id = $1
      WHERE r.status = 'open'
        AND r.customer_id <> $2
      ORDER BY r.created_at DESC
      LIMIT 40`,
    [profile.id, providerUserId]
  );

  const jobs: OpenJobRequestItem[] = res.rows.map((r) => {
    const lat = Number(r.lat);
    const lng = Number(r.lng);
    const distanceKm = Number(haversineKm(providerLat, providerLng, lat, lng).toFixed(2));
    return {
      id: r.id,
      customerId: r.customer_id,
      customerName: r.customer_name,
      serviceId: r.service_id,
      serviceName: r.service_name,
      categoryId: r.category_id,
      categoryName: r.category_name,
      serviceIcon: r.service_icon || '🔧',
      basePriceBdt: Math.round(Number(r.base_price) || 0),
      budgetBdt: Number(r.budget_bdt) || 0,
      description: r.description,
      address: r.address,
      area: r.area || 'Dhaka',
      lat,
      lng,
      preferredDate: toDatePart(r.preferred_date),
      preferredTime: toTimePart(r.preferred_time),
      allowInstantAccept: Boolean(r.allow_instant_accept),
      status: normalizeJobStatus(r.status),
      matchedBookingId: r.matched_booking_id ?? null,
      createdAt: toIsoStringSafe(r.created_at),
      updatedAt: toIsoStringSafe(r.updated_at),
      distanceKm,
      offerCount: Number(r.offer_count) || 0,
      myOffer:
        r.my_offer_id !== null && r.my_offer_price !== null
          ? {
              id: r.my_offer_id,
              offeredPriceBdt: Number(r.my_offer_price) || 0,
              etaMinutes: Number(r.my_offer_eta) || 30,
              note: r.my_offer_note ?? '',
              status: normalizeOfferStatus(r.my_offer_status ?? 'pending'),
              createdAt: toIsoStringSafe(r.my_offer_created_at),
            }
          : null,
    };
  });

  jobs.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

  return {
    providerId: profile.id,
    providerLat,
    providerLng,
    providerArea: profile.service_area || profile.city || 'Dhaka',
    isOnline: Boolean(profile.is_online),
    verificationStatus: profile.verification_status,
    jobs,
  };
}
