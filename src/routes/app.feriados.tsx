import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { friendlyDbError } from "@/lib/db-errors";

export const Route = createFileRoute("/app/feriados")({
  head: () => ({ meta: [{ title: "Feriados" }] }),
  component: FeriadosPage,
});

type Feriado = {
  id: string;
  data: string;
  nome: string;
  tipo: string;
  cidade: string | null;
  observacoes: string | null;
  created_at: string;
};

const TIPOS = [
  { value: "municipal", label: "Municipal" },
  { value: "estadual", label: "Estadual" },
  { value: "outro", label: "Outro" },
];

function FeriadosPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (profile && !isAdmin) navigate({ to: "/app/calendario", replace: true });
  }, [profile, isAdmin, navigate]);

  const { data: feriados = [], refetch, isLoading } = useQuery({
    queryKey: ["feriados"],
    queryFn: async () => {
      const { data, error } = await supabase.from("feriados").select("*").order("data", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Feriado[];
    },
    enabled: !!isAdmin,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Feriado | null>(null);
  const [form, setForm] = useState({ data: "", nome: "", tipo: "municipal", cidade: "", observacoes: "" });
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setForm({ data: "", nome: "", tipo: "municipal", cidade: "", observacoes: "" });
    setDialogOpen(true);
  };
  const openEdit = (f: Feriado) => {
    setEditing(f);
    setForm({
      data: f.data,
      nome: f.nome,
      tipo: f.tipo,
      cidade: f.cidade ?? "",
      observacoes: f.observacoes ?? "",
    });
    setDialogOpen(true);
  };

  const save = async () => {
    if (!form.data || !form.nome.trim()) {
      toast.error("Data e nome são obrigatórios");
      return;
    }
    setSaving(true);
    const payload = {
      data: form.data,
      nome: form.nome.trim(),
      tipo: form.tipo,
      cidade: form.cidade.trim() || null,
      observacoes: form.observacoes.trim() || null,
    };
    const q = editing
      ? supabase.from("feriados").update(payload).eq("id", editing.id)
      : supabase.from("feriados").insert({ ...payload, created_by: profile?.id });
    const { error } = await q;
    setSaving(false);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success(editing ? "Feriado atualizado" : "Feriado cadastrado");
    setDialogOpen(false);
    refetch();
  };

  const remove = async (f: Feriado) => {
    if (!confirm(`Excluir o feriado "${f.nome}"?`)) return;
    const { error } = await supabase.from("feriados").delete().eq("id", f.id);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("Feriado excluído");
    refetch();
  };

  const grouped = useMemo(() => {
    const m = new Map<number, Feriado[]>();
    feriados.forEach(f => {
      const y = Number(f.data.slice(0, 4));
      if (!m.has(y)) m.set(y, []);
      m.get(y)!.push(f);
    });
    return Array.from(m.entries()).sort((a, b) => b[0] - a[0]);
  }, [feriados]);

  const fmtData = (k: string) => {
    const [y, mo, d] = k.split("-");
    return `${d}/${mo}/${y}`;
  };
  const tipoBadge = (tipo: string) => {
    if (tipo === "estadual") return "bg-purple-200 text-purple-950";
    if (tipo === "outro") return "bg-slate-200 text-slate-950";
    return "bg-red-200 text-red-950";
  };

  if (!profile || !isAdmin) return null;

  return (
    <div className="p-3 sm:p-4 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-primary" /> Feriados
          </h1>
          <p className="text-sm text-muted-foreground">
            Cadastre feriados municipais/estaduais. Eles aparecem no calendário como os feriados nacionais.
          </p>
        </div>
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> Novo feriado</Button>
      </div>

      {isLoading && <div className="text-sm text-muted-foreground">Carregando…</div>}

      {!isLoading && feriados.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">
          Nenhum feriado cadastrado. Clique em <b>Novo feriado</b> para começar.
        </Card>
      )}

      {grouped.map(([year, list]) => (
        <div key={year} className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{year}</h2>
          <div className="grid gap-2">
            {list.map(f => (
              <Card key={f.id} className="p-3 flex items-center gap-3 flex-wrap">
                <div className="text-center shrink-0 w-14">
                  <div className="text-[10px] uppercase text-muted-foreground">{fmtData(f.data).slice(3, 5)}/{fmtData(f.data).slice(0, 2)}</div>
                  <div className="text-xs font-mono">{fmtData(f.data)}</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{f.nome}</div>
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    <Badge className={`${tipoBadge(f.tipo)} font-bold uppercase text-[10px]`}>{f.tipo}</Badge>
                    {f.cidade && <span className="text-xs text-muted-foreground">{f.cidade}</span>}
                  </div>
                  {f.observacoes && <div className="text-xs text-muted-foreground italic mt-1">{f.observacoes}</div>}
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button size="sm" variant="outline" onClick={() => openEdit(f)}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar</Button>
                  <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => remove(f)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ))}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar feriado" : "Novo feriado"}</DialogTitle>
            <DialogDescription>Feriados aparecem em vermelho no calendário.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="data">Data *</Label>
                <Input id="data" type="date" value={form.data} onChange={e => setForm(s => ({ ...s, data: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo *</Label>
                <Select value={form.tipo} onValueChange={v => setForm(s => ({ ...s, tipo: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome *</Label>
              <Input id="nome" value={form.nome} onChange={e => setForm(s => ({ ...s, nome: e.target.value }))} placeholder="Ex.: Aniversário da Cidade" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cidade">Cidade / Região</Label>
              <Input id="cidade" value={form.cidade} onChange={e => setForm(s => ({ ...s, cidade: e.target.value }))} placeholder="Opcional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="obs">Observações</Label>
              <Textarea id="obs" rows={2} value={form.observacoes} onChange={e => setForm(s => ({ ...s, observacoes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
