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

  async api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.password}`, ...(options.headers || {}) },
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.status === 401) {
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