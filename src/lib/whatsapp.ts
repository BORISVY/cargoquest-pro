// Helpers da tela de WhatsApp (Fase 1): template da mensagem e telefones.
// O texto padrão abaixo é EXATAMENTE o que o worker atual monta no código;
// ele vira o seed da tabela whatsapp_templates na migration da Fase 1.

export const TEMPLATE_CHAVE_CARGA_CARREGADA = "carga_carregada";

// Avisos ao cliente (Fase 5): chaves e títulos da tabela whatsapp_templates.
export const TEMPLATE_CHAVE_CLIENTE_INICIO = "cliente_inicio";
export const TEMPLATE_CHAVE_CLIENTE_PROXIMO = "cliente_proximo";
export const TEMPLATE_CHAVE_CLIENTE_ENTREGUE = "cliente_entregue";

export const TEMPLATES_WHATSAPP: { chave: string; titulo: string }[] = [
  { chave: TEMPLATE_CHAVE_CARGA_CARREGADA, titulo: "Carga carregada" },
  { chave: TEMPLATE_CHAVE_CLIENTE_INICIO, titulo: "Cliente — início do percurso" },
  { chave: TEMPLATE_CHAVE_CLIENTE_PROXIMO, titulo: "Cliente — você é o próximo" },
  { chave: TEMPLATE_CHAVE_CLIENTE_ENTREGUE, titulo: "Cliente — entrega realizada" },
];

export const TEMPLATE_PADRAO_CARGA_CARREGADA = [
  "🚛 *Carga Carregada*",
  "",
  "📅 Data/Hora: {{data_hora}}",
  "🚚 Motorista: {{motorista}}",
  "📍 Região de entrega: {{regiao}}",
  "📦 Metragem cúbica: {{metros_cubicos}} m³",
  "",
  "Este aviso foi enviado automaticamente pelo sistema de cargas.",
].join("\n");

// Textos padrão dos avisos ao cliente (Fase 5) — idênticos ao seed do SQL.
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

export const TEMPLATES_PADRAO: Record<string, string> = {
  [TEMPLATE_CHAVE_CARGA_CARREGADA]: TEMPLATE_PADRAO_CARGA_CARREGADA,
  [TEMPLATE_CHAVE_CLIENTE_INICIO]: TEMPLATE_PADRAO_CLIENTE_INICIO,
  [TEMPLATE_CHAVE_CLIENTE_PROXIMO]: TEMPLATE_PADRAO_CLIENTE_PROXIMO,
  [TEMPLATE_CHAVE_CLIENTE_ENTREGUE]: TEMPLATE_PADRAO_CLIENTE_ENTREGUE,
};

export interface TemplateVariavel {
  chave: string;
  rotulo: string;
  exemplo: string;
}

export const TEMPLATE_VARIAVEIS: TemplateVariavel[] = [
  { chave: "data_hora", rotulo: "Data/Hora", exemplo: "10/12/2026, 17:21" },
  { chave: "numero_carga", rotulo: "Nº da carga", exemplo: "1234" },
  { chave: "motorista", rotulo: "Motorista", exemplo: "José Silva" },
  { chave: "regiao", rotulo: "Região (UF destino)", exemplo: "SP" },
  { chave: "cidade_destino", rotulo: "Cidade destino", exemplo: "São José do Rio Preto" },
  { chave: "estado_destino", rotulo: "Estado destino", exemplo: "SP" },
  { chave: "metros_cubicos", rotulo: "Metragem cúbica", exemplo: "42.5" },
  // Variáveis dos avisos ao cliente (Fase 5).
  { chave: "cliente", rotulo: "Cliente", exemplo: "Construtora Alfa" },
  { chave: "endereco", rotulo: "Endereço da entrega", exemplo: "Rua das Flores, 123" },
  { chave: "cidade", rotulo: "Cidade da entrega", exemplo: "São José do Rio Preto" },
  { chave: "estado", rotulo: "UF da entrega", exemplo: "SP" },
  { chave: "tempo_estimado", rotulo: "Tempo estimado", exemplo: "45 min" },
  { chave: "ordem", rotulo: "Ordem da parada", exemplo: "2" },
  { chave: "total_paradas", rotulo: "Total de paradas", exemplo: "5" },
];

/** Substitui {{variavel}} pelos valores; variável desconhecida fica como está. */
export function renderTemplate(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (trecho, chave: string) =>
    chave in valores ? valores[chave] : trecho,
  );
}

export function templateExemplo(texto: string): string {
  const valores: Record<string, string> = {};
  for (const v of TEMPLATE_VARIAVEIS) valores[v.chave] = v.exemplo;
  return renderTemplate(texto, valores);
}

/**
 * Normaliza para o formato que o GOWA espera: só dígitos, com DDI.
 * Aceita "(11) 99999-9999", "11 99999-9999" ou "5511999999999".
 * Retorna null se não parecer um número brasileiro válido.
 */
export function normalizarNumeroWhatsapp(entrada: string): string | null {
  const digitos = entrada.replace(/\D/g, "");
  const comDdi = digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
  if (comDdi.length !== 12 && comDdi.length !== 13) return null;
  if (!comDdi.startsWith("55")) return null;
  const ddd = comDdi.slice(2, 4);
  if (ddd.startsWith("0")) return null;
  // Celular (13 dígitos) precisa começar com 9 depois do DDD.
  if (comDdi.length === 13 && comDdi[4] !== "9") return null;
  return comDdi;
}

export function formatarNumeroWhatsapp(numero: string): string {
  const digitos = numero.replace(/\D/g, "");
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) {
    const ddd = digitos.slice(2, 4);
    const resto = digitos.slice(4);
    const meio = resto.length === 9 ? resto.slice(0, 5) : resto.slice(0, 4);
    const fim = resto.length === 9 ? resto.slice(5) : resto.slice(4);
    return `+55 (${ddd}) ${meio}-${fim}`;
  }
  return numero;
}
