import {
  DHAKA_NEIGHBORHOODS,
  SEEDED_PROVIDER_TEMPLATES,
  SEEDED_REVIEW_COMMENTS,
} from './seed-demo-data.mjs';

const AREA_MAP = new Map(DHAKA_NEIGHBORHOODS.map((n) => [n.name.toLowerCase(), n]));

function roundBdt(value) {
  const num = Number(value) || 500;
  return Math.max(100, Math.round((num / 10)) * 10);
}

/**
 * Idempotently seeds verified Dhaka demo providers across all active services and
 * neighborhoods inside an active PostgreSQL transaction client.
 * Never modifies existing non-`@localfix.demo` users or existing bookings/reviews.
 *
 * @param {import('pg').PoolClient} client
 * @param {{ passwordHash: string }} opts
 */
export async function seedDemoProvidersWithClient(client, opts) {
  // 1. Ensure active customer IDs exist for historical completed bookings & reviews.
  let custRes = await client.query(
    `SELECT id, name
       FROM public.users
      WHERE role = 'customer' AND status = 'active'
      ORDER BY id ASC
      LIMIT 6`
  );

  if (custRes.rows.length === 0) {
    await client.query(
      `INSERT INTO public.users (name, email, phone, password, role, status)
       VALUES ('LocalFix Demo Customer', 'customer.seed@localfix.demo', '01970000001', $1, 'customer', 'active')
       ON CONFLICT (email) DO NOTHING`,
      [opts.passwordHash]
    );
    custRes = await client.query(
      `SELECT id, name
         FROM public.users
        WHERE role = 'customer' AND status = 'active'
        ORDER BY id ASC
        LIMIT 6`
    );
  }
  const customerIds = custRes.rows.map((r) => r.id);

  // 2. Load all active categories & services dynamically from Supabase.
  const svcRes = await client.query(
    `SELECT s.id, s.category_id, s.name, s.base_price, c.name AS category_name
       FROM public.services s
       JOIN public.service_categories c ON c.id = s.category_id
      WHERE s.status = 'active'
      ORDER BY c.sort_order ASC, s.id ASC`
  );
  const activeServices = svcRes.rows;

  // 3. Batch-insert demo provider user rows (skip if email already exists).
  const emails = SEEDED_PROVIDER_TEMPLATES.map((t) => t.email);
  const names = SEEDED_PROVIDER_TEMPLATES.map((t) => t.name);
  const phones = SEEDED_PROVIDER_TEMPLATES.map((t) => t.phone);
  const pwHashes = SEEDED_PROVIDER_TEMPLATES.map(() => opts.passwordHash);

  await client.query(
    `INSERT INTO public.users (name, email, phone, password, role, status)
     SELECT u_name, u_email, u_phone, u_pw, 'provider', 'active'
       FROM unnest($1::varchar[], $2::varchar[], $3::varchar[], $4::varchar[])
         AS t(u_name, u_email, u_phone, u_pw)
     ON CONFLICT (email) DO NOTHING`,
    [names, emails, phones, pwHashes]
  );

  const usersRes = await client.query(
    `SELECT id, email
       FROM public.users
      WHERE email = ANY($1::varchar[])`,
    [emails]
  );
  const userIdByEmail = new Map(usersRes.rows.map((r) => [r.email.toLowerCase(), r.id]));

  // 4. Batch-upsert verified provider_profiles for the seeded users.
  const ppUserIds = [];
  const ppBios = [];
  const ppExps = [];
  const ppAreas = [];
  const ppAddrs = [];
  const ppCities = [];
  const ppLats = [];
  const ppLngs = [];
  const ppOnlines = [];
  const ppIdNums = [];
  const ppCertTitles = [];

  const TRADE_CERT_TITLES = new Map([
    ['electrical', 'BTEB Electrical Level-2'],
    ['plumbing', 'BTEB Plumbing & Pipe Fitting Level-2'],
    ['ac repair', 'BTEB HVAC & AC Technician Level-3'],
    ['cleaning', 'Certified Home & Deep Sanitization Crew'],
    ['mechanic', 'BTEB Automotive & Bike Mechanic Level-2'],
    ['painting', 'Interior & Weather-Coat Painting Certified'],
    ['carpentry', 'BTEB Furniture & Carpentry Level-2'],
  ]);

  SEEDED_PROVIDER_TEMPLATES.forEach((tpl, idx) => {
    const uid = userIdByEmail.get(tpl.email.toLowerCase());
    if (!uid) return;
    const baseCoords = AREA_MAP.get(tpl.area.toLowerCase()) ?? DHAKA_NEIGHBORHOODS[0];
    const lat = Number((baseCoords.lat + tpl.latOffset).toFixed(6));
    const lng = Number((baseCoords.lng + tpl.lngOffset).toFixed(6));
    const primaryCat = tpl.categoryKeys[0] ?? 'electrical';
    const certTitle = TRADE_CERT_TITLES.get(primaryCat) ?? 'BTEB Trade Certified';

    ppUserIds.push(uid);
    ppBios.push(tpl.bio);
    ppExps.push(tpl.experienceYears);
    ppAreas.push([tpl.area, ...tpl.extraAreas].join(', '));
    ppAddrs.push(tpl.address);
    ppCities.push('Dhaka');
    ppLats.push(lat);
    ppLngs.push(lng);
    ppOnlines.push(tpl.isOnline);
    ppIdNums.push(`199${String((idx % 7) + 1)}4567890${String(idx + 1).padStart(2, '0')}`);
    ppCertTitles.push(certTitle);
  });

  const profileRes = await client.query(
    `INSERT INTO public.provider_profiles
       (user_id, bio, experience_years, service_area, address, city,
        latitude, longitude, is_online, current_lat, current_lng, location_updated_at,
        id_number, nid_number, certificate_title, portfolio_summary,
        nid_verified, certificate_verified, trade_test_passed, verification_notes,
        verification_status, verified_at)
     SELECT u_id, b, exp_y, s_area, addr, cty,
            lat, lng, onl, lat, lng,
            CASE WHEN onl THEN NOW() ELSE NOW() - INTERVAL '3 hours' END,
            nid, nid, cert_t, b,
            TRUE, TRUE, TRUE, 'Verified NID, BTEB certificate, and practical trade check passed.',
            'verified', NOW()
       FROM unnest(
         $1::int[], $2::text[], $3::int[], $4::varchar[], $5::text[],
         $6::varchar[], $7::numeric[], $8::numeric[], $9::boolean[], $10::varchar[], $11::varchar[]
       ) AS t(u_id, b, exp_y, s_area, addr, cty, lat, lng, onl, nid, cert_t)
     ON CONFLICT (user_id) DO UPDATE
       SET bio = EXCLUDED.bio,
           experience_years = GREATEST(COALESCE(public.provider_profiles.experience_years, 0), EXCLUDED.experience_years),
           service_area = EXCLUDED.service_area,
           address = EXCLUDED.address,
           city = EXCLUDED.city,
           latitude = COALESCE(public.provider_profiles.latitude, EXCLUDED.latitude),
           longitude = COALESCE(public.provider_profiles.longitude, EXCLUDED.longitude),
           current_lat = COALESCE(public.provider_profiles.current_lat, EXCLUDED.current_lat),
           current_lng = COALESCE(public.provider_profiles.current_lng, EXCLUDED.current_lng),
           location_updated_at = COALESCE(public.provider_profiles.location_updated_at, EXCLUDED.location_updated_at),
           id_number = COALESCE(NULLIF(public.provider_profiles.id_number, ''), EXCLUDED.id_number),
           nid_number = COALESCE(NULLIF(public.provider_profiles.nid_number, ''), EXCLUDED.nid_number),
           certificate_title = COALESCE(NULLIF(public.provider_profiles.certificate_title, ''), EXCLUDED.certificate_title),
           portfolio_summary = COALESCE(NULLIF(public.provider_profiles.portfolio_summary, ''), EXCLUDED.portfolio_summary),
           nid_verified = TRUE,
           certificate_verified = TRUE,
           trade_test_passed = TRUE,
           verification_notes = COALESCE(NULLIF(public.provider_profiles.verification_notes, ''), EXCLUDED.verification_notes),
           verification_status = 'verified',
           verified_at = COALESCE(public.provider_profiles.verified_at, NOW())
     RETURNING id, user_id, current_lat, current_lng`,
    [ppUserIds, ppBios, ppExps, ppAreas, ppAddrs, ppCities, ppLats, ppLngs, ppOnlines, ppIdNums, ppCertTitles]
  );

  const profileByUserId = new Map(profileRes.rows.map((r) => [r.user_id, r]));
  const seededProviders = SEEDED_PROVIDER_TEMPLATES.map((tpl) => {
    const uid = userIdByEmail.get(tpl.email.toLowerCase());
    const prof = uid ? profileByUserId.get(uid) : undefined;
    return prof ? { tpl, userId: uid, providerId: prof.id, lat: prof.current_lat, lng: prof.current_lng } : null;
  }).filter(Boolean);

  // 5. Batch-upsert provider_service_areas across neighborhoods.
  const areaPids = [];
  const areaNames = [];
  const areaLats = [];
  const areaLngs = [];

  for (const sp of seededProviders) {
    const areaList = [sp.tpl.area, ...sp.tpl.extraAreas];
    for (const areaName of areaList) {
      const coords = AREA_MAP.get(areaName.toLowerCase());
      if (!coords) continue;
      areaPids.push(sp.providerId);
      areaNames.push(coords.name);
      areaLats.push(coords.lat);
      areaLngs.push(coords.lng);
    }
  }

  if (areaPids.length > 0) {
    await client.query(
      `INSERT INTO public.provider_service_areas (provider_id, area_name, latitude, longitude)
       SELECT pid, aname, alat, alng
         FROM unnest($1::int[], $2::varchar[], $3::numeric[], $4::numeric[])
           AS t(pid, aname, alat, alng)
       ON CONFLICT (provider_id, area_name) DO UPDATE
         SET latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude`,
      [areaPids, areaNames, areaLats, areaLngs]
    );
  }

  // 6. Assign every active service to matching seeded providers AND guarantee >= 4 per active service.
  const pairSet = new Set();
  const svcOfferByProvider = new Map();
  const offerPids = [];
  const offerSids = [];
  const offerPrices = [];

  const addOffer = (sp, svc, priceFactor) => {
    const key = `${sp.providerId}:${svc.id}`;
    if (pairSet.has(key)) return false;
    pairSet.add(key);
    const price = roundBdt(Number(svc.base_price) * priceFactor);
    offerPids.push(sp.providerId);
    offerSids.push(svc.id);
    offerPrices.push(price);
    if (!svcOfferByProvider.has(sp.providerId)) {
      svcOfferByProvider.set(sp.providerId, []);
    }
    svcOfferByProvider.get(sp.providerId).push({ serviceId: svc.id, price });
    return true;
  };

  for (const svc of activeServices) {
    const catLower = String(svc.category_name || '').trim().toLowerCase();
    let countForService = 0;

    for (const sp of seededProviders) {
      if (sp.tpl.categoryKeys.some((k) => catLower.includes(k) || k.includes(catLower))) {
        if (addOffer(sp, svc, sp.tpl.priceFactor)) {
          countForService++;
        }
      }
    }

    // Dynamic fallback: ensure EVERY active service has at least 4 verified seeded providers.
    let rrIdx = svc.id;
    let attempts = 0;
    while (countForService < Math.min(4, seededProviders.length) && attempts < seededProviders.length) {
      const candidate = seededProviders[rrIdx % seededProviders.length];
      if (addOffer(candidate, svc, candidate.tpl.priceFactor)) {
        countForService++;
      }
      rrIdx++;
      attempts++;
    }
  }

  if (offerPids.length > 0) {
    await client.query(
      `INSERT INTO public.provider_services (provider_id, service_id, price)
       SELECT pid, sid, prc
         FROM unnest($1::int[], $2::int[], $3::numeric[]) AS t(pid, sid, prc)
       ON CONFLICT (provider_id, service_id) DO NOTHING`,
      [offerPids, offerSids, offerPrices]
    );
  }

  // 7. Seed 2-5 realistic historical completed bookings + paid payments + 4.5-4.9 reviews
  //    ONLY for seeded providers that have fewer than 2 completed bookings so far.
  const allSeededPids = seededProviders.map((sp) => sp.providerId);
  const compRes = await client.query(
    `SELECT provider_id, COUNT(*)::int AS cnt
       FROM public.bookings
      WHERE provider_id = ANY($1::int[])
        AND status = 'completed'
      GROUP BY provider_id`,
    [allSeededPids]
  );
  const completedCountByPid = new Map(compRes.rows.map((r) => [r.provider_id, r.cnt]));

  const bkCustIds = [];
  const bkProvIds = [];
  const bkSvcIds = [];
  const bkDates = [];
  const bkTimes = [];
  const bkAddrs = [];
  const bkLats = [];
  const bkLngs = [];
  const bkDescs = [];
  const bkPrices = [];
  const bkDaysAgo = [];
  const bkRatings = [];
  const bkComments = [];

  for (let pIdx = 0; pIdx < seededProviders.length; pIdx++) {
    const sp = seededProviders[pIdx];
    const existingDone = completedCountByPid.get(sp.providerId) ?? 0;
    if (existingDone >= 2 || customerIds.length === 0) {
      continue;
    }

    const offered = svcOfferByProvider.get(sp.providerId) ?? [];
    if (offered.length === 0) continue;

    // 3-5 jobs with 4.67-4.80 average ratings (ratings between 4 and 5)
    const count = Math.max(3, Math.min(5, sp.tpl.jobCount));
    for (let j = 0; j < count; j++) {
      const custId = customerIds[(pIdx + j) % customerIds.length];
      const offer = offered[j % offered.length];
      const daysAgo = 3 + ((pIdx * 3 + j * 7) % 38);
      const dt = new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
      const hour = 9 + ((pIdx + j * 2) % 9);
      const timeStr = `${String(hour).padStart(2, '0')}:00:00`;
      const areaCoords = AREA_MAP.get(sp.tpl.area.toLowerCase()) ?? DHAKA_NEIGHBORHOODS[0];
      const rating = j === count - 1 ? 4 : 5; // 3 jobs -> 4.7, 4 jobs -> 4.8, 5 jobs -> 4.8

      bkCustIds.push(custId);
      bkProvIds.push(sp.providerId);
      bkSvcIds.push(offer.serviceId);
      bkDates.push(dt);
      bkTimes.push(timeStr);
      bkAddrs.push(`House ${12 + j * 7}, ${sp.tpl.area}, Dhaka`);
      bkLats.push(Number((areaCoords.lat + ((j % 3) - 1) * 0.002).toFixed(6)));
      bkLngs.push(Number((areaCoords.lng - ((j % 3) - 1) * 0.002).toFixed(6)));
      bkDescs.push('Verified service visit completed smoothly via LocalFix.');
      bkPrices.push(offer.price);
      bkDaysAgo.push(daysAgo);
      bkRatings.push(rating);
      bkComments.push(SEEDED_REVIEW_COMMENTS[(pIdx + j) % SEEDED_REVIEW_COMMENTS.length]);
    }
  }

  let bookingsInserted = 0;
  let reviewsInserted = 0;

  if (bkCustIds.length > 0) {
    const insBk = await client.query(
      `INSERT INTO public.bookings
         (customer_id, provider_id, service_id, booking_date, booking_time,
          address, latitude, longitude, problem_description, estimated_price,
          status, payment_status, completed_at, created_at)
       SELECT cid, pid, sid, bdate::date, btime::time,
              addr, lat, lng, descr, price,
              'completed', 'paid',
              NOW() - (dago || ' days')::interval,
              NOW() - ((dago + 1) || ' days')::interval
         FROM unnest(
           $1::int[], $2::int[], $3::int[], $4::varchar[], $5::varchar[],
           $6::text[], $7::numeric[], $8::numeric[], $9::text[], $10::numeric[], $11::int[]
         ) AS t(cid, pid, sid, bdate, btime, addr, lat, lng, descr, price, dago)
       RETURNING id, customer_id, provider_id, estimated_price, completed_at`,
      [
        bkCustIds,
        bkProvIds,
        bkSvcIds,
        bkDates,
        bkTimes,
        bkAddrs,
        bkLats,
        bkLngs,
        bkDescs,
        bkPrices,
        bkDaysAgo,
      ]
    );

    bookingsInserted = insBk.rows.length;

    const payBkIds = [];
    const payInvs = [];
    const payMethods = [];
    const payAmts = [];
    const payTxRefs = [];
    const payDates = [];

    const revBkIds = [];
    const revCustIds = [];
    const revProvIds = [];
    const revRatings = [];
    const revComments = [];
    const revDates = [];

    const METHODS = ['bKash', 'Nagad', 'Cash', 'Bank'];

    insBk.rows.forEach((row, idx) => {
      payBkIds.push(row.id);
      payInvs.push(`LF-DEMO-${row.id}`);
      payMethods.push(METHODS[idx % METHODS.length]);
      payAmts.push(row.estimated_price);
      payTxRefs.push(`SEED-TX-${row.id}`);
      payDates.push(row.completed_at);

      revBkIds.push(row.id);
      revCustIds.push(row.customer_id);
      revProvIds.push(row.provider_id);
      revRatings.push(bkRatings[idx]);
      revComments.push(bkComments[idx]);
      revDates.push(row.completed_at);
    });

    await client.query(
      `INSERT INTO public.payments
         (booking_id, invoice_no, method, amount, status, transaction_ref, created_at)
       SELECT bid, inv, mth, amt, 'paid', tx, dt
         FROM unnest($1::int[], $2::varchar[], $3::varchar[], $4::numeric[], $5::varchar[], $6::timestamptz[])
           AS t(bid, inv, mth, amt, tx, dt)
       ON CONFLICT (invoice_no) DO NOTHING`,
      [payBkIds, payInvs, payMethods, payAmts, payTxRefs, payDates]
    );

    const revRes = await client.query(
      `INSERT INTO public.reviews
         (booking_id, customer_id, provider_id, rating, comment, created_at)
       SELECT bid, cid, pid, rt, cmt, dt
         FROM unnest($1::int[], $2::int[], $3::int[], $4::smallint[], $5::text[], $6::timestamptz[])
           AS t(bid, cid, pid, rt, cmt, dt)
       ON CONFLICT (booking_id) DO NOTHING
       RETURNING id`,
      [revBkIds, revCustIds, revProvIds, revRatings, revComments, revDates]
    );
    reviewsInserted = revRes.rows.length;
  }

  return {
    seededProvidersCount: seededProviders.length,
    onlineProvidersCount: seededProviders.filter((sp) => sp.tpl.isOnline).length,
    activeServicesCount: activeServices.length,
    serviceOffersUpserted: offerPids.length,
    bookingsInserted,
    reviewsInserted,
  };
}
