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
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/app/calendario")({
  head: () => ({ meta: [{ title: "Calendário de Cargas" }] }),
  component: CalendarioPage,
});

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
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

  const colorFor = (c: Carga) => {
    if (c.status === "fechada") return "bg-success/20 text-success-foreground border-success/40";
    if (c.data_programada < today) return "bg-destructive/20 text-destructive border-destructive/40";
    if (c.percentual > 0) return "bg-warning/20 text-warning-foreground border-warning/40";
    return "bg-info/20 text-info border-info/40";
  };

  if (!profile) return null;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold">Calendário de Cargas</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="font-semibold w-40 text-center">{MONTHS[month]} {year}</div>
          <Button variant="outline" size="icon" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>Hoje</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <Badge className="bg-info/20 text-info border-info/40 border">Agendada</Badge>
        <Badge className="bg-warning/20 text-warning-foreground border-warning/40 border">Em andamento</Badge>
        <Badge className="bg-success/20 text-success-foreground border-success/40 border">Fechada</Badge>
        <Badge className="bg-destructive/20 text-destructive border-destructive/40 border">Atrasada</Badge>
      </div>

      <Card className="p-2">
        <div className="grid grid-cols-7 gap-1 text-xs font-semibold text-muted-foreground mb-1">
          {WEEKDAYS.map(d => <div key={d} className="text-center py-1">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <div key={i} className="aspect-[4/3] sm:aspect-square bg-muted/30 rounded" />;
            const dateKey = `${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
            const items = byDay.get(dateKey) ?? [];
            const isToday = dateKey === today;
            return (
              <div key={i} className={`aspect-[4/3] sm:aspect-square min-h-[80px] sm:min-h-[100px] border rounded p-1 overflow-hidden flex flex-col ${isToday ? "ring-2 ring-primary" : ""}`}>
                <div className={`text-xs font-semibold mb-1 ${isToday ? "text-primary" : ""}`}>{d}</div>
                <div className="flex-1 overflow-y-auto space-y-1">
                  {items.slice(0, 3).map(c => (
                    <button key={c.id} onClick={() => { setEditing(c); setDialogOpen(true); }}
                      className={`w-full text-left text-[10px] sm:text-xs px-1 py-0.5 rounded border truncate ${colorFor(c)}`}>
                      <span className="font-semibold">#{c.numero}</span> {c.motorista.split(" ")[0]}
                    </button>
                  ))}
                  {items.length > 3 && <div className="text-[10px] text-muted-foreground px-1">+{items.length - 3} mais</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {editing && (
        <Card className="p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-bold">Carga {editing.numero}</h3>
              <p className="text-sm">{editing.motorista} · {editing.estado_destino}{editing.cidade_destino ? `/${editing.cidade_destino}` : ""}</p>
              <p className="text-xs text-muted-foreground">{fmtNum(editing.metros_cubicos)} m³ · {editing.percentual}%{canSeeValor && ` · ${fmtBRL(editing.valor)}`}</p>
            </div>
            <Button size="sm" onClick={() => setDialogOpen(true)}>Editar</Button>
          </div>
        </Card>
      )}

      <CargaDialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) setEditing(null); }}
        carga={editing} profile={profile} onSaved={refetch} />
    </div>
  );
}
