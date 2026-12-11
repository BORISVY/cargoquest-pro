// Helpers da tela de WhatsApp (Fase 1): template da mensagem e telefones.
// O texto padrão abaixo é EXATAMENTE o que o worker atual monta no código;
// ele vira o seed da tabela whatsapp_templates na migration da Fase 1.

export const TEMPLATE_CHAVE_CARGA_CARREGADA = "carga_carregada";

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
