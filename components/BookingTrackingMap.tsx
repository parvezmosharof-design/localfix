'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function makeDotIcon(color: string, label: string, pulse: boolean): L.DivIcon {
  const ring = pulse ? `0 0 0 6px ${color}44,` : '';
  return L.divIcon({
    className: 'lf-track-pin',
    html: `<div style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:9999px;background:${color};color:#fff;font-size:11px;font-weight:800;border:2px solid #fff;box-shadow:${ring}0 6px 14px rgba(15,23,42,0.3);white-space:nowrap;">${escapeHtml(label)}</div>`,
    iconSize: [110, 28],
    iconAnchor: [55, 14],
  });
}

export default function BookingTrackingMap({
  customerLat,
  customerLng,
  customerLabel,
  providerLat,
  providerLng,
  providerLabel,
  providerOnline,
}: {
  customerLat: number;
  customerLng: number;
  customerLabel: string;
  providerLat: number;
  providerLng: number;
  providerLabel: string;
  providerOnline: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current as (HTMLDivElement & { _leaflet_id?: number }) | null;
    if (!el || mapRef.current) return;

    if (el._leaflet_id) {
      delete el._leaflet_id;
    }

    let disposed = false;
    const tileUrl =
      process.env.NEXT_PUBLIC_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    const map = L.map(el, {
      center: [customerLat, customerLng],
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

    const safeInvalidate = () => {
      if (disposed || !mapRef.current || !el.isConnected) return;
      map.invalidateSize({ animate: false });
    };

    const t1 = window.setTimeout(safeInvalidate, 120);
    const t2 = window.setTimeout(safeInvalidate, 420);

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
    // Initialize map once; pins refresh cleanly in effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    L.marker([customerLat, customerLng], {
      icon: makeDotIcon('#2563EB', `📍 ${customerLabel}`, true),
    }).addTo(group);

    L.marker([providerLat, providerLng], {
      icon: makeDotIcon(
        providerOnline ? '#10B981' : '#4F46E5',
        `🔧 ${providerLabel}`,
        providerOnline
      ),
    }).addTo(group);

    L.polyline(
      [
        [customerLat, customerLng],
        [providerLat, providerLng],
      ],
      {
        color: '#2563EB',
        weight: 3,
        dashArray: '8, 8',
        opacity: 0.85,
      }
    ).addTo(group);

    const bounds = L.latLngBounds([
      [customerLat, customerLng],
      [providerLat, providerLng],
    ]);
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 15, animate: false });
    if (containerRef.current?.isConnected) {
      map.invalidateSize({ animate: false });
    }
  }, [customerLat, customerLng, customerLabel, providerLat, providerLng, providerLabel, providerOnline]);

  return (
    <div
      ref={containerRef}
      className="h-[300px] w-full rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900 md:h-[360px]"
    />
  );
}
