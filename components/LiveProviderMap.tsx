'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapProviderPin {
  id: number;
  name: string;
  area: string;
  isOnline: boolean;
  lat: number;
  lng: number;
  distanceKm: number;
  rating: number;
  displayPrice: number;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function createCustomerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'lf-map-pin-wrapper',
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(37,99,235,0.28),0 4px 10px rgba(15,23,42,0.35);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -12],
  });
}

function createProviderIcon(provider: MapProviderPin, isSelected: boolean): L.DivIcon {
  const bg = provider.isOnline ? '#10B981' : '#4F46E5';
  const halo = isSelected
    ? '0 0 0 5px rgba(245,158,11,0.55), 0 8px 18px rgba(15,23,42,0.4)'
    : provider.isOnline
      ? '0 0 0 5px rgba(16,185,129,0.28), 0 4px 12px rgba(15,23,42,0.3)'
      : '0 4px 10px rgba(15,23,42,0.28)';

  const size = isSelected ? 34 : 28;
  const priceTag = provider.displayPrice > 0 ? `৳${Math.round(provider.displayPrice)}` : '🔧';

  return L.divIcon({
    className: 'lf-map-pin-wrapper',
    html: `<div style="display:flex;align-items:center;justify-content:center;min-width:${size}px;height:${size}px;padding:0 8px;border-radius:9999px;background:${bg};color:#FFFFFF;font-size:11px;font-weight:800;border:2.5px solid #FFFFFF;box-shadow:${halo};white-space:nowrap;">${escapeHtml(priceTag)}</div>`,
    iconSize: [size + 16, size],
    iconAnchor: [(size + 16) / 2, size / 2],
    popupAnchor: [0, -16],
  });
}

export default function LiveProviderMap({
  origin,
  providers,
  selectedProviderId,
  onSelectProvider,
  onPickLocation,
}: {
  origin: { lat: number; lng: number };
  providers: MapProviderPin[];
  selectedProviderId: number | null;
  onSelectProvider: (providerId: number) => void;
  onPickLocation?: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPickLocation);
  const onSelectRef = useRef(onSelectProvider);

  onPickRef.current = onPickLocation;
  onSelectRef.current = onSelectProvider;

  useEffect(() => {
    const el = containerRef.current as (HTMLDivElement & { _leaflet_id?: number }) | null;
    if (!el || mapRef.current) return;

    // Protect against React StrictMode / fast remount stale container IDs.
    if (el._leaflet_id) {
      delete el._leaflet_id;
    }

    let disposed = false;
    const tileUrl =
      process.env.NEXT_PUBLIC_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    const map = L.map(el, {
      center: [origin.lat, origin.lng],
      zoom: 13,
      scrollWheelZoom: false,
    });

    L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    map.on('click', (evt: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        onPickRef.current(evt.latlng.lat, evt.latlng.lng);
      }
    });

    const safeInvalidate = () => {
      if (disposed || !mapRef.current || !el.isConnected) return;
      map.invalidateSize({ animate: false });
    };

    // Guarantee crisp rendering after layout/fonts settle.
    const t1 = window.setTimeout(safeInvalidate, 120);
    const t2 = window.setTimeout(safeInvalidate, 450);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(safeInvalidate);
      observer.observe(el);
    }

    return () => {
      disposed = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // Initialize map once; view & markers update in dedicated effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const userMarker = L.marker([origin.lat, origin.lng], {
      icon: createCustomerIcon(),
      zIndexOffset: 500,
    }).addTo(group);
    userMarker.bindTooltip('Your location', { direction: 'top', offset: [0, -10] });

    const bounds = L.latLngBounds([[origin.lat, origin.lng]]);

    providers.forEach((p) => {
      const isSelected = p.id === selectedProviderId;
      const marker = L.marker([p.lat, p.lng], {
        icon: createProviderIcon(p, isSelected),
        zIndexOffset: isSelected ? 400 : p.isOnline ? 250 : 100,
      }).addTo(group);

      const statusBadge = p.isOnline
        ? '<span style="color:#059669;font-weight:700">● Online</span>'
        : '<span style="color:#4F46E5;font-weight:700">✓ Verified</span>';

      marker.bindPopup(
        `<div style="min-width:170px;font-family:system-ui,sans-serif">` +
          `<div style="font-weight:700;font-size:13px;margin-bottom:2px">${escapeHtml(p.name)}</div>` +
          `<div style="font-size:11px;color:#475569;margin-bottom:4px">${statusBadge} · ${p.distanceKm.toFixed(1)} km</div>` +
          `<div style="font-size:12px;font-weight:700;color:#0F172A">From ৳${Math.round(p.displayPrice)}</div>` +
          `</div>`
      );

      marker.on('click', () => {
        onSelectRef.current(p.id);
      });

      bounds.extend([p.lat, p.lng]);
    });

    if (providers.length > 0 && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
    } else {
      map.setView([origin.lat, origin.lng], 13, { animate: false });
    }
    if (containerRef.current?.isConnected) {
      map.invalidateSize({ animate: false });
    }
  }, [origin.lat, origin.lng, providers, selectedProviderId]);

  return (
    <div
      ref={containerRef}
      className="h-[340px] w-full rounded-2xl border border-slate-200 bg-slate-100 shadow-inner dark:border-slate-700 dark:bg-slate-900 md:h-[440px]"
    />
  );
}
