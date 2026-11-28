import { useEffect, useId, useState } from "react";

export interface ComboOption {
  value: string;
  label: string;
}

/** "S-1 AKUNTANSI (855)" → "S-1 AKUNTANSI": hitungan hanya hiasan daftar. */
const base = (label: string) => label.replace(/\s*\(\d+\)$/, "");

/**
 * Input teks + <datalist>: browser menyaring opsi saat mengetik (1.338 jurusan
 * terlalu panjang untuk <select>). Filter baru dikomit bila teks cocok persis
 * dengan satu opsi — API memakai exact match, jadi teks ambigu dibiarkan.
 */
export default function ComboBox({
  value,
  options,
  placeholder,
  ariaLabel,
  onChange,
}: {
  value: string;
  options: ComboOption[];
  placeholder: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const [text, setText] = useState(() => labelOf(value));

  useEffect(() => setText(labelOf(value)), [value]);

  const resolve = (raw: string): string | null => {
    const needle = raw.trim().toLowerCase();
    if (!needle) return "";
    const exact = options.find(
      (o) => o.value.toLowerCase() === needle || base(o.label).toLowerCase() === needle,
    );
    if (exact) return exact.value;
    const partial = options.filter(
      (o) => o.value.toLowerCase().includes(needle) || base(o.label).toLowerCase().includes(needle),
    );
    return partial.length === 1 ? partial[0].value : null;
  };

  return (
    <>
      <input
        className="input combo"
        list={id}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          const hit = resolve(next);
          if (hit !== null && hit !== value) onChange(hit);
        }}
        onBlur={() => setText(labelOf(value))}
      />
      <datalist id={id}>
        {options.map((o) => (
          <option key={o.value} value={base(o.label)}>
            {o.label !== base(o.label) ? o.label : undefined}
          </option>
        ))}
      </datalist>
    </>
  );
}
