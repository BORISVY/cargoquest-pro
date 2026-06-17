import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { CargaDialog, type Carga } from "@/components/carga-dialog";
import { fmtBRL, fmtNum } from "@/lib/format";

export const Route = createFileRoute("/app/calendario")({
  head: () => ({ meta: [{ title: "Calendário de Cargas" }] }),
  component: CalendarioPage,
});

const WEEKDAYS = ["DOM","SEG","TER","QUA","QUI","SEX","SÁB"];
const MONTHS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function CalendarioPage() {
  const { profile, canSeeValor } = useAuth();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [editing, setEditing] = useState<Carga | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: cargas = [], refetch } = useQuery({
    queryKey: ["cargas-cal"],
    queryFn: async () => {
      const { data } = await supabase.from("cargas").select("*").order("data_programada");
      return (data ?? []) as Carga[];
    },
  });

  const byDay = useMemo(() => {
    const m = new Map<string, Carga[]>();
    cargas.forEach(c => {
      const k = c.data_programada;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(c);
    });
    return m;
  }, [cargas]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const today = new Date().toISOString().slice(0,10);

  // Cores vibrantes: vermelho atrasada, verde fechada, amarelo em andamento, azul agendada
  const colorFor = (c: Carga) => {
    if (c.status === "fechada") return "bg-[#16a34a] hover:bg-[#15803d] text-black border-[#14532d]";
    if (c.data_programada < today) return "bg-[#ef4444] hover:bg-[#dc2626] text-black border-[#7f1d1d]";
    if (c.percentual > 0) return "bg-[#facc15] hover:bg-[#eab308] text-black border-[#854d0e]";
    return "bg-[#3b82f6] hover:bg-[#2563eb] text-black border-[#1e3a8a]";
  };

  if (!profile) return null;

  return (
    <div className="p-3 sm:p-4 flex flex-col h-[calc(100dvh-3.5rem)] gap-3">
      <div className="flex items-center justify-between flex-wrap gap-2 shrink-0">
        <h1 className="text-xl sm:text-2xl font-bold uppercase tracking-tight">Calendário de Cargas</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 text-[10px] sm:text-xs font-bold uppercase">
            <span className="inline-block w-3 h-3 rounded bg-[#3b82f6]" /> Agendada
            <span className="inline-block w-3 h-3 rounded bg-[#facc15] ml-2" /> Andamento
            <span className="inline-block w-3 h-3 rounded bg-[#16a34a] ml-2" /> Fechada
            <span className="inline-block w-3 h-3 rounded bg-[#ef4444] ml-2" /> Atrasada
          </div>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="font-bold uppercase text-sm w-36 text-center">{MONTHS[month]} {year}</div>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" className="h-8" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>Hoje</Button>
        </div>
      </div>

      <Card className="p-1.5 flex-1 min-h-0 flex flex-col">
        <div className="grid grid-cols-7 gap-1 text-[10px] sm:text-xs font-black text-foreground mb-1 shrink-0">
          {WEEKDAYS.map(d => <div key={d} className="text-center py-1 uppercase">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1 flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${Math.ceil(cells.length / 7)}, minmax(0, 1fr))` }}>
          {cells.map((d, i) => {
            if (!d) return <div key={i} className="bg-muted/30 rounded" />;
            const dateKey = `${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
            const items = byDay.get(dateKey) ?? [];
            const isToday = dateKey === today;
            return (
              <div key={i} className={`border rounded p-0.5 sm:p-1 overflow-hidden flex flex-col min-h-0 ${isToday ? "ring-2 ring-primary bg-primary/5" : "bg-card"}`}>
                <div className={`text-[10px] sm:text-xs font-black mb-0.5 shrink-0 ${isToday ? "text-primary" : "text-foreground"}`}>{d}</div>
                <div className="flex-1 overflow-hidden space-y-0.5 min-h-0">
                  {items.slice(0, 4).map(c => {
                    const m3 = Number(c.metros_cubicos) || 0;
                    const m3str = m3.toFixed(1).replace(".", ",") + " M³";
                    const cidade = c.cidade_destino ? `${c.estado_destino}-${c.cidade_destino.toUpperCase()}` : c.estado_destino;
                    return (
                      <button key={c.id} onClick={() => { setEditing(c); setDialogOpen(true); }}
                        className={`w-full text-left text-[9px] sm:text-[10px] leading-tight font-black uppercase px-1 py-0.5 rounded border-2 truncate transition-colors ${colorFor(c)}`}
                        title={`${c.numero} · ${cidade} · ${m3str} · ${c.motorista}`}>
                        <div className="truncate">{c.numero} · {cidade}</div>
                        <div className="truncate font-bold">{m3str}</div>
                      </button>
                    );
                  })}
                  {items.length > 4 && <div className="text-[9px] sm:text-[10px] font-bold text-muted-foreground px-1">+{items.length - 4}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {editing && (
        <Card className="p-3 shrink-0">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <h3 className="font-bold uppercase">Carga {editing.numero}</h3>
              <p className="text-sm">{editing.motorista} · {editing.estado_destino}{editing.cidade_destino ? `/${editing.cidade_destino}` : ""}</p>
              <p className="text-xs text-muted-foreground">{fmtNum(editing.metros_cubicos)} m³{canSeeValor && ` · ${fmtBRL(editing.valor)}`}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Fechar</Button>
              <Button size="sm" onClick={() => setDialogOpen(true)}>Editar</Button>
            </div>
          </div>
        </Card>
      )}

      <CargaDialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) setEditing(null); }}
        carga={editing} profile={profile} onSaved={refetch} />
    </div>
  );
}
