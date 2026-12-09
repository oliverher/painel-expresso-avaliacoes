-- Dicionário de sentimento editável, revisão manual de comentários e aprovação de termos
-- (mesmo modelo do painel de monitoramento do WhatsApp).
-- A carga inicial do dicionário está em 20261209000003_dicionario_sentimento_carga.sql.
create table public.dicionario_sentimento (
  id bigint generated always as identity primary key,
  lista text not null check (lista in ('positivos', 'negativos', 'critica_falta', 'fracos', 'expectativa')),
  padrao text not null check (length(padrao) between 1 and 400),
  flags text not null default '' check (flags ~ '^[imsu]*$'),
  termo text not null default '',
  situacao text not null default 'pendente' check (situacao in ('pendente', 'ativo', 'rejeitado', 'inativo')),
  ordem integer not null default 0,
  exemplo text not null default '',
  observacao text not null default '',
  sugerido_por text,
  sugerido_em timestamptz not null default now(),
  decidido_por text,
  decidido_em timestamptz
);
create unique index dicionario_sentimento_unico
  on public.dicionario_sentimento (lista, padrao, flags)
  where situacao in ('pendente', 'ativo');

alter table public.dicionario_sentimento enable row level security;
revoke all on public.dicionario_sentimento from anon, authenticated;
-- leitura pública só dos termos ativos e só das colunas usadas na classificação (sem e-mails)
grant select (id, lista, padrao, flags, ordem, situacao) on public.dicionario_sentimento to anon, authenticated;
create policy leitura_publica_ativos on public.dicionario_sentimento
  for select to anon, authenticated using (situacao = 'ativo');
grant all on public.dicionario_sentimento to service_role;

-- Chamada só pela Edge Function. p_alteracoes = [{id, sentimento}] calculado no navegador com o
-- dicionário antes e depois da decisão; só avaliações classificadas pela regra são alteradas.
create or replace function public.config_dicionario_decidir(p_id bigint, p_decisao text, p_email text, p_alteracoes jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_atual text; a jsonb; r int; n int := 0;
begin
  select situacao into v_atual from dicionario_sentimento where id = p_id for update;
  if v_atual is null then raise exception 'Termo não encontrado.'; end if;
  if p_decisao in ('ativo', 'rejeitado') and v_atual <> 'pendente' then
    raise exception 'O termo não está pendente (situação: %).', v_atual;
  end if;
  if p_decisao = 'inativo' and v_atual <> 'ativo' then
    raise exception 'Só um termo ativo pode ser desativado.';
  end if;
  if p_decisao not in ('ativo', 'rejeitado', 'inativo') then raise exception 'Decisão inválida.'; end if;

  update dicionario_sentimento
     set situacao = p_decisao, decidido_por = p_email, decidido_em = now()
   where id = p_id;

  if p_decisao <> 'rejeitado' then
    for a in select * from jsonb_array_elements(coalesce(p_alteracoes, '[]')) loop
      if a->>'sentimento' not in ('positivo', 'neutro', 'negativo') then raise exception 'Sentimento inválido.'; end if;
      update avaliacoes
         set sentimento = a->>'sentimento', updated_at = now()
       where id = (a->>'id')::bigint and sentimento_origem = 'regra' and btrim(comentario) <> '';
      get diagnostics r = row_count; n := n + r;
    end loop;
  end if;

  return jsonb_build_object('reclassificadas', n);
end $$;

revoke all on function public.config_dicionario_decidir(bigint, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.config_dicionario_decidir(bigint, text, text, jsonb) to service_role;
