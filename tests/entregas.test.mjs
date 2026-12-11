import assert from "node:assert/strict";
import { test } from "node:test";
import {
  distanciaLinhaRetaKm,
  estimarTrechoLinhaReta,
  estimarTrechos,
  formatarDistancia,
  formatarTempo,
  moverParada,
  proximaOrdem,
  validarLatitude,
  validarLongitude,
} from "../src/lib/entregas.ts";

test("haversine: São Paulo x Rio fica perto de 360 km", () => {
  const km = distanciaLinhaRetaKm(-23.5505, -46.6333, -22.9068, -43.1729);
  assert.ok(km > 340 && km < 380, `esperava ~360, veio ${km}`);
});

test("estimativa em linha reta usa 60 km/h", () => {
  const t = estimarTrechoLinhaReta(-23.5505, -46.6333, -22.9068, -43.1729);
  assert.equal(t.fonte, "linha_reta");
  assert.ok(t.tempo_minutos > 300 && t.tempo_minutos < 400);
});

test("estimarTrechos usa OSRM quando disponível e cai para linha reta se falhar", async () => {
  const paradas = [
    { id: "a", ordem: 1, cliente: "A", latitude: -23.5505, longitude: -46.6333 },
    { id: "b", ordem: 2, cliente: "B", latitude: -22.9068, longitude: -43.1729 },
  ];
  const fakeOsrm = async () => ({
    ok: true,
    json: async () => ({ routes: [{ distance: 429000, duration: 21600 }] }),
  });
  const comOsrm = await estimarTrechos(paradas, fakeOsrm);
  assert.equal(comOsrm.get("b")?.fonte, "osrm");
  assert.equal(comOsrm.get("b")?.distancia_km, 429);
  assert.equal(comOsrm.get("b")?.tempo_minutos, 360);

  const fakeFalha = async () => {
    throw new Error("offline");
  };
  const semOsrm = await estimarTrechos(paradas, fakeFalha);
  assert.equal(semOsrm.get("b")?.fonte, "linha_reta");
  assert.ok((semOsrm.get("b")?.distancia_km ?? 0) > 300);
});

test("proximaOrdem e moverParada mantêm a ordem da rota", () => {
  assert.equal(proximaOrdem([]), 1);
  assert.equal(proximaOrdem([{ ordem: 1 }, { ordem: 2 }]), 3);
  const paradas = [
    { id: "a", ordem: 1 },
    { id: "b", ordem: 2 },
    { id: "c", ordem: 3 },
  ];
  const movidas = moverParada(paradas, 2, -1);
  assert.deepEqual(
    movidas?.map((p) => p.id),
    ["a", "c", "b"],
  );
  assert.deepEqual(
    movidas?.map((p) => p.ordem),
    [1, 2, 3],
  );
  assert.equal(moverParada(paradas, 0, -1), null);
  assert.equal(moverParada(paradas, 2, 1), null);
});

test("validação de coordenadas aceita Brasil e rejeita fora do limite", () => {
  assert.equal(validarLatitude("-23,5505"), -23.5505);
  assert.equal(validarLongitude("-46.6333"), -46.6333);
  assert.equal(validarLatitude(""), null);
  assert.equal(validarLatitude("91"), null);
  assert.equal(validarLongitude("200"), null);
  assert.equal(validarLatitude("abc"), null);
});

test("formatação pt-BR de distância e tempo", () => {
  assert.equal(formatarDistancia(429), "429 km");
  assert.equal(formatarDistancia(null), "—");
  assert.equal(formatarTempo(45), "45 min");
  assert.equal(formatarTempo(90), "1h30");
  assert.equal(formatarTempo(120), "2h");
});
