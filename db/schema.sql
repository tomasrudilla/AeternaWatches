-- Aeterna Watches · esquema completo para Neon (Postgres)
-- Pegar entero en el SQL Editor de Neon y ejecutar. Se puede correr más de una vez sin duplicar datos.

begin;

create table if not exists watches (
  id          integer generated always as identity primary key,
  slug        text not null unique,
  brand       text not null check (length(brand) between 1 and 80),
  name        text not null check (length(name) between 1 and 120),
  dial        text,
  strap       text,
  movement    text,
  condition   text,
  description text,
  price       numeric(12, 2) check (price >= 0),          -- null = "Consultar"
  currency    text not null default 'USD' check (currency in ('USD', 'ARS')),
  sold        boolean not null default false,
  published   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Las fotos subidas desde el panel se guardan en "data"; las del sitio original usan "url".
create table if not exists watch_photos (
  id         integer generated always as identity primary key,
  watch_id   integer not null references watches (id) on delete cascade,
  position   integer not null default 0,
  mime_type  text check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  data       bytea,
  url        text,
  created_at timestamptz not null default now(),
  check (
    (data is not null and mime_type is not null and url is null)
    or (data is null and url is not null)
  )
);

create index if not exists watches_listing_idx on watches (sold, sort_order, created_at desc);
create index if not exists watch_photos_watch_idx on watch_photos (watch_id, position);

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end
$$;

drop trigger if exists watches_set_updated_at on watches;
create trigger watches_set_updated_at
  before update on watches
  for each row execute function set_updated_at();

-- Catálogo inicial (el mismo que mostraba el sitio)
insert into watches (slug, brand, name, dial, strap, movement, sold, sort_order) values
  ('omega-vintage-champagne',        'Omega',     'Vintage champagne',    'Champagne', 'Acero',             null,         false, 1),
  ('tag-heuer-2000-cronografo',      'Tag Heuer', '2000 Cronógrafo',      'Azul',      'Acero',             null,         false, 2),
  ('bvlgari-aluminium',              'Bvlgari',   'Aluminium',            'Blanca',    'Caucho y aluminio', null,         false, 3),
  ('seiko-5-esfera-azul',            'Seiko',     '5 esfera azul',        'Azul',      'Azul',              null,         false, 4),
  ('tag-heuer-formula-1-cronografo', 'Tag Heuer', 'Formula 1 Cronógrafo', 'Gris',      'Acero',             null,         false, 5),
  ('seiko-5-esfera-plateada',        'Seiko',     '5 esfera plateada',    'Plateada',  'Acero',             'Automático', false, 6),
  ('seiko-5-esfera-negra',           'Seiko',     '5 esfera negra',       'Negra',     'Acero',             'Automático', false, 7),
  ('seiko-5-clasico',                'Seiko',     '5 clásico',            'Plateada',  'Cuero negro',       null,         false, 8),
  ('omega-constellation',            'Omega',     'Constellation',        null,        null,                null,         true,  1),
  ('tissot-vintage',                 'Tissot',    'Vintage',              null,        null,                null,         true,  2),
  ('tissot-extraplano',              'Tissot',    'Extraplano',           null,        null,                null,         true,  3),
  ('seiko-vintage-gris',             'Seiko',     'Vintage gris',         null,        null,                null,         true,  4)
on conflict (slug) do nothing;

insert into watch_photos (watch_id, position, url)
select w.id, v.position, v.url
from (values
  ('omega-vintage-champagne',        0, 'img/c/omegavintage-2.jpg'),
  ('omega-vintage-champagne',        1, 'img/c/omegavintage-1.jpg'),
  ('tag-heuer-2000-cronografo',      0, 'img/c/tag2000-1.jpg'),
  ('tag-heuer-2000-cronografo',      1, 'img/c/tag2000-2.jpg'),
  ('tag-heuer-2000-cronografo',      2, 'img/c/tag2000-3.jpg'),
  ('bvlgari-aluminium',              0, 'img/c/bvlgari-1.jpg'),
  ('bvlgari-aluminium',              1, 'img/c/bvlgari-2.jpg'),
  ('seiko-5-esfera-azul',            0, 'img/c/seikoazul-1.jpg'),
  ('seiko-5-esfera-azul',            1, 'img/c/seikoazul-2.jpg'),
  ('tag-heuer-formula-1-cronografo', 0, 'img/c/tagf1-1.jpg'),
  ('tag-heuer-formula-1-cronografo', 1, 'img/c/tagf1-2.jpg'),
  ('seiko-5-esfera-plateada',        0, 'img/c/seikoplata-1.jpg'),
  ('seiko-5-esfera-plateada',        1, 'img/c/seikoplata-2.jpg'),
  ('seiko-5-esfera-plateada',        2, 'img/c/seikoplata-3.jpg'),
  ('seiko-5-esfera-negra',           0, 'img/c/seikonegro-1.jpg'),
  ('seiko-5-esfera-negra',           1, 'img/c/seikonegro-2.jpg'),
  ('seiko-5-esfera-negra',           2, 'img/c/seikonegro-3.jpg'),
  ('seiko-5-clasico',                0, 'img/c/seikoclasico-1.jpg'),
  ('seiko-5-clasico',                1, 'img/c/seikoclasico-2.jpg'),
  ('omega-constellation',            0, 'img/c/constellation-1.jpg'),
  ('tissot-vintage',                 0, 'img/c/tissotvintage-1.jpg'),
  ('tissot-vintage',                 1, 'img/c/tissotvintage-2.jpg'),
  ('tissot-extraplano',              0, 'img/c/tissotslim-1.jpg'),
  ('seiko-vintage-gris',             0, 'img/c/seikogris-1.jpg')
) as v (slug, position, url)
join watches w on w.slug = v.slug
where not exists (select 1 from watch_photos p where p.watch_id = w.id);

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
