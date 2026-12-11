import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import {
  Truck,
  Calendar,
  LayoutDashboard,
  Users,
  ShieldCheck,
  Bell,
  LogOut,
  CalendarDays,
  MessageCircle,
  Route,
  Map,
  KeyRound,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { OnlineUsers } from "@/components/online-users";
import type { AppProfile } from "@/lib/auth";

interface Props {
  profile: AppProfile;
  pendingCount?: number;
  notifCount?: number;
  /** Permissão individual 'entregas_rotas' do usuário logado. */
  canAccessEntregas?: boolean;
}

export function AppSidebar({
  profile,
  pendingCount = 0,
  notifCount = 0,
  canAccessEntregas = false,
}: Props) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: s => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdmin = profile.role === "admin";

  const items = [
    { url: "/app/cargas", label: "Cargas", icon: Truck },
    { url: "/app/calendario", label: "Calendário", icon: Calendar },
    { url: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { url: "/app/notificacoes", label: "Notificações", icon: Bell, badge: notifCount },
    // Entregas e rotas: permissão INDIVIDUAL, não papel — só aparece para
    // quem recebeu a concessão 'entregas_rotas' (qualquer papel).
    ...(canAccessEntregas
      ? [
          { url: "/app/entregas", label: "Entregas e rotas", icon: Route },
          { url: "/app/monitoramento", label: "Monitoramento", icon: Map },
        ]
      : []),
    ...(isAdmin
      ? [
          { url: "/app/whatsapp", label: "WhatsApp", icon: MessageCircle },
          { url: "/app/permissoes", label: "Permissões", icon: KeyRound },
          { url: "/app/feriados", label: "Feriados", icon: CalendarDays },
          { url: "/app/usuarios", label: "Usuários", icon: Users, badge: pendingCount },
          { url: "/app/auditoria", label: "Auditoria", icon: ShieldCheck },
        ]
      : []),
  ];

  const logout = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-2">
          <div className="bg-sidebar-primary text-sidebar-primary-foreground rounded-md p-1.5 shrink-0">
            <Truck className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sidebar-foreground truncate">Sistema de Cargas</p>
              <p className="text-[10px] text-sidebar-foreground/70 uppercase tracking-wider">Gestão & Controle</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map(item => {
                const active = pathname.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                      <Link to={item.url} className="flex items-center gap-2">
                        <item.icon className="h-4 w-4" />
                        {!collapsed && <span className="flex-1">{item.label}</span>}
                        {!collapsed && !!item.badge && (
                          <Badge className="bg-destructive text-destructive-foreground h-5 px-1.5">{item.badge}</Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-0">
        <OnlineUsers profile={profile} collapsed={collapsed} />
        <div className="px-2 py-2 border-t border-sidebar-border">
          {!collapsed && (
            <div className="mb-2">
              <p className="text-xs font-medium text-sidebar-foreground truncate">{profile.nome}</p>
              <p className="text-[10px] text-sidebar-foreground/70 uppercase">{profile.role}</p>
            </div>
          )}
          <SidebarMenuButton onClick={logout} tooltip="Sair">
            <LogOut className="h-4 w-4" />
            {!collapsed && <span>Sair</span>}
          </SidebarMenuButton>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
