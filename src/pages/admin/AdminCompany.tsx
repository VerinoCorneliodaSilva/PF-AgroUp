import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Coins,
  Download,
  LifeBuoy,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  StickyNote,
  TrendingUp,
  Truck,
  UserCheck,
  Wallet,
} from "lucide-react";
import type { Order, Role, Settings, TicketCategory, User } from "../../data/types";
import { resetDemo, useDB } from "../../store/db";
import {
  computeFinance,
  currentFees,
  findOrder,
  findProduct,
  lastMonths,
  monthKey,
  ORDER_STATUS,
  orderFinance,
  PAYMENT_STATUS,
  platformTotals,
  PRIORITY,
  RESERVING_STATUSES,
  ROLE_LABEL,
  TICKET_CATEGORY,
  TICKET_STATUS,
  TRANSPORT_STATUS,
  userName,
} from "../../store/selectors";
import {
  addExpense,
  addTicketNote,
  createTicket,
  updateSettings,
  updateTicket,
} from "../../store/actions";
import { ALL_PERMISSIONS } from "../../data/seed";
import { PROVINCE_NAMES, municipalitiesOf } from "../../data/geo";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Chips,
  cn,
  EmptyState,
  Field,
  IdTag,
  Input,
  KV,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Stat,
  StatusBadge,
  Table,
  Textarea,
  Toggle,
} from "../../components/ui";
import { ChatThread } from "../../components/Chat";
import { FinanceSummary } from "../../components/Logistics";
import { PaymentCard } from "../../components/Payments";
import { ago, dateFull, dateTime, downloadCSV, kz, kzShort } from "../../lib/format";
import { Link, navigate } from "../../lib/router";

// ---------------- Support ----------------
export function AdminSupport({ admin, ticketId }: { admin: User; ticketId?: string }) {
  const db = useDB();
  const [q, setQ] = useState("");
  const [st, setSt] = useState<string>("active");
  const [cat, setCat] = useState("all");
  const [note, setNote] = useState("");
  const [create, setCreate] = useState<{
    userId: string;
    subject: string;
    category: TicketCategory;
    priority: "low" | "medium" | "high" | "urgent";
    orderId: string;
    message: string;
  } | null>(null);
  const list = db.tickets
    .filter(
      (t) =>
        (st === "all"
          ? true
          : st === "active"
            ? ["open", "in_progress", "forwarded"].includes(t.status)
            : t.status === st) &&
        (cat === "all" || t.category === cat),
    )
    .filter(
      (t) =>
        !q ||
        `${t.id} ${t.subject} ${userName(db, t.userId)} ${t.orderId ?? ""}`
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort(
      (a, b) =>
        ({ urgent: 0, high: 1, medium: 2, low: 3 })[a.priority] -
          { urgent: 0, high: 1, medium: 2, low: 3 }[b.priority] || b.updatedAt - a.updatedAt,
    );
  const t =
    db.tickets.find((x) => x.id === ticketId) ??
    (typeof window !== "undefined" && window.innerWidth >= 1280 ? list[0] : undefined);
  const u = t ? db.users.find((x) => x.id === t.userId) : undefined;
  return (
    <div>
      <PageHeader
        title="Apoio ao cliente"
        subtitle={`${db.tickets.filter((x) => x.status === "open").length} abertos · ${db.tickets.filter((x) => ["in_progress", "forwarded"].includes(x.status)).length} em tratamento`}
        actions={
          <Button
            icon={<Plus className="size-4" />}
            onClick={() =>
              setCreate({
                userId: "",
                subject: "",
                category: "order",
                priority: "medium",
                orderId: "",
                message: "",
              })
            }
          >
            Abrir ticket
          </Button>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <div className={cn("space-y-3", ticketId && "hidden xl:block")}>
          <SearchInput value={q} onChange={setQ} placeholder="ID, assunto, utilizador ou pedido" />
          <div className="grid grid-cols-2 gap-2">
            <Select value={st} onChange={(e) => setSt(e.target.value)}>
              <option value="active">Ativos</option>
              <option value="all">Todos</option>
              {Object.entries(TICKET_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
            <Select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="all">Todas as categorias</option>
              {Object.entries(TICKET_CATEGORY).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          <Card padded={false}>
            {list.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={<LifeBuoy className="size-5" />} title="Sem tickets" />
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {list.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => navigate(`/admin/support/${x.id}`)}
                    className={cn(
                      "block w-full px-4 py-3 text-left hover:bg-stone-50",
                      t?.id === x.id && "bg-forest-50/70",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <IdTag id={x.id} />
                        <StatusBadge map={PRIORITY} value={x.priority} />
                      </div>
                      <span className="text-[11px] text-stone-400">{ago(x.updatedAt)}</span>
                    </div>
                    <div className="mt-1 text-[13px] font-semibold text-stone-900">{x.subject}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-stone-500">
                      <span>
                        {userName(db, x.userId)} · {TICKET_CATEGORY[x.category]}
                      </span>
                      <StatusBadge map={TICKET_STATUS} value={x.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className={cn(!ticketId && "hidden xl:block")}>
          {t && u ? (
            <div className="space-y-4">
              {ticketId && (
                <Link
                  to="/admin/support"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 xl:hidden"
                >
                  <ArrowLeft className="size-4" /> Tickets
                </Link>
              )}
              <Card>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold">{t.subject}</h2>
                      <StatusBadge map={TICKET_STATUS} value={t.status} />
                    </div>
                    <div className="mt-1 text-xs text-stone-500">
                      {t.id} · aberto {dateTime(t.createdAt)} · atualizado {ago(t.updatedAt)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {["open", "in_progress", "forwarded"].includes(t.status) && (
                      <Button
                        size="sm"
                        onClick={() => updateTicket(admin.id, t.id, { status: "resolved" })}
                      >
                        Marcar resolvido
                      </Button>
                    )}
                    {t.status !== "closed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateTicket(admin.id, t.id, { status: "closed" })}
                      >
                        Encerrar
                      </Button>
                    )}
                    {["resolved", "closed"].includes(t.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<RotateCcw className="size-3.5" />}
                        onClick={() => updateTicket(admin.id, t.id, { status: "open" }, "Reaberto")}
                      >
                        Reabrir
                      </Button>
                    )}
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Field label="Categoria">
                    <Select
                      value={t.category}
                      onChange={(e) =>
                        updateTicket(admin.id, t.id, { category: e.target.value as TicketCategory })
                      }
                    >
                      {Object.entries(TICKET_CATEGORY).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Prioridade">
                    <Select
                      value={t.priority}
                      onChange={(e) =>
                        updateTicket(admin.id, t.id, {
                          priority: e.target.value as typeof t.priority,
                        })
                      }
                    >
                      {Object.entries(PRIORITY).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Responsável (encaminhar)">
                    <Select
                      value={t.assignee}
                      onChange={(e) =>
                        updateTicket(admin.id, t.id, {
                          assignee: e.target.value,
                          status:
                            t.status === "open" || t.status === "in_progress"
                              ? "forwarded"
                              : t.status,
                        })
                      }
                    >
                      {db.settings.staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {s.role}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Estado">
                    <Select
                      value={t.status}
                      onChange={(e) =>
                        updateTicket(admin.id, t.id, { status: e.target.value as typeof t.status })
                      }
                    >
                      {Object.entries(TICKET_STATUS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </Card>
              <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                <div>
                  <div className="mb-2 text-[13px] font-bold">
                    Conversa com o utilizador (respostas como “Apoio AgroUpp”)
                  </div>
                  <ChatThread
                    convId={t.conversationId}
                    user={admin}
                    height="h-[440px]"
                    hideHeader
                  />
                </div>
                <div className="space-y-4">
                  <Card>
                    <CardHeader title="Utilizador" />
                    <div className="flex items-center gap-3">
                      <Avatar userId={u.id} name={u.name} size={38} />
                      <div className="min-w-0">
                        <Link
                          to={`/admin/users/${u.id}`}
                          className="text-sm font-bold text-forest-800 hover:underline"
                        >
                          {u.name}
                        </Link>
                        <div className="text-xs text-stone-500">
                          {u.id} · {ROLE_LABEL[u.role]} · {u.phone}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5 text-[13px]">
                      {t.orderId && (
                        <div>
                          Pedido:{" "}
                          <Link
                            to={`/admin/orders/${t.orderId}`}
                            className="font-semibold text-forest-700 hover:underline"
                          >
                            {t.orderId}
                          </Link>{" "}
                          {findOrder(db, t.orderId) && (
                            <StatusBadge
                              map={ORDER_STATUS}
                              value={findOrder(db, t.orderId)!.status}
                            />
                          )}
                        </div>
                      )}
                      {t.productId && (
                        <div>
                          Produto:{" "}
                          <Link
                            to={`/admin/products/${t.productId}`}
                            className="font-semibold text-forest-700 hover:underline"
                          >
                            {t.productId} · {findProduct(db, t.productId)?.name}
                          </Link>
                        </div>
                      )}
                    </div>
                  </Card>
                  <Card>
                    <CardHeader title="Notas internas" icon={<StickyNote className="size-4" />} />
                    <ol className="mb-3 space-y-2">
                      {t.notes.map((n, i) => (
                        <li
                          key={i}
                          className="rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900"
                        >
                          {n.text}
                          <div className="text-[10.5px] text-amber-700/70">
                            {userName(db, n.by)} · {ago(n.at)}
                          </div>
                        </li>
                      ))}
                    </ol>
                    <Textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Nota visível apenas para a equipa"
                      className="min-h-16"
                    />
                    <Button
                      size="sm"
                      className="mt-2"
                      variant="outline"
                      disabled={!note.trim()}
                      onClick={() => {
                        if (addTicketNote(admin.id, t.id, note).ok) setNote("");
                      }}
                    >
                      Adicionar nota
                    </Button>
                  </Card>
                  <Card>
                    <CardHeader title="Histórico do ticket" />
                    <ol className="space-y-2">
                      {[...t.history].reverse().map((h, i) => (
                        <li key={i} className="text-[12.5px]">
                          {h.text}
                          <div className="text-[11px] text-stone-400">
                            {dateTime(h.at)} · {userName(db, h.by)}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </Card>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState icon={<LifeBuoy className="size-5" />} title="Selecione um ticket" />
          )}
        </div>
      </div>
      <Modal
        open={!!create}
        onClose={() => setCreate(null)}
        title="Abrir ticket em nome de um utilizador"
        subtitle="Ex.: pedido recebido por telefone ou numa unidade física"
        footer={
          <Button
            disabled={!create?.userId || !create.subject.trim() || !create.message.trim()}
            onClick={() => {
              if (!create) return;
              const r = createTicket(admin.id, {
                userId: create.userId,
                subject: create.subject,
                category: create.category,
                priority: create.priority,
                orderId: create.orderId || undefined,
                message: create.message,
              });
              if (r.ok) {
                setCreate(null);
                navigate(`/admin/support/${r.value}`);
              }
            }}
          >
            Criar ticket
          </Button>
        }
      >
        {create && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Utilizador" required className="sm:col-span-2">
              <Select
                value={create.userId}
                onChange={(e) => setCreate({ ...create, userId: e.target.value })}
              >
                <option value="">Selecione…</option>
                {db.users
                  .filter((x) => x.role !== "admin")
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} ({x.id}) — {ROLE_LABEL[x.role]}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Categoria">
              <Select
                value={create.category}
                onChange={(e) =>
                  setCreate({ ...create, category: e.target.value as TicketCategory })
                }
              >
                {Object.entries(TICKET_CATEGORY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prioridade">
              <Select
                value={create.priority}
                onChange={(e) =>
                  setCreate({ ...create, priority: e.target.value as typeof create.priority })
                }
              >
                {Object.entries(PRIORITY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pedido associado" className="sm:col-span-2">
              <Select
                value={create.orderId}
                onChange={(e) => setCreate({ ...create, orderId: e.target.value })}
              >
                <option value="">Nenhum</option>
                {db.orders
                  .filter(
                    (o) =>
                      !create.userId || [o.buyerId, o.farmerId, o.agentId].includes(create.userId),
                  )
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} · {findProduct(db, o.productId)?.name} · {ORDER_STATUS[o.status].label}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Assunto" required className="sm:col-span-2">
              <Input
                value={create.subject}
                onChange={(e) => setCreate({ ...create, subject: e.target.value })}
              />
            </Field>
            <Field label="Descrição" required className="sm:col-span-2">
              <Textarea
                value={create.message}
                onChange={(e) => setCreate({ ...create, message: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------- Finance ----------------
export function AdminFinance({ admin }: { admin: User }) {
  const db = useDB();
  const [sel, setSel] = useState<Order | null>(null);
  const [pay, setPay] = useState("all");
  const [exp, setExp] = useState<{
    category: string;
    description: string;
    amount: string;
    unitId: string;
  } | null>(null);
  const totals = platformTotals(db);
  const expenses = db.expenses.reduce((s, e) => s + e.amount, 0);
  const margin = totals.revenue - totals.agentCommissions - expenses;
  const tx = db.orders
    .filter(
      (o) =>
        [...RESERVING_STATUSES, "completed", "disputed"].includes(o.status) &&
        (pay === "all" || o.payment === pay),
    )
    .sort((a, b) => (b.confirmedAt ?? b.createdAt) - (a.confirmedAt ?? a.createdAt));
  const inProgress = db.orders
    .filter((o) => RESERVING_STATUSES.includes(o.status))
    .reduce((s, o) => s + orderFinance(db, o).platformRevenue, 0);
  const months = lastMonths(6).map((m) => {
    const t = platformTotals(db, (o) => monthKey(o.completedAt ?? o.updatedAt) === m.key);
    const e = db.expenses.filter((x) => monthKey(x.at) === m.key).reduce((s, x) => s + x.amount, 0);
    return {
      name: m.label,
      Receita: t.revenue,
      "Comissões de agentes": t.agentCommissions,
      Despesas: e,
    };
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title="Gestão comercial e financeira"
        subtitle="Calculado a partir dos pedidos concluídos e das taxas fixadas em cada pedido. Sem processamento de pagamentos reais."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Wallet className="size-4" />}
              onClick={() => navigate("/admin/wallets")}
            >
              Carteiras e levantamentos
            </Button>
            <Button
              variant="outline"
              icon={<Download className="size-4" />}
              onClick={() =>
                downloadCSV("agroupp-transacoes.csv", [
                  [
                    "Pedido",
                    "Estado",
                    "Pagamento",
                    "Valor produtos",
                    "Transporte",
                    "Taxa serviço",
                    "Taxa transporte",
                    "Comissão agente",
                    "Receita AgroUpp",
                  ],
                  ...tx.map((o) => {
                    const f = orderFinance(db, o);
                    return [
                      o.id,
                      ORDER_STATUS[o.status].label,
                      PAYMENT_STATUS[o.payment].label,
                      f.productValue,
                      f.transportValue,
                      f.serviceFee,
                      f.transportFee,
                      f.agentCommission,
                      f.platformRevenue,
                    ];
                  }),
                ])
              }
            >
              Exportar
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Volume transacionado"
          value={kzShort(totals.volume)}
          hint={`${totals.count} vendas concluídas`}
          icon={<Wallet className="size-4" />}
          tone="brand"
        />
        <Stat
          label="Comissões da plataforma"
          value={kzShort(totals.commission)}
          hint={`Taxa de serviço ${db.settings.saleCommissionPct}%`}
          icon={<Coins className="size-4" />}
          tone="success"
        />
        <Stat
          label="Taxas de intermediação"
          value={kzShort(totals.transportFees)}
          hint={`${db.settings.transportFeePct}% sobre ${kzShort(totals.transportVolume)} de transporte`}
          icon={<Truck className="size-4" />}
        />
        <Stat
          label="Receita total"
          value={kzShort(totals.revenue)}
          hint={`+ ${kzShort(inProgress)} prevista em pedidos em curso`}
          icon={<TrendingUp className="size-4" />}
          tone="success"
        />
        <Stat
          label="Comissões dos agentes"
          value={kzShort(totals.agentCommissions)}
          hint={`${db.settings.agentCommissionPct}% das vendas assistidas`}
          icon={<UserCheck className="size-4" />}
        />
        <Stat
          label="Despesas operacionais"
          value={kzShort(expenses)}
          hint={`${db.expenses.length} registos`}
          icon={<Receipt className="size-4" />}
          tone="warning"
        />
        <Stat
          label="Serviços logísticos"
          value={kzShort(totals.transportVolume)}
          hint="Valor de transporte intermediado"
          icon={<Truck className="size-4" />}
        />
        <Stat
          label="Margem operacional estimada"
          value={kzShort(margin)}
          hint="Receita − comissões agentes − despesas"
          icon={<TrendingUp className="size-4" />}
          tone={margin >= 0 ? "success" : "danger"}
        />
      </div>
      <Card>
        <CardHeader title="Receita vs. custos (últimos 6 meses)" />
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={months}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: "#78716c" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#78716c" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                width={40}
              />
              <Tooltip
                formatter={(v) => kz(Number(v))}
                contentStyle={{ borderRadius: 10, fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Receita" fill="#2e7350" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Comissões de agentes" fill="#a6cd78" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Despesas" fill="#d97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card padded={false}>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h3 className="text-[15px] font-bold">Transações</h3>
            <p className="text-[13px] text-stone-500">
              Pedidos confirmados, em curso e concluídos. Clique para ver o detalhe do cálculo.
            </p>
          </div>
          <Chips
            value={pay as never}
            onChange={(v) => setPay(v)}
            options={[
              { value: "all" as never, label: "Todos" },
              ...Object.entries(PAYMENT_STATUS).map(([k, v]) => ({
                value: k as never,
                label: v.label,
              })),
            ]}
          />
        </div>
        <Table
          rows={tx}
          rowKey={(o) => o.id}
          onRowClick={setSel}
          columns={[
            {
              key: "o",
              header: "Pedido",
              render: (o) => (
                <div>
                  <IdTag id={o.id} />
                  <div className="text-[11px] text-stone-400">
                    {dateFull(o.confirmedAt ?? o.createdAt)}
                  </div>
                </div>
              ),
            },
            {
              key: "p",
              header: "Produto / partes",
              render: (o) => (
                <div>
                  <div className="font-semibold">{findProduct(db, o.productId)?.name}</div>
                  <div className="text-xs text-stone-500">
                    {userName(db, o.buyerId)} ← {userName(db, o.farmerId)}
                  </div>
                </div>
              ),
            },
            {
              key: "v",
              header: "Produtos",
              render: (o) => (
                <span className="tabular-nums">{kz(orderFinance(db, o).productValue)}</span>
              ),
            },
            {
              key: "t",
              header: "Transporte",
              render: (o) => (
                <span className="tabular-nums">
                  {o.transportMode === "own" ? "—" : kz(orderFinance(db, o).transportValue)}
                </span>
              ),
              hideOnMobile: true,
            },
            {
              key: "r",
              header: "Receita AgroUpp",
              render: (o) => (
                <span className="font-semibold tabular-nums text-forest-800">
                  {kz(orderFinance(db, o).platformRevenue)}
                </span>
              ),
            },
            {
              key: "a",
              header: "Com. agente",
              render: (o) => (
                <span className="tabular-nums">
                  {o.agentId ? kz(orderFinance(db, o).agentCommission) : "—"}
                </span>
              ),
              hideOnMobile: true,
            },
            {
              key: "s",
              header: "Pedido",
              render: (o) => <StatusBadge map={ORDER_STATUS} value={o.status} />,
            },
            {
              key: "pay",
              header: "Pagamento",
              render: (o) => <StatusBadge map={PAYMENT_STATUS} value={o.payment} />,
            },
          ]}
        />
      </Card>
      <Card padded={false}>
        <div className="flex items-center justify-between p-4 sm:p-5">
          <div>
            <h3 className="text-[15px] font-bold">Despesas</h3>
            <p className="text-[13px] text-stone-500">
              Custos operacionais do piloto (unidades, comunicações, logística)
            </p>
          </div>
          <Button
            size="sm"
            icon={<Plus className="size-4" />}
            onClick={() =>
              setExp({ category: "Logística", description: "", amount: "", unitId: "" })
            }
          >
            Registar despesa
          </Button>
        </div>
        <Table
          dense
          rows={[...db.expenses].sort((a, b) => b.at - a.at)}
          rowKey={(e) => e.id}
          columns={[
            { key: "d", header: "Data", render: (e) => dateFull(e.at) },
            {
              key: "c",
              header: "Categoria",
              render: (e) => <Badge tone="muted">{e.category}</Badge>,
            },
            { key: "x", header: "Descrição", render: (e) => e.description },
            { key: "u", header: "Unidade", render: (e) => e.unitId ?? "—", hideOnMobile: true },
            {
              key: "v",
              header: "Valor",
              render: (e) => <span className="font-semibold tabular-nums">{kz(e.amount)}</span>,
            },
          ]}
        />
      </Card>
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={`Transação ${sel?.id ?? ""}`}
        size="lg"
      >
        {sel && (
          <div className="space-y-4">
            <KV
              items={[
                ["Produto", `${findProduct(db, sel.productId)?.name} (${sel.productId})`],
                ["Estado do pedido", <StatusBadge map={ORDER_STATUS} value={sel.status} />],
                ["Comprador", `${userName(db, sel.buyerId)} (${sel.buyerId})`],
                ["Agricultor", `${userName(db, sel.farmerId)} (${sel.farmerId})`],
                [
                  "Agente",
                  sel.agentId ? `${userName(db, sel.agentId)} (${sel.agentId})` : "Venda autónoma",
                ],
                [
                  "Transporte",
                  sel.transportId
                    ? `${sel.transportId} · ${TRANSPORT_STATUS[db.transports.find((t) => t.id === sel.transportId)!.status].label}`
                    : "Próprio",
                ],
              ]}
            />
            <FinanceSummary order={db.orders.find((o) => o.id === sel.id)!} user={admin} />
            <PaymentCard order={db.orders.find((o) => o.id === sel.id)!} user={admin} />
            <Button variant="outline" onClick={() => navigate(`/admin/orders/${sel.id}`)}>
              Abrir pedido
            </Button>
          </div>
        )}
      </Modal>
      <Modal
        open={!!exp}
        onClose={() => setExp(null)}
        title="Registar despesa"
        footer={
          <Button
            onClick={() => {
              if (!exp) return;
              const r = addExpense(admin.id, {
                category: exp.category,
                description: exp.description,
                amount: Number(exp.amount),
                unitId: exp.unitId || undefined,
              });
              if (r.ok) setExp(null);
            }}
          >
            Registar
          </Button>
        }
      >
        {exp && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Categoria">
              <Select
                value={exp.category}
                onChange={(e) => setExp({ ...exp, category: e.target.value })}
              >
                {[
                  "Logística",
                  "Comunicações",
                  "Unidades",
                  "Manutenção",
                  "Formação de agentes",
                  "Marketing",
                  "Outros",
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Valor (Kz)">
              <Input
                type="number"
                value={exp.amount}
                onChange={(e) => setExp({ ...exp, amount: e.target.value })}
              />
            </Field>
            <Field label="Descrição" className="col-span-2">
              <Input
                value={exp.description}
                onChange={(e) => setExp({ ...exp, description: e.target.value })}
              />
            </Field>
            <Field label="Unidade (opcional)" className="col-span-2">
              <Select
                value={exp.unitId}
                onChange={(e) => setExp({ ...exp, unitId: e.target.value })}
              >
                <option value="">—</option>
                {db.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------- Settings ----------------
export function AdminSettings({ admin }: { admin: User }) {
  const db = useDB();
  const [s, setS] = useState<Settings>(() => structuredClone(db.settings));
  const [newRegion, setNewRegion] = useState({
    province: "Lunda Norte",
    municipality: "Chitato (Dundo)",
  });
  const [reset, setReset] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(db.settings);
  const ex = computeFinance(currentFees(s), 240000, 180000, true, "buyer");
  const roles: Role[] = ["admin", "agent", "farmer", "buyer", "transporter"];
  const save = (section: string) =>
    updateSettings(admin.id, s, `Configurações atualizadas: ${section}`);
  const SaveBtn = ({ section }: { section: string }) => (
    <Button
      size="sm"
      icon={<Save className="size-3.5" />}
      disabled={!dirty}
      onClick={() => save(section)}
    >
      Guardar
    </Button>
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Configurações"
        subtitle="Alterações aplicam-se a novos pedidos; pedidos já confirmados mantêm as taxas fixadas"
        actions={dirty ? <Badge tone="warning">Alterações por guardar</Badge> : undefined}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Comissões e taxas de serviço"
            action={<SaveBtn section="comissões e taxas" />}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Taxa de serviço sobre vendas (%)">
              <Input
                type="number"
                step="0.5"
                value={s.saleCommissionPct}
                onChange={(e) => setS({ ...s, saleCommissionPct: Number(e.target.value) })}
              />
            </Field>
            <Field label="Quem paga a taxa de serviço">
              <Select
                value={s.servicePayer}
                onChange={(e) =>
                  setS({ ...s, servicePayer: e.target.value as Settings["servicePayer"] })
                }
              >
                <option value="buyer">Comprador</option>
                <option value="farmer">Agricultor</option>
                <option value="split">Repartida 50/50</option>
              </Select>
            </Field>
            <Field label="Taxa de intermediação de transporte (%)">
              <Input
                type="number"
                step="0.5"
                value={s.transportFeePct}
                onChange={(e) => setS({ ...s, transportFeePct: Number(e.target.value) })}
              />
            </Field>
            <Field label="Comissão do agente (% das vendas assistidas)">
              <Input
                type="number"
                step="0.5"
                value={s.agentCommissionPct}
                onChange={(e) => setS({ ...s, agentCommissionPct: Number(e.target.value) })}
              />
            </Field>
            <Field label="Valor mínimo por pedido (Kz)">
              <Input
                type="number"
                value={s.minOrderValue}
                onChange={(e) => setS({ ...s, minOrderValue: Number(e.target.value) })}
              />
            </Field>
          </div>
          <div className="mt-4 rounded-xl bg-stone-50 p-3 text-[12.5px] text-stone-700">
            <div className="mb-1 font-bold">
              Exemplo: 20 sacos × 12 000 Kz com transporte de 180 000 Kz (venda assistida)
            </div>
            Taxa de serviço: {kz(ex.serviceFee)} · Intermediação transporte: {kz(ex.transportFee)} ·
            Receita AgroUpp: <b>{kz(ex.platformRevenue)}</b> · Comissão do agente:{" "}
            {kz(ex.agentCommission)} · Total comprador: {kz(ex.buyerTotal)} · Líquido agricultor:{" "}
            {kz(ex.farmerNet)}
          </div>
          <p className="mt-2 text-xs text-stone-500">
            A criação de conta é sempre gratuita para agricultores.
          </p>
        </Card>
        <Card>
          <CardHeader
            title="Carteiras e levantamentos"
            subtitle="Simulado · sem ligação bancária real"
            action={<SaveBtn section="carteiras e levantamentos" />}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Taxa por transferência bancária (Kz)">
              <Input
                type="number"
                min={0}
                value={s.wallet.transferFee}
                onChange={(e) =>
                  setS({
                    ...s,
                    wallet: { ...s.wallet, transferFee: Math.max(0, Number(e.target.value)) },
                  })
                }
              />
            </Field>
            <Field label="Valor mínimo por transferência (Kz)">
              <Input
                type="number"
                min={0}
                value={s.wallet.transferMin}
                onChange={(e) =>
                  setS({
                    ...s,
                    wallet: { ...s.wallet, transferMin: Math.max(0, Number(e.target.value)) },
                  })
                }
              />
            </Field>
          </div>
          <ul className="mt-4 space-y-1 rounded-xl bg-stone-50 p-3 text-[12.5px] text-stone-700">
            <li>
              Levantamento presencial por QR: máximo de {kz(50000)} por código, um código por
              utilizador por dia, válido até ao fim do dia.
            </li>
            <li>
              Transferências: prazo de 3 a 4 dias úteis, estados validados pela equipa financeira.
            </li>
            <li>Os valores ficam pendentes até o comprador confirmar a receção com fotografia.</li>
          </ul>
        </Card>
        <Card>
          <CardHeader
            title="Regras de negociação"
            action={<SaveBtn section="regras de negociação" />}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Máximo de rondas de negociação">
              <Input
                type="number"
                value={s.negotiation.maxRounds}
                onChange={(e) =>
                  setS({
                    ...s,
                    negotiation: { ...s.negotiation, maxRounds: Number(e.target.value) },
                  })
                }
              />
            </Field>
            <Field label="Validade das propostas (horas)">
              <Input
                type="number"
                value={s.negotiation.proposalExpiryHours}
                onChange={(e) =>
                  setS({
                    ...s,
                    negotiation: { ...s.negotiation, proposalExpiryHours: Number(e.target.value) },
                  })
                }
              />
            </Field>
            <Field label="Alerta ao agente sem resposta (horas)" className="col-span-2">
              <Input
                type="number"
                value={s.negotiation.agentEscalationHours}
                onChange={(e) =>
                  setS({
                    ...s,
                    negotiation: { ...s.negotiation, agentEscalationHours: Number(e.target.value) },
                  })
                }
              />
            </Field>
          </div>
          <div className="mt-4 space-y-4">
            <Toggle
              checked={s.negotiation.farmerFinalConfirmation}
              onChange={(v) =>
                setS({ ...s, negotiation: { ...s.negotiation, farmerFinalConfirmation: v } })
              }
              label="Confirmação final obrigatória do agricultor"
              description="Após o comprador aceitar uma contraproposta, o agricultor confirma a venda."
            />
            <Toggle
              checked={s.negotiation.allowConcurrentOrders}
              onChange={(v) =>
                setS({ ...s, negotiation: { ...s.negotiation, allowConcurrentOrders: v } })
              }
              label="Permitir pedidos concorrentes"
              description="Vários pedidos pendentes para o mesmo produto, sem exceder o stock disponível."
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Categorias agrícolas" action={<SaveBtn section="categorias" />} />
          <div className="space-y-3">
            {s.categories.map((c, i) => (
              <div
                key={c.name}
                className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-lg border border-stone-200 p-3"
              >
                <div>
                  <div className="text-sm font-bold">{c.name}</div>
                  <Input
                    className="mt-1.5 h-8 text-xs"
                    value={c.units.join(", ")}
                    onChange={(e) => {
                      const categories = [...s.categories];
                      categories[i] = {
                        ...c,
                        units: e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      };
                      setS({ ...s, categories });
                    }}
                  />
                  <div className="mt-1 text-[11px] text-stone-400">
                    Unidades de venda (separadas por vírgula)
                  </div>
                </div>
                <Toggle
                  checked={c.active}
                  onChange={(v) => {
                    const categories = [...s.categories];
                    categories[i] = { ...c, active: v };
                    setS({ ...s, categories });
                  }}
                />
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Regiões de operação" action={<SaveBtn section="regiões" />} />
          <div className="space-y-2">
            {s.regions.map((r, i) => (
              <div
                key={`${r.province}-${r.municipality}`}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">
                    {r.municipality}{" "}
                    <span className="font-normal text-stone-500">· {r.province}</span>
                  </div>
                </div>
                {r.pilot && <Badge tone="brand">Piloto</Badge>}
                <Toggle
                  checked={r.active}
                  onChange={(v) => {
                    const regions = [...s.regions];
                    regions[i] = { ...r, active: v };
                    setS({ ...s, regions });
                  }}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Field label="Província" className="w-40">
              <Select
                value={newRegion.province}
                onChange={(e) =>
                  setNewRegion({
                    province: e.target.value,
                    municipality: municipalitiesOf(e.target.value)[0]?.name ?? "",
                  })
                }
              >
                {PROVINCE_NAMES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
            <Field label="Município" className="w-44">
              <Select
                value={newRegion.municipality}
                onChange={(e) => setNewRegion({ ...newRegion, municipality: e.target.value })}
              >
                {municipalitiesOf(newRegion.province).map((m) => (
                  <option key={m.name}>{m.name}</option>
                ))}
              </Select>
            </Field>
            <Button
              size="sm"
              variant="outline"
              icon={<Plus className="size-3.5" />}
              disabled={s.regions.some(
                (r) =>
                  r.municipality === newRegion.municipality && r.province === newRegion.province,
              )}
              onClick={() =>
                setS({
                  ...s,
                  regions: [...s.regions, { ...newRegion, active: true, pilot: false }],
                })
              }
            >
              Adicionar região
            </Button>
          </div>
        </Card>
      </div>
      <Card padded={false}>
        <div className="flex items-center justify-between p-4 sm:p-5">
          <div>
            <h3 className="text-[15px] font-bold">Tipos de utilizador e permissões</h3>
            <p className="text-[13px] text-stone-500">Matriz de permissões por perfil</p>
          </div>
          <SaveBtn section="permissões" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50">
                <th className="px-4 py-2 text-left text-[11.5px] font-bold text-stone-500 uppercase">
                  Permissão
                </th>
                {roles.map((r) => (
                  <th
                    key={r}
                    className="px-3 py-2 text-center text-[11.5px] font-bold text-stone-500 uppercase"
                  >
                    {ROLE_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {ALL_PERMISSIONS.map((p) => (
                <tr key={p}>
                  <td className="px-4 py-2 font-medium text-stone-700">{p}</td>
                  {roles.map((r) => (
                    <td key={r} className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        className="size-4 accent-forest-700"
                        checked={s.permissions[r].includes(p)}
                        onChange={(e) =>
                          setS({
                            ...s,
                            permissions: {
                              ...s.permissions,
                              [r]: e.target.checked
                                ? [...s.permissions[r], p]
                                : s.permissions[r].filter((x) => x !== p),
                            },
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Notificações" action={<SaveBtn section="notificações" />} />
          <div className="space-y-4">
            <Toggle
              checked={s.notifications.push}
              onChange={(v) => setS({ ...s, notifications: { ...s.notifications, push: v } })}
              label="Notificações na aplicação"
            />
            <Toggle
              checked={s.notifications.sms}
              onChange={(v) => setS({ ...s, notifications: { ...s.notifications, sms: v } })}
              label="SMS para utilizadores sem internet"
              description="Essencial para agricultores assistidos (simulado no protótipo)."
            />
            <Toggle
              checked={s.notifications.email}
              onChange={(v) => setS({ ...s, notifications: { ...s.notifications, email: v } })}
              label="Email (quando disponível)"
            />
            <Toggle
              checked={s.notifications.orderStatus}
              onChange={(v) =>
                setS({ ...s, notifications: { ...s.notifications, orderStatus: v } })
              }
              label="Notificar mudanças de estado dos pedidos"
            />
            <Toggle
              checked={s.notifications.transportStatus}
              onChange={(v) =>
                setS({ ...s, notifications: { ...s.notifications, transportStatus: v } })
              }
              label="Notificar mudanças de estado dos transportes"
            />
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Políticas da plataforma"
            subtitle={`Última atualização: ${dateFull(s.policies.updatedAt)}`}
            action={<SaveBtn section="políticas" />}
          />
          <Field label="Termos e condições">
            <Textarea
              value={s.policies.terms}
              onChange={(e) =>
                setS({
                  ...s,
                  policies: { ...s.policies, terms: e.target.value, updatedAt: Date.now() },
                })
              }
              className="min-h-28"
            />
          </Field>
          <Field label="Política de privacidade" className="mt-3">
            <Textarea
              value={s.policies.privacy}
              onChange={(e) =>
                setS({
                  ...s,
                  policies: { ...s.policies, privacy: e.target.value, updatedAt: Date.now() },
                })
              }
              className="min-h-28"
            />
          </Field>
        </Card>
        <Card>
          <CardHeader
            title="Estados dos pedidos"
            subtitle="Ciclo de vida controlado pelo sistema"
          />
          <div className="space-y-2">
            {Object.entries(ORDER_STATUS).map(([k, v]) => (
              <div key={k} className="flex items-start gap-3 text-[12.5px]">
                <StatusBadge map={ORDER_STATUS} value={k} />
                <span className="text-stone-600">{v.hint}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Estados dos transportes"
            subtitle="Etapas atualizadas pelo transportador, agricultor e comprador"
          />
          <div className="flex flex-wrap gap-2">
            {Object.keys(TRANSPORT_STATUS).map((k) => (
              <StatusBadge key={k} map={TRANSPORT_STATUS} value={k} />
            ))}
          </div>
          <div className="mt-5 border-t border-stone-100 pt-4">
            <div className="mb-2 text-sm font-bold">Equipa AgroUpp</div>
            <div className="space-y-1.5 text-[13px]">
              {s.staff.map((m) => (
                <div key={m.id} className="flex items-center gap-2">
                  <Avatar userId={m.id} name={m.name} size={24} /> <b>{m.name}</b>{" "}
                  <span className="text-stone-500">· {m.role}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
      <Alert
        tone="warning"
        title="Dados de demonstração"
        action={
          <Button variant="outline" onClick={() => setReset(true)}>
            Repor dados do piloto
          </Button>
        }
      >
        Todos os dados são fictícios e servem apenas para simulação. Pode repor o estado inicial do
        piloto de Lucapa a qualquer momento.
      </Alert>
      <Modal
        open={reset}
        onClose={() => setReset(false)}
        title="Repor dados de demonstração?"
        footer={
          <Button
            variant="danger"
            onClick={() => {
              resetDemo();
              setReset(false);
              navigate("/admin/dashboard");
            }}
          >
            Repor
          </Button>
        }
      >
        <p className="text-sm text-stone-700">Todas as alterações serão apagadas.</p>
      </Modal>
    </div>
  );
}
