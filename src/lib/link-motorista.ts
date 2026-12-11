// Helpers da Fase 4 (link do motorista + canhoto).
//
// O token é gerado no navegador de quem cria o link (32 bytes aleatórios,
// base64url) e NUNCA vai ao banco em claro: só o hash SHA-256 dele é
// enviado à RPC gerar_link_motorista. O link completo é mostrado uma única
// vez na tela de Entregas — depois disso, só quem tem o link o conhece.
// Quem tiver o link age como o motorista: trate como senha.

export const TAMANHO_MAX_CANHOTO_BYTES = 10 * 1024 * 1024; // 10 MB, igual ao bucket
export const TIPOS_CANHOTO_ACEITOS = ["image/jpeg", "image/png", "image/webp"];
export const BUCKET_CANHOTOS = "canhotos";

/** Gera um token aleatório longo (32 bytes, base64url, ~43 caracteres). */
export function gerarTokenViagem(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** SHA-256 em hex (minúsculo) do token — é isto que vai ao banco. */
export async function hashTokenViagem(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** URL pública da viagem, a partir da origem do site + token. */
export function montarLinkViagem(origem: string, token: string): string {
  return `${origem.replace(/\/$/, "")}/entrega/${token}`;
}

/** Texto do WhatsApp com o link da viagem (vai montado para a fila). */
export function montarMensagemLinkMotorista(
  link: string,
  numeroCarga: string,
  nomeMotorista: string,
): string {
  return [
    "🚛 *Link da viagem — CargoQuest*",
    "",
    `Olá, ${nomeMotorista}! Aqui está o link da viagem da carga ${numeroCarga}:`,
    link,
    "",
    "Abra o link no celular para ver as entregas na ordem, abrir a rota no mapa e concluir cada entrega com a foto do canhoto.",
    "",
    "Este link é pessoal: não compartilhe com outras pessoas.",
  ].join("\n");
}

/** Caminho do canhoto no bucket: sempre dentro da pasta da carga. */
export function caminhoCanhoto(cargaId: string, entregaId: string, nomeArquivo: string): string {
  const seguro = nomeArquivo.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "canhoto.jpg";
  return `${cargaId}/${entregaId}/${Date.now()}-${seguro}`;
}

export interface ArquivoCanhoto {
  type: string;
  size: number;
}

/** Valida a foto do canhoto antes do upload (tipo e tamanho do bucket). */
export function validarArquivoCanhoto(arquivo: ArquivoCanhoto): string | null {
  if (!TIPOS_CANHOTO_ACEITOS.includes(arquivo.type)) {
    return "A foto do canhoto precisa ser JPG, PNG ou WebP.";
  }
  if (arquivo.size > TAMANHO_MAX_CANHOTO_BYTES) {
    return "A foto do canhoto precisa ter no máximo 10 MB.";
  }
  if (arquivo.size <= 0) {
    return "O arquivo da foto está vazio.";
  }
  return null;
}

/** Coordenadas da conclusão: as duas juntas ou nenhuma (sem permissão). */
export function validarCoordenadasConclusao(
  latitude: number | null,
  longitude: number | null,
): string | null {
  if (latitude == null && longitude == null) return null;
  if (latitude == null || longitude == null) {
    return "Informe latitude e longitude juntas, ou nenhuma das duas.";
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return "Latitude inválida.";
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return "Longitude inválida.";
  }
  return null;
}

/** Link de rota para o app de mapas do celular (Google Maps, destino). */
export function montarLinkRotaApp(
  latitude: number | null,
  longitude: number | null,
): string | null {
  if (latitude == null || longitude == null) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

/** Formata expiração do link para exibição. */
export function formatarExpiracao(expiraEm: string | null): string {
  if (!expiraEm) return "—";
  return new Date(expiraEm).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
