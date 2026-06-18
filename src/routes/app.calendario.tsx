import { createFileRoute } from "@tanstack/react-router";
import { friendlyDbError } from "@/lib/db-errors";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Pencil, Trash2, MapPin, User, Package, DollarSign, Route as RouteIcon, Calendar as CalIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { CargaDialog, type Carga } from "@/components/carga-dialog";
import { fmtBRL, fmtNum } from "@/lib/format";
import { feriadosBR } from "@/lib/feriados";
import { toast } from "sonner";

export const Route = createFileRoute("/app/calendario")({
  head: () => ({ meta: [{ title: "Calendário de Cargas" }] }),
  component: CalendarioPage,
});

const WEEKDAYS = ["DOM","SEG","TER","QUA","QUI","SEX","SÁB"];
const MONTHS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function CalendarioPage() {
  const { profile, canSeeValor, canEditCargas } = useAuth();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [editing, setEditing] = useState<Carga | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState<string | null>(null);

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
  const holidays = useMemo(() => feriadosBR(year), [year]);
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const today = new Date().toISOString().slice(0,10);

  // Tags coloridas para cards (sem borda, texto preto em negrito)
  const tagFor = (c: Carga) => {
    if (c.status === "fechada") return "bg-[#22c55e]";
    if (c.data_programada < today) return "bg-[#ef4444]";
    if (c.percentual > 0) return "bg-[#facc15]";
    return "bg-[#60a5fa]";
  };
  const statusLabel = (c: Carga) => {
    if (c.status === "fechada") return { txt: "Fechada", cls: "bg-[#22c55e]" };
    if (c.data_programada < today) return { txt: "Atrasada", cls: "bg-[#ef4444]" };
    if (c.percentual > 0) return { txt: "Andamento", cls: "bg-[#facc15]" };
    return { txt: "Agendada", cls: "bg-[#60a5fa]" };
  };

  const openDay = (dateKey: string) => setDayOpen(dateKey);
  const openEdit = (c: Carga) => { setEditing(c); setDialogOpen(true); };
  const handleDelete = async (c: Carga) => {
    if (!confirm(`Excluir a carga ${c.numero}?`)) return;
    const { error } = await supabase.from("cargas").delete().eq("id", c.id);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("Carga excluída");
    refetch();
  };

  if (!profile) return null;

  const dayItems = dayOpen ? (byDay.get(dayOpen) ?? []) : [];
  const dayHoliday = dayOpen ? holidays.get(dayOpen) : null;
  const fmtDayLong = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return `${d.toString().padStart(2,"0")} de ${MONTHS[m-1]} de ${y}`;
  };

  return (
    <div className="p-3 sm:p-4 flex flex-col h-[calc(100dvh-3.5rem)] gap-3">
      <div className="flex items-center justify-between flex-wrap gap-2 shrink-0">
        <h1 className="text-xl sm:text-2xl font-bold uppercase tracking-tight">Calendário de Cargas</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 text-[10px] sm:text-xs font-bold uppercase">
            <span className="inline-block w-3 h-3 rounded bg-[#60a5fa]" /> Agendada
            <span className="inline-block w-3 h-3 rounded bg-[#facc15] ml-2" /> Andamento
            <span className="inline-block w-3 h-3 rounded bg-[#22c55e] ml-2" /> Fechada
            <span className="inline-block w-3 h-3 rounded bg-[#ef4444] ml-2" /> Atrasada/Feriado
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
            const holiday = holidays.get(dateKey);
            const cellBg = holiday
              ? "bg-[#ef4444]/90 hover:bg-[#ef4444] ring-1 ring-[#7f1d1d]"
              : isToday ? "ring-2 ring-primary bg-primary/5" : "bg-card hover:bg-accent/30";
            return (
              <button
                key={i}
                onClick={() => openDay(dateKey)}
                className={`text-left rounded p-0.5 sm:p-1 overflow-hidden flex flex-col min-h-0 transition-colors ${cellBg}`}
              >
                <div className={`flex items-center justify-between text-[10px] sm:text-xs font-black mb-0.5 shrink-0 ${holiday ? "text-black" : isToday ? "text-primary" : "text-foreground"}`}>
                  <span>{d}</span>
                  {holiday && <span className="text-[8px] sm:text-[9px] font-black uppercase truncate ml-1 text-black">{holiday}</span>}
                </div>
                <div className="flex-1 overflow-hidden space-y-0.5 min-h-0">
                  {items.slice(0, 4).map(c => {
                    const m3 = Number(c.metros_cubicos) || 0;
                    const cidade = c.cidade_destino ? `${c.estado_destino}-${c.cidade_destino.toUpperCase()}` : c.estado_destino;
                    return (
                      <div key={c.id}
                        className={`text-[9px] sm:text-[10px] leading-tight font-black uppercase px-1.5 py-0.5 rounded truncate ${tagFor(c)} text-black`}
                        title={`${c.numero} · ${cidade}${m3 > 0 ? ` · ${m3.toFixed(1).replace(".",",")} m³` : ""} · ${c.motorista}`}>
                        <div className="truncate">{c.numero} · {cidade}</div>
                        {m3 > 0 && <div className="truncate font-bold">{m3.toFixed(1).replace(".",",")} M³</div>}
                      </div>
                    );
                  })}
                  {items.length > 4 && <div className="text-[9px] sm:text-[10px] font-bold text-muted-foreground px-1">+{items.length - 4}</div>}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      <Dialog open={!!dayOpen} onOpenChange={(v) => !v && setDayOpen(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalIcon className="h-5 w-5 text-primary" />
              {dayOpen && fmtDayLong(dayOpen)}
              {dayHoliday && <Badge className="bg-[#ef4444] text-black font-bold uppercase ml-2">{dayHoliday}</Badge>}
            </DialogTitle>
            <DialogDescription>
              {dayItems.length === 0 ? "Nenhuma carga programada para este dia." : `${dayItems.length} carga(s) programada(s).`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 mt-2">
            {dayItems.map(c => {
              const st = statusLabel(c);
              const m3 = Number(c.metros_cubicos) || 0;
              const km = Number(c.km) || 0;
              return (
                <Card key={c.id} className="p-3 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-base">#{c.numero}</span>
                        <Badge className={`${st.cls} text-black font-bold uppercase text-[10px]`}>{st.txt}</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        <div className="flex items-center gap-1.5 text-foreground"><MapPin className="h-3.5 w-3.5 text-muted-foreground" /> {c.estado_destino}{c.cidade_destino ? ` · ${c.cidade_destino}` : ""}</div>
                        <div className="flex items-center gap-1.5 text-foreground"><User className="h-3.5 w-3.5 text-muted-foreground" /> {c.motorista}</div>
                        {m3 > 0 && <div className="flex items-center gap-1.5 text-foreground"><Package className="h-3.5 w-3.5 text-muted-foreground" /> {fmtNum(m3)} m³</div>}
                        {km > 0 && <div className="flex items-center gap-1.5 text-foreground"><RouteIcon className="h-3.5 w-3.5 text-muted-foreground" /> {fmtNum(km)} km</div>}
                        {canSeeValor && Number(c.valor) > 0 && <div className="flex items-center gap-1.5 text-foreground"><DollarSign className="h-3.5 w-3.5 text-muted-foreground" /> {fmtBRL(c.valor)}</div>}
                      </div>
                      {c.observacoes && <div className="text-xs text-muted-foreground italic pt-1">{c.observacoes}</div>}
                    </div>
                    {canEditCargas && (
                      <div className="flex gap-1 shrink-0">
                        <Button size="sm" variant="outline" onClick={() => openEdit(c)}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar</Button>
                        <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => handleDelete(c)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
            {dayItems.length === 0 && (
              <div className="text-center text-muted-foreground py-8 text-sm">Sem viagens neste dia.</div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <CargaDialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) setEditing(null); }}
        carga={editing} profile={profile} onSaved={() => { refetch(); }} />
    </div>
  );
}
