-- Aeterna Watches · número de referencia y contenido de la venta (caja y papeles) de cada reloj.
-- Pegar en el SQL Editor de Neon y ejecutar ANTES de publicar el código nuevo. Se puede correr más de una vez.

alter table watches add column if not exists reference text check (reference is null or length(reference) <= 80);
alter table watches add column if not exists package text;

alter table watches drop constraint if exists watches_package_check;
alter table watches add constraint watches_package_check
  check (package is null or package in ('full_set', 'watch_box', 'watch_only'));
-- full_set = Full Set (caja y papeles) · watch_box = Reloj y caja · watch_only = Solo reloj
