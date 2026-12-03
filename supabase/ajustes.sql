-- Maré: tela Ajustes (nome, foto, senha e lembretes).
-- Cole tudo no SQL Editor do projeto Maré e clique em Run (uma vez só).

-- Foto e preferências de lembrete ficam na linha de configurações de cada pessoa.
alter table public.settings add column if not exists avatar_path text;
alter table public.settings add column if not exists lembretes jsonb not null
  default '{"remedios": true, "remedio_antes": 0, "consultas": true, "registro": true, "registro_hora": "21:00", "celular": false}'::jsonb;

-- Pasta privada para as fotos (até 1 MB, só imagens). Cada pessoa só mexe na própria pasta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "avatar_dono_select" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar_dono_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar_dono_update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar_dono_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
