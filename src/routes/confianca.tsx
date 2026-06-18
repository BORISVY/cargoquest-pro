import { createFileRoute, Link } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, Lock, Database, Eye, FileText, Mail } from "lucide-react";

export const Route = createFileRoute("/confianca")({
  head: () => ({
    meta: [
      { title: "Confiança, Privacidade e Segurança — Sistema de Cargas" },
      {
        name: "description",
        content:
          "Como protegemos os dados de cargas, viagens e usuários: controles de acesso, criptografia, auditoria e privacidade.",
      },
    ],
  }),
  component: TrustPage,
});

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof ShieldCheck;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <div className="rounded-md bg-primary/10 p-2 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm leading-relaxed text-muted-foreground space-y-2">
        {children}
      </CardContent>
    </Card>
  );
}

function TrustPage() {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Central de Confiança
          </Link>
          <Link to="/auth" className="text-sm text-primary hover:underline">
            Acessar o sistema
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            Confiança, Privacidade e Segurança
          </h1>
          <p className="text-muted-foreground max-w-3xl">
            Esta página descreve, em linguagem simples, como o Sistema de Gestão e
            Controle de Cargas e Viagens protege as informações operacionais da
            empresa e os dados dos usuários cadastrados. Este conteúdo é mantido
            pela própria empresa e não constitui certificação independente.
          </p>
          <p className="text-xs text-muted-foreground">
            Última atualização: 18 de junho de 2026.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Section icon={Lock} title="Autenticação e controle de acesso">
            <p>
              Cada usuário possui credenciais individuais. O acesso ao sistema só
              é liberado após aprovação por um administrador.
            </p>
            <p>
              Os perfis (<strong>Administrador</strong>, <strong>Especial</strong>{" "}
              e <strong>Padrão</strong>) determinam quais ações podem ser
              realizadas. Permissões sensíveis, como visualizar valores
              financeiros, ficam restritas aos perfis autorizados.
            </p>
          </Section>

          <Section icon={ShieldCheck} title="Proteção a nível de dados">
            <p>
              Todas as tabelas do banco usam <em>Row Level Security</em>: cada
              consulta é validada no servidor para garantir que o usuário só
              acesse os registros aos quais tem direito.
            </p>
            <p>
              Registros de auditoria e histórico de cargas só podem ser criados
              em nome do próprio usuário autenticado, impedindo falsificações.
            </p>
          </Section>

          <Section icon={Database} title="Armazenamento e criptografia">
            <p>
              Os dados ficam hospedados em infraestrutura gerenciada com
              criptografia em repouso e em trânsito (TLS/HTTPS).
            </p>
            <p>
              Senhas nunca são armazenadas em texto puro — são tratadas pelo
              provedor de autenticação usando algoritmos de hash modernos.
            </p>
          </Section>

          <Section icon={Eye} title="Auditoria e rastreabilidade">
            <p>
              Operações relevantes (criação e edição de cargas, alterações de
              papel de usuário, aprovações) são registradas em um log auditável,
              acessível apenas a administradores.
            </p>
            <p>
              Cada carga mantém um histórico de alterações com autor, data e
              campos modificados.
            </p>
          </Section>

          <Section icon={FileText} title="Privacidade e uso dos dados">
            <p>
              Os dados cadastrados (motoristas, destinos, datas, valores) são
              utilizados exclusivamente para operação do sistema pela empresa.
              Não há compartilhamento com terceiros para fins de marketing.
            </p>
            <p>
              Usuários podem solicitar correção ou remoção de seus dados pessoais
              entrando em contato com o administrador da conta.
            </p>
          </Section>

          <Section icon={Mail} title="Reportar um problema de segurança">
            <p>
              Se você identificou uma possível vulnerabilidade ou uso indevido,
              entre em contato com o administrador do sistema dentro da empresa.
              Investigamos todos os relatos com seriedade e priorizamos correções
              de impacto.
            </p>
          </Section>
        </div>

        <div className="rounded-lg border bg-background p-4 text-xs text-muted-foreground">
          Este documento é informativo e poderá ser atualizado conforme evoluem
          os controles de segurança do sistema. Versões anteriores podem ser
          solicitadas ao administrador.
        </div>
      </main>
    </div>
  );
}
