import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Map as MapIcon, Truck } from "lucide-react";
import { MonitoramentoMap, type MarcadorMonitoramento } from "@/components/monitoramento-map";
import { posicaoMotorista, resumoCargaEmRota, type EntregaResumo } from "@/lib/avisos-cliente";
import { formatarDistancia, formatarTempo } from "@/lib/entregas";

export const Route = createFileRoute("/app/monitoramento")({
  head: () => ({ meta: [{ title: "Monitoramento" }] }),
  component: MonitoramentoPage,
});

type CargaEmRota = {
  id: string;
  numero: string;
  motorista: string;
  cidade_destino: string | null;
  estado_destino: string;
  status: string;
};

function MonitoramentoPage() {
  const { profile, canAccessEntregas } = useAuth();

  const {
    data: cargas = [],
    refetch: refetchCargas,
    isLoading: cargasLoading,
  } = useQuery({
    queryKey: ["monitoramento-cargas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cargas")
        .select("id,numero,motorista,cidade_destino,estado_destino,status")
        .eq("status", "em_rota")
        .order("numero", { ascending: true });
      if (error) throw error;
      return (data ?? []) as CargaEmRota[];
    },
    // Polling de 15s + Realtime abaixo: o mapa se atualiza quando o
    // motorista conclui uma entrega, sem precisar recarregar a página.
    refetchInterval: 15000,
  });

  const cargaIds = cargas.map((c) => c.id);

  const { data: entregas = [], refetch: refetchEntregas } = useQuery({
    queryKey: ["monitoramento-entregas", cargaIds.join(",")],
    enabled: cargaIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("*")
        .in("carga_id", cargaIds)
        .order("ordem", { ascending: true });
      if (error) throw error;
      return (data ?? []) as EntregaResumo[];
    },
    refetchInterval: 15000,
  });

  useEffect(() => {
    const channel = supabase
      .channel("monitoramento")
      .on("postgres_changes", { event: "*", schema: "public", table: "entregas" }, () => {
        refetchEntregas();
        refetchCargas();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "cargas" }, () => {
        refetchCargas();
        refetchEntregas();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [refetchCargas, refetchEntregas]);

  if (!profile) return null;
  if (!canAccessEntregas) {
    return (
      <div className="p-6 text-muted-foreground">
        Acesso restrito: esta tela exige a permissão individual “Entregas e Rotas”, concedida por um
        administrador. Peça a liberação a um administrador.
      </div>
    );
  }

  const porCarga = new Map<string, EntregaResumo[]>();
  for (const e of entregas) {
    const lista = porCarga.get(e.carga_id) ?? [];
    lista.push(e);
    porCarga.set(e.carga_id, lista);
  }

  const marcadores: MarcadorMonitoramento[] = cargas.map((c) => {
    const lista = porCarga.get(c.id) ?? [];
    const resumo = resumoCargaEmRota(lista);
    const pos = resumo.posicao;
    const restantes = lista
      .filter((e) => e.status !== "concluida" && e.id !== resumo.proxima?.id)
      .sort((a, b) => a.ordem - b.ordem);
    return {
      cargaId: c.id,
      cargaNumero: c.numero,
      motorista: c.motorista,
      motoristaLatitude: pos?.latitude ?? null,
      motoristaLongitude: pos?.longitude ?? null,
      motoristaCliente: pos?.cliente ?? null,
      motoristaConcluidaEm: pos?.concluida_em ?? null,
      proxima: resumo.proxima
        ? {
            id: resumo.proxima.id,
            ordem: resumo.proxima.ordem,
            cliente: resumo.proxima.cliente,
            latitude: resumo.proxima.latitude,
            longitude: resumo.proxima.longitude,
          }
        : null,
      restantes: restantes.map((e) => ({
        id: e.id,
        ordem: e.ordem,
        cliente: e.cliente,
        latitude: e.latitude,
        longitude: e.longitude,
      })),
    };
  });

  return (
    <div className="p-3 sm:p-4 space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <MapIcon className="h-6 w-6 text-primary" /> Monitoramento
        </h1>
        <p className="text-sm text-muted-foreground">
          Cargas em rota no mapa gratuito (OpenStreetMap). O marcador verde do caminhão é a última
          entrega concluída — <b>não é rastreio ao vivo</b>: ele só muda quando o motorista conclui
          uma entrega. A próxima parada é o marcador azul. Atualiza sozinho a cada 15 segundos.
        </p>
      </div>

      {cargasLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : cargas.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          Nenhuma carga em rota no momento. Quando uma carga for marcada em rota, ela aparece aqui
          com as paradas e a posição do motorista.
        </Card>
      ) : (
        <>
          <MonitoramentoMap cargas={marcadores} />
          <div className="grid gap-2 md:grid-cols-2">
            {cargas.map((c) => {
              const lista = porCarga.get(c.id) ?? [];
              const resumo = resumoCargaEmRota(lista);
              const pos = resumo.posicao;
              return (
                <Card key={c.id} className="p-3 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Truck className="h-4 w-4 text-primary" />
                    <span className="font-medium">Carga {c.numero}</span>
                    <Badge variant="secondary">Em rota</Badge>
                    <span className="text-sm text-muted-foreground">
                      {c.motorista} · {c.cidade_destino ?? "?"}/{c.estado_destino}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {resumo.concluidas} de {resumo.total} entrega(s) concluída(s) · próxima:{" "}
                    {resumo.proxima
                      ? `${resumo.proxima.ordem}. ${resumo.proxima.cliente}`
                      : "nenhuma — rota terminada"}{" "}
                    · tempo estimado restante: {formatarTempo(resumo.tempoRestante)}
                    {lista.length > 0 && (
                      <>
                        {" "}
                        · distância estimada total:{" "}
                        {formatarDistancia(lista.reduce((s, e) => s + (e.distancia_km ?? 0), 0))}
                      </>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {pos
                      ? `Motorista visto por último em “${pos.cliente}”` +
                        (pos.concluida_em
                          ? ` às ${new Date(pos.concluida_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                          : "") +
                        (pos.veioDaConclusao
                          ? " (localização do celular, no ato da conclusão)."
                          : " (endereço cadastrado da parada — sem localização do celular).")
                      : "Motorista ainda não concluiu nenhuma entrega nesta viagem."}
                  </p>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
