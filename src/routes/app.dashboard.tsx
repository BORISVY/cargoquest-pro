import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtBRL, fmtNum } from "@/lib/format";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell, Tooltip, LineChart, Line, CartesianGrid, Legend } from "recharts";
import type { Carga } from "@/components/carga-dialog";
import { TrendingUp, Truck, CheckCircle2, Clock, Route as RouteIcon } from "lucide-react";

export const Route = createFileRoute("/app/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard" }] }),
  component: DashboardPage,
});

const COLORS = ["#1E6091", "#2E8B57", "#E6A23C", "#E63946", "#6C5CE7"];

function DashboardPage() {
  const { canSeeValor } = useAuth();
  const [ini, setIni] = useState("");
  const [fim, setFim] = useState("");
  const [motoristaF, setMotoristaF] = useState("");
  const [estadoF, setEstadoF] = useState("todos");

  const { data: cargas = [] } = useQuery({
    queryKey: ["cargas-dash"],
    queryFn: async () => {
      const { data } = await supabase.from("cargas").select("*");
      return (data ?? []) as Carga[];
    },
  });

  const filtered = useMemo(() => cargas.filter(c => {
    if (ini && c.data_programada < ini) return false;
    if (fim && c.data_programada > fim) return false;
    if (motoristaF && !c.motorista.toLowerCase().includes(motoristaF.toLowerCase())) return false;
    if (estadoF !== "todos" && c.estado_destino !== estadoF) return false;
    return true;
  }), [cargas, ini, fim, motoristaF, estadoF]);

  const totalValor = filtered.reduce((s, c) => s + Number(c.valor), 0);
  const abertas = filtered.filter(c => c.status === "aberta").length;
  const fechadas = filtered.filter(c => c.status === "fechada").length;
  const totalM3 = filtered.reduce((s, c) => s + Number(c.metros_cubicos), 0);
  const totalKm = filtered.reduce((s, c) => s + Number(c.km || 0), 0);

  const kmPorMotorista = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach(c => m.set(c.motorista, (m.get(c.motorista) ?? 0) + Number(c.km || 0)));
    return [...m.entries()].filter(([, v]) => v > 0).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [filtered]);

  const kmPorDia = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach(c => { const k = Number(c.km || 0); if (k > 0) m.set(c.data_programada, (m.get(c.data_programada) ?? 0) + k); });
    return [...m.entries()].map(([date, km]) => ({ date, km })).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
  }, [filtered]);

  const porMotorista = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach(c => m.set(c.motorista, (m.get(c.motorista) ?? 0) + 1));
    return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [filtered]);

  const porEstado = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach(c => m.set(c.estado_destino, (m.get(c.estado_destino) ?? 0) + 1));
    return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered]);

  const porDia = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach(c => m.set(c.data_programada, (m.get(c.data_programada) ?? 0) + 1));
    return [...m.entries()].map(([date, qtd]) => ({ date, qtd })).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
  }, [filtered]);

  const estados = [...new Set(cargas.map(c => c.estado_destino))].sort();

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <h1 className="text-2xl font-bold">Dashboard Executivo</h1>

      <Card className="p-3 grid grid-cols-2 md:grid-cols-4 gap-2">
        <Input type="date" value={ini} onChange={e => setIni(e.target.value)} placeholder="De" />
        <Input type="date" value={fim} onChange={e => setFim(e.target.value)} placeholder="Até" />
        <Input placeholder="Motorista" value={motoristaF} onChange={e => setMotoristaF(e.target.value)} />
        <Select value={estadoF} onValueChange={setEstadoF}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos estados</SelectItem>
            {estados.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {canSeeValor && (
          <Card className="p-4">
            <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Valor Total</span><TrendingUp className="h-4 w-4 text-primary" /></div>
            <div className="text-2xl font-bold mt-1">{fmtBRL(totalValor)}</div>
            <div className="text-xs text-muted-foreground">Médio: {fmtBRL(filtered.length ? totalValor / filtered.length : 0)}</div>
          </Card>
        )}
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Total Cargas</span><Truck className="h-4 w-4 text-primary" /></div>
          <div className="text-2xl font-bold mt-1">{filtered.length}</div>
          <div className="text-xs text-muted-foreground">{fmtNum(totalM3)} m³</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Km Total</span><RouteIcon className="h-4 w-4 text-primary" /></div>
          <div className="text-2xl font-bold mt-1">{fmtNum(totalKm)}</div>
          <div className="text-xs text-muted-foreground">Médio: {fmtNum(filtered.length ? totalKm / filtered.length : 0)} km</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Em aberto</span><Clock className="h-4 w-4 text-warning" /></div>
          <div className="text-2xl font-bold mt-1">{abertas}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Fechadas</span><CheckCircle2 className="h-4 w-4 text-success" /></div>
          <div className="text-2xl font-bold mt-1">{fechadas}</div>
        </Card>
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card className="p-4">
          <h3 className="font-semibold mb-3 text-sm">Cargas por Motorista (Top 10)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={porMotorista}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" fontSize={10} angle={-25} textAnchor="end" height={70} />
              <YAxis fontSize={10} />
              <Tooltip />
              <Bar dataKey="value" fill="#1E6091" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-4">
          <h3 className="font-semibold mb-3 text-sm">Cargas por Estado</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={porEstado} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                {porEstado.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-4 lg:col-span-2">
          <h3 className="font-semibold mb-3 text-sm">Cargas por dia (últimos 30)</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={porDia}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="date" fontSize={10} />
              <YAxis fontSize={10} />
              <Tooltip />
              <Line type="monotone" dataKey="qtd" stroke="#13315C" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-4">
          <h3 className="font-semibold mb-3 text-sm">Km por Motorista (Top 10)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={kmPorMotorista}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" fontSize={10} angle={-25} textAnchor="end" height={70} />
              <YAxis fontSize={10} />
              <Tooltip formatter={(v: number) => `${fmtNum(v)} km`} />
              <Bar dataKey="value" fill="#2E8B57" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-4">
          <h3 className="font-semibold mb-3 text-sm">Km percorridos por dia (últimos 30)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={kmPorDia}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="date" fontSize={10} />
              <YAxis fontSize={10} />
              <Tooltip formatter={(v: number) => `${fmtNum(v)} km`} />
              <Line type="monotone" dataKey="km" stroke="#E6A23C" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

    </div>
  );
}
