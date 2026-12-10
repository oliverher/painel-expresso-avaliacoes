-- Volumes por faixa de datas: permite importar arquivos diários (ou de vários dias) sem perder nem duplicar.
-- Cada linha de volume passa a pertencer a uma faixa (ini..fim). A leitura soma as faixas que não se sobrepõem
-- dentro de (canal, mês), preferindo a faixa mais ampla quando há sobreposição.

alter table public.volumes add column if not exists ini date, add column if not exists fim date;

update public.volumes v set ini = p.ini, fim = p.fim
  from public.periodos p where p.canal = v.canal and p.mes = v.mes and v.ini is null;
update public.volumes
   set ini = (mes || '-01')::date, fim = ((mes || '-01')::date + interval '1 month' - interval '1 day')::date
 where ini is null;

alter table public.volumes alter column ini set not null, alter column fim set not null;

do $m$
declare nome text;
begin
  select conname into nome from pg_constraint
   where conrelid = 'public.volumes'::regclass and contype = 'u'
     and (select array_agg(attname::text order by attname::text) from pg_attribute
           where attrelid = conrelid and attnum = any(conkey)) = array['canal','mes','servico_id','unidade_id'];
  if nome is not null then execute format('alter table public.volumes drop constraint %I', nome); end if;
end $m$;
alter table public.volumes add constraint volumes_faixa_key unique nulls not distinct (canal, mes, unidade_id, servico_id, ini, fim);

create or replace function public.volumes_efetivos()
returns table (c text, m text, u integer, s integer, q bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  r record; cur_c text; cur_m text; ult date;
  sel_c text[] := '{}'; sel_m text[] := '{}'; sel_i date[] := '{}'; sel_f date[] := '{}';
begin
  -- por (canal, mês): faixas em ordem de início, a mais ampla primeiro; só entra a que começa depois do fim da última escolhida
  for r in select distinct vo.canal as fc, vo.mes as fm, vo.ini as fi, vo.fim as ff from public.volumes vo order by 1, 2, 3, 4 desc loop
    if cur_c is distinct from r.fc or cur_m is distinct from r.fm then cur_c := r.fc; cur_m := r.fm; ult := null; end if;
    if ult is null or r.fi > ult then
      sel_c := sel_c || r.fc; sel_m := sel_m || r.fm; sel_i := sel_i || r.fi; sel_f := sel_f || r.ff;
      ult := r.ff;
    end if;
  end loop;
  return query
    select vo.canal, vo.mes, vo.unidade_id, vo.servico_id, sum(vo.quantidade)::bigint
      from public.volumes vo
      join unnest(sel_c, sel_m, sel_i, sel_f) as sl(canal, mes, ini, fim)
        on vo.canal = sl.canal and vo.mes = sl.mes and vo.ini = sl.ini and vo.fim = sl.fim
     group by vo.canal, vo.mes, vo.unidade_id, vo.servico_id;
end $$;
revoke all on function public.volumes_efetivos() from public, anon, authenticated;
grant execute on function public.volumes_efetivos() to service_role;

create or replace function public.painel_meta() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'unidades', coalesce((select jsonb_agg(jsonb_build_array(id, canal, nome) order by canal, nome) from unidades), '[]'),
    'servicos', coalesce((select jsonb_agg(jsonb_build_array(id, nome, orgao) order by nome) from servicos), '[]'),
    'criterios', coalesce((select jsonb_agg(jsonb_build_array(id, canal, nivel, grupo, rotulo) order by id) from criterios), '[]'),
    'periodos', coalesce((select jsonb_agg(jsonb_build_array(canal, mes, ini, fim) order by canal, mes) from periodos), '[]'),
    'volumes', coalesce((select jsonb_agg(jsonb_build_array(c, m, u, s, q) order by c, m, u, s) from volumes_efetivos()), '[]'),
    'portal', coalesce((select jsonb_agg(jsonb_build_array(mes, hora, dia_semana, quantidade) order by mes, hora, dia_semana) from portal_acessos), '[]'),
    'contagem', coalesce((select jsonb_object_agg(canal, n) from (select canal, count(*) n from avaliacoes group by canal) t), '{}'),
    'atualizado_em', (select max(quando) from importacoes)
  )
$$;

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
    on conflict (canal, mes) do update
      set ini = least(periodos.ini, excluded.ini), fim = greatest(periodos.fim, excluded.fim);

  -- volumes: cada arquivo tem a sua faixa de datas (ini..fim). A mesma faixa só é atualizada se "substituir"
  -- estiver marcado ou se a nova contagem for maior (reextração do mesmo dia). Faixas diferentes convivem; a leitura
  -- (volumes_efetivos) soma as faixas que não se sobrepõem.
  select count(*) into n_vol from jsonb_array_elements(coalesce(p->'volumes', '[]'));
  with v as (
    select x.canal, x.mes,
           coalesce(x.ini, (x.mes || '-01')::date) as ini,
           coalesce(x.fim, ((x.mes || '-01')::date + interval '1 month' - interval '1 day')::date) as fim,
           u.id as unidade_id, s.id as servico_id, x.quantidade, coalesce(x.extra, '{}'::jsonb) as extra
      from jsonb_to_recordset(coalesce(p->'volumes', '[]')) as x(canal text, mes text, ini date, fim date, unidade text, servico text, quantidade bigint, extra jsonb)
      left join unidades u on u.canal = x.canal and u.nome = x.unidade
      left join servicos s on s.chave = x.servico
  ), ant as (
    select v.*, (select vo.quantidade from volumes vo
                  where vo.canal = v.canal and vo.mes = v.mes and vo.ini = v.ini and vo.fim = v.fim
                    and vo.unidade_id is not distinct from v.unidade_id and vo.servico_id is not distinct from v.servico_id) as antes
      from v
  ), ins as (
    insert into volumes (canal, mes, ini, fim, unidade_id, servico_id, quantidade, extra)
      select canal, mes, ini, fim, unidade_id, servico_id, quantidade, extra from ant where antes is null
      returning 1
  ), upd as (
    update volumes vo set quantidade = ant.quantidade, extra = ant.extra
      from ant
     where ant.antes is not null and ant.antes <> ant.quantidade and (substituir or ant.quantidade > ant.antes)
       and vo.canal = ant.canal and vo.mes = ant.mes and vo.ini = ant.ini and vo.fim = ant.fim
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
