import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

export type AppRole = "admin" | "especial" | "padrao";
export type UserStatus = "pendente" | "aprovado" | "rejeitado";

export interface AppProfile {
  id: string;
  nome: string;
  email: string;
  status: UserStatus;
  role: AppRole;
}

export interface AuthState {
  user: User | null;
  profile: AppProfile | null;
  loading: boolean;
  isAdmin: boolean;
  canEditCargas: boolean;
  canSeeValor: boolean;
  refresh: () => Promise<void>;
}

async function fetchProfile(userId: string): Promise<AppProfile | null> {
  const [{ data: p }, { data: r }] = await Promise.all([
    supabase.from("profiles").select("id,nome,email,status").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
  ]);
  if (!p) return null;
  return {
    id: p.id,
    nome: p.nome,
    email: p.email,
    status: p.status as UserStatus,
    role: (r?.role ?? "padrao") as AppRole,
  };
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (u: User | null) => {
    if (!u) {
      setProfile(null);
      setLoading(false);
      return;
    }
    const p = await fetchProfile(u.id);
    setProfile(p);
    setLoading(false);
  };

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      load(data.session?.user ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setUser(session?.user ?? null);
      setLoading(true);
      setTimeout(() => load(session?.user ?? null), 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isAdmin = profile?.role === "admin";
  const canEditCargas = profile?.role === "admin" || profile?.role === "especial";
  const canSeeValor = canEditCargas;

  return {
    user,
    profile,
    loading,
    isAdmin,
    canEditCargas,
    canSeeValor,
    refresh: async () => {
      if (user) setProfile(await fetchProfile(user.id));
    },
  };
}
