import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/format";
import { Bell } from "lucide-react";

export const Route = createFileRoute("/app/notificacoes")({
  head: () => ({ meta: [{ title: "Notificações" }] }),
  component: NotifPage,
});

function NotifPage() {
  const qc = useQueryClient();
  const { data: notifs = [], refetch } = useQuery({
    queryKey: ["notifs-all"],
    queryFn: async () => {
      const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(200);
      return data ?? [];
    },
  });

  // Marca todas como lidas automaticamente ao abrir a tela
  useEffect(() => {
    (async () => {
      await supabase.from("notifications").update({ lida: true }).eq("lida", false);
      qc.invalidateQueries({ queryKey: ["notif-count"] });
      refetch();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime: nova notificação aparece imediatamente
  useEffect(() => {
    const ch = supabase
      .channel("notif-page")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, async () => {
        await supabase.from("notifications").update({ lida: true }).eq("lida", false);
        qc.invalidateQueries({ queryKey: ["notif-count"] });
        refetch();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc, refetch]);

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-5 w-5" />Notificações</h1>
        <span className="text-xs text-muted-foreground">Marcadas como lidas automaticamente</span>
      </div>
      <div className="space-y-2">
        {notifs.length === 0 && <p className="text-muted-foreground text-sm">Sem notificações.</p>}
        {notifs.map((n: any) => (
          <Card key={n.id} className="p-3">
            <p className="font-semibold text-sm">{n.titulo}</p>
            <p className="text-sm text-muted-foreground">{n.mensagem}</p>
            <p className="text-xs text-muted-foreground mt-1">{fmtDateTime(n.created_at)}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
