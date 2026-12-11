// Mapa de monitoramento (Fase 5): cargas em rota no Leaflet + OpenStreetMap.
// Carregado só no navegador (import dinâmico em useEffect, nada no SSR).
//
// Por carga: o marcador do motorista é a ÚLTIMA entrega concluída (verde,
// com 🚛) e a próxima parada é o marcador numerado azul; as demais paradas
// pendentes aparecem numeradas em cinza, ligadas por linha. Sem rastreio
// contínuo: o marcador do motorista só muda quando ele conclui uma entrega.
import { useEffect, useRef } from "react";

export interface MarcadorMonitoramento {
  cargaId: string;
  cargaNumero: string;
  motorista: string;
  /** Última posição conhecida do motorista (última entrega concluída). */
  motoristaLatitude: number | null;
  motoristaLongitude: number | null;
  motoristaCliente: string | null;
  motoristaConcluidaEm: string | null;
  proxima: {
    id: string;
    ordem: number;
    cliente: string;
    latitude: number | null;
    longitude: number | null;
  } | null;
  restantes: {
    id: string;
    ordem: number;
    cliente: string;
    latitude: number | null;
    longitude: number | null;
  }[];
}

interface Props {
  cargas: MarcadorMonitoramento[];
}

export function MonitoramentoMap({ cargas }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<unknown>(null);

  useEffect(() => {
    let cancelado = false;
    let mapa: { remove: () => void; fitBounds: (b: unknown) => void } | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelado || !containerRef.current) return;

      const pontos: [number, number][] = [];
      for (const c of cargas) {
        if (c.motoristaLatitude != null && c.motoristaLongitude != null) {
          pontos.push([c.motoristaLatitude, c.motoristaLongitude]);
        }
        for (const p of [c.proxima, ...c.restantes]) {
          if (p && p.latitude != null && p.longitude != null) {
            pontos.push([p.latitude, p.longitude]);
          }
        }
      }
      const centro: [number, number] = pontos.length > 0 ? pontos[0] : [-14.235, -51.925]; // Brasil

      const m = L.map(containerRef.current).setView(centro, pontos.length > 0 ? 6 : 4);
      mapa = m as unknown as typeof mapa;
      mapRef.current = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);

      for (const c of cargas) {
        // Motorista: última entrega concluída.
        if (c.motoristaLatitude != null && c.motoristaLongitude != null) {
          L.marker([c.motoristaLatitude, c.motoristaLongitude], {
            icon: L.divIcon({
              className: "monitoramento-motorista",
              html: `<div style="background:#16a34a;color:#fff;border-radius:9999px;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:15px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">🚛</div>`,
              iconSize: [30, 30],
              iconAnchor: [15, 15],
            }),
          })
            .addTo(m)
            .bindPopup(
              `<strong>Motorista — carga ${c.cargaNumero}</strong><br>${c.motorista}<br>Última entrega: ${c.motoristaCliente ?? "—"}`,
            );
        }
        // Próxima parada (azul) e demais pendentes (cinza).
        const paradas = [
          ...(c.proxima ? [{ ...c.proxima, proxima: true }] : []),
          ...c.restantes.map((p) => ({ ...p, proxima: false })),
        ];
        const linha: [number, number][] = [];
        if (c.motoristaLatitude != null && c.motoristaLongitude != null) {
          linha.push([c.motoristaLatitude, c.motoristaLongitude]);
        }
        for (const p of paradas) {
          if (p.latitude == null || p.longitude == null) continue;
          linha.push([p.latitude, p.longitude]);
          const cor = p.proxima ? "#2563eb" : "#6b7280";
          L.marker([p.latitude, p.longitude], {
            icon: L.divIcon({
              className: "monitoramento-parada",
              html: `<div style="background:${cor};color:#fff;border-radius:9999px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${p.ordem}</div>`,
              iconSize: [26, 26],
              iconAnchor: [13, 13],
            }),
          })
            .addTo(m)
            .bindPopup(
              `<strong>${p.ordem}. ${p.cliente}</strong><br>Carga ${c.cargaNumero}${p.proxima ? " — próxima parada" : ""}`,
            );
        }
        if (linha.length > 1) {
          L.polyline(linha, { color: "#2563eb", weight: 3, dashArray: "6 4" }).addTo(m);
        }
      }
      if (pontos.length > 1) {
        m.fitBounds(L.latLngBounds(pontos).pad(0.2));
      }
    })();

    return () => {
      cancelado = true;
      if (mapa) mapa.remove();
      mapRef.current = null;
    };
    // Reconstroi o mapa quando os dados mudam (polling/Realtime).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(cargas)]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full rounded-md border bg-muted z-0"
      aria-label="Mapa de monitoramento das cargas em rota"
    />
  );
}
