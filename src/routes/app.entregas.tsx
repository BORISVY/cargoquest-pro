import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Route as RouteIcon,
  Truck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { friendlyDbError } from "@/lib/db-errors";
import { normalizarNumeroWhatsapp, formatarNumeroWhatsapp } from "@/lib/whatsapp";
import {
  estimarTrechos,
  formatarDistancia,
  formatarTempo,
  geocodificarEndereco,
  moverParada,
  proximaOrdem,
  validarLatitude,
  validarLongitude,
} from "@/lib/entregas";
import { RotaMap } from "@/components/rota-map";

export const Route = createFileRoute("/app/entregas")({
  head: () => ({ meta: [{ title: "Entregas e rotas" }] }),
  component: EntregasPage,
});

type Carga = {
  id: string;
  numero: string;
  motorista: string;
  cidade_destino: string | null;
  estado_destino: string;
  status: string;
  data_programada: string;
};

type Motorista = { id: string; nome: string; telefone: string | null; ativo: boolean | null };

type Entrega = {
  id: string;
  carga_id: string;
  ordem: number;
  cliente: string;
  endereco: string;
  cidade: string | null;
  estado: string | null;
  latitude: number | null;
  longitude: number | null;
  contato_whatsapp: string | null;
  status: string;
  distancia_km: number | null;
  tempo_minutos: number | null;
  observacoes: string | null;
};

const STATUS_CARGA: Record<string, string> = {
  aberta: "Aberta — disponível, espaço à venda",
  fechada: "Fechada — espaço todo vendido",
  carregada: "Carregada — peças no caminhão, viagem começando",
  em_rota: "Em rota — viagem em andamento",
  finalizada: "Finalizada — todas as entregas concluídas",
};

function EntregasPage() {
  const { profile, canAccessEntregas, canEditCargas } = useAuth();
  const [cargaId, setCargaId] = useState<string>("");

  if (!profile) return null;
  if (!canAccessEntregas) {
    return (
      <div className="p-6 text-muted-foreground">
        Acesso restrito: esta tela exige a permissão individual “Entregas e Rotas”, concedida por um
        administrador. Peça a liberação a um administrador.
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <RouteIcon className="h-6 w-6 text-primary" /> Entregas e rotas
        </h1>
        <p className="text-sm text-muted-foreground">
          Monte as paradas de cada carga manualmente, veja a rota no mapa gratuito (OpenStreetMap) e
          acompanhe as entregas. Distâncias e tempos são estimativas — não é rastreio ao vivo.
        </p>
      </div>

      <Tabs defaultValue="rotas">
        <TabsList>
          <TabsTrigger value="rotas">Rotas por carga</TabsTrigger>
          <TabsTrigger value="motoristas">Motoristas</TabsTrigger>
        </TabsList>
        <TabsContent value="rotas" className="pt-3">
          <RotasTab cargaId={cargaId} setCargaId={setCargaId} canEditCargas={canEditCargas} />
        </TabsContent>
        <TabsContent value="motoristas" className="pt-3">
          <MotoristasTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------- Rotas

function RotasTab({
  cargaId,
  setCargaId,
  canEditCargas,
}: {
  cargaId: string;
  setCargaId: (id: string) => void;
  canEditCargas: boolean;
}) {
  const { data: cargas = [] } = useQuery({
    queryKey: ["entregas-cargas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cargas")
        .select("id,numero,motorista,cidade_destino,estado_destino,status,data_programada")
        .order("data_programada", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Carga[];
    },
  });

  const carga = cargas.find((c) => c.id === cargaId) ?? null;

  const {
    data: entregas = [],
    refetch,
    isLoading,
  } = useQuery({
    queryKey: ["entregas", cargaId],
    enabled: !!cargaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("*")
        .eq("carga_id", cargaId)
        .order("ordem", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Entrega[];
    },
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Entrega | null>(null);
  const [form, setForm] = useState({
    cliente: "",
    endereco: "",
    cidade: "",
    estado: "",
    latitude: "",
    longitude: "",
    contato_whatsapp: "",
    observacoes: "",
  });
  const [saving, setSaving] = useState(false);
  const [estimando, setEstimando] = useState(false);
  const [geocodificando, setGeocodificando] = useState(false);

  const pendentes = entregas.filter((e) => e.status !== "concluida").length;
  const totalKm = useMemo(
    () => entregas.reduce((s, e) => s + (e.distancia_km ?? 0), 0),
    [entregas],
  );
  const totalMin = useMemo(
    () => entregas.reduce((s, e) => s + (e.tempo_minutos ?? 0), 0),
    [entregas],
  );

  const openNew = () => {
    setEditing(null);
    setForm({
      cliente: "",
      endereco: "",
      cidade: carga?.cidade_destino ?? "",
      estado: carga?.estado_destino ?? "",
      latitude: "",
      longitude: "",
      contato_whatsapp: "",
      observacoes: "",
    });
    setDialogOpen(true);
  };

  const openEdit = (e: Entrega) => {
    setEditing(e);
    setForm({
      cliente: e.cliente,
      endereco: e.endereco,
      cidade: e.cidade ?? "",
      estado: e.estado ?? "",
      latitude: e.latitude != null ? String(e.latitude) : "",
      longitude: e.longitude != null ? String(e.longitude) : "",
      contato_whatsapp: e.contato_whatsapp ?? "",
      observacoes: e.observacoes ?? "",
    });
    setDialogOpen(true);
  };

  const geocodificar = async () => {
    const enderecoCompleto = [form.endereco, form.cidade, form.estado, "Brasil"]
      .filter(Boolean)
      .join(", ");
    setGeocodificando(true);
    const achado = await geocodificarEndereco(enderecoCompleto);
    setGeocodificando(false);
    if (!achado) {
      toast.error(
        "Endereço não encontrado no mapa. Confira o endereço ou digite latitude/longitude.",
      );
      return;
    }
    setForm((f) => ({
      ...f,
      latitude: String(achado.latitude),
      longitude: String(achado.longitude),
    }));
    toast.success("Endereço localizado no mapa.");
  };

  const save = async () => {
    if (!cargaId) return;
    if (!form.cliente.trim() || !form.endereco.trim()) {
      toast.error("Informe o cliente e o endereço da parada.");
      return;
    }
    const latitude = validarLatitude(form.latitude);
    const longitude = validarLongitude(form.longitude);
    if (
      (form.latitude.trim() !== "" && latitude == null) ||
      (form.longitude.trim() !== "" && longitude == null)
    ) {
      toast.error("Latitude deve estar entre -90 e 90; longitude entre -180 e 180.");
      return;
    }
    if ((latitude == null) !== (longitude == null)) {
      toast.error("Informe latitude e longitude juntas, ou deixe as duas em branco.");
      return;
    }
    let contato: string | null = null;
    if (form.contato_whatsapp.trim() !== "") {
      contato = normalizarNumeroWhatsapp(form.contato_whatsapp);
      if (!contato) {
        toast.error("Contato do cliente inválido. Use DDD + número, ex.: (11) 99999-9999.");
        return;
      }
    }
    setSaving(true);
    const payload = {
      carga_id: cargaId,
      ordem: editing ? editing.ordem : proximaOrdem(entregas),
      cliente: form.cliente.trim(),
      endereco: form.endereco.trim(),
      cidade: form.cidade.trim() || null,
      estado: form.estado.trim().toUpperCase().slice(0, 2) || null,
      latitude,
      longitude,
      contato_whatsapp: contato,
      observacoes: form.observacoes.trim() || null,
    };
    const { error } = editing
      ? await supabase.from("entregas").update(payload).eq("id", editing.id)
      : await supabase.from("entregas").insert(payload);
    setSaving(false);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success(editing ? "Parada atualizada" : "Parada adicionada à rota");
    setDialogOpen(false);
    refetch();
  };

  const remove = async (e: Entrega) => {
    if (!confirm(`Excluir a parada ${e.ordem} — ${e.cliente}?`)) return;
    const { error } = await supabase.from("entregas").delete().eq("id", e.id);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    // Fecha o buraco na ordem: renumera as paradas seguintes.
    const seguintes = entregas.filter((x) => x.ordem > e.ordem);
    for (const s of seguintes) {
      await supabase
        .from("entregas")
        .update({ ordem: s.ordem - 1 })
        .eq("id", s.id);
    }
    toast.success("Parada excluída");
    refetch();
  };

  const mover = async (indice: number, direcao: -1 | 1) => {
    const reordenadas = moverParada(entregas, indice, direcao);
    if (!reordenadas) return;
    for (const e of reordenadas) {
      const original = entregas.find((x) => x.id === e.id);
      if (original && original.ordem !== e.ordem) {
        await supabase.from("entregas").update({ ordem: e.ordem }).eq("id", e.id);
      }
    }
    refetch();
  };

  const estimar = async () => {
    if (entregas.length < 2) {
      toast.error("São necessárias ao menos 2 paradas com coordenadas para estimar a rota.");
      return;
    }
    setEstimando(true);
    const trechos = await estimarTrechos(entregas);
    let fonteLinhaReta = false;
    for (const [id, t] of trechos) {
      if (t.fonte === "linha_reta") fonteLinhaReta = true;
      await supabase
        .from("entregas")
        .update({ distancia_km: t.distancia_km, tempo_minutos: t.tempo_minutos })
        .eq("id", id);
    }
    setEstimando(false);
    toast.success(
      fonteLinhaReta
        ? "Estimativa calculada em linha reta (serviço de rota indisponível no momento)."
        : "Distâncias e tempos estimados pela rota.",
    );
    refetch();
  };

  const mudarStatusCarga = async (status: "em_rota" | "finalizada") => {
    if (!carga) return;
    if (status === "em_rota" && carga.status !== "carregada") {
      toast.error("Só dá para marcar em rota uma carga carregada.");
      return;
    }
    if (status === "finalizada" && pendentes > 0) {
      toast.error(
        `Ainda há ${pendentes} entrega(s) pendente(s). Conclua todas antes de finalizar.`,
      );
      return;
    }
    const { error } = await supabase.from("cargas").update({ status }).eq("id", carga.id);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success(status === "em_rota" ? "Carga em rota" : "Carga finalizada");
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <Label>Carga</Label>
            <Select value={cargaId} onValueChange={setCargaId}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha uma carga" />
              </SelectTrigger>
              <SelectContent>
                {cargas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.numero} — {c.motorista} ({c.cidade_destino ?? "?"}/{c.estado_destino}) ·{" "}
                    {STATUS_CARGA[c.status]?.split(" — ")[0] ?? c.status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {carga && (
            <div className="flex gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                disabled={!canEditCargas || carga.status !== "carregada"}
                title={
                  canEditCargas
                    ? undefined
                    : "Só quem pode editar cargas (admin/especial) marca a carga em rota."
                }
                onClick={() => mudarStatusCarga("em_rota")}
              >
                <Truck className="h-4 w-4 mr-1" /> Marcar em rota
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!canEditCargas || carga.status === "finalizada" || pendentes > 0}
                title={
                  canEditCargas
                    ? undefined
                    : "Só quem pode editar cargas (admin/especial) finaliza a carga."
                }
                onClick={() => mudarStatusCarga("finalizada")}
              >
                Finalizar carga
              </Button>
            </div>
          )}
        </div>
        {carga && (
          <p className="text-sm text-muted-foreground">
            <Badge variant="secondary">
              {STATUS_CARGA[carga.status]?.split(" — ")[0] ?? carga.status}
            </Badge>{" "}
            {STATUS_CARGA[carga.status]?.split(" — ")[1] ?? ""} · {entregas.length} parada(s),{" "}
            {pendentes} pendente(s) · rota estimada: {formatarDistancia(totalKm)} ·{" "}
            {formatarTempo(totalMin)}
          </p>
        )}
      </Card>

      {!cargaId ? (
        <p className="text-sm text-muted-foreground">Escolha uma carga para montar a rota.</p>
      ) : (
        <>
          {entregas.length > 0 && (
            <RotaMap
              paradas={entregas.map((e) => ({
                id: e.id,
                ordem: e.ordem,
                cliente: e.cliente,
                latitude: e.latitude,
                longitude: e.longitude,
              }))}
            />
          )}
          <div className="flex gap-2 flex-wrap">
            <Button onClick={openNew}>
              <Plus className="h-4 w-4 mr-1" /> Adicionar parada
            </Button>
            <Button variant="outline" onClick={estimar} disabled={estimando || entregas.length < 2}>
              <RouteIcon className="h-4 w-4 mr-1" />
              {estimando ? "Estimando…" : "Calcular distâncias e tempos"}
            </Button>
          </div>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando paradas…</p>
          ) : entregas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma parada ainda. Cadastre a primeira entrega manualmente — não há importação de
              rota, pois o ERP não exporta o arquivo.
            </p>
          ) : (
            <div className="space-y-2">
              {entregas.map((e, i) => (
                <Card key={e.id} className="p-3 flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {e.ordem}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">
                      {e.cliente}{" "}
                      <Badge variant={e.status === "concluida" ? "default" : "secondary"}>
                        {e.status === "concluida" ? "Concluída" : "Pendente"}
                      </Badge>
                    </p>
                    <p className="text-sm text-muted-foreground truncate">
                      {e.endereco}
                      {e.cidade ? ` — ${e.cidade}` : ""}
                      {e.estado ? `/${e.estado}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {e.latitude != null && e.longitude != null
                        ? `${e.latitude.toFixed(5)}, ${e.longitude.toFixed(5)} · `
                        : "Sem coordenadas · "}
                      trecho anterior: {formatarDistancia(e.distancia_km)} ·{" "}
                      {formatarTempo(e.tempo_minutos)}
                      {e.contato_whatsapp
                        ? ` · cliente: ${formatarNumeroWhatsapp(e.contato_whatsapp)}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={i === 0}
                      onClick={() => mover(i, -1)}
                      title="Subir na ordem"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={i === entregas.length - 1}
                      onClick={() => mover(i, 1)}
                      title="Descer na ordem"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => openEdit(e)} title="Editar">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(e)} title="Excluir">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar parada" : "Nova parada na rota"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Cliente *</Label>
              <Input
                value={form.cliente}
                onChange={(e) => setForm({ ...form, cliente: e.target.value })}
              />
            </div>
            <div>
              <Label>Endereço *</Label>
              <Textarea
                value={form.endereco}
                onChange={(e) => setForm({ ...form, endereco: e.target.value })}
                rows={2}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Cidade</Label>
                <Input
                  value={form.cidade}
                  onChange={(e) => setForm({ ...form, cidade: e.target.value })}
                />
              </div>
              <div>
                <Label>UF</Label>
                <Input
                  value={form.estado}
                  maxLength={2}
                  onChange={(e) => setForm({ ...form, estado: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Latitude</Label>
                <Input
                  value={form.latitude}
                  placeholder="-23.5505"
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                />
              </div>
              <div>
                <Label>Longitude</Label>
                <Input
                  value={form.longitude}
                  placeholder="-46.6333"
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                />
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={geocodificar}
              disabled={geocodificando || !form.endereco.trim()}
            >
              <MapPin className="h-4 w-4 mr-1" />
              {geocodificando ? "Localizando…" : "Localizar endereço no mapa"}
            </Button>
            <div>
              <Label>WhatsApp do cliente</Label>
              <Input
                value={form.contato_whatsapp}
                placeholder="(11) 99999-9999"
                onChange={(e) => setForm({ ...form, contato_whatsapp: e.target.value })}
              />
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar parada"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- Motoristas

function MotoristasTab() {
  const { data: motoristas = [], refetch } = useQuery({
    queryKey: ["motoristas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("motoristas")
        .select("*")
        .order("nome", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Motorista[];
    },
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Motorista | null>(null);
  const [form, setForm] = useState({ nome: "", telefone: "" });
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setForm({ nome: "", telefone: "" });
    setDialogOpen(true);
  };
  const openEdit = (m: Motorista) => {
    setEditing(m);
    setForm({ nome: m.nome, telefone: m.telefone ?? "" });
    setDialogOpen(true);
  };
  const save = async () => {
    if (!form.nome.trim()) {
      toast.error("Informe o nome do motorista.");
      return;
    }
    let telefone: string | null = null;
    if (form.telefone.trim() !== "") {
      telefone = normalizarNumeroWhatsapp(form.telefone);
      if (!telefone) {
        toast.error("Telefone inválido. Use DDD + número, ex.: (11) 99999-9999.");
        return;
      }
    }
    setSaving(true);
    const payload = { nome: form.nome.trim(), telefone };
    const { error } = editing
      ? await supabase.from("motoristas").update(payload).eq("id", editing.id)
      : await supabase.from("motoristas").insert(payload);
    setSaving(false);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success(editing ? "Motorista atualizado" : "Motorista cadastrado");
    setDialogOpen(false);
    refetch();
  };
  const remove = async (m: Motorista) => {
    if (!confirm(`Excluir o motorista ${m.nome}?`)) return;
    const { error } = await supabase.from("motoristas").delete().eq("id", m.id);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success("Motorista excluído");
    refetch();
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground flex items-center gap-2">
        <Users className="h-4 w-4" /> Cadastro de motoristas com telefone — o telefone é usado na
        Fase 4 para enviar o link da viagem por WhatsApp.
      </p>
      <Button onClick={openNew}>
        <Plus className="h-4 w-4 mr-1" /> Cadastrar motorista
      </Button>
      {motoristas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum motorista cadastrado ainda.</p>
      ) : (
        <div className="space-y-2">
          {motoristas.map((m) => (
            <Card key={m.id} className="p-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate">{m.nome}</p>
                <p className="text-sm text-muted-foreground">
                  {m.telefone ? formatarNumeroWhatsapp(m.telefone) : "Sem telefone"}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => openEdit(m)} title="Editar">
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => remove(m)} title="Excluir">
                <Trash2 className="h-4 w-4" />
              </Button>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar motorista" : "Novo motorista"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome *</Label>
              <Input
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
              />
            </div>
            <div>
              <Label>Telefone / WhatsApp</Label>
              <Input
                value={form.telefone}
                placeholder="(11) 99999-9999"
                onChange={(e) => setForm({ ...form, telefone: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
