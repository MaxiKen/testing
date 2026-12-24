export function renderPagination(el, { page, totalPages, total, pageSize, onPage }) {
  if (!el) return;
  if (totalPages <= 1) { el.innerHTML = total ? `<p class="pagination-info">Showing all ${total} result${total === 1 ? "" : "s"}</p>` : ""; return; }
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  el.innerHTML = `<nav class="pagination" aria-label="Pagination">
      <button class="page-btn" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>‹ Prev</button>
      ${pages.map(p => p === "…" ? `<span aria-hidden="true">…</span>`
        : `<button class="page-btn ${p === page ? "active" : ""}" data-page="${p}" ${p === page ? 'aria-current="page"' : ""}>${p}</button>`).join("")}
      <button class="page-btn" data-page="${page + 1}" ${page === totalPages ? "disabled" : ""}>Next ›</button>
    </nav>
    <p class="pagination-info">Page ${page} of ${totalPages} · ${total} result${total === 1 ? "" : "s"} · ${pageSize} per page</p>`;
  el.querySelectorAll("[data-page]").forEach(b => b.onclick = () => onPage(+b.dataset.page));
}
export const paginate = (list, page, pageSize) => list.slice((page - 1) * pageSize, page * pageSize);
