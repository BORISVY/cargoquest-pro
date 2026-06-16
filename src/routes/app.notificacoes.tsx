import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fmtDateTime } from "@/lib/format";
import { Bell, Check } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/notificacoes")({
  head: () => ({ meta: [{ title: "Notificações" }] }),
  component: NotifPage,
});

function NotifPage() {
  const { data: notifs = [], refetch } = useQuery({
    queryKey: ["notifs-all"],
    queryFn: async () => {
      const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(200);
      return data ?? [];
    },
  });

  const markAll = async () => {
    await supabase.from("notifications").update({ lida: true }).eq("lida", false);
    toast.success("Marcadas como lidas");
    refetch();
  };

  const markOne = async (id: string) => {
    await supabase.from("notifications").update({ lida: true }).eq("id", id);
    refetch();
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-5 w-5" />Notificações</h1>
        <Button variant="outline" size="sm" onClick={markAll}>Marcar todas como lidas</Button>
      </div>
      <div className="space-y-2">
        {notifs.length === 0 && <p className="text-muted-foreground text-sm">Sem notificações.</p>}
        {notifs.map((n: any) => (
          <Card key={n.id} className={`p-3 flex items-start gap-3 ${!n.lida ? "border-l-4 border-l-primary" : ""}`}>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-sm">{n.titulo}</p>
                {!n.lida && <span className="bg-primary text-primary-foreground text-[10px] px-1.5 py-0.5 rounded">NOVA</span>}
              </div>
              <p className="text-sm text-muted-foreground">{n.mensagem}</p>
              <p className="text-xs text-muted-foreground mt-1">{fmtDateTime(n.created_at)}</p>
            </div>
            {!n.lida && <Button size="icon" variant="ghost" onClick={() => markOne(n.id)}><Check className="h-4 w-4" /></Button>}
          </Card>
        ))}
      </div>
    </div>
  );
}
