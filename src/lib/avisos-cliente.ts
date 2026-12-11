// Helpers da Fase 5 (avisos ao cliente + monitoramento).
//
// Os 3 avisos ao cliente usam a mesma fila de WhatsApp das fases
// anteriores (só enfileiramos — o worker do servidor envia) e os mesmos
// templates editáveis da tabela whatsapp_templates (Fase 1):
//   cliente_inicio   — carga entra em em_rota: avisa TODOS os clientes da
//                       carga (um aviso por entrega, com contato).
//   cliente_proximo  — uma entrega é concluída: avisa o cliente da PRÓXIMA
//                       entrega pendente da rota ("você é o próximo").
//   cliente_entregue — uma entrega é concluída: avisa o cliente DAQUELA
//                       entrega ("entrega realizada").
//
// Idempotência: cada aviso tem uma chave única
//   <evento>:<carga_id>:<entrega_id>
// e o banco ignora a segunda tentativa (unique index + on conflict do
// nothing). Reenvio manual continua sendo pelo histórico do WhatsApp.
//
// Sem rastreio contínuo: a "posição do motorista" no mapa é a da última
// entrega concluída (coordenadas da conclusão, se ele permitiu, ou as
// coordenadas da parada) — nunca uma posição ao vivo.

import { renderTemplate } from "./whatsapp.ts";

export const EVENTO_CLIENTE_INICIO = "cliente_inicio";
export const EVENTO_CLIENTE_PROXIMO = "cliente_proximo";
export const EVENTO_CLIENTE_ENTREGUE = "cliente_entregue";

export const EVENTOS_CLIENTE = [
  EVENTO_CLIENTE_INICIO,
  EVENTO_CLIENTE_PROXIMO,
  EVENTO_CLIENTE_ENTREGUE,
] as const;

export type EventoCliente = (typeof EVENTOS_CLIENTE)[number];

export const TITULOS_EVENTO_CLIENTE: Record<EventoCliente, string> = {
  cliente_inicio: "Cliente — início do percurso",
  cliente_proximo: "Cliente — você é o próximo",
  cliente_entregue: "Cliente — entrega realizada",
};

export const TEMPLATE_PADRAO_CLIENTE_INICIO = [
  "🚛 *Sua entrega está a caminho!*",
  "",
  "Olá, {{cliente}}! A carga {{numero_carga}} saiu para entrega.",
  "🚚 Motorista: {{motorista}}",
  "📍 Seu endereço: {{endereco}} — {{cidade}}/{{estado}}",
  "",
  "Você receberá outro aviso quando o motorista estiver chegando aí.",
  "",
  "Este aviso foi enviado automaticamente pelo sistema de cargas.",
].join("\n");

export const TEMPLATE_PADRAO_CLIENTE_PROXIMO = [
  "🚛 *Estamos chegando!*",
  "",
  "Olá, {{cliente}}! O motorista {{motorista}} concluiu a entrega anterior e você é o próximo da rota da carga {{numero_carga}}.",
  "📍 Seu endereço: {{endereco}} — {{cidade}}/{{estado}}",
  "⏱ Previsão: cerca de {{tempo_estimado}} a partir da última entrega.",
  "",
  "Por favor, deixe alguém disponível para receber.",
  "",
  "Este aviso foi enviado automaticamente pelo sistema de cargas.",
].join("\n");

export const TEMPLATE_PADRAO_CLIENTE_ENTREGUE = [
  "✅ *Entrega realizada!*",
  "",
  "Olá, {{cliente}}! Sua entrega da carga {{numero_carga}} foi concluída em {{data_hora}}.",
  "📍 Endereço: {{endereco}} — {{cidade}}/{{estado}}",
  "",
  "Obrigado pela preferência!",
].join("\n");

export const TEMPLATES_PADRAO_CLIENTE: Record<EventoCliente, string> = {
  cliente_inicio: TEMPLATE_PADRAO_CLIENTE_INICIO,
  cliente_proximo: TEMPLATE_PADRAO_CLIENTE_PROXIMO,
  cliente_entregue: TEMPLATE_PADRAO_CLIENTE_ENTREGUE,
};

export interface ValoresMensagemCliente {
  cliente: string;
  numero_carga: string;
  motorista: string;
  endereco: string;
  cidade: string;
  estado: string;
  data_hora: string;
  /** Ex.: "45 min" — estimativa do trecho até esta parada. */
  tempo_estimado: string;
  ordem: string;
  total_paradas: string;
}

/** Monta a mensagem do aviso a partir do texto do template. */
export function montarMensagemCliente(
  evento: EventoCliente,
  textoTemplate: string,
  valores: ValoresMensagemCliente,
): string {
  return renderTemplate(textoTemplate, { ...valores });
}

/** Chave de idempotência: um aviso por evento + carga + entrega. */
export function chaveIdempotenciaAviso(
  evento: EventoCliente,
  cargaId: string,
  entregaId: string,
): string {
  return `${evento}:${cargaId}:${entregaId}`;
}

export interface EntregaResumo {
  id: string;
  carga_id: string;
  ordem: number;
  cliente: string;
  latitude: number | null;
  longitude: number | null;
  status: string;
  concluida_em: string | null;
  conclusao_latitude: number | null;
  conclusao_longitude: number | null;
  tempo_minutos: number | null;
  distancia_km: number | null;
}

/** Próxima entrega pendente da rota, depois da entrega concluída. */
export function proximaEntrega(
  entregas: EntregaResumo[],
  entregaConcluida: EntregaResumo,
): EntregaResumo | null {
  const pendentes = entregas
    .filter((e) => e.status !== "concluida" && e.ordem > entregaConcluida.ordem)
    .sort((a, b) => a.ordem - b.ordem);
  return pendentes[0] ?? null;
}

export interface PosicaoMotorista {
  latitude: number;
  longitude: number;
  /** Entrega onde o motorista foi visto por último (concluída). */
  entregaId: string;
  cliente: string;
  concluida_em: string | null;
  /** true quando a posição veio da conclusão (GPS do celular); false quando
   *  é só o endereço cadastrado da parada (sem permissão de localização). */
  veioDaConclusao: boolean;
}

/**
 * Última posição conhecida do motorista: a entrega concluída mais recente
 * (por concluida_em, desempatando por ordem). Prefere as coordenadas da
 * conclusão (GPS, quando permitido); sem elas, usa as coordenadas da
 * parada. Sem nenhuma entrega concluída com coordenadas, retorna null.
 */
export function posicaoMotorista(entregas: EntregaResumo[]): PosicaoMotorista | null {
  const concluidas = entregas
    .filter((e) => e.status === "concluida")
    .sort((a, b) => {
      const ta = a.concluida_em ? Date.parse(a.concluida_em) : 0;
      const tb = b.concluida_em ? Date.parse(b.concluida_em) : 0;
      return tb - ta || b.ordem - a.ordem;
    });
  for (const e of concluidas) {
    if (e.conclusao_latitude != null && e.conclusao_longitude != null) {
      return {
        latitude: e.conclusao_latitude,
        longitude: e.conclusao_longitude,
        entregaId: e.id,
        cliente: e.cliente,
        concluida_em: e.concluida_em,
        veioDaConclusao: true,
      };
    }
    if (e.latitude != null && e.longitude != null) {
      return {
        latitude: e.latitude,
        longitude: e.longitude,
        entregaId: e.id,
        cliente: e.cliente,
        concluida_em: e.concluida_em,
        veioDaConclusao: false,
      };
    }
  }
  return null;
}

/** Soma dos tempos estimados das entregas ainda pendentes (minutos). */
export function tempoRestanteMinutos(entregas: EntregaResumo[]): number {
  return entregas
    .filter((e) => e.status !== "concluida")
    .reduce((s, e) => s + (e.tempo_minutos ?? 0), 0);
}

export interface ResumoCargaEmRota {
  concluidas: number;
  pendentes: number;
  total: number;
  proxima: EntregaResumo | null;
  posicao: PosicaoMotorista | null;
  tempoRestante: number;
}

export function resumoCargaEmRota(entregas: EntregaResumo[]): ResumoCargaEmRota {
  const concluidas = entregas.filter((e) => e.status === "concluida");
  const pendentes = entregas
    .filter((e) => e.status !== "concluida")
    .sort((a, b) => a.ordem - b.ordem);
  return {
    concluidas: concluidas.length,
    pendentes: pendentes.length,
    total: entregas.length,
    proxima: pendentes[0] ?? null,
    posicao: posicaoMotorista(entregas),
    tempoRestante: tempoRestanteMinutos(entregas),
  };
}
