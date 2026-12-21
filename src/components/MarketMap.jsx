import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatDate, nextDate } from '../lib/dates';

const pin = L.divIcon({ className: '', html: '<div class="map-pin"></div>', iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });

export default function MarketMap({ markets, height = 420, zoom }) {
  const el = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    const map = L.map(el.current, { scrollWheelZoom: false });
    mapRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
    }).addTo(map);
    return () => map.remove();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    const pts = markets.filter((m) => m.lat && m.lng);
    pts.forEach((m) => {
      const nd = nextDate(m);
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      L.marker([m.lat, m.lng], { icon: pin })
        .addTo(layer)
        .bindPopup(
          `<strong>${esc(m.name)}</strong><br>${esc(m.locality)}<br>${nd ? 'Prochain : ' + esc(formatDate(nd.date)) : 'Date à venir'}` +
            `<br><a href="${import.meta.env.BASE_URL}marches/${encodeURIComponent(m.id)}">Voir la fiche</a>` +
            (m.approximate ? '<br><small>Position approximative</small>' : '')
        );
    });
    if (pts.length === 1) map.setView([pts[0].lat, pts[0].lng], zoom || 13);
    else if (pts.length) map.fitBounds(pts.map((m) => [m.lat, m.lng]), { padding: [30, 30] });
    else map.setView([9.3, 2.3], 6);
    return () => layer.remove();
  }, [markets, zoom]);

  return <div ref={el} className="map" style={{ height }} />;
}
