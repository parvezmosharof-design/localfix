import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import { DHAKA_CENTER, haversineKm, resolveProviderCoords, toFiniteCoord } from '@/lib/locations';
import { parsePositiveIntId } from '@/lib/validation';
import type { BookingStatus, ComplaintStatus, PaymentStatus } from '@/lib/schema-types';

interface BookingDetailRow {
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
  provider_experience_years: number;
  provider_certificate_title: string | null;
  provider_nid_verified: boolean;
  provider_certificate_verified: boolean;
  provider_trade_test_passed: boolean;
  provider_verification_status: string;
  provider_completed_count: string;
  invoice_no: string | null;
  payment_method: string | null;
  payment_amount: string | null;
  payment_tx_ref: string | null;
  payment_record_status: string | null;
  review_id: number | null;
  review_rating: number | null;
  review_comment: string | null;
  review_created_at: string | null;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureCoreExtensions();
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const res = await dbQuery<BookingDetailRow>(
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
           SELECT p.invoice_no, p.method, p.amount, p.transaction_ref, p.status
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
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }

    const isCustomer = row.customer_id === user.id;
    const isProvider = row.provider_user_id === user.id;
    const isAdmin = user.role === 'admin';
    if (!isCustomer && !isProvider && !isAdmin) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const complaintsRes = await dbQuery<{
      id: number;
      user_id: number;
      subject: string;
      message: string;
      status: ComplaintStatus;
      admin_response: string | null;
      created_at: string;
    }>(
      `SELECT id, user_id, subject, message, status, admin_response, created_at
         FROM public.complaints
        WHERE booking_id = $1
        ORDER BY id DESC`,
      [bookingId]
    );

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

    return NextResponse.json({
      ok: true,
      viewerRole: user.role,
      booking: {
        id: row.id,
        status: row.status,
        paymentStatus: row.payment_status,
        bookingDate: row.booking_date,
        bookingTime: row.booking_time.slice(0, 5),
        address: row.address,
        problemDescription: row.problem_description,
        estimatedPrice: Number(row.estimated_price) || 0,
        providerNote: row.provider_note,
        cancelReason: row.cancel_reason,
        createdAt: row.created_at,
        acceptedAt: row.accepted_at,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        cancelledAt: row.cancelled_at,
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
        },
        distanceKm: haversineKm(cLat, cLng, proCoords.lat, proCoords.lng),
        payment: row.invoice_no
          ? {
              invoiceNo: row.invoice_no,
              method: row.payment_method,
              amount: Number(row.payment_amount) || 0,
              transactionRef: row.payment_tx_ref,
              status: row.payment_record_status,
            }
          : null,
        review: row.review_id
          ? {
              id: row.review_id,
              rating: row.review_rating ?? 5,
              comment: row.review_comment,
              createdAt: row.review_created_at,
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
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/bookings/[id] error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load booking.' }, { status: 500 });
  }
}
