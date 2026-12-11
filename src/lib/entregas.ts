// Helpers da Fase 3 (entregas e rotas): geocodificação, estimativas de trecho
// e validação das paradas cadastradas manualmente.
//
// Mapa gratuito: Leaflet + OpenStreetMap. Geocodificação via Nominatim
// (OSM) e rota via OSRM público — ambos gratuitos, sem chave. Se o OSRM
// estiver indisponível, a estimativa cai para linha reta (haversine) com
// velocidade média rodoviária, e a UI deixa claro que é estimativa.

export interface ParadaRota {
  id: string;
  ordem: number;
  cliente: string;
  latitude: number | null;
  longitude: number | null;
  distancia_km?: number | null;
  tempo_minutos?: number | null;
}

export interface TrechoEstimado {
  distancia_km: number;
  tempo_minutos: number;
  fonte: "osrm" | "linha_reta";
}

/** Distância em linha reta (haversine), em km. */
export function distanciaLinhaRetaKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

/** Estimativa em linha reta: 60 km/h de média rodoviária. */
export function estimarTrechoLinhaReta(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): TrechoEstimado {
  const distancia_km = Math.round(distanciaLinhaRetaKm(lat1, lon1, lat2, lon2) * 10) / 10;
  return {
    distancia_km,
    tempo_minutos: Math.round((distancia_km / 60) * 60),
    fonte: "linha_reta",
  };
}

/**
 * Estima os trechos entre paradas consecutivas com coordenadas, via OSRM
 * público (perfil carro). Em qualquer falha, usa linha reta por trecho.
 * `fetchFn` existe para testes; por padrão usa o fetch global.
 */
export async function estimarTrechos(
  paradas: ParadaRota[],
  fetchFn: typeof fetch = fetch,
): Promise<Map<string, TrechoEstimado>> {
  const resultado = new Map<string, TrechoEstimado>();
  const comCoords = paradas.filter((p) => p.latitude != null && p.longitude != null);
  for (let i = 1; i < comCoords.length; i++) {
    const anterior = comCoords[i - 1];
    const atual = comCoords[i];
    let trecho: TrechoEstimado | null = null;
    try {
      const url =
        `https://router.project-osrm.org/route/v1/driving/` +
        `${anterior.longitude},${anterior.latitude};${atual.longitude},${atual.latitude}` +
        `?overview=false`;
      const resp = await fetchFn(url);
      if (resp.ok) {
        const json = (await resp.json()) as {
          routes?: { distance?: number; duration?: number }[];
        };
        const rota = json.routes?.[0];
        if (rota && typeof rota.distance === "number" && typeof rota.duration === "number") {
          trecho = {
            distancia_km: Math.round((rota.distance / 1000) * 10) / 10,
            tempo_minutos: Math.round(rota.duration / 60),
            fonte: "osrm",
          };
        }
      }
    } catch {
      trecho = null;
    }
    if (!trecho) {
      trecho = estimarTrechoLinhaReta(
        anterior.latitude as number,
        anterior.longitude as number,
        atual.latitude as number,
        atual.longitude as number,
      );
    }
    resultado.set(atual.id, trecho);
  }
  return resultado;
}

/** Geocodifica um endereço livre via Nominatim (OSM). Retorna null se não achar. */
export async function geocodificarEndereco(
  endereco: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ latitude: number; longitude: number; rotulo: string } | null> {
  const q = endereco.trim();
  if (!q) return null;
  const url =
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=` +
    encodeURIComponent(q);
  const resp = await fetchFn(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) return null;
  const json = (await resp.json()) as { lat?: string; lon?: string; display_name?: string }[];
  const primeiro = json?.[0];
  if (!primeiro?.lat || !primeiro?.lon) return null;
  return {
    latitude: Number(primeiro.lat),
    longitude: Number(primeiro.lon),
    rotulo: primeiro.display_name ?? q,
  };
}

export function validarLatitude(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  if (!Number.isFinite(n) || n < -90 || n > 90) return null;
  return n;
}

export function validarLongitude(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  if (!Number.isFinite(n) || n < -180 || n > 180) return null;
  return n;
}

/** Próxima ordem livre ao adicionar uma parada no fim da lista. */
export function proximaOrdem(paradas: { ordem: number }[]): number {
  return paradas.reduce((max, p) => Math.max(max, p.ordem), 0) + 1;
}

/** Reordena trocando a ordem de duas paradas adjacentes; retorna null se fora do limite. */
export function moverParada<T extends { ordem: number }>(
  paradas: T[],
  indice: number,
  direcao: -1 | 1,
): T[] | null {
  const alvo = indice + direcao;
  if (indice < 0 || indice >= paradas.length || alvo < 0 || alvo >= paradas.length) return null;
  const copia = paradas.map((p) => ({ ...p }));
  const a = copia[indice];
  const b = copia[alvo];
  const ordemA = a.ordem;
  a.ordem = b.ordem;
  b.ordem = ordemA;
  copia.sort((x, y) => x.ordem - y.ordem);
  return copia;
}

export function formatarDistancia(km: number | null | undefined): string {
  if (km == null) return "—";
  return `${km.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

export function formatarTempo(minutos: number | null | undefined): string {
  if (minutos == null) return "—";
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
