import { neon } from "@neondatabase/serverless";
import { createHash, timingSafeEqual } from "node:crypto";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let sql;
export function db() {
  if (!process.env.DATABASE_URL) throw new HttpError(503, "Falta configurar DATABASE_URL en Vercel");
  sql ??= neon(process.env.DATABASE_URL);
  return sql;
}

const digest = (s) => createHash("sha256").update(s).digest();

export function requireAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new HttpError(503, "Falta configurar ADMIN_PASSWORD en Vercel");
  const header = req.headers.authorization || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!timingSafeEqual(digest(given), digest(expected))) throw new HttpError(401, "No autorizado");
}

export function intParam(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${label} inválido`);
  return n;
}

export function route(handlers) {
  return async (req, res) => {
    const handler = handlers[req.method];
    if (!handler) {
      res.setHeader("Allow", Object.keys(handlers).join(", "));
      return res.status(405).json({ error: "Método no permitido" });
    }
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      console.error(err);
      res.status(500).json({ error: "Error del servidor" });
    }
  };
}
