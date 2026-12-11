import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { friendlyDbError } from "@/lib/db-errors";
import { KeyRound, Search } from "lucide-react";
import { FEATURE_ENTREGAS_ROTAS, FEATURE_LABELS } from "@/lib/permissoes";

export const Route = createFileRoute("/app/permissoes")({
  head: () => ({ meta: [{ title: "Permissões por usuário" }] }),
  component: PermissoesPage,
});

type Usuario = {
  id: string;
  nome: string;
  email: string;
  status: string;
  role: string;
  temEntregas: boolean;
};

function PermissoesPage() {
  const { profile, isAdmin } = useAuth();
  const [busca, setBusca] = useState("");
  const [alterando, setAlterando] = useState<string | null>(null);

  const { data: usuarios = [], refetch } = useQuery({
    queryKey: ["permissoes-usuarios"],
    enabled: isAdmin,
    queryFn: async () => {
      const [{ data: ps }, { data: rs }, { data: perms }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,nome,email,status")
          .eq("status", "aprovado")
          .order("nome", { ascending: true }),
        supabase.from("user_roles").select("user_id, role"),
        supabase
          .from("user_feature_permissions")
          .select("user_id,feature")
          .eq("feature", FEATURE_ENTREGAS_ROTAS),
      ]);
      const roleMap = new Map(
        (rs ?? []).map((r: { user_id: string; role: string }) => [r.user_id, r.role]),
      );
      const comPermissao = new Set((perms ?? []).map((p: { user_id: string }) => p.user_id));
      return ((ps ?? []) as { id: string; nome: string; email: string; status: string }[]).map(
        (p) => ({
          ...p,
          role: roleMap.get(p.id) ?? "padrao",
          temEntregas: comPermissao.has(p.id),
        }),
      ) as Usuario[];
    },
  });

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return usuarios;
    return usuarios.filter(
      (u) => u.nome.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo),
    );
  }, [usuarios, busca]);

  if (!isAdmin) {
    return <div className="p-6 text-muted-foreground">Acesso restrito a administradores.</div>;
  }

  const alternar = async (u: Usuario) => {
    setAlterando(u.id);
    const error = u.temEntregas
      ? (
          await supabase
            .from("user_feature_permissions")
            .delete()
            .eq("user_id", u.id)
            .eq("feature", FEATURE_ENTREGAS_ROTAS)
        ).error
      : (
          await supabase.from("user_feature_permissions").insert({
            user_id: u.id,
            feature: FEATURE_ENTREGAS_ROTAS,
            granted_by: profile?.id ?? null,
          })
        ).error;
    setAlterando(null);
    if (error) {
      toast.error(friendlyDbError(error));
      return;
    }
    toast.success(
      u.temEntregas
        ? `Permissão “${FEATURE_LABELS[FEATURE_ENTREGAS_ROTAS]}” revogada de ${u.nome}.`
        : `Permissão “${FEATURE_LABELS[FEATURE_ENTREGAS_ROTAS]}” concedida a ${u.nome}.`,
    );
    refetch();
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <KeyRound className="h-6 w-6 text-primary" /> Permissões por usuário
        </h1>
        <p className="text-sm text-muted-foreground">
          Conceda ou revogue, usuário por usuário, o acesso a{" "}
          <strong>{FEATURE_LABELS[FEATURE_ENTREGAS_ROTAS]}</strong>. A permissão é individual: não
          depende do papel (admin, especial ou padrão) — inclusive um administrador só entra na tela
          de Entregas se tiver recebido a concessão. Só usuários aprovados aparecem aqui.
        </p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder="Buscar por nome ou e-mail…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Papel</TableHead>
              <TableHead>{FEATURE_LABELS[FEATURE_ENTREGAS_ROTAS]}</TableHead>
              <TableHead>Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  Nenhum usuário aprovado encontrado.
                </TableCell>
              </TableRow>
            ) : (
              filtrados.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.nome}</TableCell>
                  <TableCell className="text-sm">{u.email}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="uppercase">
                      {u.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {u.temEntregas ? (
                      <Badge>Com acesso</Badge>
                    ) : (
                      <Badge variant="outline">Sem acesso</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant={u.temEntregas ? "outline" : "default"}
                      size="sm"
                      disabled={alterando === u.id}
                      onClick={() => alternar(u)}
                    >
                      {u.temEntregas ? "Revogar acesso" : "Conceder acesso"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
