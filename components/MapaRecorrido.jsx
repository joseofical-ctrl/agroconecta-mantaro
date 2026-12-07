"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/**
 * Mapa Leaflet/OpenStreetMap con la línea del recorrido.
 * puntos: [{ lat, lng, titulo, detalle, tipo: 'origen' | 'transito' | 'destino' }]
 */
const COLORES = {
  origen: "#047857",
  transito: "#d97706",
  destino: "#1d4ed8",
};

export default function MapaRecorrido({ puntos }) {
  const contenedorRef = useRef(null);
  const mapaRef = useRef(null);

  useEffect(() => {
    if (!contenedorRef.current || !puntos || puntos.length === 0) return;

    const map = L.map(contenedorRef.current, { scrollWheelZoom: false });
    mapaRef.current = map;

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    const latlngs = puntos.map((p) => [p.lat, p.lng]);

    if (latlngs.length > 1) {
      L.polyline(latlngs, {
        color: "#059669",
        weight: 4,
        opacity: 0.85,
        dashArray: "8 6",
      }).addTo(map);
    }

    puntos.forEach((p) => {
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: p.tipo === "transito" ? 7 : 10,
        color: "#ffffff",
        weight: 2,
        fillColor: COLORES[p.tipo] || "#475569",
        fillOpacity: 1,
      }).addTo(map);

      const cont = document.createElement("div");
      const t = document.createElement("strong");
      t.textContent = p.titulo;
      cont.appendChild(t);
      if (p.detalle) {
        const d = document.createElement("div");
        d.style.fontSize = "11px";
        d.textContent = p.detalle;
        cont.appendChild(d);
      }
      marker.bindPopup(cont);
    });

    if (latlngs.length === 1) {
      map.setView(latlngs[0], 13);
    } else {
      map.fitBounds(L.latLngBounds(latlngs), { padding: [28, 28] });
    }

    return () => {
      map.remove();
      mapaRef.current = null;
    };
  }, [puntos]);

  return (
    <div
      ref={contenedorRef}
      className="h-64 w-full overflow-hidden rounded-2xl ring-1 ring-slate-200"
    />
  );
}
