import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { friendlyDbError } from "@/lib/db-errors";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Truck, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Acesso — Sistema de Cargas" }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("login");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  // Login
  const [lEmail, setLEmail] = useState("");
  const [lPass, setLPass] = useState("");

  // Signup
  const [sNome, setSNome] = useState("");
  const [sEmail, setSEmail] = useState("");
  const [sPass, setSPass] = useState("");

  // Reset
  const [rEmail, setREmail] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/app" });
    });
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setInfo(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email: lEmail, password: lPass });
    setLoading(false);
    if (error) { toast.error(friendlyDbError(error)); return; }
    // Check approval status
    const { data: prof } = await supabase.from("profiles").select("status").eq("id", data.user!.id).maybeSingle();
    if (prof?.status === "pendente") {
      await supabase.auth.signOut();
      setInfo("Seu cadastro está aguardando aprovação do administrador.");
      return;
    }
    if (prof?.status === "rejeitado") {
      await supabase.auth.signOut();
      setInfo("Seu acesso foi negado pelo administrador.");
      return;
    }
    await supabase.from("audit_log").insert({ user_id: data.user!.id, user_nome: prof ? lEmail : lEmail, acao: "login", entidade: "auth", detalhes: "Login realizado" });
    navigate({ to: "/app" });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setInfo(null);
    const { error } = await supabase.auth.signUp({
      email: sEmail, password: sPass,
      options: { data: { nome: sNome }, emailRedirectTo: `${window.location.origin}/app` },
    });
    setLoading(false);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("Cadastro realizado!");
    setInfo("Seu cadastro está aguardando aprovação do administrador. Você será avisado por e-mail (ou tente entrar mais tarde).");
    setTab("login");
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(rEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) { toast.error(friendlyDbError(error)); return; }
    toast.success("E-mail de recuperação enviado.");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sidebar via-primary to-sidebar p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="bg-sidebar-primary text-sidebar-primary-foreground rounded-lg p-2"><Truck className="h-6 w-6" /></div>
          <div className="text-sidebar-foreground">
            <h1 className="text-xl font-bold leading-tight">Sistema de Cargas</h1>
            <p className="text-xs opacity-80">Gestão e controle de viagens</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Bem-vindo</CardTitle>
            <CardDescription>Acesse ou crie sua conta</CardDescription>
          </CardHeader>
          <CardContent>
            {info && <Alert className="mb-4"><AlertDescription>{info}</AlertDescription></Alert>}
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="login">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Cadastrar</TabsTrigger>
                <TabsTrigger value="reset">Recuperar</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-3 mt-2">
                  <div><Label>E-mail</Label><Input type="email" required value={lEmail} onChange={e => setLEmail(e.target.value)} /></div>
                  <div><Label>Senha</Label><Input type="password" required value={lPass} onChange={e => setLPass(e.target.value)} /></div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Entrar
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form onSubmit={handleSignup} className="space-y-3 mt-2">
                  <div><Label>Nome</Label><Input required value={sNome} onChange={e => setSNome(e.target.value)} /></div>
                  <div><Label>E-mail</Label><Input type="email" required value={sEmail} onChange={e => setSEmail(e.target.value)} /></div>
                  <div>
                    <Label>Senha (mín. 8 caracteres)</Label>
                    <Input type="password" minLength={8} required value={sPass} onChange={e => setSPass(e.target.value)} />
                    <p className="text-xs text-muted-foreground mt-1">Use letras, números e símbolos. Senhas comuns ou já vazadas serão recusadas.</p>
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Cadastrar
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    O primeiro usuário cadastrado vira <strong>Administrador Master</strong>.
                  </p>
                </form>
              </TabsContent>

              <TabsContent value="reset">
                <form onSubmit={handleReset} className="space-y-3 mt-2">
                  <div><Label>E-mail</Label><Input type="email" required value={rEmail} onChange={e => setREmail(e.target.value)} /></div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Enviar e-mail
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-sidebar-foreground/70 mt-4 space-x-3">
          <Link to="/">Voltar</Link>
          <span>·</span>
          <Link to="/confianca">Privacidade e Segurança</Link>
        </p>
      </div>
    </div>
  );
}
