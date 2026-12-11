import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MessageCircle, Plus, Pencil, Trash2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { friendlyDbError } from "@/lib/db-errors";
import {
  TEMPLATE_CHAVE_CARGA_CARREGADA,
  TEMPLATE_PADRAO_CARGA_CARREGADA,
  TEMPLATES_PADRAO,
  TEMPLATES_WHATSAPP,
  TEMPLATE_VARIAVEIS,
  formatarNumeroWhatsapp,
  normalizarNumeroWhatsapp,
  templateExemplo,
} from "@/lib/whatsapp";

export const Route = createFileRoute("/app/whatsapp")({
  head: () => ({ meta: [{ title: "WhatsApp" }] }),
  component: WhatsappPage,
});

type Destinatario = {
  id: string;
  numero: string;
  nome: string | null;
  ativo: boolean | null;
  criado_em: string;
};

type Notificacao = {
  id: string;
  carga_id: string;
  numero: string;
  motorista: string | null;
  regiao: string | null;
  metragem_cubica: number | null;
  status: string;
  erro: string | null;
  criado_em: string;
  enviado_em: string | null;
  mensagem?: string | null;
  cargas?: { numero: string } | null;
};

function WhatsappPage() {
  const { profile, isAdmin } = useAuth();

  if (!profile) return null;
  if (!isAdmin) {
    return (
      <div className="p-6 text-muted-foreground">
        Acesso restrito a administradores.
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <MessageCircle className="h-6 w-6 text-primary" /> WhatsApp
        </h1>
        <p className="text-sm text-muted-foreground">
          Contatos que recebem o aviso de carga carregada, texto da mensagem e histórico de envios.
        </p>
      </div>

      <Tabs defaultValue="contatos">
        <TabsList>
          <TabsTrigger value="contatos">Contatos</TabsTrigger>
          <TabsTrigger value="mensagem">Mensagem</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="contatos" className="pt-3">
          <ContatosTab />
        </TabsContent>
        <TabsContent value="mensagem" className="pt-3">
          <MensagemTab />
        </TabsContent>
        <TabsContent value="historico" className="pt-3">
          <HistoricoTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------- Contatos

function ContatosTab() {
  const {
    data: contatos = [],
    refetch,
    isLoading,
  } = useQuery({
    queryKey: ["whatsapp-destinatarios"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("destinatarios_whatsapp")
        .select("*")
        .order("nome", { ascending: true, nullsFirst: false })
        .order("criado_em", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Destinatario[];
    },
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Destinatario | null>(null);
  const [form, setForm] = useState({ nome: "", numero: "", ativo: true });
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setForm({ nome: "", numero: "", ativo: true });
    setDialogOpen(true);
  };
  const openEdit = (c: Destinatario) => {
    setEditing(c);
    setForm({ nome: c.nome ?? "", numero: c.numero, ativo: c.ativo ?? true });
    setDialogOpen(true);
  };

  const save = async () => {
    const numero = normalizarNumeroWhatsapp(form.numero);
    if (!numero) {
      toast.error("Número inválido. Use DDD + número, ex.: (11) 99999-9999.");
      return;
    }
    setSaving(true);
    const payload = { nome: form.nome.trim() || null, numero, ativo: form.ativo };
    const q = editing
      ? supabase.from("destinatarios_whatsapp").update(payload).eq("id", editing.id)
      : supabase.from("destinatarios_whatsapp").insert(payload);
    const { error } = await q;
    setSaving(false);
    if (error) {
      toast.error(
        error.code === "23505" ? "Esse número já está cadastrado." : friendlyDbError(error),
      );
      return;
    }
    toast.success(editing ? "Contato atualizado" : "Contato cadastrado");
    setDialogOpen(false);
    refetch();
  };

  const toggleAtivo = async (c: Destinatario, ativo: boolean) => {
    const { error } = await supabase
      .from("destinatarios_whatsapp")
      .update({ ativo })
      .eq("id", c.id);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success(ativo ? "Contato ativado" : "Contato desativado");
    refetch();
  };

  const remove = async (c: Destinatario) => {
    if (!confirm(`Excluir o contato ${c.nome ?? formatarNumeroWhatsapp(c.numero)}?`)) return;
    const { error } = await supabase.from("destinatarios_whatsapp").delete().eq("id", c.id);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success("Contato excluído");
    refetch();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-sm text-muted-foreground">
          Só contatos <b>ativos</b> recebem o aviso quando uma carga fica carregada.
        </p>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4 mr-1" /> Novo contato
        </Button>
      </div>

      {isLoading && <div className="text-sm text-muted-foreground">Carregando…</div>}
      {!isLoading && contatos.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">
          Nenhum contato cadastrado. Clique em <b>Novo contato</b> para começar.
        </Card>
      )}

      <div className="grid gap-2">
        {contatos.map((c) => (
          <Card key={c.id} className="p-3 flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="font-semibold truncate">{c.nome || "Sem nome"}</div>
              <div className="text-sm text-muted-foreground">
                {formatarNumeroWhatsapp(c.numero)}
              </div>
            </div>
            <Badge variant={c.ativo ? "default" : "secondary"}>
              {c.ativo ? "Ativo" : "Desativado"}
            </Badge>
            <div className="flex items-center gap-2 shrink-0">
              <Switch
                checked={c.ativo ?? false}
                onCheckedChange={(v) => toggleAtivo(c, v)}
                aria-label={c.ativo ? "Desativar contato" : "Ativar contato"}
              />
              <Button size="sm" variant="outline" onClick={() => openEdit(c)}>
                <Pencil className="h-3.5 w-3.5 mr-1" /> Editar
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => remove(c)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar contato" : "Novo contato"}</DialogTitle>
            <DialogDescription>
              Número de WhatsApp que recebe o aviso de carga carregada.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome</Label>
              <Input
                id="nome"
                value={form.nome}
                onChange={(e) => setForm((s) => ({ ...s, nome: e.target.value }))}
                placeholder="Ex.: Frota, Expedição, João"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="numero">Número (com DDD) *</Label>
              <Input
                id="numero"
                value={form.numero}
                inputMode="tel"
                onChange={(e) => setForm((s) => ({ ...s, numero: e.target.value }))}
                placeholder="(11) 99999-9999"
              />
              <p className="text-xs text-muted-foreground">
                Pode digitar com ou sem o 55 do Brasil; o sistema ajusta sozinho.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="ativo"
                checked={form.ativo}
                onCheckedChange={(v) => setForm((s) => ({ ...s, ativo: v }))}
              />
              <Label htmlFor="ativo">Ativo (recebe os avisos)</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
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

// ---------------------------------------------------------------- Mensagem

function MensagemTab() {
  const { profile } = useAuth();
  const [chave, setChave] = useState(TEMPLATE_CHAVE_CARGA_CARREGADA);
  const [texto, setTexto] = useState(TEMPLATE_PADRAO_CARGA_CARREGADA);
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const titulo = TEMPLATES_WHATSAPP.find((t) => t.chave === chave)?.titulo ?? chave;
  const textoPadrao = TEMPLATES_PADRAO[chave] ?? "";

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["whatsapp-template", chave],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_templates")
        .select("*")
        .eq("chave", chave)
        .maybeSingle();
      // Tabela ainda não criada (migration da Fase 1 não rodou): a tela
      // mostra o texto padrão e avisa, em vez de quebrar.
      if (error) return { disponivel: false, texto: null as string | null };
      return { disponivel: true, texto: data?.texto ?? null };
    },
  });

  useEffect(() => {
    setTexto(data?.texto ?? textoPadrao);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.texto, chave]);

  const inserirVariavel = (chave: string) => {
    const trecho = `{{${chave}}}`;
    const el = textareaRef.current;
    if (!el) {
      setTexto((t) => t + trecho);
      return;
    }
    const inicio = el.selectionStart ?? texto.length;
    const fim = el.selectionEnd ?? texto.length;
    const novo = texto.slice(0, inicio) + trecho + texto.slice(fim);
    setTexto(novo);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(inicio + trecho.length, inicio + trecho.length);
    });
  };

  const save = async () => {
    if (!texto.trim()) {
      toast.error("A mensagem não pode ficar vazia.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("whatsapp_templates").upsert({
      chave,
      titulo,
      texto: texto.trim(),
      atualizado_em: new Date().toISOString(),
      atualizado_por: profile?.id ?? null,
    });
    setSaving(false);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success("Mensagem salva. Vale para os próximos avisos.");
    refetch();
  };

  if (isLoading) return <div className="text-sm text-muted-foreground">Carregando…</div>;

  return (
    <div className="space-y-3">
      {data && !data.disponivel && (
        <Card className="p-3 text-sm border-amber-500/50 bg-amber-500/10">
          A edição da mensagem ainda não está ativa no banco: falta rodar o SQL da Fase 1 (
          <code>20261210180000_whatsapp_fase1_templates.sql</code>) no Supabase. Até lá, vale o
          texto padrão abaixo.
        </Card>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <Label htmlFor="template-chave">Mensagem</Label>
        <Select value={chave} onValueChange={setChave}>
          <SelectTrigger id="template-chave" className="w-72">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TEMPLATES_WHATSAPP.map((t) => (
              <SelectItem key={t.chave} value={t.chave}>
                {t.titulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">
          Os 3 avisos ao cliente (Fase 5) são editados aqui; os textos valem para os próximos
          avisos, sem precisar mexer no SQL.
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-3 space-y-3">
          <div>
            <Label htmlFor="template">Texto da mensagem — {titulo}</Label>
            <p className="text-xs text-muted-foreground mt-1">
              Clique numa variável para inserir no texto. No WhatsApp, *texto* fica em negrito.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_VARIAVEIS.map((v) => (
              <Button
                key={v.chave}
                size="sm"
                variant="outline"
                type="button"
                onClick={() => inserirVariavel(v.chave)}
                title={`Inserir {{${v.chave}}}`}
              >
                {v.rotulo}
              </Button>
            ))}
          </div>
          <Textarea
            id="template"
            ref={textareaRef}
            rows={10}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={!data?.disponivel}
            className="font-mono text-sm"
          />
          <div className="flex gap-2 flex-wrap">
            <Button onClick={save} disabled={saving || !data?.disponivel}>
              {saving ? "Salvando…" : "Salvar mensagem"}
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={() => setTexto(textoPadrao)}
              disabled={!data?.disponivel}
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restaurar padrão
            </Button>
          </div>
        </Card>

        <Card className="p-3 space-y-2">
          <Label>Prévia (com dados de exemplo)</Label>
          <div className="rounded-lg bg-muted p-3 whitespace-pre-wrap text-sm">
            {templateExemplo(texto)}
          </div>
          <p className="text-xs text-muted-foreground">
            O texto salvo vale para os próximos avisos de “{titulo}”.
          </p>
        </Card>
      </div>
    </div>
  );
}

// --------------------------------------------------------------- Histórico

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  enviado: "Enviado",
  erro: "Erro",
};

function HistoricoTab() {
  const [filtro, setFiltro] = useState("todos");

  const {
    data: itens = [],
    refetch,
    isLoading,
  } = useQuery({
    queryKey: ["whatsapp-historico", filtro],
    queryFn: async () => {
      let q = supabase
        .from("notificacoes_whatsapp_carga")
        .select("*, cargas(numero)")
        .order("criado_em", { ascending: false })
        .limit(100);
      if (filtro !== "todos") q = q.eq("status", filtro);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Notificacao[];
    },
    refetchInterval: 15000,
  });

  const reenviar = async (n: Notificacao) => {
    if (!confirm(`Reenviar o aviso para ${formatarNumeroWhatsapp(n.numero)}?`)) return;
    const { error } = await supabase
      .from("notificacoes_whatsapp_carga")
      .update({ status: "pendente", erro: null, enviado_em: null })
      .eq("id", n.id);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success("Aviso voltou para a fila e será reenviado.");
    refetch();
  };

  const fmt = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  const badgeVariant = (status: string) =>
    status === "enviado" ? "default" : status === "erro" ? "destructive" : "secondary";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Label htmlFor="filtro-status">Status</Label>
        <Select value={filtro} onValueChange={setFiltro}>
          <SelectTrigger id="filtro-status" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="pendente">Pendentes</SelectItem>
            <SelectItem value="enviado">Enviados</SelectItem>
            <SelectItem value="erro">Com erro</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">Últimos 100 avisos, atualiza sozinho.</span>
      </div>

      {isLoading && <div className="text-sm text-muted-foreground">Carregando…</div>}
      {!isLoading && itens.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">Nenhum aviso por aqui ainda.</Card>
      )}

      <div className="grid gap-2">
        {itens.map((n) => (
          <Card key={n.id} className="p-3 space-y-2">
            <div className="flex items-center gap-3 flex-wrap">
              <Badge variant={badgeVariant(n.status)}>{STATUS_LABEL[n.status] ?? n.status}</Badge>
              <div className="flex-1 min-w-0 text-sm">
                <span className="font-medium">{formatarNumeroWhatsapp(n.numero)}</span>
                {n.cargas?.numero && (
                  <span className="text-muted-foreground"> · Carga {n.cargas.numero}</span>
                )}
                {n.motorista && <span className="text-muted-foreground"> · {n.motorista}</span>}
                {n.regiao && <span className="text-muted-foreground"> · {n.regiao}</span>}
                {n.metragem_cubica != null && (
                  <span className="text-muted-foreground"> · {n.metragem_cubica} m³</span>
                )}
              </div>
              <div className="text-xs text-muted-foreground shrink-0">
                Criado {fmt(n.criado_em)}
                {n.enviado_em && <> · Enviado {fmt(n.enviado_em)}</>}
              </div>
              {n.status !== "pendente" && (
                <Button size="sm" variant="outline" onClick={() => reenviar(n)}>
                  <Send className="h-3.5 w-3.5 mr-1" /> Reenviar
                </Button>
              )}
            </div>
            {n.status === "erro" && n.erro && (
              <p className="text-xs text-destructive">Erro: {n.erro}</p>
            )}
            {n.mensagem && (
              <details>
                <summary className="text-xs text-muted-foreground cursor-pointer">
                  Ver mensagem
                </summary>
                <div className="mt-1 rounded-lg bg-muted p-3 whitespace-pre-wrap text-sm">
                  {n.mensagem}
                </div>
              </details>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
