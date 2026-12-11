import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  FEATURE_ENTREGAS_ROTAS,
  FEATURE_LABELS,
  isFeaturePermission,
  temPermissao,
} from "../src/lib/permissoes.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sqlPermissao = readFileSync(
  join(root, "supabase/migrations/20261211130000_fase3_permissao_individual_entregas.sql"),
  "utf8",
);

test("permissão de Entregas e Rotas é uma feature nomeada, não um papel", () => {
  assert.equal(FEATURE_ENTREGAS_ROTAS, "entregas_rotas");
  assert.equal(FEATURE_LABELS[FEATURE_ENTREGAS_ROTAS], "Entregas e Rotas");
  assert.equal(isFeaturePermission("entregas_rotas"), true);
  assert.equal(isFeaturePermission("admin"), false);
  assert.equal(isFeaturePermission("especial"), false);
});

test("temPermissao só aceita a concessão individual exata", () => {
  assert.equal(temPermissao([], FEATURE_ENTREGAS_ROTAS), false);
  assert.equal(
    temPermissao([{ user_id: "u1", feature: "entregas_rotas" }], FEATURE_ENTREGAS_ROTAS),
    true,
  );
  assert.equal(
    temPermissao([{ user_id: "u1", feature: "outra_coisa" }], FEATURE_ENTREGAS_ROTAS),
    false,
  );
});

test("SQL da permissão: função security definer + tabela com unique por usuário", () => {
  assert.match(sqlPermissao, /create or replace function public\.has_feature_permission/);
  assert.match(sqlPermissao, /security definer/);
  assert.match(sqlPermissao, /is_aprovado\(_user_id\)/);
  assert.match(sqlPermissao, /unique \(user_id, feature\)/);
  assert.match(sqlPermissao, /revoke execute on function public\.has_feature_permission.*from public, anon/);
});

test("SQL da permissão: motoristas/entregas exigem a permissão, nada aberto para anon", () => {
  assert.match(sqlPermissao, /Permissao gerencia motoristas/);
  assert.match(sqlPermissao, /Permissao gerencia entregas/);
  assert.match(sqlPermissao, /has_feature_permission\(auth\.uid\(\), 'entregas_rotas'\)/);
  assert.doesNotMatch(sqlPermissao, /to anon/);
  // A concessão é gerenciada só por admin.
  assert.match(sqlPermissao, /Admin gerencia permissoes/);
  assert.match(sqlPermissao, /has_role\(auth\.uid\(\), 'admin'\)/);
});

test("SQL da permissão: usuário vê só a própria concessão", () => {
  assert.match(sqlPermissao, /Usuario ve propria permissao/);
  assert.match(sqlPermissao, /user_id = auth\.uid\(\)/);
});
