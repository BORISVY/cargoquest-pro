// Mapa da rota com Leaflet + OpenStreetMap (gratuito, sem chave).
// Carregado só no navegador: o Leaflet é importado dinamicamente dentro de
// useEffect, então nada dele roda no SSR. As paradas aparecem numeradas na
// ordem da rota, ligadas por uma linha.
import { useEffect, useRef } from "react";
import type { ParadaRota } from "@/lib/entregas";

interface Props {
  paradas: ParadaRota[];
}

export function RotaMap({ paradas }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<unknown>(null);

  useEffect(() => {
    let cancelado = false;
    let mapa: {
      remove: () => void;
      setView: (c: [number, number], z: number) => void;
      fitBounds: (b: unknown) => void;
    } | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelado || !containerRef.current) return;

      const comCoords = paradas.filter((p) => p.latitude != null && p.longitude != null);
      const centro: [number, number] =
        comCoords.length > 0
          ? [comCoords[0].latitude as number, comCoords[0].longitude as number]
          : [-14.235, -51.925]; // Brasil, quando ainda não há parada geocodificada

      const m = L.map(containerRef.current).setView(centro, comCoords.length > 0 ? 6 : 4);
      mapa = m as unknown as typeof mapa;
      mapRef.current = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);

      const pontos: [number, number][] = [];
      for (const p of comCoords) {
        const lat = p.latitude as number;
        const lng = p.longitude as number;
        pontos.push([lat, lng]);
        L.marker([lat, lng], {
          icon: L.divIcon({
            className: "rota-marcador",
            html: `<div style="background:#2563eb;color:#fff;border-radius:9999px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${p.ordem}</div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          }),
        })
          .addTo(m)
          .bindPopup(`<strong>${p.ordem}. ${p.cliente}</strong>`);
      }
      if (pontos.length > 1) {
        L.polyline(pontos, { color: "#2563eb", weight: 3 }).addTo(m);
        m.fitBounds(L.latLngBounds(pontos).pad(0.2));
      } else if (pontos.length === 1) {
        m.setView(pontos[0], 10);
      }
    })();

    return () => {
      cancelado = true;
      if (mapa) mapa.remove();
      mapRef.current = null;
    };
    // Reconstroi o mapa quando a lista de paradas muda (CRUD simples, sem
    // precisar gerenciar camadas entre renders).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(paradas.map((p) => [p.id, p.ordem, p.latitude, p.longitude]))]);

  return (
    <div
      ref={containerRef}
      className="h-[320px] w-full rounded-md border bg-muted z-0"
      aria-label="Mapa da rota com as paradas na ordem"
    />
  );
}
