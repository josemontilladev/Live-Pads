-- ─────────────────────────────────────────────────────────────────────────
-- 0027 · Endurecimiento de permisos (auditoría de seguridad del 2026-11-30)
--
--  1. Miembros: el dueño de una librería ya no puede meter a CUALQUIER
--     usuario en ella sin su permiso (y así leer su correo). Se entra solo
--     aceptando una invitación (accept_invite) o creando la librería (trigger).
--     El dueño sigue pudiendo cambiar el permiso y quitar miembros.
--  2. purge_old_deletions() solo la puede ejecutar el servidor.
--  3. «Quién lo cambió» (updated_by) lo pone la base con la sesión real: nadie
--     puede firmar cambios a nombre de otro.
--  4. El correo del perfil se copia siempre de la cuenta (auth.users): nadie
--     puede poner un correo falso que vean sus compañeros. GI App y LivePads
--     siguen pudiendo hacer upsert del perfil como antes.
--  5. Voces de referencia: un miembro (no editor) solo puede reemplazar las
--     que subió él.
-- ─────────────────────────────────────────────────────────────────────────

-- 1) memberships: sin INSERT para el dueño
drop policy if exists "mem manage" on public.memberships;
drop policy if exists "mem owner update" on public.memberships;
create policy "mem owner update" on public.memberships for update
  using      (exists (select 1 from public.libraries l where l.id = library_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from public.libraries l where l.id = library_id and l.owner_id = auth.uid()) and role <> 'owner');
drop policy if exists "mem owner delete" on public.memberships;
create policy "mem owner delete" on public.memberships for delete
  using (exists (select 1 from public.libraries l where l.id = library_id and l.owner_id = auth.uid()));

-- 2) purge_old_deletions
revoke all on function public.purge_old_deletions() from public, anon, authenticated;

-- 3) updated_by = la sesión real
create or replace function public.stamp_updated_by()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end; $$;

drop trigger if exists stamp_updated_by on public.songs;
create trigger stamp_updated_by before insert or update on public.songs
  for each row execute function public.stamp_updated_by();
drop trigger if exists stamp_updated_by on public.library_files;
create trigger stamp_updated_by before insert or update on public.library_files
  for each row execute function public.stamp_updated_by();

-- 4) profiles.email siempre el de la cuenta
create or replace function public.profile_real_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select u.email into new.email from auth.users u where u.id = new.id;
  return new;
end; $$;
drop trigger if exists profile_real_email on public.profiles;
create trigger profile_real_email before insert or update on public.profiles
  for each row execute function public.profile_real_email();

-- 5) Voces: reemplazar solo las propias (los editores, todas)
drop policy if exists "files update voices" on public.library_files;
create policy "files update voices" on public.library_files for update
  using (public.is_member(library_id) and path like 'Voces/%'
         and (updated_by = auth.uid() or public.is_editor(library_id)))
  with check (public.is_member(library_id) and path like 'Voces/%' and position('..' in path) = 0);
