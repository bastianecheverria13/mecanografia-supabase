-- Récords públicos en la portada
create policy "records publicos" on public.results for select to anon using (true);
create index if not exists results_wpm_idx on public.results (wpm desc);

-- Modo eliminación, frase personalizada y precisión
alter table public.rooms
  add column mode text not null default 'normal' check (mode in ('normal','eliminacion')),
  add column eliminated uuid[] not null default '{}';
alter table public.rooms add constraint phrase_len check (phrase is null or char_length(phrase) between 5 and 200);
alter table public.results add column accuracy int check (accuracy between 0 and 100);

-- Un eliminado no puede registrar resultados
drop policy "guardar mi resultado" on public.results;
create policy "guardar mi resultado" on public.results for insert to authenticated with check (
  player_id = (select auth.uid())
  and exists (
    select 1 from public.rooms r
    where r.code = results.room and r.status = 'playing' and r.round = results.round
      and not ((select auth.uid()) = any (r.eliminated))
  )
);
