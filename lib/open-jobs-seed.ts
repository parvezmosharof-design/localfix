import { ensureCoreExtensions, withTransaction } from './db';

export interface SeedDemoOpenJobsSummary {
  insertedOpenJobs: number;
  existingOpenJobs: number;
}

const DEMO_SCENARIOS = [
  {
    matchKeywords: ['electrical', 'wiring', 'fan'],
    area: 'Dhanmondi',
    address: 'House 42, Road 9/A, Dhanmondi, Dhaka',
    lat: 23.7465,
    lng: 90.376,
    preferredTime: '15:30',
    budgetOffset: 150,
    minBudget: 650,
    allowInstantAccept: true,
    description:
      'Kitchen wall socket sparked when plugging in microwave — need safe MCB & socket check today.',
  },
  {
    matchKeywords: ['ac', 'cooling'],
    area: 'Gulshan',
    address: 'Flat 4B, House 18, Road 71, Gulshan 2, Dhaka',
    lat: 23.7925,
    lng: 90.4078,
    preferredTime: '17:00',
    budgetOffset: 250,
    minBudget: 1200,
    allowInstantAccept: true,
    description:
      '1.5 ton split AC cooling weakly and dripping water indoors — need jet wash and gas pressure check.',
  },
  {
    matchKeywords: ['plumb', 'pipe', 'tap', 'drain'],
    area: 'Uttara',
    address: 'House 14, Road 12, Sector 7, Uttara, Dhaka',
    lat: 23.8759,
    lng: 90.3795,
    preferredTime: '19:00',
    budgetOffset: 100,
    minBudget: 600,
    allowInstantAccept: false,
    description:
      'Bathroom washbasin angle valve leaking steadily under sink — looking for reliable repair within 1 hour.',
  },
];

export async function seedDemoOpenJobs(): Promise<SeedDemoOpenJobsSummary> {
  await ensureCoreExtensions();

  return withTransaction(async (client) => {
    const countRes = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM public.open_job_requests WHERE status = 'open'`
    );
    const existingOpenJobs = Number(countRes.rows[0]?.cnt ?? 0);
    if (existingOpenJobs >= 3) {
      return { insertedOpenJobs: 0, existingOpenJobs };
    }

    const customerRes = await client.query<{ id: number }>(
      `SELECT id
         FROM public.users
        WHERE role = 'customer' AND status = 'active'
        ORDER BY CASE WHEN email = 'customer@localfix.test' THEN 0 ELSE 1 END, id ASC
        LIMIT 1`
    );
    const customerId = customerRes.rows[0]?.id;
    if (!customerId) {
      return { insertedOpenJobs: 0, existingOpenJobs };
    }

    const servicesRes = await client.query<{
      id: number;
      name: string;
      category_name: string;
      base_price: string;
    }>(
      `SELECT s.id, s.name, c.name AS category_name, s.base_price
         FROM public.services s
         JOIN public.service_categories c ON c.id = s.category_id
        WHERE s.status = 'active'
        ORDER BY c.sort_order ASC, s.id ASC`
    );
    const services = servicesRes.rows;
    if (services.length === 0) {
      return { insertedOpenJobs: 0, existingOpenJobs };
    }

    let insertedOpenJobs = 0;
    const needed = 3 - existingOpenJobs;

    for (let i = 0; i < DEMO_SCENARIOS.length && insertedOpenJobs < needed; i++) {
      const scenario = DEMO_SCENARIOS[i];
      const matchedSvc =
        services.find((svc) => {
          const hay = `${svc.name} ${svc.category_name}`.toLowerCase();
          return scenario.matchKeywords.some((kw) => hay.includes(kw));
        }) ?? services[i % services.length];

      const dupCheck = await client.query<{ id: number }>(
        `SELECT id
           FROM public.open_job_requests
          WHERE status = 'open'
            AND customer_id = $1
            AND area = $2
            AND service_id = $3
          LIMIT 1`,
        [customerId, scenario.area, matchedSvc.id]
      );
      if (dupCheck.rows.length > 0) {
        continue;
      }

      const budgetBdt = Math.max(
        scenario.minBudget,
        Math.round((Number(matchedSvc.base_price) || 500) + scenario.budgetOffset)
      );

      await client.query(
        `INSERT INTO public.open_job_requests
           (customer_id, service_id, budget_bdt, description, address, area, lat, lng,
            preferred_date, preferred_time, allow_instant_accept, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE, $9, $10, 'open')`,
        [
          customerId,
          matchedSvc.id,
          budgetBdt,
          scenario.description,
          scenario.address,
          scenario.area,
          scenario.lat,
          scenario.lng,
          scenario.preferredTime,
          scenario.allowInstantAccept,
        ]
      );
      insertedOpenJobs += 1;
    }

    return {
      insertedOpenJobs,
      existingOpenJobs: existingOpenJobs + insertedOpenJobs,
    };
  });
}
