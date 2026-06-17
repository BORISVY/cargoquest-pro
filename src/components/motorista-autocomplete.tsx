import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  value: string;
  onChange: (v: string) => void;
}

let cache: string[] | null = null;
async function loadMotoristas(): Promise<string[]> {
  if (cache) return cache;
  const { data } = await supabase.from("cargas").select("motorista").not("motorista", "is", null);
  const set = new Set<string>();
  (data ?? []).forEach((r: any) => { if (r.motorista) set.add(String(r.motorista).trim()); });
  cache = Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  return cache;
}
export function refreshMotoristas() { cache = null; }

export function MotoristaAutocomplete({ value, onChange }: Props) {
  const [list, setList] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { loadMotoristas().then(setList); }, []);

  const sugs = useMemo(() => {
    if (!open) return [];
    const q = value.trim().toLowerCase();
    if (!q) return list.slice(0, 10);
    return list.filter(m => m.toLowerCase().includes(q)).slice(0, 10);
  }, [open, value, list]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref} className="relative">
      <Input
        value={value}
        placeholder="Nome do motorista"
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHighlight(0); }}
        onKeyDown={(e) => {
          if (!open || !sugs.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHighlight(h => Math.min(h + 1, sugs.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight(h => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); onChange(sugs[highlight]); setOpen(false); }
          else if (e.key === "Escape") { setOpen(false); }
        }}
      />
      {open && sugs.length > 0 && (
        <div className="absolute z-50 mt-1 w-full bg-popover border rounded-md shadow-lg max-h-60 overflow-auto">
          {sugs.map((m, i) => (
            <button
              type="button"
              key={m}
              onMouseEnter={() => setHighlight(i)}
              onClick={() => { onChange(m); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-sm ${i === highlight ? "bg-accent" : ""}`}
            >
              {m}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
