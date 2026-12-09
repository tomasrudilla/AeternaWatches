-- Aeterna Watches · banner (hero) y piezas destacadas editables desde el panel.
-- Pegar en el SQL Editor de Neon y ejecutar. Se puede correr más de una vez sin duplicar datos.
-- Requiere que ya exista db/schema.sql (tabla watches y función set_updated_at).

begin;

create table if not exists hero_slides (
  id           integer generated always as identity primary key,
  headline     text not null check (length(headline) between 1 and 160),
  headline_em  text check (headline_em is null or length(headline_em) <= 80),   -- parte en cursiva dorada
  subtitle     text check (subtitle is null or length(subtitle) <= 300),
  watch_id     integer references watches (id) on delete set null,               -- reloj al que apunta la etiqueta
  image_url    text,
  image_mime   text check (image_mime in ('image/jpeg', 'image/png', 'image/webp')),
  image_data   bytea,
  published    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (
    (image_data is not null and image_mime is not null and image_url is null)
    or (image_data is null and image_url is not null)
  )
);

create table if not exists featured_pieces (
  id           integer generated always as identity primary key,
  watch_id     integer not null references watches (id) on delete cascade,
  title        text check (title is null or length(title) <= 160),               -- vacío = "Marca Modelo"
  title_em     text check (title_em is null or length(title_em) <= 80),
  description  text check (description is null or length(description) <= 600),   -- vacío = descripción del reloj
  facts        jsonb not null default '[]',                                      -- [{"label": "...", "value": "..."}] (hasta 3)
  published    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists hero_slides_list_idx on hero_slides (published, sort_order, id);
create index if not exists featured_pieces_list_idx on featured_pieces (published, sort_order, id);

drop trigger if exists hero_slides_set_updated_at on hero_slides;
create trigger hero_slides_set_updated_at
  before update on hero_slides
  for each row execute function set_updated_at();

drop trigger if exists featured_pieces_set_updated_at on featured_pieces;
create trigger featured_pieces_set_updated_at
  before update on featured_pieces
  for each row execute function set_updated_at();

-- Contenido que tenía el sitio hasta ahora
insert into hero_slides (headline, headline_em, subtitle, watch_id, image_url, sort_order)
select 'Piezas con historia, para amantes', 'del tiempo',
       'Relojes seleccionados para coleccionistas. Ventas, compras, permutas e importación a pedido.',
       (select id from watches where slug = 'seiko-5-esfera-azul'),
       'img/c/hero-seikoazul.jpg', 1
where not exists (select 1 from hero_slides);

insert into featured_pieces (watch_id, title, title_em, description, facts, sort_order)
select w.id, 'Tag Heuer 2000', 'Cronógrafo',
       'Esfera azul con tres subesferas, bisel giratorio y malla de acero. Un deportivo clásico de la casa suiza.',
       '[{"label":"Esfera","value":"Azul"},{"label":"Malla","value":"Acero"},{"label":"Resistencia","value":"200 m"}]'::jsonb,
       1
from watches w
where w.slug = 'tag-heuer-2000-cronografo'
  and not exists (select 1 from featured_pieces);

commit;
