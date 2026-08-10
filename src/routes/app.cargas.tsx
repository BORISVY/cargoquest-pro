import { createFileRoute } from "@tanstack/react-router";
import { friendlyDbError } from "@/lib/db-errors";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Plus, MoreVertical, Pencil, Trash2, Download, FileText, Search, ArrowUpDown, History, Printer, ChevronDown } from "lucide-react";
import { CargaDialog, type Carga } from "@/components/carga-dialog";
import { fmtBRL, fmtNum, fmtDate, ESTADOS_BR } from "@/lib/format";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

export const Route = createFileRoute("/app/cargas")({
  head: () => ({ meta: [{ title: "Cargas — Gestão" }] }),
  component: CargasPage,
});

type SortKey = "numero" | "data_programada" | "motorista" | "estado_destino" | "valor";
type ReportSort = "numero" | "data_programada";
type ReportFormat = "pdf" | "excel" | "print";
type Status = "aberta" | "fechada" | "carregada";

const STATUS_OPTS: { value: Status; label: string }[] = [
  { value: "aberta", label: "Abertas" },
  { value: "fechada", label: "Fechadas" },
  { value: "carregada", label: "Carregadas" },
];

function CargasPage() {
  const { profile, canEditCargas, canSeeValor } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Carga | null>(null);
  const [statusFilter, setStatusFilter] = useState<Status[]>([]);
  const [search, setSearch] = useState("");
  const [motoristaF, setMotoristaF] = useState("");
  const [estadoF, setEstadoF] = useState<string>("todos");
  const [periodoIni, setPeriodoIni] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");
  const [valorMin, setValorMin] = useState("");
  const [valorMax, setValorMax] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("data_programada");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [historyOpen, setHistoryOpen] = useState<Carga | null>(null);
  const [reportOpen, setReportOpen] = useState<ReportFormat | null>(null);
  const [reportSort, setReportSort] = useState<ReportSort>("data_programada");

  // Filtros persistidos por usuário
  const storageKey = profile ? `cargas-filtros:${profile.id}` : null;
  const [filtersLoaded, setFiltersLoaded] = useState(false);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const f = JSON.parse(raw);
        if (Array.isArray(f.statusFilter)) setStatusFilter(f.statusFilter);
        if (typeof f.search === "string") setSearch(f.search);
        if (typeof f.motoristaF === "string") setMotoristaF(f.motoristaF);
        if (typeof f.estadoF === "string") setEstadoF(f.estadoF);
        if (typeof f.periodoIni === "string") setPeriodoIni(f.periodoIni);
        if (typeof f.periodoFim === "string") setPeriodoFim(f.periodoFim);
        if (typeof f.valorMin === "string") setValorMin(f.valorMin);
        if (typeof f.valorMax === "string") setValorMax(f.valorMax);
        if (typeof f.sortBy === "string") setSortBy(f.sortBy);
        if (f.sortDir === "asc" || f.sortDir === "desc") setSortDir(f.sortDir);
      }
    } catch {}
    setFiltersLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || !filtersLoaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        statusFilter, search, motoristaF, estadoF, periodoIni, periodoFim, valorMin, valorMax, sortBy, sortDir,
      }));
    } catch {}
  }, [storageKey, filtersLoaded, statusFilter, search, motoristaF, estadoF, periodoIni, periodoFim, valorMin, valorMax, sortBy, sortDir]);

  const { data: cargas = [], refetch, isLoading } = useQuery({
    queryKey: ["cargas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cargas").select("*").order("data_programada", { ascending: false });
      if (error) throw error;
      return data as Carga[];
    },
  });

  const filtered = useMemo(() => {
    let arr = [...cargas];
    if (statusFilter.length > 0) arr = arr.filter(c => statusFilter.includes(c.status as Status));
    if (search) {
      const s = search.toLowerCase();
      arr = arr.filter(c => c.numero.toLowerCase().includes(s) || c.motorista.toLowerCase().includes(s) || c.estado_destino.toLowerCase().includes(s) || (c.cidade_destino ?? "").toLowerCase().includes(s));
    }
    if (motoristaF) arr = arr.filter(c => c.motorista.toLowerCase().includes(motoristaF.toLowerCase()));
    if (estadoF !== "todos") arr = arr.filter(c => c.estado_destino === estadoF);
    if (periodoIni) arr = arr.filter(c => c.data_programada >= periodoIni);
    if (periodoFim) arr = arr.filter(c => c.data_programada <= periodoFim);
    if (valorMin) arr = arr.filter(c => c.valor >= Number(valorMin));
    if (valorMax) arr = arr.filter(c => c.valor <= Number(valorMax));
    arr.sort((a, b) => {
      const av: any = a[sortBy]; const bv: any = b[sortBy];
      const r = av > bv ? 1 : av < bv ? -1 : 0;
      return sortDir === "asc" ? r : -r;
    });
    return arr;
  }, [cargas, statusFilter, search, motoristaF, estadoF, periodoIni, periodoFim, valorMin, valorMax, sortBy, sortDir]);

  const openNew = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (c: Carga) => { setEditing(c); setDialogOpen(true); };

  const remove = async (c: Carga) => {
    if (!confirm(`Excluir carga ${c.numero}?`)) return;
    const { error } = await supabase.from("cargas").delete().eq("id", c.id);
    if (error) { toast.error(friendlyDbError(error)); return; }
    await supabase.from("audit_log").insert({
      user_id: profile!.id, user_nome: profile!.nome, acao: "excluir",
      entidade: "carga", detalhes: `Carga ${c.numero} excluída`,
    });
    toast.success("Carga excluída");
    refetch();
  };

  const reportData = () => {
    const sorted = [...filtered].sort((a, b) => {
      if (reportSort === "numero") return a.numero.localeCompare(b.numero, "pt-BR", { numeric: true });
      return a.data_programada.localeCompare(b.data_programada);
    });
    const dates = sorted.map(c => c.data_programada).filter(Boolean).sort();
    const periodo = dates.length
      ? `${fmtDate(dates[0])} a ${fmtDate(dates[dates.length - 1])}`
      : "—";
    return { sorted, periodo };
  };

  const runReport = async (fmt: ReportFormat) => {
    const { sorted, periodo } = reportData();
    if (fmt === "excel") {
      const XLSX = await import("xlsx");
      const rows = sorted.map(c => ({
        Numero: c.numero, Estado: c.estado_destino, Cidade: c.cidade_destino ?? "",
        Motorista: c.motorista, Status: c.status,
        "m³": c.metros_cubicos, ...(canSeeValor ? { Valor: c.valor } : {}),
        "Data Programada": c.data_programada, "Data Efetiva": c.data_efetiva ?? "",
        Observacoes: c.observacoes ?? "", Agendamentos: c.agendamentos ?? "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Cargas");
      XLSX.writeFile(wb, `cargas-${new Date().toISOString().slice(0,10)}.xlsx`);
    } else if (fmt === "pdf" || fmt === "print") {
      const { default: jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;
      const doc = new jsPDF({ orientation: "landscape" });
      doc.setFontSize(14); doc.text("Relatório de Cargas", 14, 14);
      doc.setFontSize(9);
      doc.text(`Período: ${periodo}`, 14, 20);
      doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")} · ${sorted.length} registros · Ordenado por ${reportSort === "numero" ? "número da carga" : "data da carga"}`, 14, 25);
      const head = [["Número", "Cidade/UF", "Motorista", "Status", "m³", ...(canSeeValor ? ["Valor"] : []), "Programada", "Efetiva"]];
      const body = sorted.map(c => [
        c.numero,
        c.cidade_destino ? `${c.cidade_destino}/${c.estado_destino}` : c.estado_destino,
        c.motorista, c.status,
        fmtNum(c.metros_cubicos),
        ...(canSeeValor ? [fmtBRL(c.valor)] : []),
        fmtDate(c.data_programada),
        c.data_efetiva ? fmtDate(c.data_efetiva) : "—",
      ]);
      autoTable(doc, {
        head, body, startY: 30,
        styles: { fontSize: 8, lineColor: [0,0,0], lineWidth: 0.2 },
        headStyles: { fillColor: [19, 49, 92], textColor: 255, lineColor: [0,0,0], lineWidth: 0.2 },
        bodyStyles: { lineColor: [0,0,0], lineWidth: 0.2 },
        theme: "grid",
      });
      if (fmt === "print") {
        const blob = doc.output("blob");
        const url = URL.createObjectURL(blob);
        const w = window.open(url);
        if (w) {
          w.addEventListener("load", () => { try { w.print(); } catch {} });
        } else {
          toast.error("Permita pop-ups para imprimir.");
        }
      } else {
        doc.save(`cargas-${new Date().toISOString().slice(0,10)}.pdf`);
      }
    }
    setReportOpen(null);
  };

  const toggleSort = (k: SortKey) => {
    if (sortBy === k) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortBy(k); setSortDir("asc"); }
  };

  const statusBadge = (c: Carga) => {
    if (c.status === "fechada") return <Badge className="bg-amber-200 text-amber-950 hover:bg-amber-200">Fechada</Badge>;
    if (c.status === "carregada") return <Badge className="bg-emerald-200 text-emerald-950 hover:bg-emerald-200">Carregada</Badge>;
    return <Badge className="bg-blue-200 text-blue-950 hover:bg-blue-200">Aberta</Badge>;
  };

  if (!profile) return null;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Cargas</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} carga(s) · {cargas.filter(c => c.status === "aberta").length} aberta(s)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setReportOpen("excel")}><Download className="h-4 w-4 mr-1" />Excel</Button>
          <Button variant="outline" size="sm" onClick={() => setReportOpen("pdf")}><FileText className="h-4 w-4 mr-1" />PDF</Button>
          <Button variant="outline" size="sm" onClick={() => setReportOpen("print")}><Printer className="h-4 w-4 mr-1" />Imprimir</Button>
          {canEditCargas && <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" />Nova Carga</Button>}
        </div>
      </div>

      <Card className="p-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar nº, motorista, cidade..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="justify-between font-normal">
                <span className="truncate">
                  {statusFilter.length === 0
                    ? "Todos os status"
                    : STATUS_OPTS.filter(o => statusFilter.includes(o.value)).map(o => o.label).join(", ")}
                </span>
                <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52 bg-popover">
              <DropdownMenuLabel>Status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {STATUS_OPTS.map(o => (
                <DropdownMenuCheckboxItem
                  key={o.value}
                  checked={statusFilter.includes(o.value)}
                  onSelect={e => e.preventDefault()}
                  onCheckedChange={(chk) =>
                    setStatusFilter(prev => chk ? [...prev, o.value] : prev.filter(v => v !== o.value))
                  }
                >
                  {o.label}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setStatusFilter([])}>Limpar (mostrar todas)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Select value={estadoF} onValueChange={setEstadoF}>
            <SelectTrigger><SelectValue placeholder="Estado" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os estados</SelectItem>
              {ESTADOS_BR.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input placeholder="Motorista" value={motoristaF} onChange={e => setMotoristaF(e.target.value)} />
          <Input type="date" value={periodoIni} onChange={e => setPeriodoIni(e.target.value)} />
          <Input type="date" value={periodoFim} onChange={e => setPeriodoFim(e.target.value)} />
          {canSeeValor && <>
            <Input placeholder="Valor mín" type="number" value={valorMin} onChange={e => setValorMin(e.target.value)} />
            <Input placeholder="Valor máx" type="number" value={valorMax} onChange={e => setValorMax(e.target.value)} />
          </>}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="cursor-pointer" onClick={() => toggleSort("numero")}>Nº <ArrowUpDown className="inline h-3 w-3" /></TableHead>
                <TableHead className="cursor-pointer" onClick={() => toggleSort("estado_destino")}>Cidade/UF</TableHead>
                <TableHead className="cursor-pointer" onClick={() => toggleSort("motorista")}>Motorista</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>m³</TableHead>
                <TableHead className="cursor-pointer" onClick={() => toggleSort("data_programada")}>Programada</TableHead>
                <TableHead>KM</TableHead>
                {canSeeValor && <TableHead className="cursor-pointer" onClick={() => toggleSort("valor")}>Valor</TableHead>}
                <TableHead>Agend.</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>}
              {!isLoading && filtered.length === 0 && <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">Nenhuma carga encontrada</TableCell></TableRow>}
              {filtered.map(c => (
                <TableRow key={c.id} className="hover:bg-accent/30">
                  <TableCell className="font-mono font-semibold">{c.numero}</TableCell>
                  <TableCell>{c.cidade_destino ? `${c.cidade_destino}/${c.estado_destino}` : c.estado_destino}</TableCell>
                  <TableCell>{c.motorista}</TableCell>
                  <TableCell>{statusBadge(c)}</TableCell>
                  <TableCell>{fmtNum(c.metros_cubicos)}</TableCell>
                  <TableCell>{fmtDate(c.data_programada)}</TableCell>
                  <TableCell>{c.km ? fmtNum(c.km) : "—"}</TableCell>
                  {canSeeValor && <TableCell className="font-medium">{fmtBRL(c.valor)}</TableCell>}
                  <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground">{c.agendamentos ?? "—"}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setHistoryOpen(c)}><History className="h-4 w-4 mr-2" />Histórico</DropdownMenuItem>
                        {canEditCargas && <DropdownMenuItem onClick={() => openEdit(c)}><Pencil className="h-4 w-4 mr-2" />Editar</DropdownMenuItem>}
                        {canEditCargas && <DropdownMenuItem onClick={() => remove(c)} className="text-destructive"><Trash2 className="h-4 w-4 mr-2" />Excluir</DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <CargaDialog open={dialogOpen} onOpenChange={setDialogOpen} carga={editing} profile={profile} onSaved={refetch} />
      <HistoryDialog carga={historyOpen} onClose={() => setHistoryOpen(null)} />

      <Dialog open={reportOpen !== null} onOpenChange={(v) => !v && setReportOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gerar relatório — {reportOpen === "excel" ? "Excel" : reportOpen === "print" ? "Imprimir" : "PDF"}</DialogTitle>
            <DialogDescription>Escolha a ordenação do relatório.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label>Ordenar por</Label>
            <RadioGroup value={reportSort} onValueChange={(v) => setReportSort(v as ReportSort)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="numero" id="r-num" />
                <Label htmlFor="r-num" className="font-normal cursor-pointer">Número da carga</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="data_programada" id="r-data" />
                <Label htmlFor="r-data" className="font-normal cursor-pointer">Data da carga</Label>
              </div>
            </RadioGroup>
            <p className="text-xs text-muted-foreground">Período: {reportData().periodo} · {filtered.length} registro(s)</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(null)}>Cancelar</Button>
            <Button onClick={() => reportOpen && runReport(reportOpen)}>Gerar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HistoryDialog({ carga, onClose }: { carga: Carga | null; onClose: () => void }) {
  const { data: history = [] } = useQuery({
    queryKey: ["history", carga?.id],
    enabled: !!carga,
    queryFn: async () => {
      const { data } = await supabase.from("carga_history").select("*").eq("carga_id", carga!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  return (
    <Dialog open={!!carga} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Histórico — Carga {carga?.numero}</DialogTitle></DialogHeader>
        <div className="space-y-2">
          {history.length === 0 && <p className="text-muted-foreground text-sm">Sem registros.</p>}
          {history.map((h: any) => (
            <div key={h.id} className="border-l-2 border-primary pl-3 py-1">
              <div className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString("pt-BR")} · {h.user_nome ?? "—"} · {h.acao}</div>
              <div className="text-sm">{h.alteracao}</div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
