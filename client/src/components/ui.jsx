import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Inbox, Loader2, X } from "lucide-react";

export function Button({ variant = "primary", size, icon: Icon, loading, disabled, children, className = "", ...props }) {
  return (
    <button className={`btn btn-${variant} ${size ? `btn-${size}` : ""} ${className}`} disabled={loading || disabled} {...props}>
      {loading ? <Loader2 className="spin" size={16} /> : Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

export function Card({ title, subtitle, action, children, className = "", padded = true }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={padded ? "card-body" : ""}>{children}</div>
    </section>
  );
}

export const Badge = ({ tone = "neutral", children }) => <span className={`badge badge-${tone}`}>{children}</span>;

/** One number with its name. Give it `to` and it becomes a link to the page with the details. */
export function Stat({ label, value, hint, icon: Icon, tone = "brand", to }) {
  const body = (
    <>
      {Icon && <span className={`stat-icon tone-${tone}`}><Icon size={20} /></span>}
      <span className="grow">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value}</span>
        {hint && <span className="stat-hint">{hint}</span>}
      </span>
      {to && <ChevronRight size={18} className="stat-go" />}
    </>
  );
  return to ? <Link to={to} className="stat stat-link">{body}</Link> : <div className="stat">{body}</div>;
}

/** The one thing that matters most on a page: a short message, one action, and an optional visual. */
export function Focus({ label, title, children, action, aside, tone = "navy" }) {
  return (
    <section className={`focus focus-${tone}`}>
      <div>
        {label && <p className="focus-label">{label}</p>}
        <h2>{title}</h2>
        {children && <p className="focus-text">{children}</p>}
        {action && <div className="focus-action">{action}</div>}
      </div>
      {aside}
    </section>
  );
}

export function Ring({ value, label, size = 132 }) {
  const r = 52;
  const length = 2 * Math.PI * r;
  const shown = Math.min(100, Math.max(0, value));
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${value}% ${label ?? ""}`}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r={r} className="ring-track" />
        {shown > 0 && <circle cx="60" cy="60" r={r} className="ring-value" strokeDasharray={`${(shown / 100) * length} ${length}`} />}
      </svg>
      <div><strong>{value}%</strong>{label && <small>{label}</small>}</div>
    </div>
  );
}

/** Details that stay closed until someone asks for them. */
export function Disclosure({ title, meta, open = false, children, className = "" }) {
  return (
    <details className={`disclosure ${className}`} open={open}>
      <summary>
        <span className="grow">{title}</span>
        {meta}
        <ChevronDown size={18} className="chev" />
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

/** Shows a long list one page at a time. `cap` is the most rows the API sends for one search. */
export function Paged({ rows, size = 10, cap, children }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages - 1);
  const from = current * size;
  return (
    <>
      {children(rows.slice(from, from + size))}
      {rows.length > size && (
        <div className="paged">
          <span className="muted small">
            {from + 1}–{Math.min(from + size, rows.length)} of {rows.length}
            {cap && rows.length >= cap ? "+ · search to find more" : ""}
          </span>
          <div>
            <button type="button" className="icon-btn" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Previous page"><ChevronLeft size={18} /></button>
            <button type="button" className="icon-btn" onClick={() => setPage(current + 1)} disabled={current >= pages - 1} aria-label="Next page"><ChevronRight size={18} /></button>
          </div>
        </div>
      )}
    </>
  );
}

export function Progress({ value, tone = "brand" }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <span className={`tone-bg-${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, children }) {
  return (
    <div className="empty">
      <Icon size={28} />
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export const Spinner = ({ label = "Loading…" }) => (
  <div className="loading" role="status">
    <Loader2 className="spin" size={22} /> {label}
  </div>
);

export function Alert({ tone = "info", title, children, action }) {
  const Icon = tone === "success" ? CheckCircle2 : AlertCircle;
  return (
    <div className={`alert alert-${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <Icon size={18} />
      <div>
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** Renders loading / error states and calls children(data) when ready. */
export function Load({ state, children, label }) {
  if (state.loading && !state.data) return <Spinner label={label} />;
  if (state.error) return <Alert tone="danger" title="Could not load this page">{state.error.message}</Alert>;
  if (!state.data) return null;
  return children(state.data);
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted lead">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Modal({ open, title, onClose, children, footer, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`modal ${wide ? "modal-wide" : ""}`} onClose={onClose} onCancel={onClose}>
      {open && (
        <>
          <header className="modal-head">
            <h3>{title}</h3>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </header>
          <div className="modal-body">{children}</div>
          {footer && <footer className="modal-foot">{footer}</footer>}
        </>
      )}
    </dialog>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} className={value === t.value ? "active" : ""} onClick={() => onChange(t.value)}>
          {t.label}
          {t.count !== undefined && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, size = 36 }) {
  const initials = name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {initials}
    </span>
  );
}

// ── Toasts ──
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const notify = useCallback((message, tone = "success") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.tone === "danger" ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** Minimal, safe Markdown for advisor replies: **bold**, bullet lists, paragraphs. */
export function Markdown({ text }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (line) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
  return blocks.map((block, i) => {
    const lines = block.split("\n");
    if (lines.every((l) => /^\s*[-*•]\s|^\s*\d+\.\s/.test(l))) {
      return (
        <ul key={i}>
          {lines.map((l, j) => (
            <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s/, ""))}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={i}>
        {lines.map((l, j) => (
          <span key={j}>
            {inline(l.replace(/^#+\s/, ""))}
            {j < lines.length - 1 && <br />}
          </span>
        ))}
      </p>
    );
  });
}
