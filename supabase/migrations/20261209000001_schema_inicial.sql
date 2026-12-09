-- Schema inicial do Painel Executivo de Monitoramento das Avaliações no EXPRESSO (multi-canal).
-- Leitura pública apenas pelas funções painel_*; toda escrita passa pela Edge Function config-api (service_role).
create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at() returns trigger language plpgsql
set search_path = public as $$ begin new.updated_at = now(); return new; end $$;

/* ------------------------------------------------------------------ dados do painel */
create table public.canais (
  id text primary key,
  nome text not null,
  ordem integer not null
);
insert into public.canais (id, nome, ordem) values
  ('vaptvupt', 'Vapt Vupt', 1),
  ('balcao', 'Balcão', 2),
  ('portal', 'Portal Web', 3),
  ('web', 'Web (ambiente logado)', 4),
  ('app', 'App', 5),
  ('whatsapp', 'WhatsApp', 6);

create table public.unidades (
  id integer generated always as identity primary key,
  canal text not null references public.canais(id),
  nome text not null,
  unique (canal, nome)
);

create table public.servicos (
  id integer generated always as identity primary key,
  nome text not null,
  chave text not null unique,            -- nome normalizado (sem acento, minúsculo, só letras/números)
  orgao text not null default '',
  ids_externos text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.criterios (
  id integer generated always as identity primary key,
  canal text not null references public.canais(id),
  nivel text not null check (nivel in ('atendimento', 'servico', 'canal')),
  grupo text not null check (grupo in ('melhoria', 'destaque')),
  rotulo text not null,
  unique (canal, nivel, grupo, rotulo)
);

-- período coberto pelas planilhas de volume de cada canal (mês completo)
create table public.periodos (
  canal text not null references public.canais(id),
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  ini date not null,
  fim date not null,
  primary key (canal, mes)
);

-- atendimentos (Vapt Vupt/Balcão por unidade; App/Web/WhatsApp por serviço) e acessos (Portal)
create table public.volumes (
  id bigint generated always as identity primary key,
  canal text not null references public.canais(id),
  mes text not null,
  unidade_id integer references public.unidades(id),
  servico_id integer references public.servicos(id),
  quantidade bigint not null default 0,
  extra jsonb not null default '{}',
  unique nulls not distinct (canal, mes, unidade_id, servico_id)
);

create table public.portal_acessos (
  mes text not null,
  hora smallint not null check (hora between 0 and 23),
  dia_semana smallint not null check (dia_semana between 0 and 6),   -- 0 = domingo
  quantidade integer not null default 0,
  primary key (mes, hora, dia_semana)
);

create table public.avaliacoes (
  id bigint generated always as identity primary key,
  canal text not null references public.canais(id),
  id_resposta text not null,              -- ID da resposta no LimeSurvey: evita duplicidade
  data date not null,
  unidade_id integer references public.unidades(id),
  servico_id integer references public.servicos(id),
  nota1 smallint check (nota1 between 0 and 10),   -- atendimento / canal / portal
  nota2 smallint check (nota2 between 0 and 10),   -- execução do serviço
  valida boolean not null default true,
  criterios integer[] not null default '{}',
  comentario text not null default '',
  sentimento text check (sentimento in ('positivo', 'neutro', 'negativo')),
  -- regra = classificado pelo dicionário; manual = revisado por uma pessoa (nunca é reclassificado)
  sentimento_origem text not null default 'regra' check (sentimento_origem in ('regra', 'manual')),
  sentimento_revisado_em timestamptz,
  sem_conteudo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (canal, id_resposta)
);
create index avaliacoes_canal_data_idx on public.avaliacoes (canal, data);

create trigger t_serv before update on public.servicos for each row execute function public.set_updated_at();
create trigger t_aval before update on public.avaliacoes for each row execute function public.set_updated_at();

/* ------------------------------------------------------------------ controle de acesso (somente service_role) */
create table public.config_emails (
  email text primary key check (email = lower(btrim(email))),
  administrador boolean not null default false,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.config_senha (
  id integer primary key default 1 check (id = 1),
  hash text not null,
  alterada_em timestamptz not null default now(),
  alterada_por text
);
create table public.config_sessoes (
  token_hash text primary key,
  email text not null,
  administrador boolean not null,
  expira_em timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.config_tentativas (
  chave text primary key,
  falhas integer not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
create table public.config_log (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  email text,
  acao text not null,
  detalhe jsonb not null default '{}'
);
create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  quando timestamptz not null default now(),
  email text not null,
  arquivo text not null default '',
  meses text[] not null default '{}',
  resumo jsonb not null default '{}'
);

-- primeiro administrador; a senha comum é definida no primeiro acesso (ação senha_inicial da Edge Function)
insert into public.config_emails (email, administrador, ativo) values ('carlos.holiveira@goias.gov.br', true, true);

/* ------------------------------------------------------------------ RLS */
alter table public.canais enable row level security;
alter table public.unidades enable row level security;
alter table public.servicos enable row level security;
alter table public.criterios enable row level security;
alter table public.periodos enable row level security;
alter table public.volumes enable row level security;
alter table public.portal_acessos enable row level security;
alter table public.avaliacoes enable row level security;
alter table public.config_emails enable row level security;
alter table public.config_senha enable row level security;
alter table public.config_sessoes enable row level security;
alter table public.config_tentativas enable row level security;
alter table public.config_log enable row level security;
alter table public.importacoes enable row level security;

-- sem política para anon/authenticated: ninguém lê tabelas direto; o painel usa as funções painel_*
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

/* ------------------------------------------------------------------ leitura pública (funções) */
create or replace function public.painel_meta() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'unidades', coalesce((select jsonb_agg(jsonb_build_array(id, canal, nome) order by canal, nome) from unidades), '[]'),
    'servicos', coalesce((select jsonb_agg(jsonb_build_array(id, nome, orgao) order by nome) from servicos), '[]'),
    'criterios', coalesce((select jsonb_agg(jsonb_build_array(id, canal, nivel, grupo, rotulo) order by id) from criterios), '[]'),
    'periodos', coalesce((select jsonb_agg(jsonb_build_array(canal, mes, ini, fim) order by canal, mes) from periodos), '[]'),
    'volumes', coalesce((select jsonb_agg(jsonb_build_array(canal, mes, unidade_id, servico_id, quantidade) order by id) from volumes), '[]'),
    'portal', coalesce((select jsonb_agg(jsonb_build_array(mes, hora, dia_semana, quantidade) order by mes, hora, dia_semana) from portal_acessos), '[]'),
    'contagem', coalesce((select jsonb_object_agg(canal, n) from (select canal, count(*) n from avaliacoes group by canal) t), '{}'),
    'atualizado_em', (select max(quando) from importacoes)
  )
$$;

-- linhas compactas de um canal, sem o texto dos comentários:
-- [id, data, unidade_id, servico_id, nota1, nota2, valida(0/1), sentimento(p/u/n), tem_comentario(0/1), [criterios]]
create or replace function public.painel_avaliacoes(p_canal text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array(
    id, to_char(data, 'YYYY-MM-DD'), unidade_id, servico_id, nota1, nota2, case when valida then 1 else 0 end,
    case sentimento when 'positivo' then 'p' when 'neutro' then 'u' when 'negativo' then 'n' end,
    case when btrim(comentario) <> '' then 1 else 0 end, to_jsonb(criterios)
  ) order by data, id), '[]')
  from avaliacoes where canal = p_canal
$$;

create or replace function public.painel_comentarios(p_canal text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array(id, comentario) order by data desc, id), '[]')
  from avaliacoes where canal = p_canal and btrim(comentario) <> ''
$$;

revoke all on function public.painel_meta(), public.painel_avaliacoes(text), public.painel_comentarios(text) from public;
grant execute on function public.painel_meta(), public.painel_avaliacoes(text), public.painel_comentarios(text) to anon, authenticated, service_role;

/* ------------------------------------------------------------------ importação atômica (service_role) */
create or replace function public.config_importar(p jsonb, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  substituir boolean := coalesce((p->>'substituir')::boolean, false);
  n_av int := 0; n_av_novas int := 0; n_vol_novos int := 0; n_vol_atual int := 0; n_vol_ign int := 0; n_vol int := 0;
  v_meses text[];
begin
  insert into unidades (canal, nome)
    select distinct x.canal, x.nome from jsonb_to_recordset(coalesce(p->'unidades', '[]')) as x(canal text, nome text)
    on conflict (canal, nome) do nothing;

  insert into servicos (nome, chave, orgao, ids_externos)
    select distinct on (x.chave) x.nome, x.chave, coalesce(x.orgao, ''),
           coalesce(array(select jsonb_array_elements_text(coalesce(x.ids, '[]'))), '{}')
      from jsonb_to_recordset(coalesce(p->'servicos', '[]')) as x(nome text, chave text, orgao text, ids jsonb)
    on conflict (chave) do update
      set orgao = case when servicos.orgao = '' then excluded.orgao else servicos.orgao end,
          ids_externos = array(select distinct unnest(servicos.ids_externos || excluded.ids_externos));

  insert into criterios (canal, nivel, grupo, rotulo)
    select distinct x.canal, x.nivel, x.grupo, x.rotulo
      from jsonb_to_recordset(coalesce(p->'criterios', '[]')) as x(canal text, nivel text, grupo text, rotulo text)
    on conflict (canal, nivel, grupo, rotulo) do nothing;

  insert into periodos (canal, mes, ini, fim)
    select x.canal, x.mes, x.ini, x.fim
      from jsonb_to_recordset(coalesce(p->'periodos', '[]')) as x(canal text, mes text, ini date, fim date)
    on conflict (canal, mes) do nothing;

  -- volumes: novos entram; já existentes só mudam se "substituir" estiver marcado
  select count(*) into n_vol from jsonb_array_elements(coalesce(p->'volumes', '[]'));
  with v as (
    select x.canal, x.mes, u.id as unidade_id, s.id as servico_id, x.quantidade, coalesce(x.extra, '{}'::jsonb) as extra
      from jsonb_to_recordset(coalesce(p->'volumes', '[]')) as x(canal text, mes text, unidade text, servico text, quantidade bigint, extra jsonb)
      left join unidades u on u.canal = x.canal and u.nome = x.unidade
      left join servicos s on s.chave = x.servico
  ), ant as (
    select v.*, (select vo.quantidade from volumes vo
                  where vo.canal = v.canal and vo.mes = v.mes
                    and vo.unidade_id is not distinct from v.unidade_id and vo.servico_id is not distinct from v.servico_id) as antes
      from v
  ), ins as (
    insert into volumes (canal, mes, unidade_id, servico_id, quantidade, extra)
      select canal, mes, unidade_id, servico_id, quantidade, extra from ant where antes is null
      returning 1
  ), upd as (
    update volumes vo set quantidade = ant.quantidade, extra = ant.extra
      from ant
     where substituir and ant.antes is not null and ant.antes <> ant.quantidade
       and vo.canal = ant.canal and vo.mes = ant.mes
       and vo.unidade_id is not distinct from ant.unidade_id and vo.servico_id is not distinct from ant.servico_id
      returning 1
  )
  select (select count(*) from ins), (select count(*) from upd) into n_vol_novos, n_vol_atual;
  n_vol_ign := n_vol - n_vol_novos - n_vol_atual;

  insert into portal_acessos (mes, hora, dia_semana, quantidade)
    select x.mes, x.hora, x.dia, x.qtd
      from jsonb_to_recordset(coalesce(p->'portal', '[]')) as x(mes text, hora smallint, dia smallint, qtd integer)
    on conflict (mes, hora, dia_semana) do update set quantidade = excluded.quantidade where substituir;

  select count(*) into n_av from jsonb_array_elements(coalesce(p->'avaliacoes', '[]'));
  with a as (
    insert into avaliacoes (canal, id_resposta, data, unidade_id, servico_id, nota1, nota2, valida, criterios,
                            comentario, sentimento, sem_conteudo)
      select x.canal, x.id_resposta, x.data, u.id, s.id, x.nota1, x.nota2, coalesce(x.valida, true),
             coalesce((select array_agg(c.id order by c.id)
                         from jsonb_to_recordset(coalesce(x.criterios, '[]')) as k(nivel text, grupo text, rotulo text)
                         join criterios c on c.canal = x.canal and c.nivel = k.nivel and c.grupo = k.grupo and c.rotulo = k.rotulo), '{}'),
             coalesce(x.comentario, ''), nullif(x.sentimento, ''), coalesce(x.sem_conteudo, false)
        from jsonb_to_recordset(coalesce(p->'avaliacoes', '[]')) as x(
          canal text, id_resposta text, data date, unidade text, servico text, nota1 int, nota2 int, valida boolean,
          criterios jsonb, comentario text, sentimento text, sem_conteudo boolean)
        left join unidades u on u.canal = x.canal and u.nome = x.unidade
        left join servicos s on s.chave = x.servico
      on conflict (canal, id_resposta) do nothing
      returning data
  )
  select count(*), coalesce(array_agg(distinct to_char(data, 'YYYY-MM')), '{}') into n_av_novas, v_meses from a;

  if coalesce((p->>'registrar')::boolean, true) then
    insert into importacoes (email, arquivo, meses, resumo)
    values (p_email, coalesce(p->>'arquivo', ''), v_meses, jsonb_build_object(
      'avaliacoes_novas', n_av_novas, 'avaliacoes_ignoradas', n_av - n_av_novas,
      'volumes_novos', n_vol_novos, 'volumes_atualizados', n_vol_atual, 'volumes_ignorados', n_vol_ign));
  end if;

  return jsonb_build_object('avaliacoes_novas', n_av_novas, 'avaliacoes_ignoradas', n_av - n_av_novas,
    'volumes_novos', n_vol_novos, 'volumes_atualizados', n_vol_atual, 'volumes_ignorados', n_vol_ign, 'meses', v_meses);
end $$;

revoke all on function public.config_importar(jsonb, text) from public, anon, authenticated;
grant execute on function public.config_importar(jsonb, text) to service_role;
