// Map Supabase / Postgres errors to safe, user-friendly Portuguese messages.
// Avoids leaking constraint/table/column names to the UI. Original details are
// kept in the browser console for debugging by the developer.

type AnyError = { code?: string; message?: string } | null | undefined;

export function friendlyDbError(error: AnyError, fallback = "Não foi possível concluir a operação. Tente novamente."): string {
  if (!error) return fallback;
  // Log original for developers; never show to end users.
  if (typeof console !== "undefined") console.error("[db]", error);

  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();

  // Postgres SQLSTATE codes
  switch (code) {
    case "23505": return "Já existe um registro com esses dados.";
    case "23503": return "Operação inválida: registro relacionado não encontrado.";
    case "23502": return "Preencha todos os campos obrigatórios.";
    case "23514": return "Os dados informados não atendem às regras de validação.";
    case "22001": return "Um dos campos excede o tamanho permitido.";
    case "22P02": return "Formato de dado inválido.";
    case "42501": case "PGRST301": return "Você não tem permissão para realizar esta ação.";
    case "PGRST116": return "Registro não encontrado.";
  }

  // Auth-specific signals
  if (code === "weak_password" || msg.includes("weak") && msg.includes("password") || msg.includes("pwned")) {
    return "Esta senha é muito comum ou já apareceu em vazamentos públicos. Escolha uma senha mais forte (combine letras maiúsculas, minúsculas, números e símbolos).";
  }
  if (msg.includes("invalid login") || msg.includes("invalid credentials")) return "E-mail ou senha incorretos.";
  if (msg.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar.";
  if (msg.includes("user already registered") || msg.includes("already registered")) return "Este e-mail já está cadastrado.";
  if (msg.includes("password should be") || msg.includes("password is too short")) return "Senha muito curta. Use ao menos 6 caracteres.";
  if (msg.includes("signup") && msg.includes("disabled")) return "Cadastros estão temporariamente desativados.";
  if (msg.includes("rate limit")) return "Muitas tentativas. Aguarde alguns instantes e tente novamente.";
  if (msg.includes("network")) return "Falha de conexão. Verifique sua internet.";

  return fallback;
}
