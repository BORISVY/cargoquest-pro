import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TEMPLATE_PADRAO_CARGA_CARREGADA,
  formatarNumeroWhatsapp,
  normalizarNumeroWhatsapp,
  renderTemplate,
  templateExemplo,
} from "../src/lib/whatsapp.ts";

test("template padrão renderiza igual ao texto fixo atual do worker", () => {
  const texto = renderTemplate(TEMPLATE_PADRAO_CARGA_CARREGADA, {
    data_hora: "10/12/2026, 17:21",
    motorista: "José Silva",
    regiao: "SP",
    metros_cubicos: "42.5",
  });
  assert.equal(
    texto,
    [
      "🚛 *Carga Carregada*",
      "",
      "📅 Data/Hora: 10/12/2026, 17:21",
      "🚚 Motorista: José Silva",
      "📍 Região de entrega: SP",
      "📦 Metragem cúbica: 42.5 m³",
      "",
      "Este aviso foi enviado automaticamente pelo sistema de cargas.",
    ].join("\n"),
  );
});

test("variável desconhecida fica como está e prévia usa exemplos", () => {
  assert.equal(
    renderTemplate("Oi {{nome}} {{motorista}}", { motorista: "Ana" }),
    "Oi {{nome}} Ana",
  );
  assert.match(templateExemplo("Motorista: {{motorista}}"), /Motorista: José Silva/);
});

test("normaliza números brasileiros para o formato do GOWA", () => {
  assert.equal(normalizarNumeroWhatsapp("(11) 99999-9999"), "5511999999999");
  assert.equal(normalizarNumeroWhatsapp("11 99999-9999"), "5511999999999");
  assert.equal(normalizarNumeroWhatsapp("+55 11 99999-9999"), "5511999999999");
  assert.equal(normalizarNumeroWhatsapp("(11) 3333-4444"), "551133334444");
  assert.equal(normalizarNumeroWhatsapp("99999-9999"), null);
  assert.equal(normalizarNumeroWhatsapp("(01) 99999-9999"), null);
  assert.equal(normalizarNumeroWhatsapp("(11) 89999-9999"), null);
  assert.equal(normalizarNumeroWhatsapp(""), null);
});

test("formata número para exibição", () => {
  assert.equal(formatarNumeroWhatsapp("5511999999999"), "+55 (11) 99999-9999");
  assert.equal(formatarNumeroWhatsapp("551133334444"), "+55 (11) 3333-4444");
});
