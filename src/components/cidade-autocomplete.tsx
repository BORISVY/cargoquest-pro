import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { loadCidades, searchCidades, type Cidade } from "@/lib/cidades";

interface Props {
  value: string;
  uf?: string;
  onChange: (cidade: string, uf: string) => void;
  placeholder?: string;
}

export function CidadeAutocomplete({ value, uf, onChange, placeholder }: Props) {
  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { loadCidades().then(setCidades); }, []);

  const suggestions = useMemo(
    () => (open && value ? searchCidades(cidades, value, 12) : []),
    [open, value, cidades]
  );

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const pick = (c: Cidade) => {
    onChange(c.nome, c.uf);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <Input
        value={value}
        placeholder={placeholder ?? "Digite o nome da cidade..."}
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value, uf ?? ""); setOpen(true); setHighlight(0); }}
        onKeyDown={(e) => {
          if (!open || !suggestions.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHighlight(h => Math.min(h + 1, suggestions.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight(h => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); pick(suggestions[highlight]); }
          else if (e.key === "Escape") { setOpen(false); }
        }}
      />
      {uf && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">{uf}</span>}
      {open && suggestions.length > 0 && (
        <div className="absolute z-50 mt-1 w-full bg-popover border rounded-md shadow-lg max-h-60 overflow-auto">
          {suggestions.map((c, i) => (
            <button
              type="button"
              key={c.nome + c.uf}
              onMouseEnter={() => setHighlight(i)}
              onClick={() => pick(c)}
              className={`w-full text-left px-3 py-1.5 text-sm flex justify-between gap-2 ${i === highlight ? "bg-accent" : ""}`}
            >
              <span>{c.nome}</span>
              <span className="text-xs text-muted-foreground">{c.uf}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
