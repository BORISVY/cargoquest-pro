
-- Admin pode gerenciar papéis (faltavam policies de insert/update/delete)
create policy "Admins inserem roles" on public.user_roles
  for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins atualizam roles" on public.user_roles
  for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins excluem roles" on public.user_roles
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- WITH CHECK na policy admin de profiles para evitar takeover
drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile" on public.profiles
  for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Realtime para notificações
alter table public.notifications replica identity full;
do $$ begin
  perform 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications';
  if not found then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end $$;
