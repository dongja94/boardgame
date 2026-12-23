import { useEffect, useState } from 'react';

const listeners = new Set();
let seq = 0;

export function toast(msg, type = 'info') {
  const t = { id: ++seq, msg, type };
  listeners.forEach((l) => l(t));
}

export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const l = (t) => {
      setItems((x) => [...x.slice(-3), t]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== t.id)), 2800);
    };
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return (
    <div className="toaster">
      {items.map((i) => (
        <div key={i.id} className={`toast ${i.type}`}>
          {i.msg}
        </div>
      ))}
    </div>
  );
}
