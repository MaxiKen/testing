import { qs } from "../utils/helpers.js";
export function toast(message) {
  let root = qs("#toast-root");
  if (!root) { root = document.createElement("div"); root.id = "toast-root"; root.className = "toast-root"; document.body.append(root); }
  const el = document.createElement("div");
  el.className = "toast"; el.setAttribute("role", "status"); el.textContent = message;
  root.append(el);
  setTimeout(() => el.remove(), 3600);
}
