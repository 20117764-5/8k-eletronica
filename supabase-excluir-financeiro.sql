-- Execute uma vez no SQL Editor do Supabase.
-- Libera a exclusão de despesas e receitas manuais no Financeiro.
begin;

grant delete on public.receitas_manuais to authenticated;
drop policy if exists receitas_manuais_delete on public.receitas_manuais;
create policy receitas_manuais_delete on public.receitas_manuais
  for delete to authenticated using (true);

grant delete on public.despesas to authenticated;
drop policy if exists despesas_delete_financeiro on public.despesas;
create policy despesas_delete_financeiro on public.despesas
  for delete to authenticated using (true);

notify pgrst, 'reload schema';
commit;
