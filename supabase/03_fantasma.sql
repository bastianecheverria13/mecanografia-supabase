-- Fantasma del récord: cada resultado guarda la frase y su "grabación" (avance en el tiempo)
alter table public.results
  add column phrase text check (phrase is null or char_length(phrase) <= 200),
  add column trace jsonb check (trace is null or (jsonb_typeof(trace) = 'array' and jsonb_array_length(trace) <= 400));
create index if not exists results_phrase_ms_idx on public.results (phrase, ms) where trace is not null;
