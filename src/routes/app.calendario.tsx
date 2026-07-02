import { createFileRoute } from "@tanstack/react-router";
import { friendlyDbError } from "@/lib/db-errors";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Pencil, Trash2, MapPin, User, Package, DollarSign, Route as RouteIcon, Calendar as CalIcon, GripVertical, Check, RotateCcw } from "lucide-react";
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

const ORDER_KEY = "calendario-ordem-dia-v1";
type OrderMap = Record<string, string[]>;
function loadOrderMap(): OrderMap {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(ORDER_KEY) || "{}"); } catch { return {}; }
}
function saveOrderMap(m: OrderMap) {
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(m)); } catch { /* noop */ }
}
function applyOrder(list: Carga[], orderIds: string[] | undefined): Carga[] {
  if (!orderIds || orderIds.length === 0) return list;
  const idx = new Map(orderIds.map((id, i) => [id, i]));
  return [...list].sort((a, b) => {
    const ia = idx.has(a.id) ? idx.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const ib = idx.has(b.id) ? idx.get(b.id)! : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return 0;
  });
}

function CalendarioPage() {
  const { profile, canSeeValor, canEditCargas } = useAuth();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [editing, setEditing] = useState<Carga | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [orderMap, setOrderMap] = useState<OrderMap>(() => loadOrderMap());
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const { data: cargas = [], refetch } = useQuery({
    queryKey: ["cargas-cal"],
    queryFn: async () => {
      const { data } = await supabase.from("cargas").select("*").order("data_programada");
      return (data ?? []) as Carga[];
    },
  });

  const { data: feriadosCustom = [] } = useQuery({
    queryKey: ["feriados-cal"],
    queryFn: async () => {
      const { data } = await supabase.from("feriados").select("data,nome");
      return (data ?? []) as { data: string; nome: string }[];
    },
  });

  const byDay = useMemo(() => {
    const m = new Map<string, Carga[]>();
    cargas.forEach(c => {
      const k = c.data_programada;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(c);
    });
    for (const [k, arr] of m.entries()) m.set(k, applyOrder(arr, orderMap[k]));
    return m;
  }, [cargas, orderMap]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const holidays = useMemo(() => {
    const base = new Map(feriadosBR(year));
    feriadosCustom.forEach(f => {
      // Feriados customizados se repetem todos os anos no mesmo dia/mês
      const mmdd = f.data.slice(5); // "MM-DD"
      const key = `${year}-${mmdd}`;
      const existing = base.get(key);
      base.set(key, existing ? `${existing} · ${f.nome}` : f.nome);
    });
    return base;
  }, [year, feriadosCustom]);
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const today = new Date().toISOString().slice(0,10);

  const chipFor = (c: Carga) => {
    if (c.status === "carregada") return "bg-emerald-200 text-emerald-950";
    if (c.status === "fechada") return "bg-amber-200 text-amber-950";
    return "bg-blue-200 text-blue-950";
  };
  const tagFor = (c: Carga) => {
    if (c.status === "carregada") return "bg-emerald-500";
    if (c.status === "fechada") return "bg-amber-500";
    return "bg-blue-600";
  };
  const statusLabel = (c: Carga) => {
    if (c.status === "carregada") return { txt: "Carregada", cls: "bg-emerald-500" };
    if (c.status === "fechada") return { txt: "Fechada", cls: "bg-amber-500" };
    return { txt: "Aberta", cls: "bg-blue-600" };
  };

  const openDay = (dateKey: string) => { setDayOpen(dateKey); setDraftOrder(null); };
  const openEdit = (c: Carga) => { setEditing(c); setDialogOpen(true); };
  const handleDelete = async (c: Carga) => {
    if (!confirm(`Excluir a carga ${c.numero}?`)) return;
    const { error } = await supabase.from("cargas").delete().eq("id", c.id);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("Carga excluída");
    refetch();
  };

  // Day dialog items (with draft order applied if dragging)
  const baseDayItems = dayOpen ? (byDay.get(dayOpen) ?? []) : [];
  const dayItems = draftOrder ? applyOrder(baseDayItems, draftOrder) : baseDayItems;
  const dayHoliday = dayOpen ? holidays.get(dayOpen) : null;
  const fmtDayLong = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return `${d.toString().padStart(2,"0")} de ${MONTHS[m-1]} de ${y}`;
  };

  // Drag handlers (HTML5 DnD, native)
  const onDragStart = (id: string) => (e: React.DragEvent) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", id); } catch { /* noop */ }
  };
  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; };
  const onDropOn = (overId: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const sourceId = dragId || e.dataTransfer.getData("text/plain");
    if (!sourceId || sourceId === overId) { setDragId(null); return; }
    const current = (draftOrder ?? baseDayItems.map(c => c.id)).slice();
    const from = current.indexOf(sourceId);
    const to = current.indexOf(overId);
    if (from < 0 || to < 0) { setDragId(null); return; }
    current.splice(from, 1);
    current.splice(to, 0, sourceId);
    setDraftOrder(current);
    setDragId(null);
  };

  const confirmOrder = () => {
    if (!dayOpen || !draftOrder) return;
    const next = { ...orderMap, [dayOpen]: draftOrder };
    setOrderMap(next);
    saveOrderMap(next);
    setDraftOrder(null);
    toast.success("Ordem aplicada no calendário");
  };
  const resetOrder = () => {
    if (!dayOpen) return;
    const next = { ...orderMap };
    delete next[dayOpen];
    setOrderMap(next);
    saveOrderMap(next);
    setDraftOrder(null);
    toast.success("Ordem padrão restaurada");
  };

  useEffect(() => { if (!dayOpen) setDraftOrder(null); }, [dayOpen]);

  if (!profile) return null;

  return (
    <div className="p-3 sm:p-4 flex flex-col h-[calc(100dvh-3.5rem)] gap-3">
      <div className="flex items-center justify-between flex-wrap gap-2 shrink-0">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Calendário de Cargas</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-[10px] sm:text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-blue-600" />Aberta</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-amber-500" />Fechada</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />Carregada</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-red-500" />Feriado</span>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="font-semibold text-sm w-36 text-center">{MONTHS[month]} {year}</div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" className="h-8" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>Hoje</Button>
        </div>
      </div>

      <Card className="p-2 flex-1 min-h-0 flex flex-col bg-card border-border/60 shadow-sm">
        <div className="grid grid-cols-7 gap-1.5 text-[10px] sm:text-[11px] font-medium text-muted-foreground mb-1.5 shrink-0">
          {WEEKDAYS.map(d => <div key={d} className="text-center py-1 uppercase tracking-wider">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5 flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${Math.ceil(cells.length / 7)}, minmax(0, 1fr))` }}>
          {cells.map((d, i) => {
            if (!d) return <div key={i} className="bg-muted/20 rounded-md" />;
            const dateKey = `${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
            const items = byDay.get(dateKey) ?? [];
            const isToday = dateKey === today;
            const holiday = holidays.get(dateKey);
            const cellBg = isToday
              ? "bg-primary/5 border-primary/40"
              : "bg-card border-border/60 hover:border-border hover:bg-accent/30";
            return (
              <button
                key={i}
                onClick={() => openDay(dateKey)}
                className={`text-left rounded-md border p-1.5 overflow-hidden flex flex-col min-h-0 transition-colors ${cellBg}`}
              >
                <div className="flex items-center justify-between mb-1 shrink-0">
                  <span className={`text-xs font-semibold ${isToday ? "text-primary" : "text-foreground/80"}`}>{d}</span>
                  {holiday && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500" title={holiday} />}
                </div>
                <div className="flex-1 overflow-hidden space-y-1 min-h-0">
                  {holiday && (
                    <div className="text-[10px] leading-tight px-1.5 py-0.5 rounded bg-red-100 text-red-900 truncate font-bold" title={holiday}>
                      {holiday}
                    </div>
                  )}
                  {items.slice(0, 4).map(c => {
                    const m3 = Number(c.metros_cubicos) || 0;
                    const cidade = c.cidade_destino ? `${c.cidade_destino} - ${c.estado_destino}` : c.estado_destino;
                    const m3Text = m3 > 0 ? ` · ${m3.toFixed(1).replace(".",",")} m³` : "";
                    return (
                      <div key={c.id}
                        className={`text-[10px] leading-tight px-1.5 py-0.5 rounded font-bold text-black ${chipFor(c)}`}
                        title={`${c.numero} · ${cidade}${m3Text} · ${c.motorista}`}>
                        <span className="break-words">#{c.numero} · {cidade}{m3Text}</span>
                      </div>
                    );
                  })}
                  {items.length > 4 && <div className="text-[10px] text-muted-foreground px-1">+{items.length - 4}</div>}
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
              {dayHoliday && <Badge className="bg-red-100 text-red-900 hover:bg-red-100 ml-2">{dayHoliday}</Badge>}
            </DialogTitle>
            <DialogDescription>
              {dayItems.length === 0
                ? "Nenhuma carga programada para este dia."
                : `${dayItems.length} carga(s). Arraste pelo ícone à esquerda para reordenar.`}
            </DialogDescription>
          </DialogHeader>

          {dayItems.length > 1 && (
            <div className="flex items-center justify-between gap-2 mt-1 flex-wrap">
              <div className="text-xs text-muted-foreground">
                {draftOrder ? "Ordem alterada — confirme para aplicar no calendário." : "A ordem é apenas visual."}
              </div>
              <div className="flex gap-2">
                {dayOpen && orderMap[dayOpen] && !draftOrder && (
                  <Button size="sm" variant="outline" onClick={resetOrder}>
                    <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restaurar padrão
                  </Button>
                )}
                {draftOrder && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setDraftOrder(null)}>Cancelar</Button>
                    <Button size="sm" onClick={confirmOrder}>
                      <Check className="h-3.5 w-3.5 mr-1" /> Confirmar ordem
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2 mt-2">
            {dayItems.map(c => {
              const st = statusLabel(c);
              const m3 = Number(c.metros_cubicos) || 0;
              const km = Number(c.km) || 0;
              const isDragging = dragId === c.id;
              return (
                <Card
                  key={c.id}
                  draggable
                  onDragStart={onDragStart(c.id)}
                  onDragOver={onDragOver}
                  onDrop={onDropOn(c.id)}
                  onDragEnd={() => setDragId(null)}
                  className={`p-3 hover:shadow-md transition-all ${isDragging ? "opacity-50 ring-2 ring-primary" : ""}`}
                >
                  <div className="flex items-start gap-2">
                    <div className="pt-1 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground" title="Arraste para reordenar">
                      <GripVertical className="h-4 w-4" />
                    </div>
                    <div className="flex items-start justify-between gap-3 flex-wrap flex-1">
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
