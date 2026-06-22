import { useEffect, useState } from "react";
import { friendlyDbError } from "@/lib/db-errors";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { AppProfile } from "@/lib/auth";
import { CidadeAutocomplete } from "@/components/cidade-autocomplete";
import { MotoristaAutocomplete, refreshMotoristas } from "@/components/motorista-autocomplete";

export interface Carga {
  id: string;
  numero: string;
  estado_destino: string;
  cidade_destino: string | null;
  motorista: string;
  data_programada: string;
  data_efetiva: string | null;
  status: "aberta" | "fechada" | "carregada";
  percentual: number;
  metros_cubicos: number;
  km: number;
  valor: number;
  observacoes: string | null;
  agendamentos: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  carga: Carga | null;
  profile: AppProfile;
  onSaved: () => void;
}

const empty: Omit<Carga, "id"> = {
  numero: "", estado_destino: "", cidade_destino: "", motorista: "",
  data_programada: new Date().toISOString().slice(0,10),
  data_efetiva: null, status: "aberta", percentual: 0,
  metros_cubicos: 0, km: 0, valor: 0, observacoes: "", agendamentos: "",
};

export function CargaDialog({ open, onOpenChange, carga, profile, onSaved }: Props) {
  const [form, setForm] = useState<Omit<Carga, "id">>(empty);
  const [saving, setSaving] = useState(false);
  const canSeeValor = profile.role === "admin" || profile.role === "especial";

  useEffect(() => {
    if (!open) return;
    if (carga) {
      const { id: _id, ...rest } = carga;
      setForm({ ...rest, cidade_destino: rest.cidade_destino ?? "", observacoes: rest.observacoes ?? "", agendamentos: rest.agendamentos ?? "" });
    } else {
      setForm(empty);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carga?.id, open]);

  const tryClose = (v: boolean) => {
    if (!v) {
      if (!confirm("Descartar as alterações e fechar?")) return;
    }
    onOpenChange(v);
  };

  const save = async () => {
    if (!form.numero.trim() || !form.motorista.trim()) {
      toast.error("Número e motorista são obrigatórios"); return;
    }
    if (!form.cidade_destino?.trim() || !form.estado_destino.trim()) {
      toast.error("Informe a cidade de destino"); return;
    }
    setSaving(true);
    const payload = {
      numero: form.numero,
      estado_destino: form.estado_destino,
      cidade_destino: form.cidade_destino || null,
      motorista: form.motorista.trim(),
      data_programada: form.data_programada,
      data_efetiva: form.data_efetiva || null,
      status: form.status,
      percentual: 0,
      metros_cubicos: form.metros_cubicos,
      km: form.km,
      observacoes: form.observacoes || null,
      agendamentos: form.agendamentos || null,
      valor: canSeeValor ? form.valor : (carga?.valor ?? 0),
    };

    if (carga) {
      const changes: string[] = [];
      (Object.keys(payload) as (keyof typeof payload)[]).forEach(k => {
        if (k === "percentual") return;
        const oldV = (carga as any)[k];
        const newV = (payload as any)[k];
        if (String(oldV ?? "") !== String(newV ?? "")) {
          changes.push(`${k}: "${oldV ?? ""}" → "${newV ?? ""}"`);
        }
      });
      const { error } = await supabase.from("cargas").update(payload).eq("id", carga.id);
      if (error) { toast.error(friendlyDbError(error)); setSaving(false); return; }
      if (changes.length) {
        await supabase.from("carga_history").insert({
          carga_id: carga.id, user_id: profile.id, user_nome: profile.nome,
          acao: "editar", alteracao: changes.join(" | "),
        });
        await supabase.from("audit_log").insert({
          user_id: profile.id, user_nome: profile.nome, acao: "editar",
          entidade: "carga", detalhes: `Carga ${carga.numero}: ${changes.length} alteração(ões)`,
        });
      }
      toast.success("Carga atualizada");
    } else {
      const { data, error } = await supabase.from("cargas").insert({ ...payload, created_by: profile.id }).select().single();
      if (error) { toast.error(friendlyDbError(error)); setSaving(false); return; }
      await supabase.from("carga_history").insert({
        carga_id: data.id, user_id: profile.id, user_nome: profile.nome,
        acao: "criar", alteracao: `Carga ${data.numero} criada`,
      });
      await supabase.from("audit_log").insert({
        user_id: profile.id, user_nome: profile.nome, acao: "criar",
        entidade: "carga", detalhes: `Nova carga ${data.numero}`,
      });
      await (supabase.rpc as any)("notify_admins", {
        _tipo: "nova_carga",
        _titulo: "Nova carga cadastrada",
        _mensagem: `Carga ${data.numero} para ${data.estado_destino} (${data.motorista})`,
        _payload: null,
      });
      toast.success("Carga criada");
    }
    refreshMotoristas();
    setSaving(false);
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={tryClose}>
      <DialogContent
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{carga ? `Editar carga ${carga.numero}` : "Nova carga"}</DialogTitle>
          <DialogDescription>Preencha os dados da viagem. O card só fecha ao salvar ou cancelar.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label>Número da Carga *</Label>
            <Input value={form.numero} onChange={e => setForm({ ...form, numero: e.target.value })} placeholder="Ex: 2503" />
          </div>
          <div>
            <Label>Status</Label>
            <Select value={form.status} onValueChange={v => setForm({ ...form, status: v as any })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="aberta">Aberta</SelectItem>
                <SelectItem value="carregada">Carregada</SelectItem>
                <SelectItem value="fechada">Fechada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Cidade Destino * <span className="text-xs text-muted-foreground font-normal">(o estado é preenchido automaticamente)</span></Label>
            <CidadeAutocomplete
              value={form.cidade_destino ?? ""}
              uf={form.estado_destino}
              onChange={(cidade, uf) => setForm({ ...form, cidade_destino: cidade, estado_destino: uf || form.estado_destino })}
            />
          </div>
          <div className="sm:col-span-2">
            <Label>Motorista *</Label>
            <MotoristaAutocomplete value={form.motorista} onChange={(v) => setForm({ ...form, motorista: v })} />
          </div>
          <div>
            <Label>Data Programada *</Label>
            <Input type="date" value={form.data_programada} onChange={e => setForm({ ...form, data_programada: e.target.value })} />
          </div>
          <div>
            <Label>Data Efetiva</Label>
            <Input type="date" value={form.data_efetiva ?? ""} onChange={e => setForm({ ...form, data_efetiva: e.target.value || null })} />
          </div>
          <div>
            <Label>m³</Label>
            <Input type="number" step="0.01" value={form.metros_cubicos} onChange={e => setForm({ ...form, metros_cubicos: Number(e.target.value) })} />
          </div>
          <div>
            <Label>Km percorrido</Label>
            <Input type="number" step="0.1" value={form.km} onChange={e => setForm({ ...form, km: Number(e.target.value) })} placeholder="0" />
          </div>
          {canSeeValor && (
            <div>
              <Label>Valor (R$)</Label>
              <Input type="number" step="0.01" value={form.valor} onChange={e => setForm({ ...form, valor: Number(e.target.value) })} />
            </div>
          )}
          <div className="sm:col-span-2">
            <Label>Observações</Label>
            <Textarea rows={3} value={form.observacoes ?? ""} onChange={e => setForm({ ...form, observacoes: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Agendamentos</Label>
            <Textarea rows={3} value={form.agendamentos ?? ""} onChange={e => setForm({ ...form, agendamentos: e.target.value })}
              placeholder="Entregas futuras, reagendamentos, programações..." />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => tryClose(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
