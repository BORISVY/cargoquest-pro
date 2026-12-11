import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  EVENTO_CLIENTE_ENTREGUE,
  EVENTO_CLIENTE_INICIO,
  EVENTO_CLIENTE_PROXIMO,
  TEMPLATES_PADRAO_CLIENTE,
  chaveIdempotenciaAviso,
  montarMensagemCliente,
  posicaoMotorista,
  proximaEntrega,
  resumoCargaEmRota,
  tempoRestanteMinutos,
} from "../src/lib/avisos-cliente.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sqlFase5 = readFileSync(
  join(root, "supabase/migrations/20261211150000_fase5_avisos_cliente_mapa.sql"),
  "utf8",
);
const sqlFase5SemAcentos = sqlFase5; // só para deixar claro: o SQL usa os mesmos textos

function entrega(parcial) {
  return {
    carga_id: "carga-1",
    ordem: 1,
    cliente: "Cliente",
    latitude: null,
    longitude: null,
    status: "pendente",
    concluida_em: null,
    conclusao_latitude: null,
    conclusao_longitude: null,
    tempo_minutos: null,
    distancia_km: null,
    ...parcial,
  };
}

const valores = {
  cliente: "Construtora Alfa",
  numero_carga: "1234",
  motorista: "José Silva",
  endereco: "Rua das Flores, 123",
  cidade: "São José do Rio Preto",
  estado: "SP",
  data_hora: "11/12/2026, 09:00",
  tempo_estimado: "45 min",
  ordem: "2",
  total_paradas: "3",
};

test("mensagem de início: cliente, carga, motorista e endereço renderizados", () => {
  const msg = montarMensagemCliente(
    EVENTO_CLIENTE_INICIO,
    TEMPLATES_PADRAO_CLIENTE[EVENTO_CLIENTE_INICIO],
    valores,
  );
  assert.match(msg, /Construtora Alfa/);
  assert.match(msg, /carga 1234/);
  assert.match(msg, /José Silva/);
  assert.match(msg, /Rua das Flores, 123 — São José do Rio Preto\/SP/);
  assert.doesNotMatch(msg, /\{\{/);
});

test("mensagem 'próximo' usa o tempo estimado; 'entregue' usa data/hora", () => {
  const proximo = montarMensagemCliente(
    EVENTO_CLIENTE_PROXIMO,
    TEMPLATES_PADRAO_CLIENTE[EVENTO_CLIENTE_PROXIMO],
    valores,
  );
  assert.match(proximo, /45 min/);
  assert.match(proximo, /você é o próximo/);
  const entregue = montarMensagemCliente(
    EVENTO_CLIENTE_ENTREGUE,
    TEMPLATES_PADRAO_CLIENTE[EVENTO_CLIENTE_ENTREGUE],
    valores,
  );
  assert.match(entregue, /11\/12\/2026, 09:00/);
  assert.match(entregue, /Entrega realizada/);
});

test("chave de idempotência: única por evento + carga + entrega", () => {
  const a = chaveIdempotenciaAviso(EVENTO_CLIENTE_ENTREGUE, "carga-1", "ent-1");
  const b = chaveIdempotenciaAviso(EVENTO_CLIENTE_ENTREGUE, "carga-1", "ent-1");
  const c = chaveIdempotenciaAviso(EVENTO_CLIENTE_PROXIMO, "carga-1", "ent-1");
  const d = chaveIdempotenciaAviso(EVENTO_CLIENTE_ENTREGUE, "carga-1", "ent-2");
  assert.equal(a, b);
  assert.equal(a, "cliente_entregue:carga-1:ent-1");
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});

test("próxima entrega: primeira pendente depois da concluída, pulando concluídas", () => {
  const lista = [
    entrega({ id: "e1", ordem: 1, status: "concluida" }),
    entrega({ id: "e2", ordem: 2, status: "pendente", cliente: "B" }),
    entrega({ id: "e3", ordem: 3, status: "pendente", cliente: "C" }),
  ];
  assert.equal(proximaEntrega(lista, lista[0])?.id, "e2");
  assert.equal(proximaEntrega(lista, lista[1])?.id, "e3");
  // Última entrega: não há próxima — nenhum aviso "próximo" deve sair.
  assert.equal(proximaEntrega(lista, lista[2]), null);
});

test("posição do motorista: última concluída; prefere coordenadas da conclusão", () => {
  const lista = [
    entrega({
      id: "e1",
      ordem: 1,
      status: "concluida",
      cliente: "A",
      latitude: -20.81,
      longitude: -49.38,
      concluida_em: "2026-12-11T10:00:00Z",
    }),
    entrega({
      id: "e2",
      ordem: 2,
      status: "concluida",
      cliente: "B",
      latitude: -20.9,
      longitude: -49.4,
      conclusao_latitude: -20.91,
      conclusao_longitude: -49.41,
      concluida_em: "2026-12-11T11:00:00Z",
    }),
  ];
  const pos = posicaoMotorista(lista);
  assert.ok(pos);
  assert.equal(pos?.latitude, -20.91);
  assert.equal(pos?.longitude, -49.41);
  assert.equal(pos?.cliente, "B");
  assert.equal(pos?.veioDaConclusao, true);
});

test("posição do motorista: sem entrega concluída, não há posição (nada de GPS ao vivo)", () => {
  const lista = [entrega({ id: "e1", ordem: 1, status: "pendente" })];
  assert.equal(posicaoMotorista(lista), null);
});

test("posição do motorista: concluída sem GPS usa o endereço da parada", () => {
  const lista = [
    entrega({
      id: "e1",
      ordem: 1,
      status: "concluida",
      cliente: "A",
      latitude: -20.81,
      longitude: -49.38,
      concluida_em: "2026-12-11T10:00:00Z",
    }),
  ];
  const pos = posicaoMotorista(lista);
  assert.ok(pos);
  assert.equal(pos?.veioDaConclusao, false);
  assert.equal(pos?.latitude, -20.81);
});

test("tempo restante: soma só as pendentes", () => {
  const lista = [
    entrega({ id: "e1", ordem: 1, status: "concluida", tempo_minutos: 30 }),
    entrega({ id: "e2", ordem: 2, status: "pendente", tempo_minutos: 45 }),
    entrega({ id: "e3", ordem: 3, status: "pendente", tempo_minutos: null }),
  ];
  assert.equal(tempoRestanteMinutos(lista), 45);
  const r = resumoCargaEmRota(lista);
  assert.equal(r.concluidas, 1);
  assert.equal(r.pendentes, 2);
  assert.equal(r.proxima?.id, "e2");
  assert.equal(r.tempoRestante, 45);
});

test("SQL da Fase 5: 3 templates, chave de idempotência e os 2 triggers", () => {
  for (const chave of ["cliente_inicio", "cliente_proximo", "cliente_entregue"]) {
    assert.ok(sqlFase5.includes(`'${chave}'`), `falta o template ${chave}`);
    assert.ok(
      sqlFase5.includes(TEMPLATES_PADRAO_CLIENTE[chave].split("\n")[0]),
      `texto padrão do template ${chave} divergente do front`,
    );
  }
  assert.ok(sqlFase5.includes("chave_idempotencia"));
  assert.ok(sqlFase5.includes("on conflict (chave_idempotencia) do nothing"));
  assert.ok(sqlFase5.includes("trg_avisos_cliente_conclusao"));
  assert.ok(sqlFase5.includes("trg_avisos_cliente_inicio"));
  assert.ok(sqlFase5.includes("enfileirar_aviso_cliente"));
  // O aviso "próximo" só existe se houver próxima pendente.
  assert.ok(sqlFase5.includes("ordem > new.ordem"));
  // Sem contato, não enfileira (não é erro).
  assert.ok(sqlFase5.includes("'sem_contato'"));
  void sqlFase5SemAcentos;
});
