// Lista de municípios do Brasil via IBGE, com cache em localStorage.
export interface Cidade {
  nome: string;
  uf: string;
  key: string; // nome normalizado p/ busca
}

const STORAGE_KEY = "ibge_municipios_v1";
let cachePromise: Promise<Cidade[]> | null = null;

const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

async function fetchFromIbge(): Promise<Cidade[]> {
  const res = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/municipios");
  const data = await res.json();
  return data.map((m: any) => {
    const nome: string = m.nome;
    const uf: string = m.microrregiao?.mesorregiao?.UF?.sigla
      ?? m["regiao-imediata"]?.["regiao-intermediaria"]?.UF?.sigla
      ?? "";
    return { nome, uf, key: normalize(nome) };
  });
}

export function loadCidades(): Promise<Cidade[]> {
  if (cachePromise) return cachePromise;
  cachePromise = (async () => {
    try {
      if (typeof window !== "undefined") {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          try { return JSON.parse(raw) as Cidade[]; } catch {}
        }
      }
      const list = await fetchFromIbge();
      if (typeof window !== "undefined") {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch {}
      }
      return list;
    } catch (e) {
      console.warn("Falha ao carregar cidades IBGE", e);
      return [];
    }
  })();
  return cachePromise;
}

export function searchCidades(list: Cidade[], q: string, limit = 20): Cidade[] {
  const nq = normalize(q);
  if (!nq) return [];
  const starts: Cidade[] = [];
  const includes: Cidade[] = [];
  for (const c of list) {
    if (c.key.startsWith(nq)) starts.push(c);
    else if (c.key.includes(nq)) includes.push(c);
    if (starts.length >= limit) break;
  }
  return [...starts, ...includes].slice(0, limit);
}

export function findCidade(list: Cidade[], nome: string, uf?: string): Cidade | undefined {
  const nq = normalize(nome);
  return list.find(c => c.key === nq && (!uf || c.uf === uf)) ?? list.find(c => c.key === nq);
}
