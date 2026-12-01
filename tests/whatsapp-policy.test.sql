-- Regression: unrestricted authenticated access must not override role checks.
SELECT
  NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND policyname IN ('Worker atualizar notificacoes', 'Worker ler notificacoes')
  ) AS unrestricted_authenticated_rules_removed,
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND policyname = 'Aprovados veem notificacoes'
      AND cmd = 'SELECT'
      AND qual = 'is_aprovado(auth.uid())'
  ) AS approved_read_access_preserved,
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND policyname = 'Editores atualizam notificacoes'
      AND cmd = 'UPDATE'
      AND qual LIKE '%can_edit_cargas%'
      AND with_check LIKE '%can_edit_cargas%'
  ) AS_editor_update_access_preserved;