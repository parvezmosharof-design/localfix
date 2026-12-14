export interface AreaPreset {
  name: string;
  bnName: string;
  lat: number;
  lng: number;
}

export const DHAKA_CENTER = { lat: 23.8103, lng: 90.4125 };

export const DHAKA_AREAS: AreaPreset[] = [
  { name: 'Dhanmondi', bnName: 'ধানমন্ডি', lat: 23.7461, lng: 90.3742 },
  { name: 'Gulshan', bnName: 'গুলশান', lat: 23.7925, lng: 90.4078 },
  { name: 'Banani', bnName: 'বনানী', lat: 23.7937, lng: 90.4066 },
  { name: 'Uttara', bnName: 'উত্তরা', lat: 23.8759, lng: 90.3795 },
  { name: 'Mirpur', bnName: 'মিরপুর', lat: 23.8223, lng: 90.3654 },
  { name: 'Motijheel', bnName: 'মতিঝিল', lat: 23.733, lng: 90.4172 },
  { name: 'Dakshin Khan', bnName: 'দক্ষিণখান', lat: 23.86, lng: 90.431 },
];

const EXTRA_DHAKA_MATCHERS: Record<string, [number, number]> = {
  dhanmondi: [23.7461, 90.3742],
  gulshan: [23.7925, 90.4078],
  banani: [23.7937, 90.4066],
  uttara: [23.8759, 90.3795],
  mirpur: [23.8223, 90.3654],
  motijheel: [23.733, 90.4172],
  'dakshin khan': [23.86, 90.431],
  dakshinkhan: [23.86, 90.431],
  mohammadpur: [23.7662, 90.3589],
  badda: [23.7805, 90.4267],
  rampura: [23.7612, 90.4208],
  bashundhara: [23.8191, 90.4526],
  pallabi: [23.8266, 90.3654],
  cantonment: [23.8169, 90.3991],
  baridhara: [23.8032, 90.4214],
  tejgaon: [23.7598, 90.392],
  farmgate: [23.7561, 90.3872],
  mohakhali: [23.7776, 90.4054],
  rajarbagh: [23.7438, 90.4184],
};

export function toFiniteCoord(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number.parseFloat(String(val));
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const km = 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  return Math.round(km * 10) / 10;
}

export function resolveProviderCoords(input: {
  providerId: number;
  currentLat?: unknown;
  currentLng?: unknown;
  baseLat?: unknown;
  baseLng?: unknown;
  areaLat?: unknown;
  areaLng?: unknown;
  serviceArea?: string | null;
  city?: string | null;
  address?: string | null;
}): { lat: number; lng: number; source: 'live' | 'profile' | 'area_pin' | 'fallback' } {
  const cLat = toFiniteCoord(input.currentLat, -90, 90);
  const cLng = toFiniteCoord(input.currentLng, -180, 180);
  if (cLat !== null && cLng !== null) {
    return { lat: cLat, lng: cLng, source: 'live' };
  }

  const bLat = toFiniteCoord(input.baseLat, -90, 90);
  const bLng = toFiniteCoord(input.baseLng, -180, 180);
  if (bLat !== null && bLng !== null) {
    return { lat: bLat, lng: bLng, source: 'profile' };
  }

  const aLat = toFiniteCoord(input.areaLat, -90, 90);
  const aLng = toFiniteCoord(input.areaLng, -180, 180);
  if (aLat !== null && aLng !== null) {
    return { lat: aLat, lng: aLng, source: 'area_pin' };
  }

  const haystack = `${input.serviceArea ?? ''} ${input.address ?? ''} ${input.city ?? ''}`.toLowerCase();
  for (const [key, coords] of Object.entries(EXTRA_DHAKA_MATCHERS)) {
    if (haystack.includes(key)) {
      const jitter = ((input.providerId % 7) - 3) * 0.0018;
      return {
        lat: Number((coords[0] + jitter).toFixed(6)),
        lng: Number((coords[1] - jitter).toFixed(6)),
        source: 'fallback',
      };
    }
  }

  // Deterministic spread around Dhaka center so map pins never stack on top of one another.
  const angle = ((input.providerId * 137.5) % 360) * (Math.PI / 180);
  const radiusDeg = 0.012 + (input.providerId % 5) * 0.004;
  return {
    lat: Number((DHAKA_CENTER.lat + Math.sin(angle) * radiusDeg).toFixed(6)),
    lng: Number((DHAKA_CENTER.lng + Math.cos(angle) * radiusDeg).toFixed(6)),
    source: 'fallback',
  };
}
