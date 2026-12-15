import { db, route, requireAdmin, intParam, HttpError } from "./_lib/core.js";

const slugify = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function text(value, max) {
  if (value == null) return null;
  const t = String(value).trim();
  return t ? t.slice(0, max) : null;
}

const PACKAGES = ["full_set", "watch_box", "watch_only"];

function readWatch(body) {
  const brand = text(body.brand, 80);
  const name = text(body.name, 120);
  if (!brand || !name) throw new HttpError(400, "Marca y modelo son obligatorios");

  let price = null;
  if (body.price != null && body.price !== "") {
    price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) throw new HttpError(400, "Precio inválido");
  }

  const sortOrder = Number(body.sort_order ?? 0);
  return {
    brand,
    name,
    dial: text(body.dial, 80),
    strap: text(body.strap, 80),
    movement: text(body.movement, 80),
    condition: text(body.condition, 80),
    reference: text(body.reference, 80),
    package: PACKAGES.includes(body.package) ? body.package : null,
    description: text(body.description, 2000),
    price,
    currency: body.currency === "ARS" ? "ARS" : "USD",
    sold: body.sold === true,
    published: body.published !== false,
    sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
  };
}

async function uniqueSlug(sql, base) {
  base ||= "reloj";
  const rows = await sql`select slug from watches where slug = ${base} or slug like ${base + "-%"}`;
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

const withSrc = (w) => ({
  ...w,
  photos: w.photos.map((p) => ({ id: p.id, src: p.url ?? `/api/photos?id=${p.id}` })),
});

export default route({
  async GET(req, res) {
    const all = req.query.all === "1";
    if (all) await requireAdmin(req);
    const rows = await db()`
      select w.id, w.slug, w.brand, w.name, w.dial, w.strap, w.movement, w.condition, w.reference, w.package, w.description,
             w.price::float8 as price, w.currency, w.sold, w.published, w.sort_order,
             coalesce(json_agg(json_build_object('id', p.id, 'url', p.url) order by p.position, p.id)
                      filter (where p.id is not null), '[]') as photos
      from watches w
      left join watch_photos p on p.watch_id = w.id
      where ${all}::boolean or w.published
      group by w.id
      order by w.sold, w.sort_order, w.created_at desc`;
    res.setHeader("Cache-Control", all ? "no-store" : "public, max-age=0, s-maxage=10, stale-while-revalidate=60");
    res.status(200).json(rows.map(withSrc));
  },

  async POST(req, res) {
    await requireAdmin(req);
    const w = readWatch(req.body || {});
    const sql = db();
    const slug = await uniqueSlug(sql, slugify(`${w.brand} ${w.name}`));
    const [row] = await sql`
      insert into watches (slug, brand, name, dial, strap, movement, condition, reference, package, description,
                           price, currency, sold, published, sort_order)
      values (${slug}, ${w.brand}, ${w.name}, ${w.dial}, ${w.strap}, ${w.movement}, ${w.condition}, ${w.reference}, ${w.package},
              ${w.description}, ${w.price}, ${w.currency}, ${w.sold}, ${w.published}, ${w.sortOrder})
      returning id, slug`;
    res.status(201).json(row);
  },

  async PUT(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const w = readWatch(req.body || {});
    const rows = await db()`
      update watches set
        brand = ${w.brand}, name = ${w.name}, dial = ${w.dial}, strap = ${w.strap},
        movement = ${w.movement}, condition = ${w.condition}, reference = ${w.reference}, package = ${w.package},
        description = ${w.description},
        price = ${w.price}, currency = ${w.currency}, sold = ${w.sold}, published = ${w.published},
        sort_order = ${w.sortOrder}
      where id = ${id}
      returning id, slug`;
    if (!rows.length) throw new HttpError(404, "Reloj no encontrado");
    res.status(200).json(rows[0]);
  },

  async DELETE(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const rows = await db()`delete from watches where id = ${id} returning id`;
    if (!rows.length) throw new HttpError(404, "Reloj no encontrado");
    res.status(204).end();
  },
});
