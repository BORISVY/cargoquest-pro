import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Camera,
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  Truck,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { formatarDistancia, formatarTempo } from "@/lib/entregas";
import {
  BUCKET_CANHOTOS,
  caminhoCanhoto,
  montarLinkRotaApp,
  validarArquivoCanhoto,
  validarCoordenadasConclusao,
} from "@/lib/link-motorista";

export const Route = createFileRoute("/entrega/$token")({
  ssr: false,
  head: () => ({ meta: [{ title: "Minha viagem — CargoQuest" }] }),
  component: EntregaMotoristaPage,
});

type EntregaViagem = {
  id: string;
  ordem: number;
  cliente: string;
  endereco: string;
  cidade: string | null;
  estado: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  concluida_em: string | null;
  distancia_km: number | null;
  tempo_minutos: number | null;
  observacoes: string | null;
};

type Viagem = {
  valido: true;
  viagem_id: string;
  carga_id: string;
  carga_numero: string;
  carga_status: string;
  motorista_nome: string;
  iniciado_em: string | null;
  expira_em: string;
  entregas: EntregaViagem[];
};

type ViagemInvalida = { valido: false; motivo: string };

const MOTIVOS_INVALIDO: Record<string, string> = {
  link_invalido:
    "Este link não é válido, expirou ou foi revogado. Peça um novo link ao escritório.",
};

function EntregaMotoristaPage() {
  const { token } = Route.useParams();
  const [estado, setEstado] = useState<"carregando" | "ok" | "invalido">("carregando");
  const [viagem, setViagem] = useState<Viagem | null>(null);
  const [motivo, setMotivo] = useState("");

  const carregar = async () => {
    const { data, error } = await supabase.rpc("validar_link_motorista", { _token: token });
    if (error || !data) {
      setMotivo("link_invalido");
      setEstado("invalido");
      return;
    }
    const v = data as unknown as Viagem | ViagemInvalida;
    if (!v.valido) {
      setMotivo((v as ViagemInvalida).motivo || "link_invalido");
      setEstado("invalido");
      return;
    }
    setViagem(v as Viagem);
    setEstado("ok");
  };

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (estado === "carregando") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <p className="text-sm text-muted-foreground">Carregando sua viagem…</p>
      </div>
    );
  }

  if (estado === "invalido" || !viagem) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="p-6 max-w-md w-full text-center space-y-3">
          <AlertTriangle className="h-8 w-8 mx-auto text-destructive" />
          <h1 className="text-lg font-semibold">Link indisponível</h1>
          <p className="text-sm text-muted-foreground">
            {MOTIVOS_INVALIDO[motivo] ?? "Este link não é válido."}
          </p>
        </Card>
      </div>
    );
  }

  const pendentes = viagem.entregas.filter((e) => e.status !== "concluida").length;
  const proxima = viagem.entregas.find((e) => e.status !== "concluida") ?? null;

  const iniciar = async () => {
    const { data, error } = await supabase.rpc("iniciar_percurso_motorista", { _token: token });
    if (error || !(data as unknown as { ok?: boolean } | null)?.ok) {
      toast.error("Não foi possível iniciar o percurso. Tente novamente.");
      return;
    }
    toast.success("Percurso iniciado. Boa viagem!");
    carregar();
  };

  return (
    <div className="min-h-screen bg-background p-3 sm:p-4">
      <div className="max-w-xl mx-auto space-y-4">
        <Card className="p-4 space-y-2">
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Truck className="h-6 w-6 text-primary" /> Viagem da carga {viagem.carga_numero}
          </h1>
          <p className="text-sm text-muted-foreground">
            Olá, {viagem.motorista_nome}! {viagem.entregas.length} parada(s), {pendentes}{" "}
            pendente(s).
            {viagem.iniciado_em
              ? " Percurso já iniciado."
              : " Toque em “Iniciar percurso” quando sair para as entregas."}
          </p>
          <div className="flex gap-2 flex-wrap">
            <Badge variant="secondary">
              {viagem.carga_status === "em_rota"
                ? "Em rota"
                : viagem.carga_status === "finalizada"
                  ? "Finalizada"
                  : viagem.carga_status}
            </Badge>
            {proxima && (
              <Badge variant="outline">
                Próxima: {proxima.cliente} · {formatarDistancia(proxima.distancia_km)} ·{" "}
                {formatarTempo(proxima.tempo_minutos)}
              </Badge>
            )}
          </div>
          {!viagem.iniciado_em && viagem.carga_status !== "finalizada" && (
            <Button onClick={iniciar} className="w-full">
              <Navigation className="h-4 w-4 mr-1" /> Iniciar percurso
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Sua localização só é registrada no momento em que você conclui uma entrega — e só se
            você permitir. Não há rastreio contínuo.
          </p>
        </Card>

        {viagem.entregas.length === 0 ? (
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">
              Nenhuma parada cadastrada para esta carga ainda. Aguarde o escritório montar a rota.
            </p>
          </Card>
        ) : (
          viagem.entregas.map((e) => (
            <EntregaCard
              key={e.id}
              cargaId={viagem.carga_id}
              entrega={e}
              token={token}
              onConcluida={carregar}
            />
          ))
        )}

        {pendentes === 0 && viagem.entregas.length > 0 && (
          <Card className="p-4 text-center">
            <CheckCircle2 className="h-8 w-8 mx-auto text-primary" />
            <p className="font-medium mt-2">Todas as entregas concluídas. Obrigado!</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function EntregaCard({
  cargaId,
  entrega,
  token,
  onConcluida,
}: {
  cargaId: string;
  entrega: EntregaViagem;
  token: string;
  onConcluida: () => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [usarLocalizacao, setUsarLocalizacao] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  const concluida = entrega.status === "concluida";
  const linkRota = montarLinkRotaApp(entrega.latitude, entrega.longitude);

  const obterLocalizacao = (): Promise<{ latitude: number; longitude: number } | null> => {
    if (!usarLocalizacao || !("geolocation" in navigator)) return Promise.resolve(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => resolve(null),
        { timeout: 10000, maximumAge: 60000 },
      );
    });
  };

  const concluir = async () => {
    if (!arquivo) {
      toast.error("Tire ou escolha a foto do canhoto antes de concluir.");
      return;
    }
    const erroArquivo = validarArquivoCanhoto(arquivo);
    if (erroArquivo) {
      toast.error(erroArquivo);
      return;
    }
    setEnviando(true);

    // 1) Upload da foto no bucket privado (só upload; o motorista não lê
    //    nada). O caminho começa com <carga_id>/ — a RPC só aceita concluir
    //    com um caminho nessa pasta e que exista no bucket.
    const caminho = caminhoCanhoto(cargaId, entrega.id, arquivo.name);
    const { error: erroUpload } = await supabase.storage
      .from(BUCKET_CANHOTOS)
      .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
    if (erroUpload) {
      setEnviando(false);
      toast.error(`Não foi possível enviar a foto: ${erroUpload.message}`);
      return;
    }

    // 2) Localização pontual (opcional) + conclusão no banco.
    const loc = await obterLocalizacao();
    const erroCoords = validarCoordenadasConclusao(loc?.latitude ?? null, loc?.longitude ?? null);
    if (erroCoords) {
      setEnviando(false);
      toast.error(erroCoords);
      return;
    }
    const { data, error } = await supabase.rpc("concluir_entrega_motorista", {
      _token: token,
      _entrega_id: entrega.id,
      _canhoto_path: caminho,
      _latitude: loc?.latitude ?? undefined,
      _longitude: loc?.longitude ?? undefined,
    });
    setEnviando(false);
    if (error || !(data as unknown as { ok?: boolean } | null)?.ok) {
      const motivo = (data as unknown as { motivo?: string } | null)?.motivo;
      toast.error(
        motivo === "canhoto_nao_encontrado"
          ? "A foto foi enviada, mas não foi encontrada no servidor. Tente concluir novamente."
          : motivo === "ja_concluida"
            ? "Esta entrega já foi concluída."
            : "Não foi possível concluir a entrega. Tente novamente.",
      );
      return;
    }
    toast.success(
      (data as unknown as { carga_finalizada?: boolean })?.carga_finalizada
        ? "Última entrega concluída — viagem finalizada!"
        : "Entrega concluída!",
    );
    setArquivo(null);
    onConcluida();
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
          {entrega.ordem}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {entrega.cliente}{" "}
            <Badge variant={concluida ? "default" : "secondary"}>
              {concluida ? "Concluída" : "Pendente"}
            </Badge>
          </p>
          <p className="text-sm text-muted-foreground">
            {entrega.endereco}
            {entrega.cidade ? ` — ${entrega.cidade}` : ""}
            {entrega.estado ? `/${entrega.estado}` : ""}
          </p>
          <p className="text-xs text-muted-foreground">
            trecho anterior: {formatarDistancia(entrega.distancia_km)} ·{" "}
            {formatarTempo(entrega.tempo_minutos)}
            {entrega.observacoes ? ` · ${entrega.observacoes}` : ""}
            {concluida && entrega.concluida_em
              ? ` · concluída em ${new Date(entrega.concluida_em).toLocaleString("pt-BR")}`
              : ""}
          </p>
        </div>
      </div>

      {!concluida && (
        <>
          {linkRota && (
            <Button variant="outline" className="w-full" asChild>
              <a href={linkRota} target="_blank" rel="noreferrer">
                <MapPin className="h-4 w-4 mr-1" /> Abrir rota no mapa
              </a>
            </Button>
          )}
          <div>
            <Label>Foto do canhoto *</Label>
            <div className="flex gap-2 mt-1">
              <Input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => inputRef.current?.click()}
              >
                <Camera className="h-4 w-4 mr-1" />
                {arquivo ? arquivo.name : "Tirar foto do canhoto"}
              </Button>
            </div>
            {arquivo && (
              <p className="text-xs text-muted-foreground mt-1">
                <Package className="h-3 w-3 inline mr-1" />
                {arquivo.name} · {(arquivo.size / 1024).toFixed(0)} KB
              </p>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={usarLocalizacao}
              onChange={(e) => setUsarLocalizacao(e.target.checked)}
            />
            Registrar minha localização ao concluir (opcional)
          </label>
          <Button onClick={concluir} disabled={enviando || !arquivo} className="w-full">
            <CheckCircle2 className="h-4 w-4 mr-1" />
            {enviando ? "Enviando…" : "Concluir entrega"}
          </Button>
        </>
      )}
    </Card>
  );
}
