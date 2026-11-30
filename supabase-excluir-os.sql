-- Execute uma vez no SQL Editor do Supabase.
-- Exclui uma O.S. e ajusta a próxima numeração somente quando a última foi apagada.
begin;

create or replace function public.excluir_ordem_servico(p_os_id bigint)
returns table (
  os_excluida bigint,
  proxima_os bigint,
  numero_reutilizado boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  ultima_os_antes bigint;
  ultima_os_depois bigint;
  proxima_os_calculada bigint;
  nome_sequencia text;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.';
  end if;

  -- Impede que uma abertura concorrente aconteça enquanto a sequência é reajustada.
  lock table public.ordens_servico in share row exclusive mode;

  select max(id) into ultima_os_antes from public.ordens_servico;
  if ultima_os_antes is null then
    raise exception 'Não há O.S. para excluir.';
  end if;

  delete from public.ordens_servico where id = p_os_id;
  if not found then
    raise exception 'A O.S. % não foi encontrada.', p_os_id;
  end if;

  -- Se apagou uma O.S. intermediária, o maior número permanece e a sequência continua depois dele.
  -- Se apagou a última, o maior número passa a ser o anterior e o número apagado é reutilizado.
  select max(id) into ultima_os_depois from public.ordens_servico;
  proxima_os_calculada := coalesce(ultima_os_depois, 0) + 1;

  select pg_get_serial_sequence('public.ordens_servico', 'id') into nome_sequencia;
  if nome_sequencia is not null then
    execute format('select setval(%L, %s, false)', nome_sequencia, proxima_os_calculada);
  end if;

  return query select p_os_id, proxima_os_calculada, p_os_id = proxima_os_calculada;
end;
$$;

revoke all on function public.excluir_ordem_servico(bigint) from public;
grant execute on function public.excluir_ordem_servico(bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
