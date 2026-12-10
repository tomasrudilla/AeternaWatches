import { db, route, requireAdmin, intParam, text, HttpError } from "./_lib/core.js";

function readFeatured(body) {
  const watchId = intParam(body.watch_id, "Reloj");

  const facts = (Array.isArray(body.facts) ? body.facts : [])
    .map((f) => ({ label: text(f?.label, 30), value: text(f?.value, 40) }))
    .filter((f) => f.label && f.value)
    .slice(0, 3);

  const sortOrder = Number(body.sort_order ?? 0);
  return {
    watchId,
    title: text(body.title, 160),
    titleEm: text(body.title_em, 80),
    description: text(body.description, 600),
    facts,
    published: body.published !== false,
    sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
  };
}

export default route({
  async GET(req, res) {
    const all = req.query.all === "1";
    if (all) await requireAdmin(req);
    const rows = await db()`
      select f.id, f.watch_id, f.title, f.title_em, f.description, f.facts, f.published, f.sort_order,
             w.slug as watch_slug, w.brand as watch_brand, w.name as watch_name,
             w.dial as watch_dial, w.strap as watch_strap, w.description as watch_description,
             coalesce((select json_agg(json_build_object('id', p.id, 'url', p.url) order by p.position, p.id)
                       from watch_photos p where p.watch_id = w.id), '[]') as photos
      from featured_pieces f
      join watches w on w.id = f.watch_id
      where ${all}::boolean or (f.published and w.published)
      order by f.sort_order, f.id`;
    res.setHeader("Cache-Control", all ? "no-store" : "public, max-age=0, s-maxage=10, stale-while-revalidate=60");
    res.status(200).json(rows.map((r) => ({
      ...r,
      photos: r.photos.map((p) => ({ id: p.id, src: p.url ?? `/api/photos?id=${p.id}` })),
    })));
  },

  async POST(req, res) {
    await requireAdmin(req);
    const f = readFeatured(req.body || {});
    try {
      const [row] = await db()`
        insert into featured_pieces (watch_id, title, title_em, description, facts, published, sort_order)
        values (${f.watchId}, ${f.title}, ${f.titleEm}, ${f.description}, ${JSON.stringify(f.facts)}::jsonb,
                ${f.published}, ${f.sortOrder})
        returning id`;
      res.status(201).json(row);
    } catch (err) {
      if (err.code === "23503") throw new HttpError(400, "Reloj no encontrado");
      throw err;
    }
  },

  async PUT(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const f = readFeatured(req.body || {});
    try {
      const rows = await db()`
        update featured_pieces set
          watch_id = ${f.watchId}, title = ${f.title}, title_em = ${f.titleEm}, description = ${f.description},
          facts = ${JSON.stringify(f.facts)}::jsonb, published = ${f.published}, sort_order = ${f.sortOrder}
        where id = ${id}
        returning id`;
      if (!rows.length) throw new HttpError(404, "Pieza destacada no encontrada");
      res.status(200).json(rows[0]);
    } catch (err) {
      if (err.code === "23503") throw new HttpError(400, "Reloj no encontrado");
      throw err;
    }
  },

  async DELETE(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const rows = await db()`delete from featured_pieces where id = ${id} returning id`;
    if (!rows.length) throw new HttpError(404, "Pieza destacada no encontrada");
    res.status(204).end();
  },
});
