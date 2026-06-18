import { createFileRoute, redirect } from "@tanstack/react-router";
import { friendlyDbError } from "@/lib/db-errors";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import { toast } from "sonner";
import { Check, X, Trash2 } from "lucide-react";

export const Route = createFileRoute("/app/usuarios")({
  head: () => ({ meta: [{ title: "Usuários" }] }),
  component: UsuariosPage,
});

function UsuariosPage() {
  const { profile, isAdmin } = useAuth();
  const { data: users = [], refetch } = useQuery({
    queryKey: ["users"],
    enabled: isAdmin,
    queryFn: async () => {
      const [{ data: ps }, { data: rs }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      const roleMap = new Map((rs ?? []).map((r: any) => [r.user_id, r.role]));
      return (ps ?? []).map((p: any) => ({ ...p, role: roleMap.get(p.id) ?? "padrao" }));
    },
  });

  if (!isAdmin) return <div className="p-6 text-muted-foreground">Acesso restrito ao administrador.</div>;

  const setStatus = async (id: string, status: "aprovado" | "rejeitado") => {
    const { error } = await supabase.from("profiles").update({ status }).eq("id", id);
    if (error) { toast.error(friendlyDbError(error)); return; }
    await supabase.from("audit_log").insert({ user_id: profile!.id, user_nome: profile!.nome, acao: status === "aprovado" ? "aprovar" : "rejeitar", entidade: "usuario", detalhes: `Usuário ${id} ${status}` });
    toast.success(`Usuário ${status}`);
    refetch();
  };

  const setRole = async (userId: string, role: "admin" | "especial" | "padrao") => {
    await supabase.from("user_roles").delete().eq("user_id", userId);
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
    if (error) { toast.error(friendlyDbError(error)); return; }
    await supabase.from("audit_log").insert({ user_id: profile!.id, user_nome: profile!.nome, acao: "alterar_papel", entidade: "usuario", detalhes: `Papel de ${userId} → ${role}` });
    toast.success("Papel atualizado");
    refetch();
  };

  const removeUser = async (id: string, nome: string) => {
    if (!confirm(`Excluir usuário ${nome}? (Apenas remove perfil; conta de autenticação permanece)`)) return;
    const { error } = await supabase.from("profiles").delete().eq("id", id);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("Removido");
    refetch();
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <h1 className="text-2xl font-bold">Gerenciamento de Usuários</h1>
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead><TableHead>E-mail</TableHead>
              <TableHead>Status</TableHead><TableHead>Papel</TableHead>
              <TableHead>Cadastro</TableHead><TableHead>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u: any) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.nome}</TableCell>
                <TableCell className="text-sm">{u.email}</TableCell>
                <TableCell>
                  {u.status === "aprovado" && <Badge className="bg-success text-success-foreground">Aprovado</Badge>}
                  {u.status === "pendente" && <Badge className="bg-warning text-warning-foreground">Pendente</Badge>}
                  {u.status === "rejeitado" && <Badge className="bg-destructive text-destructive-foreground">Rejeitado</Badge>}
                </TableCell>
                <TableCell>
                  <Select value={u.role} onValueChange={(v) => setRole(u.id, v as any)} disabled={u.id === profile!.id}>
                    <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="especial">Especial</SelectItem>
                      <SelectItem value="padrao">Padrão</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-xs">{fmtDateTime(u.created_at)}</TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {u.status === "pendente" && <>
                      <Button size="sm" onClick={() => setStatus(u.id, "aprovado")}><Check className="h-3 w-3" /></Button>
                      <Button size="sm" variant="destructive" onClick={() => setStatus(u.id, "rejeitado")}><X className="h-3 w-3" /></Button>
                    </>}
                    {u.status === "aprovado" && u.id !== profile!.id && (
                      <Button size="sm" variant="outline" onClick={() => setStatus(u.id, "rejeitado")}>Bloquear</Button>
                    )}
                    {u.id !== profile!.id && (
                      <Button size="sm" variant="ghost" onClick={() => removeUser(u.id, u.nome)}><Trash2 className="h-3 w-3" /></Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
