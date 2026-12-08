-- Si ya ejecutaste schema.sql antes: pegá solo esto en Neon y ejecutá.

begin;

create table if not exists client_reviews (
  id           integer generated always as identity primary key,
  client_name  text not null check (length(client_name) between 1 and 80),
  context      text check (context is null or length(context) <= 120),
  quote        text not null check (length(quote) between 1 and 1000),
  stars        smallint not null default 5 check (stars between 1 and 5),
  published    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists client_reviews_list_idx on client_reviews (published, sort_order, created_at desc);

drop trigger if exists client_reviews_set_updated_at on client_reviews;
create trigger client_reviews_set_updated_at
  before update on client_reviews
  for each row execute function set_updated_at();

insert into client_reviews (client_name, context, quote, sort_order)
select v.client_name, v.context, v.quote, v.sort_order
from (values
  ('Nombre del cliente', 'Modelo', 'Acá va la reseña real de un cliente sobre su compra.', 1),
  ('Nombre del cliente', 'Permuta', 'Acá va la reseña real de un cliente sobre una permuta.', 2),
  ('Nombre del cliente', 'Importación', 'Acá va la reseña real de un cliente sobre un pedido importado.', 3)
) as v (client_name, context, quote, sort_order)
where not exists (select 1 from client_reviews);

commit;