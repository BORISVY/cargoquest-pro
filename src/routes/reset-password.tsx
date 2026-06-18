import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { friendlyDbError } from "@/lib/db-errors";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Redefinir senha" }] }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const [pass, setPass] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pass });
    setLoading(false);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("Senha atualizada!");
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sidebar to-primary p-4">
      <Card className="w-full max-w-md">
        <CardHeader><CardTitle>Definir nova senha</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-3">
            <div><Label>Nova senha</Label><Input type="password" minLength={6} required value={pass} onChange={e => setPass(e.target.value)} /></div>
            <Button type="submit" className="w-full" disabled={loading}>Salvar</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
