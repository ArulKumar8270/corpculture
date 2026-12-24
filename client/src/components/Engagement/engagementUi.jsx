export const ui = {
    page: "min-h-[70vh] bg-[radial-gradient(circle_at_top,_#e7f7ff,_#ffffff_42%,_#f3fbe4)] px-4 py-6",
    adminPage: "p-4 md:p-5 bg-[#f4fbff] min-h-full",
    wrap: "max-w-5xl mx-auto",
    wrapWide: "max-w-6xl mx-auto",
    hero: "mb-5 rounded-3xl bg-gradient-to-r from-[#019ee3] via-[#12a8d8] to-[#8fbf2f] p-5 md:p-6 text-white shadow-lg",
    adminHero: "mb-4 rounded-2xl bg-gradient-to-r from-[#019ee3] to-[#7cbc2f] p-4 md:p-5 text-white shadow",
    card: "bg-white rounded-2xl shadow-md border border-[#d7eef8] p-4 md:p-5",
    input: "w-full border border-[#cfe6f2] bg-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#019ee3] focus:ring-2 focus:ring-[#019ee3]/20",
    label: "grid gap-1 text-sm font-semibold text-slate-700",
    btn: "inline-flex items-center justify-center bg-[#019ee3] hover:bg-[#017bb3] disabled:opacity-60 text-white rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm",
    btnGhost: "inline-flex items-center justify-center border border-[#019ee3] text-[#019ee3] hover:bg-[#e8f7ff] rounded-xl px-4 py-2.5 text-sm font-semibold",
    btnSoft: "inline-flex items-center justify-center bg-[#eef8d8] text-[#3f6b12] hover:bg-[#e3f3c2] rounded-xl px-4 py-2 text-sm font-semibold",
    chip: "border border-[#cfe6f2] rounded-full px-3 py-1.5 text-sm hover:border-[#019ee3]",
    chipOn: "bg-[#019ee3] border-[#019ee3] text-white rounded-full px-3 py-1.5 text-sm font-semibold",
    tableWrap: "overflow-x-auto bg-white rounded-2xl shadow-md border border-[#d7eef8]",
    th: "p-3 text-left text-xs uppercase tracking-wide",
    td: "p-3 align-top",
    modal: "fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50",
    modalCard: "bg-white rounded-2xl p-5 w-full max-w-xl grid gap-3 shadow-2xl max-h-[90vh] overflow-auto",
};

export const statusTone = (value) => {
    const text = String(value || "").toLowerCase();
    if (["paid", "completed", "sent", "yes", "available"].some((item) => text.includes(item))) return "bg-emerald-50 text-emerald-700";
    if (["pending", "open", "ready", "in progress", "in review"].some((item) => text.includes(item))) return "bg-amber-50 text-amber-700";
    if (["failed", "no", "hidden"].some((item) => text.includes(item))) return "bg-rose-50 text-rose-700";
    return "bg-slate-100 text-slate-600";
};

export const Badge = ({ children }) => (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(children)}`}>{children}</span>
);

export const EngagementHero = ({ eyebrow, title, subtitle, actions }) => (
    <div className={ui.hero}>
        {eyebrow && <div className="text-xs uppercase tracking-[0.2em] text-white/80 mb-1">{eyebrow}</div>}
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h1 className="text-2xl md:text-3xl font-extrabold">{title}</h1>
                {subtitle && <p className="text-sm text-white/90 mt-1 max-w-2xl">{subtitle}</p>}
            </div>
            {actions}
        </div>
    </div>
);

export const AdminHero = ({ title, subtitle, actions }) => (
    <div className={ui.adminHero}>
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h1 className="text-xl md:text-2xl font-extrabold">{title}</h1>
                {subtitle && <p className="text-sm text-white/90 mt-1">{subtitle}</p>}
            </div>
            {actions}
        </div>
    </div>
);

export const Field = ({ label, children, className = "" }) => (
    <label className={`${ui.label} ${className}`}>
        {label}
        {children}
    </label>
);

export const CustomerServiceLoginCard = ({ message = "Login to see companies linked to your account." }) => (
    <div className={`${ui.card} grid gap-3`}>
        <div className="text-slate-700">{message}</div>
        <a href="/login" className={`${ui.btn} w-fit`}>Login</a>
    </div>
);

export const paginateItems = (items = [], page = 1, pageSize = 10) => {
    const start = (Math.max(page, 1) - 1) * pageSize;
    return items.slice(start, start + pageSize);
};

export const clampPage = (page, total, pageSize) => {
    const totalPages = Math.max(1, Math.ceil((total || 0) / pageSize) || 1);
    return Math.min(Math.max(page, 1), totalPages);
};

export const EngagementPagination = ({
    page,
    pageSize,
    total,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [5, 10, 25, 50],
}) => {
    const totalPages = Math.max(1, Math.ceil((total || 0) / pageSize) || 1);
    const currentPage = clampPage(page, total, pageSize);
    const from = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    const to = Math.min(currentPage * pageSize, total);
    const pages = [];
    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, startPage + 4);
    for (let item = Math.max(1, endPage - 4); item <= endPage; item += 1) pages.push(item);

    if (!total) return null;

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[#e7f3f8] text-sm text-slate-600">
            <div>
                Showing {from}-{to} of {total}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2">
                    Rows
                    <select
                        className={`${ui.input} !w-auto py-1.5`}
                        value={pageSize}
                        onChange={(e) => onPageSizeChange(Number(e.target.value))}
                    >
                        {pageSizeOptions.map((size) => (
                            <option key={size} value={size}>{size}</option>
                        ))}
                    </select>
                </label>
                <button type="button" className={ui.btnGhost} disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>
                    Prev
                </button>
                {pages.map((item) => (
                    <button
                        key={item}
                        type="button"
                        className={item === currentPage ? ui.chipOn : ui.chip}
                        onClick={() => onPageChange(item)}
                    >
                        {item}
                    </button>
                ))}
                <button type="button" className={ui.btnGhost} disabled={currentPage >= totalPages} onClick={() => onPageChange(currentPage + 1)}>
                    Next
                </button>
            </div>
        </div>
    );
};
