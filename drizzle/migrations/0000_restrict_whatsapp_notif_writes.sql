DROP POLICY IF EXISTS "Sistema insere notificacoes" ON public.notificacoes_whatsapp_carga;
DROP POLICY IF EXISTS "Sistema atualiza notificacoes" ON public.notificacoes_whatsapp_carga;
CREATE POLICY "Editores inserem notificacoes" ON public.notificacoes_whatsapp_carga
  FOR INSERT TO authenticated WITH CHECK ((select public.can_edit_cargas((select auth.uid()))));
CREATE POLICY "Editores atualizam notificacoes" ON public.notificacoes_whatsapp_carga
  FOR UPDATE TO authenticated USING ((select public.can_edit_cargas((select auth.uid())))) WITH CHECK ((select public.can_edit_cargas((select auth.uid()))));