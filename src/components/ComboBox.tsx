import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface ComboOption {
  value: string;
  label: string;
}

/** "S-1 AKUNTANSI (855)" → "S-1 AKUNTANSI": hitungan cuma hiasan daftar. */
const base = (label: string) => label.replace(/\s*\(\d+\)$/, "");

const SHOWN = 200;

/**
 * Combobox kustom: klik langsung menampilkan seluruh opsi, mengetik menyaring,
 * panah/Enter memilih. <datalist> tidak dipakai karena Chrome baru menampilkan
 * daftarnya setelah ada ketikan.
 */
export default function ComboBox({
  value,
  options,
  placeholder,
  clearLabel,
  ariaLabel,
  onChange,
}: {
  value: string;
  options: ComboOption[];
  placeholder: string;
  clearLabel?: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);
  const all = useMemo(
    () => (clearLabel ? [{ value: "", label: clearLabel }, ...options] : options),
    [options, clearLabel],
  );
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (o) => base(o.label).toLowerCase().includes(needle) || o.value.toLowerCase().includes(needle),
    );
  }, [all, query]);
  const shown = list.slice(0, SHOWN);

  useEffect(() => setActive(0), [query, open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const commit = (v: string) => {
    onChange(v);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="combo" ref={wrap}>
      <input
        className="input"
        role="combobox"
        aria-expanded={open}
        aria-controls={id}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        autoComplete="off"
        value={open ? query : selected ? base(selected.label) : ""}
        placeholder={open && selected ? base(selected.label) : placeholder}
        onFocus={() => {
          setQuery("");
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) {
              setOpen(true);
              return;
            }
            if (shown.length === 0) return;
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + shown.length) % shown.length);
          } else if (e.key === "Enter") {
            const hit = shown[active];
            if (open && hit) {
              e.preventDefault();
              commit(hit.value);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        onBlur={() => setOpen(false)}
      />
      {open ? (
        <ul className="combo-list" id={id} role="listbox">
          {shown.length === 0 ? <li className="combo-empty">Tidak ada opsi cocok.</li> : null}
          {shown.map((o, i) => (
            <li key={o.value || "__all"}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={i === active ? "combo-option active" : "combo-option"}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => commit(o.value)}
              >
                {o.label}
              </button>
            </li>
          ))}
          {list.length > shown.length ? (
            <li className="combo-empty">{list.length - shown.length} opsi lain — ketik untuk menyaring.</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
