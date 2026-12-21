// Small, data-driven pieces shared by the process stages.
import type { ReactNode } from 'react';

export function SizeBars(props: { rows: { label: string; bytes: number; pq?: boolean }[] }) {
  const max = Math.max(...props.rows.map((r) => r.bytes));
  return (
    <div className="bars">
      {props.rows.map((row) => (
        <div className="bar" key={row.label}>
          <span>{row.label}</span>
          <div className="track" aria-hidden="true">
            <div className={row.pq ? 'fill pq' : 'fill'} style={{ width: `${Math.max((row.bytes / max) * 100, 0.6)}%` }} />
          </div>
          <span>{row.bytes.toLocaleString('en-US')} B</span>
        </div>
      ))}
    </div>
  );
}

/** A hex dump with every 12th group marked, cut off by a fade. */
export function Bytes({ hex }: { hex: string }) {
  const groups = hex.match(/.{1,8}/g) ?? [];
  return (
    <p className="bytes" aria-hidden="true">
      {groups.map((g, i) => (i % 12 === 0 ? <b key={i}>{g} </b> : `${g} `))}
    </p>
  );
}

export function Meters({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <div className="meters">
      {items.map((m) => (
        <div key={m.label}>
          {m.label}
          <b>{m.value}</b>
        </div>
      ))}
    </div>
  );
}

export function short(address: string, keep = 6): string {
  return address.length > keep * 2 + 1 ? `${address.slice(0, keep)}…${address.slice(-keep)}` : address;
}
