-- Aeterna Watches · contraseña del panel, guardada hasheada (scrypt).
-- Pegar en el SQL Editor de Neon y ejecutar. Se puede correr más de una vez.
-- Después: cambiar la contraseña desde el panel y quitar ADMIN_PASSWORD de Vercel.

create table if not exists admin_auth (
  id            boolean primary key default true check (id),  -- una sola fila
  password_hash text not null,
  updated_at    timestamptz not null default now()
);
