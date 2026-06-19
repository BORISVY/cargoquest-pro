import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Circle, Users } from "lucide-react";
import type { AppProfile } from "@/lib/auth";

interface OnlineUser {
  user_id: string;
  nome: string;
  role: string;
  online_at: string;
}

interface Props { profile: AppProfile; collapsed?: boolean }

export function OnlineUsers({ profile, collapsed }: Props) {
  const [users, setUsers] = useState<OnlineUser[]>([]);

  useEffect(() => {
    const channel = supabase.channel("online-users", {
      config: { presence: { key: profile.id } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<OnlineUser>();
        const list: OnlineUser[] = [];
        const seen = new Set<string>();
        Object.values(state).forEach((arr) => {
          arr.forEach((u) => {
            if (!seen.has(u.user_id)) {
              seen.add(u.user_id);
              list.push(u);
            }
          });
        });
        list.sort((a, b) => a.nome.localeCompare(b.nome));
        setUsers(list);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            user_id: profile.id,
            nome: profile.nome,
            role: profile.role,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id, profile.nome, profile.role]);

  if (collapsed) {
    return (
      <div className="px-2 py-1.5 flex items-center justify-center gap-1 text-sidebar-foreground/70" title={`${users.length} online`}>
        <Circle className="h-2 w-2 fill-emerald-500 text-emerald-500" />
        <span className="text-[10px] font-bold">{users.length}</span>
      </div>
    );
  }

  return (
    <div className="px-2 py-2 border-t border-sidebar-border">
      <div className="flex items-center gap-1.5 mb-1.5 text-[10px] uppercase tracking-wider text-sidebar-foreground/70 font-semibold">
        <Users className="h-3 w-3" />
        <span>Online agora</span>
        <span className="ml-auto bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded px-1.5 py-0.5 text-[10px] font-bold">{users.length}</span>
      </div>
      <div className="space-y-1 max-h-40 overflow-y-auto">
        {users.length === 0 && (
          <div className="text-[10px] text-sidebar-foreground/50 italic">Sincronizando…</div>
        )}
        {users.map((u) => (
          <div key={u.user_id} className="flex items-center gap-1.5 text-xs text-sidebar-foreground min-w-0">
            <Circle className="h-2 w-2 fill-emerald-500 text-emerald-500 shrink-0" />
            <span className="truncate flex-1" title={`${u.nome} (${u.role})`}>{u.nome}</span>
            {u.user_id === profile.id && (
              <span className="text-[9px] text-sidebar-foreground/50 uppercase">você</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
