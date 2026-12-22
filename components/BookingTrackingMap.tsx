'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function makeCustomerPinIcon(label: string): L.DivIcon {
  return L.divIcon({
    className: 'lf-track-pin',
    html: `<div style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;background:#F42A41;color:#fff;font-size:11px;font-weight:800;border:2px solid #fff;box-shadow:0 0 0 5px rgba(244,42,65,0.22),0 6px 14px rgba(15,23,42,0.32);white-space:nowrap;">🏠 ${escapeHtml(label)}</div>`,
    iconSize: [120, 30],
    iconAnchor: [60, 15],
  });
}

function makeProviderPinIcon(label: string, online: boolean): L.DivIcon {
  const pulseRing = online
    ? '<span class="live-radar-ping" style="position:relative;display:inline-flex;width:8px;height:8px;border-radius:9999px;background:#34D399;color:#34D399;"></span>'
    : '<span style="display:inline-flex;width:8px;height:8px;border-radius:9999px;background:#A7F3D0;"></span>';

  return L.divIcon({
    className: 'lf-track-pin',
    html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:9999px;background:#006A4E;color:#fff;font-size:11px;font-weight:800;border:2px solid #fff;box-shadow:0 0 0 6px rgba(0,106,78,0.28),0 6px 16px rgba(15,23,42,0.35);white-space:nowrap;">${pulseRing}<span>🔧 ${escapeHtml(label)}</span></div>`,
    iconSize: [130, 30],
    iconAnchor: [65, 15],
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
  const { t } = useAppPreferences();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const hasFittedInitialRef = useRef<boolean>(false);

  const fitBothPins = useCallback(
    (animate = false) => {
      const map = mapRef.current;
      if (!map) return;
      const bounds = L.latLngBounds([
        [customerLat, customerLng],
        [providerLat, providerLng],
      ]);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15, animate });
    },
    [customerLat, customerLng, providerLat, providerLng]
  );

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
      hasFittedInitialRef.current = false;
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
      icon: makeCustomerPinIcon(customerLabel),
      zIndexOffset: 200,
    }).addTo(group);

    L.marker([providerLat, providerLng], {
      icon: makeProviderPinIcon(providerLabel, providerOnline),
      zIndexOffset: 400,
    }).addTo(group);

    L.polyline(
      [
        [providerLat, providerLng],
        [customerLat, customerLng],
      ],
      {
        color: '#006A4E',
        weight: 3.5,
        dashArray: '8, 8',
        opacity: 0.9,
      }
    ).addTo(group);

    if (!hasFittedInitialRef.current) {
      hasFittedInitialRef.current = true;
      fitBothPins(false);
    }

    if (containerRef.current?.isConnected) {
      map.invalidateSize({ animate: false });
    }
  }, [
    customerLat,
    customerLng,
    customerLabel,
    providerLat,
    providerLng,
    providerLabel,
    providerOnline,
    fitBothPins,
  ]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="h-[300px] w-full rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900 md:h-[360px]"
      />
      <button
        type="button"
        onClick={() => fitBothPins(true)}
        className="absolute right-3 top-3 z-[400] inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-extrabold text-slate-800 shadow-md backdrop-blur-md transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-white dark:hover:bg-slate-800"
      >
        <LocateFixed className="h-3.5 w-3.5 text-[#006A4E] dark:text-emerald-400" />
        <span>{t('Recenter')}</span>
      </button>
    </div>
  );
}
