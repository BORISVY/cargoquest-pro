// Feriados nacionais brasileiros (fixos + móveis calculados via Páscoa)
// Retorna mapa { 'YYYY-MM-DD': 'Nome do Feriado' } para um dado ano.

function pascoa(year: number): Date {
  // Algoritmo de Meeus/Jones/Butcher
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

const cache = new Map<number, Map<string, string>>();

export function feriadosBR(year: number): Map<string, string> {
  if (cache.has(year)) return cache.get(year)!;
  const p = pascoa(year);
  const m = new Map<string, string>();
  m.set(`${year}-01-01`, "Confraternização Universal");
  m.set(ymd(addDays(p, -48)), "Carnaval");
  m.set(ymd(addDays(p, -47)), "Carnaval");
  m.set(ymd(addDays(p, -2)), "Sexta-feira Santa");
  m.set(ymd(p), "Páscoa");
  m.set(`${year}-04-21`, "Tiradentes");
  m.set(`${year}-05-01`, "Dia do Trabalho");
  m.set(ymd(addDays(p, 60)), "Corpus Christi");
  m.set(`${year}-09-07`, "Independência");
  m.set(`${year}-10-12`, "N. Sra. Aparecida");
  m.set(`${year}-11-02`, "Finados");
  m.set(`${year}-11-15`, "Proclamação da República");
  m.set(`${year}-11-20`, "Consciência Negra");
  m.set(`${year}-12-25`, "Natal");
  cache.set(year, m);
  return m;
}

export function feriadoNome(dateKey: string): string | null {
  const year = Number(dateKey.slice(0, 4));
  if (!year) return null;
  return feriadosBR(year).get(dateKey) ?? null;
}
