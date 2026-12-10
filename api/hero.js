import { db, route, requireAdmin, intParam, text, sniffMime, HttpError } from "./_lib/core.js";

const MAX_BYTES = 3 * 1024 * 1024;

function readSlide(body, { imageRequired }) {
  const headline = text(body.headline, 160);
  if (!headline) throw new HttpError(400, "El título es obligatorio");

  let watchId = null;
  if (body.watch_id != null && body.watch_id !== "") watchId = intParam(body.watch_id, "watch_id");

  let b64 = null;
  let mime = null;
  if (typeof body.image === "string" && body.image) {
    const buf = Buffer.from(body.image, "base64");
    if (buf.length > MAX_BYTES) throw new HttpError(413, "La imagen supera los 3 MB");
    mime = sniffMime(buf);
    if (!mime) throw new HttpError(415, "Formato no soportado: usá JPG, PNG o WEBP");
    b64 = buf.toString("base64");
  } else if (imageRequired) {
    throw new HttpError(400, "Falta la imagen del banner");
  }

  const sortOrder = Number(body.sort_order ?? 0);
  return {
    headline,
    headlineEm: text(body.headline_em, 80),
    subtitle: text(body.subtitle, 300),
    watchId,
    b64,
    mime,
    published: body.published !== false,
    sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
  };
}

const imageSrc = (s) =>
  s.has_data
    ? `/api/hero?image=${s.id}&v=${new Date(s.updated_at).getTime()}`
    : /^https?:\/\//.test(s.image_url) ? s.image_url : `/${String(s.image_url).replace(/^\/+/, "")}`;

export default route({
  async GET(req, res) {
    if (req.query.image) {
      const id = intParam(req.query.image, "image");
      const [img] = await db()`select image_mime, image_url, encode(image_data, 'base64') as b64 from hero_slides where id = ${id}`;
      if (!img) throw new HttpError(404, "Imagen no encontrada");
      if (img.image_url) {
        res.setHeader("Location", /^https?:\/\//.test(img.image_url) ? img.image_url : `/${img.image_url.replace(/^\/+/, "")}`);
        return res.status(302).end();
      }
      res.setHeader("Content-Type", img.image_mime);
      res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
      return res.status(200).end(Buffer.from(img.b64, "base64"));
    }

    const all = req.query.all === "1";
    if (all) await requireAdmin(req);
    const rows = await db()`
      select s.id, s.headline, s.headline_em, s.subtitle, s.watch_id, s.image_url,
             (s.image_data is not null) as has_data, s.published, s.sort_order, s.updated_at,
             w.slug as watch_slug, w.brand as watch_brand, w.name as watch_name
      from hero_slides s
      left join watches w on w.id = s.watch_id
      where ${all}::boolean or s.published
      order by s.sort_order, s.id`;
    res.setHeader("Cache-Control", all ? "no-store" : "public, max-age=0, s-maxage=10, stale-while-revalidate=60");
    res.status(200).json(rows.map(({ has_data, image_url, updated_at, ...s }) => ({ ...s, image: imageSrc({ ...s, has_data, image_url, updated_at }) })));
  },

  async POST(req, res) {
    await requireAdmin(req);
    const s = readSlide(req.body || {}, { imageRequired: true });
    try {
      const [row] = await db()`
        insert into hero_slides (headline, headline_em, subtitle, watch_id, image_mime, image_data, published, sort_order)
        values (${s.headline}, ${s.headlineEm}, ${s.subtitle}, ${s.watchId}, ${s.mime}, decode(${s.b64}, 'base64'),
                ${s.published}, ${s.sortOrder})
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
    const s = readSlide(req.body || {}, { imageRequired: false });
    try {
      const rows = await db()`
        update hero_slides set
          headline = ${s.headline}, headline_em = ${s.headlineEm}, subtitle = ${s.subtitle},
          watch_id = ${s.watchId}, published = ${s.published}, sort_order = ${s.sortOrder},
          image_data = case when ${s.b64}::text is not null then decode(${s.b64}::text, 'base64') else image_data end,
          image_mime = case when ${s.b64}::text is not null then ${s.mime}::text else image_mime end,
          image_url  = case when ${s.b64}::text is not null then null else image_url end
        where id = ${id}
        returning id`;
      if (!rows.length) throw new HttpError(404, "Banner no encontrado");
      res.status(200).json(rows[0]);
    } catch (err) {
      if (err.code === "23503") throw new HttpError(400, "Reloj no encontrado");
      throw err;
    }
  },

  async DELETE(req, res) {
    await requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const rows = await db()`delete from hero_slides where id = ${id} returning id`;
    if (!rows.length) throw new HttpError(404, "Banner no encontrado");
    res.status(204).end();
  },
});
