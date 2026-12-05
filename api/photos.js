import { db, route, requireAdmin, intParam, HttpError } from "./_lib/core.js";

const MAX_BYTES = 3 * 1024 * 1024;

function sniffMime(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export default route({
  async GET(req, res) {
    const id = intParam(req.query.id, "id");
    const [photo] = await db()`
      select mime_type, url, encode(data, 'base64') as b64 from watch_photos where id = ${id}`;
    if (!photo) throw new HttpError(404, "Foto no encontrada");
    if (photo.url) {
      res.setHeader("Location", /^https?:\/\//.test(photo.url) ? photo.url : `/${photo.url.replace(/^\/+/, "")}`);
      return res.status(302).end();
    }
    res.setHeader("Content-Type", photo.mime_type);
    res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
    res.status(200).end(Buffer.from(photo.b64, "base64"));
  },

  async POST(req, res) {
    requireAdmin(req);
    const { watch_id: watchId, data } = req.body || {};
    const wid = intParam(watchId, "watch_id");
    if (typeof data !== "string" || !data) throw new HttpError(400, "Falta la imagen");

    const buf = Buffer.from(data, "base64");
    if (buf.length > MAX_BYTES) throw new HttpError(413, "La imagen supera los 3 MB");
    const mime = sniffMime(buf);
    if (!mime) throw new HttpError(415, "Formato no soportado: usá JPG, PNG o WEBP");

    try {
      const [row] = await db()`
        insert into watch_photos (watch_id, position, mime_type, data)
        values (${wid},
                (select coalesce(max(position) + 1, 0) from watch_photos where watch_id = ${wid}),
                ${mime}, decode(${buf.toString("base64")}, 'base64'))
        returning id`;
      res.status(201).json({ id: row.id, src: `/api/photos?id=${row.id}` });
    } catch (err) {
      if (err.code === "23503") throw new HttpError(404, "Reloj no encontrado");
      throw err;
    }
  },

  async PUT(req, res) {
    requireAdmin(req);
    const { watch_id: watchId, order } = req.body || {};
    const wid = intParam(watchId, "watch_id");
    if (!Array.isArray(order) || !order.length) throw new HttpError(400, "Orden inválido");
    const ids = order.map((v) => intParam(v, "id"));
    await db()`
      update watch_photos p set position = o.ord - 1
      from unnest(${ids}::int[]) with ordinality as o (id, ord)
      where p.id = o.id and p.watch_id = ${wid}`;
    res.status(204).end();
  },

  async DELETE(req, res) {
    requireAdmin(req);
    const id = intParam(req.query.id, "id");
    const rows = await db()`delete from watch_photos where id = ${id} returning id`;
    if (!rows.length) throw new HttpError(404, "Foto no encontrada");
    res.status(204).end();
  },
});
