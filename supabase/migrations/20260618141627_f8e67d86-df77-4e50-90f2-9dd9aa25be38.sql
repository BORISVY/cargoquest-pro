
drop policy if exists "Aprovados inserem historico" on public.carga_history;
create policy "Editores inserem historico proprio"
  on public.carga_history
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.can_edit_cargas(auth.uid())
  );

drop policy if exists "Autenticados inserem auditoria" on public.audit_log;
create policy "Usuarios inserem auditoria propria"
  on public.audit_log
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Autenticados criam notificacoes" on public.notifications;
create policy "Usuarios criam notificacoes proprias"
  on public.notifications
  for insert
  to authenticated
  with check (
    para_admin = false
    and para_user = auth.uid()
  );

create or replace function public.notify_admins(
  _tipo text,
  _titulo text,
  _mensagem text,
  _payload jsonb default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if not public.can_edit_cargas(auth.uid()) then
    raise exception 'not authorized';
  end if;
  insert into public.notifications (tipo, titulo, mensagem, para_admin, payload)
  values (_tipo, _titulo, _mensagem, true, _payload);
end;
$$;

revoke all on function public.notify_admins(text, text, text, jsonb) from public, anon;
grant execute on function public.notify_admins(text, text, text, jsonb) to authenticated;
