import { useEffect, useId, useRef, useState, type ReactNode, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  LoaderCircle,
  MailCheck,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { exportCsv } from '../lib/domain';
import type { Row } from '../lib/types';
export function Button({
  children,
  secondary = false,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { secondary?: boolean }) {
  return (
    <button
      {...props}
      className={'button ' + (secondary ? 'secondary ' : '') + (props.className || '')}
    >
      {children}
    </button>
  );
}
export function Badge({ children }: { children: ReactNode }) {
  const s = String(children);
  return (
    <span
      className={
        'badge ' +
        (['active', 'Onboarded', 'Paid'].includes(s)
          ? 'green'
          : ['inactive', 'Not Interested'].includes(s)
            ? 'grey'
            : ['Unpaid', 'New', 'Partially Paid'].includes(s)
              ? 'amber'
              : 'blue')
      }
    >
      {s.replaceAll('_', ' ')}
    </span>
  );
}
export function Empty({
  title = 'No records yet',
  description = 'Your records will appear here as you add them.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Inbox size={25} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" /> Loading your workspace…
    </div>
  );
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="alert" role="alert">
      {children}
    </div>
  );
}
export function PageHeading({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="actions">{actions}</div>
    </div>
  );
}
export function Stats({ items }: { items: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <div className="stats-tray">
      {items.map((i) => (
        <div className="stat" key={i.label}>
          <p>{i.label}</p>
          <strong>{i.value}</strong>
          {i.hint && <small>{i.hint}</small>}
        </div>
      ))}
    </div>
  );
}
export interface Column {
  label: string;
  render: (row: Row) => ReactNode;
}
export function Table({
  rows,
  columns,
  title,
  filters,
  exportRows,
}: {
  rows: Row[];
  columns: Column[];
  title?: string;
  filters?: ReactNode;
  exportRows?: Record<string, unknown>[];
}) {
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(0);
  const filtered = rows.filter((r) =>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase()),
  );
  const max = Math.max(1, Math.ceil(filtered.length / 12));
  const current = Math.min(page, max - 1);
  return (
    <section className="card table-card">
      {title && (
        <div className="section-title">
          <h2>{title}</h2>
          <span className="count">{rows.length}</span>
        </div>
      )}
      <div className="table-tools">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search records"
            placeholder="Search records…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {filters}
        {exportRows && (
          <Button
            secondary
            disabled={!filtered.length}
            onClick={() => {
              const ids = new Set(filtered.map((r) => r.id));
              exportCsv(
                title || 'records',
                exportRows.filter((r) => ids.has(String(r.id))),
              );
            }}
          >
            <Download size={15} /> Export CSV
          </Button>
        )}
      </div>
      {!filtered.length ? (
        <Empty
          title={search ? 'No matching records' : 'No records yet'}
          description={
            search
              ? 'Try another search or adjust your filters.'
              : 'Add your first record to get started.'
          }
        />
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map((c, i) => (
                  <th key={i}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(current * 12, current * 12 + 12).map((r) => (
                <tr key={r.id}>
                  {columns.map((c, i) => (
                    <td key={i}>{c.render(r)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="pagination">
        <span>
          {filtered.length ? current * 12 + 1 : 0}–{Math.min(filtered.length, (current + 1) * 12)}{' '}
          of {filtered.length}
        </span>
        <div>
          <Button
            secondary
            aria-label="Previous page"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={16} />
          </Button>
          <span>
            {current + 1} / {max}
          </span>
          <Button
            secondary
            aria-label="Next page"
            disabled={current + 1 >= max}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
    </section>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export type Field = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: { value: string; label: string }[];
  min?: string;
  max?: string;
  step?: string;
  wide?: boolean;
  disabled?: boolean;
  hint?: string;
};
export function Fields({
  fields,
  values,
  setValues,
  disabled = false,
}: {
  fields: Field[];
  values: Record<string, string>;
  setValues: (v: Record<string, string>) => void;
  disabled?: boolean;
}) {
  return (
    <div className="form-grid">
      {fields.map((f) => (
        <label className={'field ' + (f.wide ? 'wide' : '')} key={f.name}>
          <span>
            {f.label}
            {f.required && <b aria-hidden> *</b>}
          </span>
          {f.options ? (
            <select
              name={f.name}
              required={f.required}
              disabled={disabled || f.disabled}
              value={values[f.name] || ''}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
            >
              <option value="">Select…</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : f.type === 'textarea' ? (
            <textarea
              name={f.name}
              required={f.required}
              disabled={disabled || f.disabled}
              rows={3}
              value={values[f.name] || ''}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
            />
          ) : (
            <input
              name={f.name}
              type={f.type || 'text'}
              required={f.required}
              disabled={disabled || f.disabled}
              min={f.min}
              max={f.max}
              step={f.step}
              value={values[f.name] || ''}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
            />
          )}{' '}
          {f.hint && <small>{f.hint}</small>}
        </label>
      ))}
    </div>
  );
}
export function Editor({
  title,
  fields,
  initial,
  onSave,
  onClose,
  children,
  saveLabel = 'Save changes',
}: {
  title: string;
  fields: Field[];
  initial?: Record<string, unknown>;
  onSave: (v: Record<string, string>) => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
  saveLabel?: string;
}) {
  const [values, setValues] = useState<Record<string, string>>(
      Object.fromEntries(
        Object.entries(initial || {}).map(([k, v]) => [k, v == null ? '' : String(v)]),
      ),
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave(values);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <fieldset disabled={busy} className="form-fieldset">
            <Fields fields={fields} values={values} setValues={setValues} />
            {children}
          </fieldset>
          {error && <Alert>{error}</Alert>}
        </div>
        <div className="modal-footer">
          <Button type="button" secondary disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle size={16} className="spin" /> Saving…
              </>
            ) : (
              saveLabel
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function SuccessModal({
  title,
  description,
  details,
  onClose,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  details?: string[];
  onClose: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="success-modal-backdrop" onClick={onClose}>
      <div
        className="success-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="success-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="success-modal-icon">
          <CheckCircle2 size={32} />
        </div>
        <h2 id="success-title">{title}</h2>
        <p>{description}</p>
        {details && details.length > 0 && (
          <ul className="success-modal-details">
            {details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        )}
        <div className="success-modal-actions">
          <Button onClick={onAction || onClose}>{actionLabel || 'Continue'}</Button>
          {!onAction && (
            <button className="text-button" onClick={onClose}>
              Dismiss
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Toast({ message }: { message: string }) {
  return message ? (
    <div className="toast" role="status">
      <CheckCircle2 size={19} />
      {message}
    </div>
  ) : null;
}
