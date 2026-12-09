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

export function text(value, max) {
  if (value == null) return null;
  const t = String(value).trim();
  return t ? t.slice(0, max) : null;
}

export function sniffMime(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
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
