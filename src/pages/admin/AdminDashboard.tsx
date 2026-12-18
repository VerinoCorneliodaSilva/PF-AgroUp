import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ClipboardList,
  Coins,
  Download,
  Package,
  Route,
  ShieldAlert,
  Sprout,
  Truck,
  Users,
  Wallet,
  Building2,
  CheckCircle2,
  ShoppingBag,
  UserCheck,
  Activity,
} from "lucide-react";
import type { User } from "../../data/types";
import { useDB } from "../../store/db";
import {
  ACTIVE_TRIP,
  agentStats,
  isListed,
  isTransportOverdue,
  lastMonths,
  monthKey,
  NEGOTIATION_STATUSES,
  ORDER_STATUS,
  orderFinance,
  platformTotals,
  productDisplay,
  RESERVING_STATUSES,
  ROLE_LABEL,
  transporterRating,
  userName,
} from "../../store/selectors";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  DemoTag,
  IdTag,
  PageHeader,
  Progress,
  SearchInput,
  Segmented,
  Select,
  Stat,
  Table,
} from "../../components/ui";
import { ago, dateTime, downloadCSV, kz, kzShort, num } from "../../lib/format";
import { navigate } from "../../lib/router";
import { WalletIndicators } from "./AdminWallets";

const GREEN = ["#123c29", "#2e7350", "#69a034", "#a6cd78", "#b7791f", "#78716c"];

export function AdminDashboard({ user }: { user: User }) {
  const db = useDB();
  const d = useMemo(() => {
    const users = db.users.filter((u) => u.role !== "admin");
    const week = Date.now() - 7 * 864e5;
    const orders = db.orders.filter((o) => o.status !== "draft");
    const products = db.products.filter((p) => p.status !== "removed");
    const totals = platformTotals(db);
    const months = lastMonths(6).map((m) => {
      const t = platformTotals(db, (o) => monthKey(o.completedAt ?? o.updatedAt) === m.key);
      return { name: m.label, volume: t.volume, receita: t.revenue, pedidos: t.count };
    });
    const byStatus = Object.entries(
      orders.reduce<Record<string, number>>((acc, o) => {
        acc[o.status] = (acc[o.status] ?? 0) + 1;
        return acc;
      }, {}),
    ).map(([k, v]) => ({ name: ORDER_STATUS[k as keyof typeof ORDER_STATUS].label, value: v }));
    const byCat: Record<string, number> = {};
    orders
      .filter((o) => o.status === "completed")
      .forEach((o) => {
        const p = db.products.find((x) => x.id === o.productId);
        if (p) byCat[p.category] = (byCat[p.category] ?? 0) + orderFinance(db, o).productValue;
      });
    return {
      users,
      active: users.filter((u) => u.lastActiveAt > week && u.status === "active").length,
      pending: users.filter((u) => u.verification === "pending").length,
      orders,
      products,
      totals,
      months,
      byStatus,
      byCat: Object.entries(byCat).map(([name, value]) => ({ name, value })),
      activeTransports: db.transports.filter((t) => ACTIVE_TRIP.includes(t.status)),
      overdue: db.transports.filter(isTransportOverdue),
      unanswered: orders.filter(
        (o) =>
          o.status === "awaiting_farmer" &&
          Date.now() - o.createdAt > db.settings.negotiation.agentEscalationHours * 3600e3,
      ),
      urgentTickets: db.tickets.filter(
        (t) =>
          ["open", "in_progress", "forwarded"].includes(t.status) &&
          ["urgent", "high"].includes(t.priority),
      ),
      unitsDown: db.units.filter((u) => ["offline", "maintenance"].includes(u.status)),
    };
  }, [db]);
  const count = (r: string) => d.users.filter((u) => u.role === r).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administração AgroUpp"
        title={`Bom dia, ${user.name.split(" ")[0]}`}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            Operação do piloto Fucaúma · Lucapa · Lunda Norte <DemoTag />
          </span>
        }
        actions={
          <Button
            variant="outline"
            icon={<Route className="size-4" />}
            onClick={() => navigate("/admin/map")}
          >
            Mapa operacional
          </Button>
        }
      />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {d.urgentTickets.length > 0 && (
          <Alert
            tone="danger"
            title={`${d.urgentTickets.length} ticket(s) prioritário(s)`}
            action={
              <Button size="xs" variant="outline" onClick={() => navigate("/admin/support")}>
                Abrir
              </Button>
            }
          >
            {d.urgentTickets[0].subject}
          </Alert>
        )}
        {d.unanswered.length > 0 && (
          <Alert
            tone="warning"
            title={`${d.unanswered.length} pedido(s) sem resposta`}
            action={
              <Button
                size="xs"
                variant="outline"
                onClick={() => navigate(`/admin/orders/${d.unanswered[0].id}`)}
              >
                Ver
              </Button>
            }
          >
            Há mais de {db.settings.negotiation.agentEscalationHours} h a aguardar o agricultor.
          </Alert>
        )}
        {d.pending > 0 && (
          <Alert
            tone="info"
            title={`${d.pending} verificação(ões) pendente(s)`}
            action={
              <Button
                size="xs"
                variant="outline"
                onClick={() => navigate("/admin/users?v=pending")}
              >
                Rever
              </Button>
            }
          >
            Novos registos aguardam aprovação.
          </Alert>
        )}
        {d.unitsDown.length > 0 && (
          <Alert
            tone="warning"
            title={`${d.unitsDown.length} unidade(s) com problemas`}
            action={
              <Button size="xs" variant="outline" onClick={() => navigate("/admin/units")}>
                Ver
              </Button>
            }
          >
            {d.unitsDown.map((u) => u.name).join(", ")}
          </Alert>
        )}
        {d.overdue.length > 0 && (
          <Alert
            tone="danger"
            title={`${d.overdue.length} transporte(s) em atraso`}
            action={
              <Button
                size="xs"
                variant="outline"
                onClick={() => navigate(`/admin/transports/${d.overdue[0].id}`)}
              >
                Ver
              </Button>
            }
          >
            Previsão de chegada ultrapassada.
          </Alert>
        )}
      </div>

      <section>
        <h2 className="mb-3 text-[13px] font-bold tracking-wide text-stone-500 uppercase">
          Utilizadores
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          <Stat
            label="Total registados"
            value={num(d.users.length)}
            icon={<Users className="size-4" />}
            tone="brand"
            onClick={() => navigate("/admin/users")}
          />
          <Stat
            label="Agricultores"
            value={count("farmer")}
            hint={`${d.users.filter((u) => u.farmer?.accessType === "assisted").length} assistidos`}
            icon={<Sprout className="size-4" />}
            onClick={() => navigate("/admin/farmers")}
          />
          <Stat
            label="Compradores"
            value={count("buyer")}
            icon={<ShoppingBag className="size-4" />}
            onClick={() => navigate("/admin/buyers")}
          />
          <Stat
            label="Agentes"
            value={count("agent")}
            icon={<UserCheck className="size-4" />}
            onClick={() => navigate("/admin/agents")}
          />
          <Stat
            label="Transportadores"
            value={count("transporter")}
            icon={<Truck className="size-4" />}
            onClick={() => navigate("/admin/transporters")}
          />
          <Stat
            label="Ativos (7 dias)"
            value={d.active}
            icon={<Activity className="size-4" />}
            tone="success"
          />
          <Stat
            label="Pendentes de verificação"
            value={d.pending}
            icon={<ShieldAlert className="size-4" />}
            tone="warning"
            onClick={() => navigate("/admin/users?v=pending")}
          />
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-bold tracking-wide text-stone-500 uppercase">
            Carteiras e levantamentos
          </h2>
          <Button size="xs" variant="ghost" onClick={() => navigate("/admin/wallets")}>
            Abrir financeiro
          </Button>
        </div>
        <WalletIndicators compact />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div>
          <h2 className="mb-3 text-[13px] font-bold tracking-wide text-stone-500 uppercase">
            Produtos e pedidos
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat
              label="Produtos publicados"
              value={d.products.length}
              icon={<Package className="size-4" />}
              onClick={() => navigate("/admin/products")}
            />
            <Stat
              label="Disponíveis"
              value={d.products.filter((p) => isListed(db, p)).length}
              tone="success"
              icon={<Package className="size-4" />}
            />
            <Stat
              label="Vendidos (esgotados)"
              value={d.products.filter((p) => productDisplay(db, p) === "sold").length}
              tone="brand"
              icon={<CheckCircle2 className="size-4" />}
            />
            <Stat
              label="Pedidos recebidos"
              value={d.orders.length}
              icon={<ClipboardList className="size-4" />}
              onClick={() => navigate("/admin/orders")}
            />
            <Stat
              label="Pendentes"
              value={d.orders.filter((o) => o.status === "awaiting_farmer").length}
              tone="warning"
              icon={<ClipboardList className="size-4" />}
            />
            <Stat
              label="Em negociação"
              value={d.orders.filter((o) => NEGOTIATION_STATUSES.includes(o.status)).length}
              tone="warning"
              icon={<ClipboardList className="size-4" />}
            />
            <Stat
              label="Confirmados / em curso"
              value={d.orders.filter((o) => RESERVING_STATUSES.includes(o.status)).length}
              tone="info"
              icon={<ClipboardList className="size-4" />}
            />
            <Stat
              label="Concluídos"
              value={d.orders.filter((o) => o.status === "completed").length}
              tone="success"
              icon={<CheckCircle2 className="size-4" />}
            />
            <Stat
              label="Cancelados"
              value={d.orders.filter((o) => o.status === "cancelled").length}
              tone="danger"
              icon={<AlertTriangle className="size-4" />}
            />
          </div>
        </div>
        <div>
          <h2 className="mb-3 text-[13px] font-bold tracking-wide text-stone-500 uppercase">
            Logística e finanças
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat
              label="Transportes ativos"
              value={d.activeTransports.length}
              tone="brand"
              icon={<Truck className="size-4" />}
              onClick={() => navigate("/admin/transports")}
            />
            <Stat
              label="Entregas concluídas"
              value={d.totals.count}
              tone="success"
              icon={<CheckCircle2 className="size-4" />}
            />
            <Stat
              label="Pedidos c/ transporte AgroUpp"
              value={d.orders.filter((o) => o.transportMode === "agroupp").length}
              icon={<Route className="size-4" />}
            />
            <Stat
              label="Volume de vendas"
              value={kzShort(d.totals.volume)}
              hint="Pedidos concluídos"
              icon={<Wallet className="size-4" />}
              tone="brand"
              onClick={() => navigate("/admin/finance")}
            />
            <Stat
              label="Receita da plataforma"
              value={kzShort(d.totals.revenue)}
              hint="Comissões + intermediação"
              icon={<Coins className="size-4" />}
              tone="success"
            />
            <Stat
              label="Comissões de venda"
              value={kzShort(d.totals.commission)}
              hint={`${db.settings.saleCommissionPct}% sobre vendas`}
              icon={<Coins className="size-4" />}
            />
            <Stat
              label="Taxas de transporte"
              value={kzShort(d.totals.transportFees)}
              hint={`${db.settings.transportFeePct}% intermediação`}
              icon={<Truck className="size-4" />}
            />
            <Stat
              label="Comissões de agentes"
              value={kzShort(d.totals.agentCommissions)}
              hint="Pagas pela AgroUpp"
              icon={<UserCheck className="size-4" />}
            />
            <Stat
              label="Unidades operacionais"
              value={`${db.units.filter((u) => ["operational", "moving"].includes(u.status)).length}/${db.units.length}`}
              icon={<Building2 className="size-4" />}
              onClick={() => navigate("/admin/units")}
            />
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title="Evolução das vendas concluídas"
            subtitle="Volume transacionado (barras) e receita da plataforma (linha), últimos 6 meses"
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={d.months} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "#78716c" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="l"
                  tick={{ fontSize: 11, fill: "#78716c" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  width={44}
                />
                <YAxis
                  yAxisId="r"
                  orientation="right"
                  tick={{ fontSize: 11, fill: "#78716c" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  width={40}
                />
                <Tooltip
                  formatter={(v, n) => [
                    kz(Number(v)),
                    n === "volume" ? "Volume" : "Receita AgroUpp",
                  ]}
                  contentStyle={{ borderRadius: 10, fontSize: 12 }}
                />
                <Bar
                  yAxisId="l"
                  dataKey="volume"
                  fill="#2e7350"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
                <Line
                  yAxisId="r"
                  dataKey="receita"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Vendas por categoria" subtitle="Volume concluído" />
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={d.byCat}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {d.byCat.map((_, i) => (
                    <Cell key={i} fill={GREEN[i % GREEN.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => kz(Number(v))}
                  contentStyle={{ borderRadius: 10, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {d.byCat.map((c, i) => (
              <div key={c.name} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: GREEN[i % GREEN.length] }}
                  />
                  {c.name}
                </span>
                <span className="font-semibold tabular-nums">{kzShort(c.value)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Pedidos por estado" />
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.byStatus} layout="vertical" margin={{ left: 10, right: 16 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={130}
                  tick={{ fontSize: 11.5, fill: "#57534e" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="value" fill="#69a034" radius={[0, 6, 6, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Transportes em curso"
            action={
              <Button size="xs" variant="ghost" onClick={() => navigate("/admin/transports")}>
                Ver todos
              </Button>
            }
          />
          {d.activeTransports.length === 0 ? (
            <p className="text-sm text-stone-500">Sem transportes em curso.</p>
          ) : (
            <div className="space-y-3">
              {d.activeTransports.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(`/admin/transports/${t.id}`)}
                  className="block w-full rounded-lg border border-stone-200 p-3 text-left hover:border-forest-300"
                >
                  <div className="flex items-center justify-between gap-2 text-[13px] font-bold">
                    <span className="truncate">
                      {t.origin.label} → {t.destination.label}
                    </span>
                    <span className="tabular-nums">{Math.round(t.progress)}%</span>
                  </div>
                  <Progress value={t.progress} className="mt-2" />
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-stone-500">
                    <IdTag id={t.orderId} /> {userName(db, t.transporterId)} ·{" "}
                    {t.simRunning ? "simulação ativa" : "GPS simulado"}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Atividade recente"
            action={
              <Button size="xs" variant="ghost" onClick={() => navigate("/admin/reports")}>
                Histórico
              </Button>
            }
          />
          <ol className="space-y-3">
            {[...db.logs]
              .sort((a, b) => b.at - a.at)
              .slice(0, 8)
              .map((l) => (
                <li key={l.id} className="text-[12.5px]">
                  <div className="text-stone-800">{l.description}</div>
                  <div className="text-[11px] text-stone-400">
                    {ago(l.at)} · {userName(db, l.actorId)}
                  </div>
                </li>
              ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

export function AdminReports() {
  const db = useDB();
  const [period, setPeriod] = useState<"30" | "90" | "all">("all");
  const [q, setQ] = useState("");
  const [action, setAction] = useState("all");
  const since = period === "all" ? 0 : Date.now() - Number(period) * 864e5;
  const completed = db.orders.filter(
    (o) => o.status === "completed" && (o.completedAt ?? 0) >= since,
  );
  const byMun: Record<string, { orders: number; volume: number; farmers: Set<string> }> = {};
  const byProduct: Record<string, { qty: number; unit: string; volume: number; orders: number }> =
    {};
  for (const o of completed) {
    const p = db.products.find((x) => x.id === o.productId)!;
    const key = `${p.place.municipality} (${p.place.province})`;
    byMun[key] ??= { orders: 0, volume: 0, farmers: new Set() };
    byMun[key].orders++;
    byMun[key].volume += orderFinance(db, o).productValue;
    byMun[key].farmers.add(o.farmerId);
    byProduct[p.name] ??= { qty: 0, unit: p.unit, volume: 0, orders: 0 };
    byProduct[p.name].qty += o.agreedQuantity;
    byProduct[p.name].volume += orderFinance(db, o).productValue;
    byProduct[p.name].orders++;
  }
  const agents = db.users
    .filter((u) => u.role === "agent")
    .map((a) => ({ a, s: agentStats(db, a.id) }));
  const transporters = db.users
    .filter((u) => u.role === "transporter")
    .map((t) => {
      const trips = db.transports.filter(
        (x) => x.transporterId === t.id && x.status === "completed" && x.updatedAt >= since,
      );
      return {
        t,
        trips: trips.length,
        revenue: trips.reduce((s, x) => s + (x.finalAmount ?? 0), 0),
        rating: transporterRating(db, t.id),
      };
    });
  const actions = [...new Set(db.logs.map((l) => l.action))].sort();
  const logs = db.logs
    .filter(
      (l) =>
        l.at >= since &&
        (action === "all" || l.action === action) &&
        (!q || `${l.description} ${l.actorId}`.toLowerCase().includes(q.toLowerCase())),
    )
    .sort((a, b) => b.at - a.at);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Relatórios"
        subtitle="Indicadores calculados a partir dos registos da plataforma"
        actions={
          <>
            <Segmented
              value={period}
              onChange={setPeriod}
              options={[
                { value: "30", label: "30 dias" },
                { value: "90", label: "90 dias" },
                { value: "all", label: "Tudo" },
              ]}
            />
            <Button
              variant="outline"
              icon={<Download className="size-4" />}
              onClick={() =>
                downloadCSV("agroupp-pedidos.csv", [
                  [
                    "Pedido",
                    "Estado",
                    "Produto",
                    "Agricultor",
                    "Comprador",
                    "Agente",
                    "Quantidade",
                    "Preço",
                    "Valor",
                    "Transporte",
                    "Taxa serviço",
                    "Criado",
                  ],
                  ...db.orders.map((o) => {
                    const f = orderFinance(db, o);
                    return [
                      o.id,
                      ORDER_STATUS[o.status].label,
                      o.productId,
                      o.farmerId,
                      o.buyerId,
                      o.agentId ?? "",
                      o.agreedQuantity,
                      o.agreedUnitPrice,
                      f.productValue,
                      f.transportValue,
                      f.serviceFee,
                      new Date(o.createdAt).toISOString(),
                    ];
                  }),
                ])
              }
            >
              Exportar pedidos
            </Button>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader title="Vendas por município de origem" />
          </div>
          <Table
            rows={Object.entries(byMun).sort((a, b) => b[1].volume - a[1].volume)}
            rowKey={(r) => r[0]}
            columns={[
              { key: "m", header: "Município", render: (r) => <b>{r[0]}</b> },
              { key: "o", header: "Pedidos", render: (r) => r[1].orders },
              { key: "f", header: "Agricultores", render: (r) => r[1].farmers.size },
              { key: "v", header: "Volume", render: (r) => kz(r[1].volume) },
            ]}
          />
        </Card>
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader title="Vendas por produto" />
          </div>
          <Table
            rows={Object.entries(byProduct).sort((a, b) => b[1].volume - a[1].volume)}
            rowKey={(r) => r[0]}
            columns={[
              { key: "p", header: "Produto", render: (r) => <b>{r[0]}</b> },
              { key: "q", header: "Quantidade", render: (r) => `${num(r[1].qty)} × ${r[1].unit}` },
              { key: "o", header: "Pedidos", render: (r) => r[1].orders },
              { key: "v", header: "Volume", render: (r) => kz(r[1].volume) },
            ]}
          />
        </Card>
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader title="Desempenho dos agentes" />
          </div>
          <Table
            rows={agents}
            rowKey={(r) => r.a.id}
            onRowClick={(r) => navigate(`/admin/users/${r.a.id}`)}
            columns={[
              {
                key: "a",
                header: "Agente",
                render: (r) => (
                  <div>
                    <b>{r.a.name}</b> <IdTag id={r.a.id} />
                  </div>
                ),
              },
              { key: "f", header: "Agricultores", render: (r) => r.s.farmers.length },
              { key: "p", header: "Publicações", render: (r) => r.s.published.length },
              { key: "s", header: "Vendas", render: (r) => r.s.completed.length },
              { key: "v", header: "Volume", render: (r) => kzShort(r.s.volume) },
              { key: "c", header: "Comissão", render: (r) => kz(r.s.commission) },
            ]}
          />
        </Card>
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader title="Transportadores" />
          </div>
          <Table
            rows={transporters}
            rowKey={(r) => r.t.id}
            onRowClick={(r) => navigate(`/admin/users/${r.t.id}`)}
            columns={[
              {
                key: "t",
                header: "Transportador",
                render: (r) => (
                  <div>
                    <b>{r.t.name}</b> <IdTag id={r.t.id} />
                  </div>
                ),
              },
              { key: "n", header: "Viagens", render: (r) => r.trips },
              { key: "v", header: "Faturado", render: (r) => kz(r.revenue) },
              {
                key: "r",
                header: "Avaliação",
                render: (r) =>
                  r.rating ? `${r.rating.avg.toFixed(1)} ★ (${r.rating.count})` : "—",
              },
            ]}
          />
        </Card>
      </div>
      <Card padded={false}>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h3 className="text-[15px] font-bold">Histórico e rastreabilidade</h3>
            <p className="text-[13px] text-stone-500">
              Quem fez o quê, quando e sobre que produto, pedido ou utilizador · {num(logs.length)}{" "}
              registos
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput value={q} onChange={setQ} placeholder="Pesquisar" className="sm:w-56" />
            <Select value={action} onChange={(e) => setAction(e.target.value)} className="sm:w-56">
              <option value="all">Todas as ações</option>
              {actions.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </Select>
            <Button
              variant="outline"
              icon={<Download className="size-4" />}
              onClick={() =>
                downloadCSV("agroupp-historico.csv", [
                  ["Data", "Ator", "Ação", "Descrição", "Produto", "Pedido", "Utilizador"],
                  ...logs.map((l) => [
                    new Date(l.at).toISOString(),
                    l.actorId,
                    l.action,
                    l.description,
                    l.refs.productId ?? "",
                    l.refs.orderId ?? "",
                    l.refs.userId ?? "",
                  ]),
                ])
              }
            >
              CSV
            </Button>
          </div>
        </div>
        <Table
          dense
          rows={logs.slice(0, 150)}
          rowKey={(l) => l.id}
          columns={[
            {
              key: "d",
              header: "Data",
              render: (l) => (
                <span className="whitespace-nowrap text-stone-500">{dateTime(l.at)}</span>
              ),
            },
            {
              key: "a",
              header: "Quem",
              render: (l) => (
                <div className="whitespace-nowrap">
                  <span className="font-semibold">{userName(db, l.actorId)}</span>{" "}
                  <span className="text-[11px] text-stone-400">
                    {db.users.find((u) => u.id === l.actorId)
                      ? ROLE_LABEL[db.users.find((u) => u.id === l.actorId)!.role]
                      : ""}
                  </span>
                </div>
              ),
            },
            { key: "w", header: "Ação", render: (l) => <Badge tone="muted">{l.action}</Badge> },
            {
              key: "x",
              header: "Descrição",
              render: (l) => <span className="text-stone-700">{l.description}</span>,
            },
          ]}
        />
      </Card>
    </div>
  );
}
