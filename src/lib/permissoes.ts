/**
 * Permissões individuais por funcionalidade (Fase 3, ajuste de 2026-12-11).
 *
 * Diferente dos papéis (admin/especial/padrão), que valem para o sistema
 * inteiro, estas permissões são concedidas por usuário e por funcionalidade
 * — hoje só existe 'entregas_rotas'. A concessão é feita por um admin na
 * tela /app/permissoes e vale também no banco (RLS), não só na interface.
 */

export const FEATURE_ENTREGAS_ROTAS = "entregas_rotas" as const;

export const FEATURES = [FEATURE_ENTREGAS_ROTAS] as const;

export type FeaturePermission = (typeof FEATURES)[number];

export const FEATURE_LABELS: Record<FeaturePermission, string> = {
  entregas_rotas: "Entregas e Rotas",
};

export function isFeaturePermission(value: string): value is FeaturePermission {
  return (FEATURES as readonly string[]).includes(value);
}

/** Linha da tabela user_feature_permissions, como vem do Supabase. */
export type UserFeaturePermissionRow = {
  user_id: string;
  feature: string;
};

/** O usuário tem a permissão individual para a funcionalidade? */
export function temPermissao(
  permissoes: UserFeaturePermissionRow[],
  feature: FeaturePermission,
): boolean {
  return permissoes.some((p) => p.feature === feature);
}
