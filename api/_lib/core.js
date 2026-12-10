import { neon } from "@neondatabase/serverless";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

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

const scryptAsync = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

async function verifyHash(password, stored) {
  const [scheme, salt, hash] = stored.split("$");
  const expected = Buffer.from(hash || "", "base64");
  if (scheme !== "scrypt" || expected.length !== 64) return false;
  return timingSafeEqual(await scryptAsync(password, Buffer.from(salt, "base64"), 64), expected);
}

async function storedHash() {
  try {
    const [row] = await db()`select password_hash from admin_auth where id`;
    return row?.password_hash ?? null;
  } catch (err) {
    if (err.code === "42P01") return null; // todavía no existe la tabla
    throw err;
  }
}

// Manda la contraseña guardada en la base. ADMIN_PASSWORD solo sirve mientras no haya ninguna.
export async function checkPassword(password) {
  const hash = await storedHash();
  if (hash) return verifyHash(password, hash);
  const initial = process.env.ADMIN_PASSWORD;
  if (!initial) throw new HttpError(503, "No hay contraseña de administrador configurada");
  return timingSafeEqual(digest(password), digest(initial));
}

export async function requireAdmin(req) {
  const header = req.headers.authorization || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!given || !(await checkPassword(given))) throw new HttpError(401, "No autorizado");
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
