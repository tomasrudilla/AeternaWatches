-- Aeterna Watches · cada reseña puede apuntar al reloj vendido que compró el cliente.
-- Pegar en el SQL Editor de Neon y ejecutar ANTES de publicar el código nuevo. Se puede correr más de una vez.
-- "context" queda como texto de respaldo para las reseñas que ya existían.

alter table client_reviews add column if not exists watch_id integer references watches (id) on delete set null;
