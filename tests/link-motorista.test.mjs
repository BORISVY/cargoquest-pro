import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  BUCKET_CANHOTOS,
  TAMANHO_MAX_CANHOTO_BYTES,
  caminhoCanhoto,
  formatarExpiracao,
  gerarTokenViagem,
  hashTokenViagem,
  montarLinkRotaApp,
  montarLinkViagem,
  montarMensagemLinkMotorista,
  validarArquivoCanhoto,
  validarCoordenadasConclusao,
} from "../src/lib/link-motorista.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sqlFase4 = readFileSync(
  join(root, "supabase/migrations/20261211140000_fase4_link_motorista.sql"),
  "utf8",
);

test("token da viagem: 32 bytes em base64url, único a cada geração", () => {
  const tokens = new Set(Array.from({ length: 100 }, () => gerarTokenViagem()));
  assert.equal(tokens.size, 100);
  for (const t of tokens) {
    assert.equal(t.length, 43);
    assert.match(t, /^[A-Za-z0-9_-]{43}$/);
  }
});

test("hash do token: SHA-256 em hex, determinístico, nunca é o token", async () => {
  const token = gerarTokenViagem();
  const h1 = await hashTokenViagem(token);
  const h2 = await hashTokenViagem(token);
  assert.equal(h1, h2);
  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.notEqual(h1, token);
  const outro = await hashTokenViagem(gerarTokenViagem());
  assert.notEqual(outro, h1);
});

test("link da viagem usa a origem do site e o token, sem barra dupla", () => {
  assert.equal(
    montarLinkViagem("https://app.exemplo.com.br/", "abc123TOKEN"),
    "https://app.exemplo.com.br/entrega/abc123TOKEN",
  );
  assert.equal(
    montarLinkViagem("https://app.exemplo.com.br", "abc123TOKEN"),
    "https://app.exemplo.com.br/entrega/abc123TOKEN",
  );
});

test("mensagem do link contém URL, número da carga e nome do motorista", () => {
  const msg = montarMensagemLinkMotorista(
    "https://app.exemplo.com.br/entrega/abc123",
    "1234",
    "José Silva",
  );
  assert.match(msg, /https:\/\/app\.exemplo\.com\.br\/entrega\/abc123/);
  assert.match(msg, /1234/);
  assert.match(msg, /José Silva/);
  assert.match(msg, /não compartilhe/i);
});

test("caminho do canhoto fica dentro da pasta da carga e sanitiza o nome", () => {
  const p = caminhoCanhoto("carga-1", "entrega-2", "foto do canhoto (1).JPG");
  assert.ok(p.startsWith("carga-1/entrega-2/"));
  assert.doesNotMatch(p, /[ ()]/);
  assert.match(p, /\.JPG$/);
});

test("foto do canhoto: aceita JPG/PNG/WebP até 10 MB, recusa o resto", () => {
  assert.equal(TAMANHO_MAX_CANHOTO_BYTES, 10 * 1024 * 1024);
  assert.equal(validarArquivoCanhoto({ type: "image/jpeg", size: 5 * 1024 * 1024 }), null);
  assert.equal(validarArquivoCanhoto({ type: "image/png", size: 1024 }), null);
  assert.match(
    validarArquivoCanhoto({ type: "application/pdf", size: 1024 }) ?? "",
    /JPG, PNG ou WebP/,
  );
  assert.match(
    validarArquivoCanhoto({ type: "image/jpeg", size: 11 * 1024 * 1024 }) ?? "",
    /10 MB/,
  );
  assert.match(validarArquivoCanhoto({ type: "image/jpeg", size: 0 }) ?? "", /vazio/);
});

test("coordenadas da conclusão: as duas juntas ou nenhuma", () => {
  assert.equal(validarCoordenadasConclusao(null, null), null);
  assert.equal(validarCoordenadasConclusao(-23.5, -46.6), null);
  assert.match(validarCoordenadasConclusao(-23.5, null) ?? "", /juntas/);
  assert.match(validarCoordenadasConclusao(91, -46) ?? "", /inválida/);
  assert.match(validarCoordenadasConclusao(-23, 181) ?? "", /inválida/);
});

test("link de rota no app de mapas só existe com coordenadas", () => {
  assert.equal(montarLinkRotaApp(null, null), null);
  assert.equal(
    montarLinkRotaApp(-23.5, -46.6),
    "https://www.google.com/maps/dir/?api=1&destination=-23.5,-46.6",
  );
});

test("formata expiração em pt-BR", () => {
  assert.equal(formatarExpiracao(null), "—");
  assert.match(formatarExpiracao("2026-12-18T10:00:00Z"), /18\/12\/2026/);
});

test("SQL Fase 4: token guardado só como hash, um link ativo por carga", () => {
  assert.match(sqlFase4, /create extension if not exists pgcrypto/);
  assert.match(sqlFase4, /token_hash text not null unique/);
  assert.match(sqlFase4, /unique \(user_id, feature\)|carga_id uuid not null unique/);
  assert.match(sqlFase4, /encode\(digest\(convert_to\(_token, 'UTF8'\), 'sha256'\), 'hex'\)/);
  // digest() do pgcrypto recebe bytea: token convertido para UTF-8
  // (mesmos bytes do TextEncoder do navegador) e o search_path da
  // viagem_por_token inclui 'extensions', caso o pgcrypto esteja
  // instalado nesse schema (padrão do Supabase).
  assert.match(sqlFase4, /viagem_por_token\(_token text\)[\s\S]*?search_path = public, extensions/);
  assert.match(sqlFase4, /expira_em timestamptz not null default \(now\(\) \+ interval '30 days'\)/);
  assert.doesNotMatch(sqlFase4, /token text not null/);
});

test("SQL Fase 4: RPCs security definer; anon só nas 3 públicas", () => {
  for (const fn of [
    "gerar_link_motorista",
    "revogar_link_motorista",
    "enfileirar_link_motorista",
    "validar_link_motorista",
    "iniciar_percurso_motorista",
    "concluir_entrega_motorista",
  ]) {
    assert.match(sqlFase4, new RegExp(`function public\\.${fn}\\(`));
  }
  assert.match(sqlFase4, /security definer/g);
  // Internas: revoke de anon.
  assert.match(
    sqlFase4,
    /revoke execute on function public\.gerar_link_motorista.*from public, anon/,
  );
  assert.match(
    sqlFase4,
    /revoke execute on function public\.revogar_link_motorista.*from public, anon/,
  );
  assert.match(
    sqlFase4,
    /revoke execute on function public\.enfileirar_link_motorista.*from public, anon/,
  );
  // Públicas: grant explícito a anon.
  assert.match(
    sqlFase4,
    /grant execute on function public\.validar_link_motorista\(text\) to anon, authenticated/,
  );
  assert.match(
    sqlFase4,
    /grant execute on function public\.iniciar_percurso_motorista\(text\) to anon, authenticated/,
  );
  assert.match(
    sqlFase4,
    /grant execute on function public\.concluir_entrega_motorista\(text, uuid, text, double precision, double precision\) to anon, authenticated/,
  );
});

test("SQL Fase 4: nada aberto para anon nas tabelas; bucket privado", () => {
  assert.match(
    sqlFase4,
    /insert into storage\.buckets \(id, name, public, file_size_limit, allowed_mime_types\)/,
  );
  assert.match(sqlFase4, /'canhotos', 'canhotos', false, 10485760/);
  assert.match(sqlFase4, /create policy "Motorista envia canhoto" on storage\.objects/);
  assert.match(sqlFase4, /for insert to anon/);
  assert.match(sqlFase4, /create policy "Permissao ve canhotos" on storage\.objects/);
  assert.doesNotMatch(sqlFase4, /for select to anon/);
  assert.doesNotMatch(sqlFase4, /for all to anon/);
  // Viagens exigem a permissão individual de Entregas.
  assert.match(sqlFase4, /has_feature_permission\(auth\.uid\(\), 'entregas_rotas'\)/);
});

test("SQL Fase 4: conclusão exige canhoto na pasta da carga e finaliza a carga", () => {
  assert.match(sqlFase4, /canhoto_obrigatorio/);
  assert.match(sqlFase4, /canhoto_invalido/);
  assert.match(sqlFase4, /canhoto_nao_encontrado/);
  assert.match(sqlFase4, /storage\.objects/);
  assert.match(sqlFase4, /update public\.cargas set status = 'finalizada'/);
  assert.match(sqlFase4, /evento = 'link_motorista'/);
});

test("bucket de canhotos é o mesmo usado no upload da tela pública", () => {
  assert.equal(BUCKET_CANHOTOS, "canhotos");
  assert.match(sqlFase4, /bucket_id = 'canhotos'/);
});
