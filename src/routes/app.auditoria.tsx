import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/app/auditoria")({
  head: () => ({ meta: [{ title: "Auditoria" }] }),
  component: AuditPage,
});

function AuditPage() {
  const { isAdmin } = useAuth();
  const { data: logs = [] } = useQuery({
    queryKey: ["audit"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data } = await supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(500);
      return data ?? [];
    },
  });

  if (!isAdmin) return <div className="p-6 text-muted-foreground">Acesso restrito ao administrador.</div>;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <h1 className="text-2xl font-bold">Auditoria</h1>
      <p className="text-sm text-muted-foreground">Últimas 500 ações registradas</p>
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data/Hora</TableHead><TableHead>Usuário</TableHead>
              <TableHead>Ação</TableHead><TableHead>Entidade</TableHead><TableHead>Detalhes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((l: any) => (
              <TableRow key={l.id}>
                <TableCell className="text-xs whitespace-nowrap">{fmtDateTime(l.created_at)}</TableCell>
                <TableCell className="text-sm">{l.user_nome ?? "—"}</TableCell>
                <TableCell><Badge variant="outline">{l.acao}</Badge></TableCell>
                <TableCell className="text-sm">{l.entidade ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{l.detalhes ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
