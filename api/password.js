import { db, route, requireAdmin, checkPassword, hashPassword, HttpError } from "./_lib/core.js";

// Viaja en el header Authorization: solo caracteres Latin-1 y sin espacios en las puntas.
const VALID = /^(?! )[\x20-\x7e\xa1-\xff]{10,128}(?<! )$/;

export default route({
  async PUT(req, res) {
    await requireAdmin(req);
    const { current, next } = req.body || {};
    // 400 y no 401, para que el panel muestre el error sin cerrar la sesión
    if (typeof current !== "string" || !(await checkPassword(current))) {
      throw new HttpError(400, "La contraseña actual no es correcta");
    }
    if (typeof next !== "string" || !VALID.test(next)) {
      throw new HttpError(400, "La nueva necesita entre 10 y 128 caracteres, sin emojis ni espacios al principio o al final");
    }
    const hash = await hashPassword(next);
    try {
      await db()`
        insert into admin_auth (id, password_hash) values (true, ${hash})
        on conflict (id) do update set password_hash = excluded.password_hash, updated_at = now()`;
    } catch (err) {
      if (err.code === "42P01") throw new HttpError(503, "Falta crear la tabla: ejecutá db/admin-auth.sql en Neon");
      throw err;
    }
    res.status(204).end();
  },
});
