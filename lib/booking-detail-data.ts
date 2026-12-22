import crypto from 'crypto';
import { dbQuery, ensureCoreExtensions } from './db';
import { DHAKA_CENTER, haversineKm, resolveProviderCoords, toFiniteCoord } from './locations';
import {
  toDatePart,
  toIsoStringSafe,
  toNullableIsoString,
  toTimePart,
} from './validation';
import type {
  BookingStatus,
  ComplaintStatus,
  PaymentStatus,
  SessionUser,
  VerificationStatus,
} from './schema-types';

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
  problemPhotoUrl: string | null;
  isUrgent: boolean;
  startOtp: string | null;
  requiresOtp: boolean;
  otpVerifiedAt: string | null;
  estimatedPrice: number;
  providerNote: string | null;
  cancelReason: string | null;
  createdAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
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
    locationUpdatedAt?: string | null;
  };
  distanceKm: number;
  payment: {
    invoiceNo: string;
    method: string | null;
    amount: number;
    transactionRef: string | null;
    status: string | null;
    createdAt: string | null;
  } | null;
  review: {
    id: number;
    rating: number;
    comment: string | null;
    createdAt?: string | null;
  } | null;
  complaints: Array<{
    id: number;
    subject: string;
    message: string;
    status: ComplaintStatus;
    adminResponse: string | null;
  }>;
}

interface BookingDetailDbRow {
  id: number;
  customer_id: number;
  provider_id: number;
  provider_user_id: number;
  service_id: number;
  booking_date: string;
  booking_time: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  problem_description: string | null;
  problem_photo_url: string | null;
  is_urgent: boolean;
  start_otp: string | null;
  otp_verified_at: string | null;
  estimated_price: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  provider_note: string | null;
  cancel_reason: string | null;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  service_name: string;
  duration_minutes: number;
  category_name: string;
  category_icon: string;
  customer_name: string;
  customer_phone: string | null;
  customer_avatar_url: string | null;
  customer_profile_lat: string | null;
  customer_profile_lng: string | null;
  provider_name: string;
  provider_phone: string | null;
  provider_avatar_url: string | null;
  provider_area: string | null;
  provider_city: string | null;
  provider_address: string | null;
  provider_base_lat: string | null;
  provider_base_lng: string | null;
  provider_is_online: boolean;
  provider_current_lat: number | null;
  provider_current_lng: number | null;
  provider_location_updated_at: string | null;
  provider_experience_years: number;
  provider_certificate_title: string | null;
  provider_nid_verified: boolean;
  provider_certificate_verified: boolean;
  provider_trade_test_passed: boolean;
  provider_verification_status: VerificationStatus;
  provider_completed_count: string;
  invoice_no: string | null;
  payment_method: string | null;
  payment_amount: string | null;
  payment_tx_ref: string | null;
  payment_record_status: string | null;
  payment_created_at: string | null;
  review_id: number | null;
  review_rating: number | null;
  review_comment: string | null;
  review_created_at: string | null;
}

export async function fetchBookingDetail(
  bookingId: number,
  user: SessionUser,
  options?: { includeMessages?: boolean }
): Promise<
  | { kind: 'not_found' }
  | { kind: 'forbidden' }
  | { kind: 'ok'; booking: BookingDetailModel; messages: BookingMessageItem[] }
> {
  await ensureCoreExtensions();

  const res = await dbQuery<BookingDetailDbRow>(
    `SELECT b.id,
            b.customer_id,
            b.provider_id,
            pp.user_id AS provider_user_id,
            b.service_id,
            TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
            b.booking_time::text AS booking_time,
            b.address,
            b.latitude,
            b.longitude,
            b.problem_description,
            b.problem_photo_url,
            COALESCE(b.is_urgent, FALSE) AS is_urgent,
            b.start_otp,
            b.otp_verified_at,
            b.estimated_price,
            b.status,
            b.payment_status,
            b.provider_note,
            b.cancel_reason,
            b.accepted_at,
            b.started_at,
            b.completed_at,
            b.cancelled_at,
            b.created_at,
            s.name AS service_name,
            s.duration_minutes,
            c.name AS category_name,
            COALESCE(c.icon, '🔧') AS category_icon,
            cu.name AS customer_name,
            cu.phone AS customer_phone,
            cu.avatar_url AS customer_avatar_url,
            cp.latitude AS customer_profile_lat,
            cp.longitude AS customer_profile_lng,
            pu.name AS provider_name,
            pu.phone AS provider_phone,
            pu.avatar_url AS provider_avatar_url,
            pp.service_area AS provider_area,
            pp.city AS provider_city,
            pp.address AS provider_address,
            pp.latitude AS provider_base_lat,
            pp.longitude AS provider_base_lng,
            COALESCE(pp.is_online, FALSE) AS provider_is_online,
            pp.current_lat AS provider_current_lat,
            pp.current_lng AS provider_current_lng,
            pp.location_updated_at AS provider_location_updated_at,
            COALESCE(pp.experience_years, 0) AS provider_experience_years,
            pp.certificate_title AS provider_certificate_title,
            COALESCE(pp.nid_verified, FALSE) AS provider_nid_verified,
            COALESCE(pp.certificate_verified, FALSE) AS provider_certificate_verified,
            COALESCE(pp.trade_test_passed, FALSE) AS provider_trade_test_passed,
            pp.verification_status AS provider_verification_status,
            (SELECT COUNT(*) FROM public.bookings cb WHERE cb.provider_id = pp.id AND cb.status = 'completed') AS provider_completed_count,
            pay.invoice_no,
            pay.method AS payment_method,
            pay.amount AS payment_amount,
            pay.transaction_ref AS payment_tx_ref,
            pay.status AS payment_record_status,
            pay.created_at AS payment_created_at,
            r.id AS review_id,
            r.rating AS review_rating,
            r.comment AS review_comment,
            r.created_at AS review_created_at
       FROM public.bookings b
       JOIN public.services s ON s.id = b.service_id
       JOIN public.service_categories c ON c.id = s.category_id
       JOIN public.users cu ON cu.id = b.customer_id
       LEFT JOIN public.customer_profiles cp ON cp.user_id = cu.id
       JOIN public.provider_profiles pp ON pp.id = b.provider_id
       JOIN public.users pu ON pu.id = pp.user_id
       LEFT JOIN LATERAL (
         SELECT p.invoice_no, p.method, p.amount, p.transaction_ref, p.status, p.created_at
           FROM public.payments p
          WHERE p.booking_id = b.id
          ORDER BY p.id DESC
          LIMIT 1
       ) pay ON TRUE
       LEFT JOIN public.reviews r ON r.booking_id = b.id
      WHERE b.id = $1
      LIMIT 1`,
    [bookingId]
  );

  const row = res.rows[0];
  if (!row) {
    return { kind: 'not_found' };
  }

  const isCustomer = row.customer_id === user.id;
  const isProvider = row.provider_user_id === user.id;
  const isAdmin = user.role === 'admin';
  if (!isCustomer && !isProvider && !isAdmin) {
    return { kind: 'forbidden' };
  }

  let effectiveStartOtp = row.start_otp;
  if (row.status === 'confirmed' && !effectiveStartOtp) {
    const generated = crypto.randomInt(1000, 10000).toString();
    const backfilled = await dbQuery<{ start_otp: string | null }>(
      `UPDATE public.bookings
          SET start_otp = COALESCE(NULLIF(start_otp, ''), $1)
        WHERE id = $2
        RETURNING start_otp`,
      [generated, bookingId]
    ).catch(() => null);
    effectiveStartOtp = backfilled?.rows[0]?.start_otp ?? generated;
  }

  const complaintsPromise = dbQuery<{
    id: number;
    subject: string;
    message: string;
    status: ComplaintStatus;
    admin_response: string | null;
  }>(
    `SELECT id, subject, message, status, admin_response
       FROM public.complaints
      WHERE booking_id = $1
      ORDER BY id DESC`,
    [bookingId]
  );

  const messagesPromise = options?.includeMessages
    ? dbQuery<{
        id: number;
        sender_id: number;
        message: string;
        created_at: string;
        sender_name: string;
        sender_role: string;
      }>(
        `SELECT m.id, m.sender_id, m.message, m.created_at, u.name AS sender_name, u.role AS sender_role
           FROM public.booking_messages m
           JOIN public.users u ON u.id = m.sender_id
          WHERE m.booking_id = $1
          ORDER BY m.created_at ASC, m.id ASC
          LIMIT 120`,
        [bookingId]
      )
    : Promise.resolve({ rows: [] });

  const [complaintsRes, msgsRes] = await Promise.all([complaintsPromise, messagesPromise]);

  const canRevealPhones =
    isAdmin ||
    row.status === 'confirmed' ||
    row.status === 'in_progress' ||
    row.status === 'completed';

  const cLat =
    toFiniteCoord(row.latitude, -90, 90) ??
    toFiniteCoord(row.customer_profile_lat, -90, 90) ??
    DHAKA_CENTER.lat;
  const cLng =
    toFiniteCoord(row.longitude, -180, 180) ??
    toFiniteCoord(row.customer_profile_lng, -180, 180) ??
    DHAKA_CENTER.lng;

  const proCoords = resolveProviderCoords({
    providerId: row.provider_id,
    currentLat: row.provider_current_lat,
    currentLng: row.provider_current_lng,
    baseLat: row.provider_base_lat,
    baseLng: row.provider_base_lng,
    serviceArea: row.provider_area,
    city: row.provider_city,
    address: row.provider_address,
  });

  // Never expose the start PIN to the provider so customer home-safety verification is enforced.
  const visibleStartOtp = isCustomer || isAdmin ? effectiveStartOtp : null;

  return {
    kind: 'ok',
    booking: {
      id: row.id,
      status: row.status,
      paymentStatus: row.payment_status,
      bookingDate: toDatePart(row.booking_date),
      bookingTime: toTimePart(row.booking_time),
      address: row.address,
      problemDescription: row.problem_description,
      problemPhotoUrl: row.problem_photo_url ?? null,
      isUrgent: Boolean(row.is_urgent),
      startOtp: visibleStartOtp,
      requiresOtp: Boolean(effectiveStartOtp),
      otpVerifiedAt: toNullableIsoString(row.otp_verified_at),
      estimatedPrice: Number(row.estimated_price) || 0,
      providerNote: row.provider_note,
      cancelReason: row.cancel_reason,
      createdAt: toIsoStringSafe(row.created_at),
      acceptedAt: toNullableIsoString(row.accepted_at),
      startedAt: toNullableIsoString(row.started_at),
      completedAt: toNullableIsoString(row.completed_at),
      cancelledAt: toNullableIsoString(row.cancelled_at),
      service: {
        id: row.service_id,
        name: row.service_name,
        durationMinutes: row.duration_minutes,
        categoryName: row.category_name,
        icon: row.category_icon || '🔧',
      },
      customer: {
        id: row.customer_id,
        name: row.customer_name,
        phone: canRevealPhones || isCustomer ? row.customer_phone : null,
        avatarUrl: row.customer_avatar_url ?? null,
        lat: cLat,
        lng: cLng,
      },
      provider: {
        id: row.provider_id,
        userId: row.provider_user_id,
        name: row.provider_name,
        phone: canRevealPhones || isProvider ? row.provider_phone : null,
        avatarUrl: row.provider_avatar_url ?? null,
        area: row.provider_area || row.provider_city || 'Dhaka',
        isOnline: Boolean(row.provider_is_online),
        experienceYears: Number(row.provider_experience_years) || 0,
        certificateTitle: row.provider_certificate_title ?? null,
        completedCount: Number(row.provider_completed_count) || 0,
        isSkillVerified:
          row.provider_verification_status === 'verified' ||
          Boolean(
            row.provider_nid_verified &&
              row.provider_certificate_verified &&
              row.provider_trade_test_passed
          ),
        lat: proCoords.lat,
        lng: proCoords.lng,
        locationUpdatedAt: toNullableIsoString(row.provider_location_updated_at),
      },
      distanceKm: haversineKm(cLat, cLng, proCoords.lat, proCoords.lng),
      payment: row.invoice_no
        ? {
            invoiceNo: row.invoice_no,
            method: row.payment_method,
            amount: Number(row.payment_amount) || 0,
            transactionRef: row.payment_tx_ref,
            status: row.payment_record_status,
            createdAt: toNullableIsoString(row.payment_created_at),
          }
        : null,
      review: row.review_id
        ? {
            id: row.review_id,
            rating: row.review_rating ?? 5,
            comment: row.review_comment,
            createdAt: toNullableIsoString(row.review_created_at),
          }
        : null,
      complaints: complaintsRes.rows.map((c) => ({
        id: c.id,
        subject: c.subject,
        message: c.message,
        status: c.status,
        adminResponse: c.admin_response,
      })),
    },
    messages: msgsRes.rows.map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderRole: m.sender_role,
      message: m.message,
      createdAt: toIsoStringSafe(m.created_at),
    })),
  };
}
