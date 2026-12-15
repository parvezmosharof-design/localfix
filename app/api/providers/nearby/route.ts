import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import { DHAKA_CENTER, haversineKm, resolveProviderCoords, toFiniteCoord } from '@/lib/locations';
import { parsePositiveIntId } from '@/lib/validation';

interface OfferedServiceJson {
  serviceId: number;
  serviceName: string;
  price: number;
  categoryId: number;
  categoryName: string;
  icon: string;
}

interface NearbyProviderDbRow {
  provider_id: number;
  name: string;
  phone: string | null;
  avatar_url: string | null;
  bio: string | null;
  experience_years: number;
  certificate_title: string | null;
  nid_verified: boolean;
  certificate_verified: boolean;
  trade_test_passed: boolean;
  service_area: string | null;
  city: string | null;
  address: string | null;
  base_lat: string | null;
  base_lng: string | null;
  is_online: boolean;
  current_lat: number | null;
  current_lng: number | null;
  area_lat: string | null;
  area_lng: string | null;
  rating: string;
  review_count: string;
  completed_count: string;
  min_price: string | null;
  matched_service_price: string | null;
  matched_service_name: string | null;
  matched_service_id: number | null;
  offered_services: OfferedServiceJson[] | null;
}

export async function GET(req: NextRequest) {
  try {
    await ensureCoreExtensions();
    const { searchParams } = new URL(req.url);
    const lat = toFiniteCoord(searchParams.get('lat'), -90, 90) ?? DHAKA_CENTER.lat;
    const lng = toFiniteCoord(searchParams.get('lng'), -180, 180) ?? DHAKA_CENTER.lng;
    const serviceId = parsePositiveIntId(searchParams.get('service_id')) ?? 0;
    const categoryId = parsePositiveIntId(searchParams.get('category_id')) ?? 0;
    const area = (searchParams.get('area') ?? '').trim();
    const q = (searchParams.get('q') ?? '').trim();
    const onlineOnlyRaw = (searchParams.get('online_only') ?? '').trim().toLowerCase();
    const onlineOnly = onlineOnlyRaw === '1' || onlineOnlyRaw === 'true';

    const params: unknown[] = [lat, lng];
    const whereClauses = [
      "pp.verification_status = 'verified'",
      "u.status = 'active'",
      "u.role = 'provider'",
    ];

    if (onlineOnly) {
      whereClauses.push('COALESCE(pp.is_online, FALSE) = TRUE');
    }

    let serviceJoinSql = '';
    let serviceSelectSql =
      'NULL::numeric AS matched_service_price, NULL::varchar AS matched_service_name, NULL::int AS matched_service_id';

    if (serviceId > 0) {
      params.push(serviceId);
      const sIdx = params.length;
      serviceJoinSql = `
        JOIN public.provider_services ps_f ON ps_f.provider_id = pp.id AND ps_f.service_id = $${sIdx}
        JOIN public.services s_f ON s_f.id = ps_f.service_id AND s_f.status = 'active'`;
      serviceSelectSql =
        'ps_f.price AS matched_service_price, s_f.name AS matched_service_name, s_f.id AS matched_service_id';
    } else if (categoryId > 0) {
      params.push(categoryId);
      const cIdx = params.length;
      whereClauses.push(
        `EXISTS (
           SELECT 1
             FROM public.provider_services ps_c
             JOIN public.services s_c ON s_c.id = ps_c.service_id
            WHERE ps_c.provider_id = pp.id
              AND s_c.status = 'active'
              AND s_c.category_id = $${cIdx}
         )`
      );
    }

    if (area !== '') {
      params.push(`%${area}%`);
      const aIdx = params.length;
      whereClauses.push(
        `(pp.service_area ILIKE $${aIdx} OR pp.city ILIKE $${aIdx} OR pp.address ILIKE $${aIdx} OR EXISTS (
           SELECT 1 FROM public.provider_service_areas psa_q
            WHERE psa_q.provider_id = pp.id AND psa_q.area_name ILIKE $${aIdx}
         ))`
      );
    }

    if (q !== '') {
      params.push(`%${q}%`);
      const qIdx = params.length;
      whereClauses.push(
        `(u.name ILIKE $${qIdx} OR pp.service_area ILIKE $${qIdx} OR pp.city ILIKE $${qIdx} OR EXISTS (
           SELECT 1 FROM public.provider_services ps_q
             JOIN public.services s_q ON s_q.id = ps_q.service_id
            WHERE ps_q.provider_id = pp.id AND s_q.status = 'active' AND s_q.name ILIKE $${qIdx}
         ))`
      );
    }

    const sessionUserPromise = getSessionUser().catch(() => null);
    const favPromise = sessionUserPromise.then(async (sessionUser) => {
      if (sessionUser?.role !== 'customer') return [];
      try {
        const favRes = await dbQuery<{ provider_id: number }>(
          'SELECT provider_id FROM public.favorite_providers WHERE customer_id = $1',
          [sessionUser.id]
        );
        return favRes.rows;
      } catch {
        // Ignore gracefully if optional table has not been created yet.
        return [];
      }
    });

    const [res, favRows] = await Promise.all([
      dbQuery<NearbyProviderDbRow>(
        `SELECT pp.id AS provider_id,
                u.name,
                u.phone,
                u.avatar_url,
                pp.bio,
                COALESCE(pp.experience_years, 0) AS experience_years,
                pp.certificate_title,
                COALESCE(pp.nid_verified, FALSE) AS nid_verified,
                COALESCE(pp.certificate_verified, FALSE) AS certificate_verified,
                COALESCE(pp.trade_test_passed, FALSE) AS trade_test_passed,
                pp.service_area,
                pp.city,
                pp.address,
                pp.latitude AS base_lat,
                pp.longitude AS base_lng,
                COALESCE(pp.is_online, FALSE) AS is_online,
                pp.current_lat,
                pp.current_lng,
                best_area.latitude AS area_lat,
                best_area.longitude AS area_lng,
                COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.provider_id = pp.id), 0) AS rating,
                (SELECT COUNT(*) FROM public.reviews r WHERE r.provider_id = pp.id) AS review_count,
                (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS completed_count,
                (SELECT MIN(ps_m.price)
                   FROM public.provider_services ps_m
                   JOIN public.services sv_m ON sv_m.id = ps_m.service_id AND sv_m.status = 'active'
                  WHERE ps_m.provider_id = pp.id) AS min_price,
                ${serviceSelectSql},
                COALESCE(
                  (SELECT json_agg(
                            json_build_object(
                              'serviceId', sv.id,
                              'serviceName', sv.name,
                              'price', ps.price::float8,
                              'categoryId', c.id,
                              'categoryName', c.name,
                              'icon', COALESCE(c.icon, '🔧')
                            )
                            ORDER BY ps.price ASC, sv.name ASC
                          )
                     FROM public.provider_services ps
                     JOIN public.services sv ON sv.id = ps.service_id AND sv.status = 'active'
                     JOIN public.service_categories c ON c.id = sv.category_id
                    WHERE ps.provider_id = pp.id),
                  '[]'::json
                ) AS offered_services
           FROM public.provider_profiles pp
           JOIN public.users u ON u.id = pp.user_id
           ${serviceJoinSql}
           CROSS JOIN (SELECT CAST($1 AS DOUBLE PRECISION) AS lat, CAST($2 AS DOUBLE PRECISION) AS lng) origin
           LEFT JOIN LATERAL (
             SELECT psa.latitude, psa.longitude
               FROM public.provider_service_areas psa
              WHERE psa.provider_id = pp.id
                AND psa.latitude BETWEEN -90 AND 90
                AND psa.longitude BETWEEN -180 AND 180
              ORDER BY POW(psa.latitude - origin.lat, 2) + POW(psa.longitude - origin.lng, 2) ASC
              LIMIT 1
           ) best_area ON TRUE
          WHERE ${whereClauses.join(' AND ')}`,
        params
      ),
      favPromise,
    ]);

    const favoriteIds = new Set<number>(favRows.map((f) => f.provider_id));

    const providers = res.rows
      .map((row) => {
        const coords = resolveProviderCoords({
          providerId: row.provider_id,
          currentLat: row.current_lat,
          currentLng: row.current_lng,
          baseLat: row.base_lat,
          baseLng: row.base_lng,
          areaLat: row.area_lat,
          areaLng: row.area_lng,
          serviceArea: row.service_area,
          city: row.city,
          address: row.address,
        });

        const services = Array.isArray(row.offered_services) ? row.offered_services : [];
        const distanceKm = haversineKm(lat, lng, coords.lat, coords.lng);
        const displayPrice =
          row.matched_service_price !== null
            ? Number(row.matched_service_price)
            : row.min_price !== null
              ? Number(row.min_price)
              : services[0]?.price ?? 0;

        const defaultService =
          row.matched_service_id !== null
            ? {
                serviceId: row.matched_service_id,
                serviceName: row.matched_service_name ?? 'Service',
                price: Number(row.matched_service_price ?? displayPrice),
              }
            : categoryId > 0
              ? services.find((sv) => sv.categoryId === categoryId) ?? services[0] ?? null
              : services[0] ?? null;

        return {
          id: row.provider_id,
          name: row.name,
          phone: row.phone,
          avatarUrl: row.avatar_url ?? null,
          bio: row.bio,
          experienceYears: Number(row.experience_years) || 0,
          certificateTitle: row.certificate_title ?? null,
          nidVerified: Boolean(row.nid_verified),
          certificateVerified: Boolean(row.certificate_verified),
          tradeTestPassed: Boolean(row.trade_test_passed),
          isSkillVerified: Boolean(
            row.nid_verified && row.certificate_verified && row.trade_test_passed
          ),
          area: row.service_area || row.city || 'Dhaka',
          city: row.city || 'Dhaka',
          isOnline: Boolean(row.is_online),
          lat: coords.lat,
          lng: coords.lng,
          coordSource: coords.source,
          distanceKm,
          rating: Math.round((Number(row.rating) || 0) * 10) / 10,
          reviewCount: Number(row.review_count) || 0,
          completedCount: Number(row.completed_count) || 0,
          displayPrice,
          defaultServiceId: defaultService?.serviceId ?? null,
          defaultServiceName: defaultService?.serviceName ?? null,
          services,
          isFavorite: favoriteIds.has(row.provider_id),
        };
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) {
          return a.isOnline ? -1 : 1;
        }
        return a.distanceKm - b.distanceKm;
      });

    return NextResponse.json({
      ok: true,
      origin: { lat, lng },
      providers,
    });
  } catch (err) {
    console.error('[LocalFix v2] /api/providers/nearby error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to load nearby providers.' },
      { status: 500 }
    );
  }
}
