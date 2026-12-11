-- Regression: unrestricted public/authenticated access must not override role checks.
SELECT
  NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND (
        policyname IN (
          'Worker atualizar notificacoes', 'Worker ler notificacoes',
          'Worker atualizar pendentes', 'Worker ler pendentes'
        )
        OR (cmd IN ('SELECT', 'UPDATE', 'ALL') AND qual = 'true')
      )
  ) AS unrestricted_rules_removed,
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND policyname = 'Aprovados veem notificacoes'
      AND cmd = 'SELECT'
      AND roles = ARRAY['authenticated']::name[]
      AND qual = 'is_aprovado(auth.uid())'
  ) AS approved_read_access_preserved,
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND policyname = 'Editores atualizam notificacoes'
      AND cmd = 'UPDATE'
      AND roles = ARRAY['authenticated']::name[]
      AND qual LIKE '%can_edit_cargas%'
      AND with_check LIKE '%can_edit_cargas%'
  ) AS editor_update_access_preserved,
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notificacoes_whatsapp_carga'
      AND policyname = 'Editores inserem notificacoes'
      AND cmd = 'INSERT'
      AND roles = ARRAY['authenticated']::name[]
      AND with_check LIKE '%can_edit_cargas%'
  ) AS editor_insert_access_preserved;