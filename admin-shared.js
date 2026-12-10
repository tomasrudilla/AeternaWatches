const Admin = {
  KEY: "aeterna-admin",

  get password() {
    return sessionStorage.getItem(this.KEY) || "";
  },

  setPassword(p) {
    sessionStorage.setItem(this.KEY, p);
  },

  logout() {
    sessionStorage.removeItem(this.KEY);
    location.href = "admin.html";
  },

  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  },

  stars(n) {
    n = Math.max(1, Math.min(5, Number(n) || 5));
    return "★".repeat(n) + "☆".repeat(5 - n);
  },

  async loadImage(file) {
    try { return await createImageBitmap(file); }
    catch {
      return new Promise((ok, fail) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => fail(new Error(`No se pudo leer ${file.name}`));
        im.src = URL.createObjectURL(file);
      });
    }
  },

  async toJpegBase64(file, max = 1600, quality = 0.85) {
    const src = await this.loadImage(file);
    const k = Math.min(1, max / Math.max(src.width, src.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(src.width * k);
    canvas.height = Math.round(src.height * k);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", quality));
    return new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result.split(",")[1]);
      r.readAsDataURL(blob);
    });
  },

  async api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.password}`, ...(options.headers || {}) },
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.status === 401) {
      // en el login no se recarga la página, así se ve el error
      if (this.signingIn) throw new Error("Contraseña incorrecta");
      this.logout();
      throw new Error("Sesión vencida");
    }
    if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
    return data;
  },

  toast(msg) {
    let el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(Admin._toastT);
    Admin._toastT = setTimeout(() => el.classList.remove("on"), 2800);
  },

  requireAuth() {
    if (!this.password) {
      location.replace("admin.html");
      return false;
    }
    return true;
  },

  mountSidebar(active) {
    const nav = document.getElementById("side-nav");
    if (!nav) return;
    nav.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.classList.toggle("on", btn.dataset.nav === active);
    });
    document.getElementById("logout")?.addEventListener("click", () => Admin.logout());
  },
};

window.Admin = Admin;