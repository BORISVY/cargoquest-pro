
-- =========== ENUMS ===========
create type public.app_role as enum ('admin', 'especial', 'padrao');
create type public.user_status as enum ('pendente', 'aprovado', 'rejeitado');
create type public.carga_status as enum ('aberta', 'fechada');

-- =========== PROFILES ===========
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null,
  status public.user_status not null default 'pendente',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- =========== USER ROLES ===========
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique(user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

-- =========== SECURITY DEFINER HELPERS ===========
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_aprovado(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = _user_id and status = 'aprovado')
$$;

create or replace function public.can_edit_cargas(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(_user_id, 'admin') or public.has_role(_user_id, 'especial')
$$;

-- =========== PROFILES POLICIES ===========
create policy "Users can view own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "Admins can view all profiles" on public.profiles
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Users can update own basic profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and status = (select status from public.profiles where id = auth.uid()));
create policy "Admins can update any profile" on public.profiles
  for update to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Admins can delete profiles" on public.profiles
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- =========== USER ROLES POLICIES ===========
create policy "Users can view own roles" on public.user_roles
  for select to authenticated using (user_id = auth.uid());
create policy "Admins can view all roles" on public.user_roles
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

-- =========== TRIGGER: novo user => profile + role automática ===========
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_count int;
  v_role public.app_role;
  v_status public.user_status;
begin
  select count(*) into v_count from public.profiles;
  if v_count = 0 then
    v_role := 'admin';
    v_status := 'aprovado';
  else
    v_role := 'padrao';
    v_status := 'pendente';
  end if;

  insert into public.profiles (id, nome, email, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)),
    new.email,
    v_status
  );

  insert into public.user_roles (user_id, role) values (new.id, v_role);

  insert into public.notifications (tipo, titulo, mensagem, para_admin, payload)
  select 'novo_usuario', 'Novo usuário aguardando aprovação',
         coalesce(new.raw_user_meta_data->>'nome', new.email) || ' solicitou acesso',
         true,
         jsonb_build_object('user_id', new.id, 'email', new.email)
  where v_status = 'pendente';

  return new;
end;
$$;

-- =========== CARGAS ===========
create table public.cargas (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  estado_destino text not null,
  cidade_destino text,
  motorista text not null,
  data_programada date not null,
  data_efetiva date,
  status public.carga_status not null default 'aberta',
  percentual int not null default 0 check (percentual between 0 and 100),
  metros_cubicos numeric(10,2) not null default 0,
  valor numeric(14,2) not null default 0,
  observacoes text,
  agendamentos text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cargas_data_programada_idx on public.cargas(data_programada);
create index cargas_status_idx on public.cargas(status);
create index cargas_motorista_idx on public.cargas(motorista);
grant select, insert, update, delete on public.cargas to authenticated;
grant all on public.cargas to service_role;
alter table public.cargas enable row level security;

create policy "Aprovados podem ver cargas" on public.cargas
  for select to authenticated using (public.is_aprovado(auth.uid()));
create policy "Admin e especial criam cargas" on public.cargas
  for insert to authenticated with check (public.can_edit_cargas(auth.uid()));
create policy "Admin e especial editam cargas" on public.cargas
  for update to authenticated using (public.can_edit_cargas(auth.uid()));
create policy "Admin e especial excluem cargas" on public.cargas
  for delete to authenticated using (public.can_edit_cargas(auth.uid()));

-- =========== CARGA HISTORY ===========
create table public.carga_history (
  id uuid primary key default gen_random_uuid(),
  carga_id uuid not null references public.cargas(id) on delete cascade,
  user_id uuid references auth.users(id),
  user_nome text,
  acao text not null,
  alteracao text not null,
  created_at timestamptz not null default now()
);
create index carga_history_carga_idx on public.carga_history(carga_id);
grant select, insert on public.carga_history to authenticated;
grant all on public.carga_history to service_role;
alter table public.carga_history enable row level security;
create policy "Aprovados veem historico" on public.carga_history
  for select to authenticated using (public.is_aprovado(auth.uid()));
create policy "Aprovados inserem historico" on public.carga_history
  for insert to authenticated with check (public.is_aprovado(auth.uid()));

-- =========== AUDIT LOG ===========
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  user_nome text,
  acao text not null,
  entidade text,
  detalhes text,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log(created_at desc);
grant select, insert on public.audit_log to authenticated;
grant all on public.audit_log to service_role;
alter table public.audit_log enable row level security;
create policy "Admin ve auditoria" on public.audit_log
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Autenticados inserem auditoria" on public.audit_log
  for insert to authenticated with check (auth.uid() is not null);

-- =========== NOTIFICATIONS ===========
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  titulo text not null,
  mensagem text not null,
  para_admin boolean not null default false,
  para_user uuid references auth.users(id),
  lida boolean not null default false,
  payload jsonb,
  created_at timestamptz not null default now()
);
create index notifications_created_idx on public.notifications(created_at desc);
grant select, insert, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Admin ve notificacoes admin" on public.notifications
  for select to authenticated using (
    (para_admin and public.has_role(auth.uid(), 'admin')) or para_user = auth.uid()
  );
create policy "Admin atualiza notif admin" on public.notifications
  for update to authenticated using (
    (para_admin and public.has_role(auth.uid(), 'admin')) or para_user = auth.uid()
  );
create policy "Autenticados criam notificacoes" on public.notifications
  for insert to authenticated with check (auth.uid() is not null);

-- =========== TRIGGER AUTH ===========
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========== UPDATED_AT TRIGGERS ===========
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger profiles_updated before update on public.profiles
  for each row execute function public.tg_set_updated_at();
create trigger cargas_updated before update on public.cargas
  for each row execute function public.tg_set_updated_at();
