import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ESTADOS_BR } from "@/lib/format";
import type { AppProfile } from "@/lib/auth";

export interface Carga {
  id: string;
  numero: string;
  estado_destino: string;
  cidade_destino: string | null;
  motorista: string;
  data_programada: string;
  data_efetiva: string | null;
  status: "aberta" | "fechada";
  percentual: number;
  metros_cubicos: number;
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
  numero: "", estado_destino: "SP", cidade_destino: "", motorista: "",
  data_programada: new Date().toISOString().slice(0,10),
  data_efetiva: null, status: "aberta", percentual: 0,
  metros_cubicos: 0, valor: 0, observacoes: "", agendamentos: "",
};

export function CargaDialog({ open, onOpenChange, carga, profile, onSaved }: Props) {
  const [form, setForm] = useState<Omit<Carga, "id">>(empty);
  const [saving, setSaving] = useState(false);
  const canSeeValor = profile.role === "admin" || profile.role === "especial";

  useEffect(() => {
    if (carga) {
      const { id: _id, ...rest } = carga;
      setForm({ ...rest, cidade_destino: rest.cidade_destino ?? "", observacoes: rest.observacoes ?? "", agendamentos: rest.agendamentos ?? "" });
    } else {
      setForm(empty);
    }
  }, [carga, open]);

  const save = async () => {
    if (!form.numero.trim() || !form.motorista.trim()) {
      toast.error("Número e motorista são obrigatórios"); return;
    }
    setSaving(true);
    const payload = {
      ...form,
      cidade_destino: form.cidade_destino || null,
      data_efetiva: form.data_efetiva || null,
      observacoes: form.observacoes || null,
      agendamentos: form.agendamentos || null,
      valor: canSeeValor ? form.valor : (carga?.valor ?? 0),
    };

    if (carga) {
      // diff history
      const changes: string[] = [];
      (Object.keys(payload) as (keyof typeof payload)[]).forEach(k => {
        const oldV = (carga as any)[k];
        const newV = (payload as any)[k];
        if (String(oldV ?? "") !== String(newV ?? "")) {
          changes.push(`${k}: "${oldV ?? ""}" → "${newV ?? ""}"`);
        }
      });
      const { error } = await supabase.from("cargas").update(payload).eq("id", carga.id);
      if (error) { toast.error(error.message); setSaving(false); return; }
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
      if (error) { toast.error(error.message); setSaving(false); return; }
      await supabase.from("carga_history").insert({
        carga_id: data.id, user_id: profile.id, user_nome: profile.nome,
        acao: "criar", alteracao: `Carga ${data.numero} criada`,
      });
      await supabase.from("audit_log").insert({
        user_id: profile.id, user_nome: profile.nome, acao: "criar",
        entidade: "carga", detalhes: `Nova carga ${data.numero}`,
      });
      await supabase.from("notifications").insert({
        tipo: "nova_carga", titulo: "Nova carga cadastrada",
        mensagem: `Carga ${data.numero} para ${data.estado_destino} (${data.motorista})`,
        para_admin: true,
      });
      toast.success("Carga criada");
    }
    setSaving(false);
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{carga ? `Editar carga ${carga.numero}` : "Nova carga"}</DialogTitle>
          <DialogDescription>Preencha os dados da viagem</DialogDescription>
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
                <SelectItem value="fechada">Fechada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Estado Destino *</Label>
            <Select value={form.estado_destino} onValueChange={v => setForm({ ...form, estado_destino: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{ESTADOS_BR.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Cidade Destino</Label>
            <Input value={form.cidade_destino ?? ""} onChange={e => setForm({ ...form, cidade_destino: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Motorista *</Label>
            <Input value={form.motorista} onChange={e => setForm({ ...form, motorista: e.target.value })} />
          </div>
          <div>
            <Label>Data Programada *</Label>
            <Input type="date" value={form.data_programada} onChange={e => setForm({ ...form, data_programada: e.target.value })} />
          </div>
          <div>
            <Label>Data Efetiva</Label>
            <Input type="date" value={form.data_efetiva ?? ""} onChange={e => setForm({ ...form, data_efetiva: e.target.value || null })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Percentual de Completação: {form.percentual}%</Label>
            <Slider value={[form.percentual]} min={0} max={100} step={25}
              onValueChange={([v]) => setForm({ ...form, percentual: v })} className="my-3" />
            <Progress value={form.percentual} />
          </div>
          <div>
            <Label>m³</Label>
            <Input type="number" step="0.01" value={form.metros_cubicos} onChange={e => setForm({ ...form, metros_cubicos: Number(e.target.value) })} />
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
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
