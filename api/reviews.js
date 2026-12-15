import { db, route, requireAdmin, intParam, HttpError } from "./_lib/core.js";

function text(value, max) {
  if (value == null) return null;
  const t = String(value).trim();
  return t ? t.slice(0, max) : null;
}

function readReview(body) {
  const client_name = text(body.client_name, 80);
  const quote = text(body.quote, 1000);
  if (!client_name || !quote) throw new HttpError(400, "Nombre y reseña son obligatorios");

  let stars = Number(body.stars ?? 5);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) stars = 5;

  const sortOrder = Number(body.sort_order ?? 0);
  let watchId = null;
  if (body.watch_id != null && body.watch_id !== "") watchId = intParam(body.watch_id, "Reloj");

  return {
    client_name,
    watchId,
    // Con reloj elegido, el texto libre no se usa; sin reloj se conserva el de antes.
    context: watchId ? null : text(body.context, 120),
    quote,
    stars,
    published: body.published !== false,
    sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
  };
}

export default route({
  async GET(req, res) {
    const all = req.query.all === "1";
    if (all) await requireAdmin(req);
    const rows = await db()`
      select r.id, r.client_name, r.context, r.watch_id, r.quote, r.stars, r.published, r.sort_order, r.created_at,
             coalesce(w.brand || ' ' || w.name, r.context) as label,
             (select coalesce(p.url, '/api/photos?id=' || p.id) from watch_photos p
              where p.watch_id = w.id order by p.position, p.id limit 1) as photo
      from client_reviews r
      left join watches w on w.id = r.watch_id
      where ${all}::boolean or r.published
      order by r.sort_order, r.created_at desc`;
    res.setHeader("Cache-Control", all ? "no-store" : "public, max-age=0, s-maxage=10, stale-while-revalidate=60");
    res.status(200).json(rows);
  },

  async POST(req, res) {
    await requireAdmin(req);
    const r = readReview(req.body || {});
    const [row] = await db()`
      insert into client_reviews (client_name, context, watch_id, quote, stars, published, sort_order)
      values (${r.client_name}, ${r.context}, ${r.watchId}, ${r.quote}, ${r.stars}, ${r.published}, ${r.sortOrder})
      returning id`;
    res.status(201).json(row);
  },

  async PUT(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const r = readReview(req.body || {});
    const rows = await db()`
      update client_reviews set
        client_name = ${r.client_name}, context = ${r.context}, watch_id = ${r.watchId}, quote = ${r.quote},
        stars = ${r.stars}, published = ${r.published}, sort_order = ${r.sortOrder}
      where id = ${id}
      returning id`;
    if (!rows.length) throw new HttpError(404, "Reseña no encontrada");
    res.status(200).json(rows[0]);
  },

  async DELETE(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const rows = await db()`delete from client_reviews where id = ${id} returning id`;
    if (!rows.length) throw new HttpError(404, "Reseña no encontrada");
    res.status(204).end();
  },
});