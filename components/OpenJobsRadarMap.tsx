'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { OpenJobRequestItem } from '@/lib/open-jobs-data';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function createProviderSelfIcon(): L.DivIcon {
  return L.divIcon({
    className: 'lf-radar-pin-wrapper',
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(37,99,235,0.28),0 4px 10px rgba(15,23,42,0.35);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -12],
  });
}

function createOpenJobPinIcon(job: OpenJobRequestItem, isSelected: boolean): L.DivIcon {
  const bg = job.allowInstantAccept ? '#006A4E' : '#D97706';
  const halo = isSelected
    ? '0 0 0 5px rgba(244,42,65,0.42), 0 8px 18px rgba(15,23,42,0.42)'
    : '0 0 0 4px rgba(16,185,129,0.25), 0 4px 12px rgba(15,23,42,0.3)';
  const label = `${job.serviceIcon} ৳${job.budgetBdt}`;

  return L.divIcon({
    className: 'lf-radar-pin-wrapper',
    html: `<div style="display:inline-flex;align-items:center;justify-content:center;gap:4px;height:30px;padding:0 10px;border-radius:9999px;background:${bg};color:#FFFFFF;font-size:11px;font-weight:800;border:2px solid #FFFFFF;box-shadow:${halo};white-space:nowrap;">${escapeHtml(label)}</div>`,
    iconSize: [96, 30],
    iconAnchor: [48, 15],
    popupAnchor: [0, -16],
  });
}

export default function OpenJobsRadarMap({
  providerCoords,
  jobs,
  selectedJobId,
  onSelectJob,
}: {
  providerCoords: { lat: number; lng: number };
  jobs: OpenJobRequestItem[];
  selectedJobId: number | null;
  onSelectJob: (jobId: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectJob);
  onSelectRef.current = onSelectJob;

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
      center: [providerCoords.lat, providerCoords.lng],
      zoom: 12,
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
    // Initialize map once; pins & bounds sync in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const selfMarker = L.marker([providerCoords.lat, providerCoords.lng], {
      icon: createProviderSelfIcon(),
      zIndexOffset: 500,
    }).addTo(group);
    selfMarker.bindTooltip('Your location', { direction: 'top', offset: [0, -10] });

    const bounds = L.latLngBounds([[providerCoords.lat, providerCoords.lng]]);

    jobs.forEach((job) => {
      const isSelected = job.id === selectedJobId;
      const marker = L.marker([job.lat, job.lng], {
        icon: createOpenJobPinIcon(job, isSelected),
        zIndexOffset: isSelected ? 400 : 200,
      }).addTo(group);

      const distLabel =
        job.distanceKm !== undefined ? `${job.distanceKm.toFixed(1)} km` : job.area;

      marker.bindPopup(
        `<div style="min-width:175px;font-family:system-ui,sans-serif">` +
          `<div style="font-weight:800;font-size:13px;margin-bottom:2px">${escapeHtml(job.serviceName)}</div>` +
          `<div style="font-size:11px;color:#475569;margin-bottom:4px">${escapeHtml(job.area)} · ${escapeHtml(distLabel)}</div>` +
          `<div style="font-size:13px;font-weight:800;color:#006A4E">Budget: ৳${job.budgetBdt}</div>` +
          `</div>`
      );

      marker.on('click', () => {
        onSelectRef.current(job.id);
      });

      bounds.extend([job.lat, job.lng]);
    });

    if (jobs.length > 0 && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
    } else {
      map.setView([providerCoords.lat, providerCoords.lng], 12, { animate: false });
    }

    if (containerRef.current?.isConnected) {
      map.invalidateSize({ animate: false });
    }
  }, [providerCoords.lat, providerCoords.lng, jobs, selectedJobId]);

  return (
    <div
      ref={containerRef}
      className="h-[300px] w-full rounded-2xl border border-slate-200 bg-slate-100 shadow-inner dark:border-slate-700 dark:bg-slate-900 sm:h-[340px]"
    />
  );
}
