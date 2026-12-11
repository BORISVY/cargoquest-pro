import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Loader2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const navigate = useNavigate();
  const { user, profile, loading, canAccessEntregas } = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", replace: true });
  }, [loading, user, navigate]);

  const pendingQ = useQuery({
    queryKey: ["pending-users"],
    enabled: profile?.role === "admin",
    queryFn: async () => {
      const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pendente");
      return count ?? 0;
    },
    refetchInterval: 30000,
  });

  const notifQ = useQuery({
    queryKey: ["notif-count", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("lida", false);
      return count ?? 0;
    },
    refetchInterval: 15000,
  });

  // Realtime no contador de notificações
  useEffect(() => {
    if (!profile) return;
    const ch = supabase
      .channel("notif-badge")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => {
        qc.invalidateQueries({ queryKey: ["notif-count"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile, qc]);

  if (loading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (profile.status === "pendente") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md text-center space-y-3">
          <h1 className="text-xl font-semibold">Acesso aguardando aprovação</h1>
          <p className="text-muted-foreground text-sm">
            Seu cadastro está aguardando aprovação do administrador. Você será notificado por e-mail assim que aprovado.
          </p>
          <button onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }} className="text-primary text-sm hover:underline">Sair</button>
        </div>
      </div>
    );
  }

  if (profile.status === "rejeitado") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md text-center space-y-3">
          <h1 className="text-xl font-semibold">Acesso negado</h1>
          <p className="text-muted-foreground text-sm">O administrador rejeitou seu cadastro.</p>
          <button onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }} className="text-primary text-sm hover:underline">Sair</button>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar
          profile={profile}
          pendingCount={pendingQ.data}
          notifCount={notifQ.data}
          canAccessEntregas={canAccessEntregas}
        />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 border-b bg-card flex items-center px-3 gap-2 sticky top-0 z-30">
            <SidebarTrigger />
            <div className="flex-1" />
            <div className="text-xs text-muted-foreground hidden sm:block">{profile.nome} · <span className="uppercase">{profile.role}</span></div>
          </header>
          <main className="flex-1 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
