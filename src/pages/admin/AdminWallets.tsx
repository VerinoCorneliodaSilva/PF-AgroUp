import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSearch,
  Hourglass,
  Landmark,
  PlayCircle,
  QrCode,
  ScrollText,
  SlidersHorizontal,
  Wallet,
  XCircle,
} from "lucide-react";
import type { Order, User, Withdrawal } from "../../data/types";
import { useDB } from "../../store/db";
import {
  effectiveWithdrawalStatus,
  hasWallet,
  maskIban,
  PAYMENT_STATUS,
  platformWalletTotals,
  ROLE_LABEL,
  userName,
  WALLET_TX_STATUS,
  walletOf,
  WITHDRAWAL_STATUS,
  withdrawalLabel,
} from "../../store/selectors";
import {
  adminAdjustWallet,
  completeTransfer,
  processTransfer,
  rejectTransfer,
} from "../../store/actions";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  cn,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  Stat,
  StatusBadge,
  Table,
  Textarea,
} from "../../components/ui";
import {
  methodLabel,
  WalletSummary,
  WithdrawalBadge,
  WithdrawalDetail,
} from "../../components/Wallet";
import { PaymentCard } from "../../components/Payments";
import { dateFull, dateTime, downloadCSV, kz, kzShort } from "../../lib/format";
import { Link, navigate, useQuery } from "../../lib/router";

export function WalletIndicators({ compact }: { compact?: boolean }) {
  const db = useDB();
  const t = platformWalletTotals(db);
  const go = (q = "") => navigate(`/admin/wallets${q}`);
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-4",
        compact ? "xl:grid-cols-7" : "xl:grid-cols-7",
      )}
    >
      <Stat
        label="Total pendente"
        value={kzShort(t.pending)}
        hint="A aguardar receção"
        icon={<Hourglass className="size-4" />}
        tone="warning"
        onClick={() => go()}
      />
      <Stat
        label="Total disponível"
        value={kzShort(t.available)}
        hint="Nas carteiras"
        icon={<Wallet className="size-4" />}
        tone="success"
        onClick={() => go()}
      />
      <Stat
        label="Total solicitado"
        value={kzShort(t.requested)}
        hint="Levantamentos em curso"
        icon={<Clock className="size-4" />}
        tone="info"
        onClick={() => go("?tab=withdrawals&status=active")}
      />
      <Stat
        label="Levantamentos concluídos"
        value={kzShort(t.completed)}
        hint={`${t.completedCount} operações`}
        icon={<CheckCircle2 className="size-4" />}
        tone="brand"
        onClick={() => go("?tab=withdrawals&status=completed")}
      />
      <Stat
        label="QR gerados"
        value={t.qrCount}
        icon={<QrCode className="size-4" />}
        onClick={() => go("?tab=withdrawals&method=qr")}
      />
      <Stat
        label="Transferências em processamento"
        value={t.processing}
        icon={<Landmark className="size-4" />}
        tone="info"
        onClick={() => go("?tab=withdrawals&method=transfer&status=active")}
      />
      <Stat
        label="Operações com problemas"
        value={t.problems}
        hint="Rejeitadas, expiradas, comprovativos"
        icon={<AlertTriangle className="size-4" />}
        tone={t.problems ? "danger" : "neutral"}
        onClick={() => go("?tab=withdrawals&status=problems")}
      />
    </div>
  );
}

type Tab = "wallets" | "payments" | "withdrawals" | "audit";

export function AdminWallets({ admin }: { admin: User }) {
  const db = useDB();
  const q = useQuery();
  const [tab, setTab] = useState<Tab>(
    (q.get("tab") as Tab) || (q.get("w") ? "withdrawals" : q.get("order") ? "payments" : "wallets"),
  );
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"all" | "farmer" | "transporter">("all");
  const [method, setMethod] = useState<string>(q.get("method") ?? "all");
  const [status, setStatus] = useState<string>(q.get("status") ?? "all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [orderId, setOrderId] = useState("");
  const [walletUser, setWalletUser] = useState<string | null>(null);
  const [adjust, setAdjust] = useState<{ sign: 1 | -1; amount: string; reason: string } | null>(
    null,
  );
  const [reject, setReject] = useState<string | null>(null);
  const wid = q.get("w");
  const selected = wid ? db.withdrawals.find((w) => w.id === wid) : undefined;
  const oid = q.get("order");
  const selectedOrder = oid ? db.orders.find((o) => o.id === oid) : undefined;

  const inDate = (t: number) =>
    (!from || t >= new Date(from).getTime()) && (!to || t <= new Date(to).getTime() + 864e5 - 1);
  const inAmount = (v: number) =>
    (!minAmount || v >= Number(minAmount)) && (!maxAmount || v <= Number(maxAmount));
  const userMatch = (id: string) => {
    const u = db.users.find((x) => x.id === id);
    if (role !== "all" && u?.role !== role) return false;
    if (!search) return true;
    return `${u?.name ?? ""} ${id}`.toLowerCase().includes(search.toLowerCase());
  };
  const orderOf = (w: Withdrawal) =>
    w.history.length &&
    db.walletTx.find((x) => x.userId === w.userId && x.orderId?.includes(orderId.toUpperCase()))
      ?.orderId;

  const holders = db.users.filter(hasWallet).filter((u) => userMatch(u.id));
  const withdrawals = useMemo(
    () =>
      db.withdrawals
        .filter((w) => {
          const st = effectiveWithdrawalStatus(w);
          if (!userMatch(w.userId) || !inDate(w.createdAt) || !inAmount(w.amount)) return false;
          if (method !== "all" && w.method !== method) return false;
          if (
            status === "active" &&
            !["generated", "awaiting", "validated", "requested", "processing"].includes(st)
          )
            return false;
          if (status === "problems" && !["rejected", "expired"].includes(st)) return false;
          if (!["all", "active", "problems"].includes(status) && st !== status) return false;
          if (orderId && !orderOf(w)) return false;
          return true;
        })
        .sort((a, b) => b.createdAt - a.createdAt),
    [db, search, role, method, status, from, to, minAmount, maxAmount, orderId],
  );
  const payments = db.orders
    .filter((o) => o.paymentRef || o.payment !== "pending")
    .filter((o) => o.status !== "draft")
    .filter(
      (o) =>
        (!orderId || o.id.includes(orderId.toUpperCase())) &&
        inDate(o.paymentRef?.createdAt ?? o.createdAt) &&
        inAmount(o.paymentRef?.amount ?? 0),
    )
    .filter(
      (o) =>
        !search ||
        `${userName(db, o.buyerId)} ${userName(db, o.farmerId)} ${o.id}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .filter((o) => status === "all" || !(status in PAYMENT_STATUS) || o.payment === status)
    .sort(
      (a, b) => (b.paymentRef?.createdAt ?? b.createdAt) - (a.paymentRef?.createdAt ?? a.createdAt),
    );
  const audit = db.logs
    .filter((l) => /^Financeiro|^Pagamento|^Evidência/.test(l.action))
    .filter(
      (l) =>
        inDate(l.at) &&
        (!search ||
          `${userName(db, l.actorId)} ${l.description} ${l.refs.userId ?? ""}`
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .filter((l) => !orderId || l.refs.orderId?.includes(orderId.toUpperCase()))
    .sort((a, b) => b.at - a.at);

  const close = (base = "/admin/wallets") =>
    navigate(`${base}${tab !== "wallets" ? `?tab=${tab}` : ""}`, true);
  const wu = walletUser ? db.users.find((u) => u.id === walletUser) : undefined;

  const exportCsv = () => {
    if (tab === "wallets")
      downloadCSV("agroupp-carteiras.csv", [
        [
          "Utilizador",
          "ID",
          "Perfil",
          "Disponível",
          "Pendente",
          "Em levantamento",
          "Recebido",
          "Levantado",
        ],
        ...holders.map((u) => {
          const w = walletOf(db, u.id);
          return [
            u.name,
            u.id,
            ROLE_LABEL[u.role],
            w.available,
            w.pending,
            w.reserved,
            w.received,
            w.withdrawn,
          ];
        }),
      ]);
    else if (tab === "payments")
      downloadCSV("agroupp-pagamentos.csv", [
        ["Pedido", "Pagador", "Beneficiário", "Referência", "Montante", "Data", "Estado"],
        ...payments.map((o) => [
          o.id,
          userName(db, o.buyerId),
          userName(db, o.farmerId),
          o.paymentRef?.reference ?? "",
          o.paymentRef?.amount ?? 0,
          dateTime(o.paymentRef?.createdAt ?? o.createdAt),
          PAYMENT_STATUS[o.payment].label,
        ]),
      ]);
    else if (tab === "withdrawals")
      downloadCSV("agroupp-levantamentos.csv", [
        [
          "ID",
          "Utilizador",
          "Método",
          "Valor",
          "Taxa",
          "Data",
          "Unidade/IBAN",
          "Beneficiário",
          "Estado",
          "Conclusão",
        ],
        ...withdrawals.map((w) => [
          w.id,
          userName(db, w.userId),
          methodLabel(w),
          w.amount,
          w.fee,
          dateTime(w.createdAt),
          w.method === "qr" ? (w.unitId ?? "") : maskIban(w.iban),
          w.beneficiary ?? "",
          withdrawalLabel(w),
          w.completedAt ? dateTime(w.completedAt) : "",
        ]),
      ]);
    else
      downloadCSV("agroupp-auditoria-financeira.csv", [
        ["Data", "Autor", "Ação", "Descrição"],
        ...audit.map((l) => [dateTime(l.at), userName(db, l.actorId), l.action, l.description]),
      ]);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Financeiro"
        title="Carteiras e levantamentos"
        subtitle="Pagamentos por referência, saldos das carteiras, levantamentos QR e transferências. Tudo simulado, sem ligação bancária."
        actions={
          <Button variant="outline" icon={<Download className="size-4" />} onClick={exportCsv}>
            Exportar
          </Button>
        }
      />
      <WalletIndicators />
      <Card padded={false}>
        <div className="space-y-3 border-b border-stone-100 p-4">
          <Segmented
            value={tab}
            onChange={(v) => {
              setTab(v);
              setStatus("all");
            }}
            options={[
              { value: "wallets", label: "Carteiras", count: db.users.filter(hasWallet).length },
              {
                value: "payments",
                label: "Pagamentos",
                count: db.orders.filter((o) => o.paymentRef).length,
              },
              { value: "withdrawals", label: "Levantamentos", count: db.withdrawals.length },
              { value: "audit", label: "Auditoria" },
            ]}
          />
          <div className="flex items-center gap-2 text-[12px] font-semibold text-stone-500">
            <SlidersHorizontal className="size-3.5" /> Filtros
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
            <div className="col-span-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Utilizador, nome ou ID"
              />
            </div>
            <Select
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
              aria-label="Perfil"
            >
              <option value="all">Todos os perfis</option>
              <option value="farmer">Agricultores</option>
              <option value="transporter">Transportadores</option>
            </Select>
            {tab === "withdrawals" && (
              <Select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                aria-label="Método"
              >
                <option value="all">Todos os métodos</option>
                <option value="qr">QR presencial</option>
                <option value="transfer">Transferência</option>
              </Select>
            )}
            {(tab === "withdrawals" || tab === "payments") && (
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                aria-label="Estado"
              >
                <option value="all">Todos os estados</option>
                {tab === "withdrawals" ? (
                  <>
                    <option value="active">Em curso</option>
                    <option value="problems">Com problemas</option>
                    {Object.entries(WITHDRAWAL_STATUS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {k === "completed" ? "Concluído" : v.label}
                      </option>
                    ))}
                  </>
                ) : (
                  Object.entries(PAYMENT_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))
                )}
              </Select>
            )}
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="Desde"
              title="Desde"
            />
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label="Até"
              title="Até"
            />
            <Input
              type="number"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              placeholder="Valor mín."
              aria-label="Valor mínimo"
            />
            <Input
              type="number"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              placeholder="Valor máx."
              aria-label="Valor máximo"
            />
            <Input
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Pedido (ORD-…)"
              aria-label="Pedido associado"
            />
          </div>
        </div>

        {tab === "wallets" && (
          <Table
            rows={holders.filter((u) => {
              const w = walletOf(db, u.id);
              return (
                inAmount(w.available) &&
                (!orderId ||
                  db.walletTx.some(
                    (x) => x.userId === u.id && x.orderId?.includes(orderId.toUpperCase()),
                  ))
              );
            })}
            rowKey={(u) => u.id}
            onRowClick={(u) => setWalletUser(u.id)}
            columns={[
              {
                key: "u",
                header: "Utilizador",
                render: (u) => (
                  <span className="flex items-center gap-2.5">
                    <Avatar userId={u.id} size={32} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-stone-900">{u.name}</span>
                      <span className="block font-mono text-[11px] text-stone-500">{u.id}</span>
                    </span>
                  </span>
                ),
              },
              {
                key: "r",
                header: "Perfil",
                render: (u) => (
                  <Badge tone={u.role === "farmer" ? "success" : "warning"}>
                    {ROLE_LABEL[u.role]}
                  </Badge>
                ),
                hideOnMobile: true,
              },
              {
                key: "a",
                header: "Disponível",
                render: (u) => (
                  <b className="text-forest-800 tabular-nums">{kz(walletOf(db, u.id).available)}</b>
                ),
              },
              {
                key: "p",
                header: "Pendente",
                render: (u) => (
                  <span className="text-amber-700 tabular-nums">
                    {kz(walletOf(db, u.id).pending)}
                  </span>
                ),
              },
              {
                key: "s",
                header: "Em levantamento",
                render: (u) => (
                  <span className="tabular-nums">{kz(walletOf(db, u.id).reserved)}</span>
                ),
                hideOnMobile: true,
              },
              {
                key: "rc",
                header: "Recebido",
                render: (u) => (
                  <span className="tabular-nums">{kz(walletOf(db, u.id).received)}</span>
                ),
                hideOnMobile: true,
              },
              {
                key: "w",
                header: "Levantado",
                render: (u) => (
                  <span className="tabular-nums">{kz(walletOf(db, u.id).withdrawn)}</span>
                ),
                hideOnMobile: true,
              },
              {
                key: "i",
                header: "IBAN",
                render: (u) =>
                  u.iban ? (
                    <span className="font-mono text-[11.5px]">{maskIban(u.iban.iban)}</span>
                  ) : (
                    <span className="text-stone-400">—</span>
                  ),
                hideOnMobile: true,
              },
            ]}
          />
        )}

        {tab === "payments" && (
          <Table
            rows={payments}
            rowKey={(o) => o.id}
            onRowClick={(o) => navigate(`/admin/wallets?tab=payments&order=${o.id}`)}
            empty={
              <div className="p-6 text-center text-[13px] text-stone-500">
                Sem pagamentos neste filtro.
              </div>
            }
            columns={[
              {
                key: "o",
                header: "Pedido",
                render: (o) => <span className="font-mono text-[12px] font-semibold">{o.id}</span>,
              },
              {
                key: "r",
                header: "Referência",
                render: (o) => (
                  <span className="font-mono text-[12px]">{o.paymentRef?.reference ?? "—"}</span>
                ),
                hideOnMobile: true,
              },
              { key: "p", header: "Pagador", render: (o) => userName(db, o.buyerId) },
              {
                key: "b",
                header: "Beneficiários",
                hideOnMobile: true,
                render: (o) => {
                  const t = db.transports.find((x) => x.id === o.transportId);
                  return (
                    <span className="text-[12.5px]">
                      {userName(db, o.farmerId)}
                      {t?.transporterId ? ` · ${userName(db, t.transporterId)}` : ""}
                    </span>
                  );
                },
              },
              {
                key: "v",
                header: "Montante",
                render: (o) => (
                  <b className="tabular-nums">{o.paymentRef ? kz(o.paymentRef.amount) : "—"}</b>
                ),
              },
              {
                key: "d",
                header: "Data",
                render: (o) =>
                  dateFull(o.paymentRef?.paidAt ?? o.paymentRef?.createdAt ?? o.createdAt),
                hideOnMobile: true,
              },
              {
                key: "s",
                header: "Estado",
                render: (o) => <StatusBadge map={PAYMENT_STATUS} value={o.payment} />,
              },
              {
                key: "c",
                header: "Comprovativo",
                render: (o) =>
                  o.paymentRef?.proof ? (
                    <Badge
                      tone={
                        o.paymentRef.rejectedReason
                          ? "danger"
                          : o.paymentRef.paidAt
                            ? "success"
                            : "warning"
                      }
                    >
                      {o.paymentRef.rejectedReason
                        ? "Rejeitado"
                        : o.paymentRef.paidAt
                          ? "Validado"
                          : "Por validar"}
                    </Badge>
                  ) : (
                    <span className="text-stone-400">—</span>
                  ),
                hideOnMobile: true,
              },
            ]}
          />
        )}

        {tab === "withdrawals" && (
          <Table
            rows={withdrawals}
            rowKey={(w) => w.id}
            onRowClick={(w) => navigate(`/admin/wallets?tab=withdrawals&w=${w.id}`)}
            empty={
              <div className="p-6 text-center text-[13px] text-stone-500">
                Sem levantamentos neste filtro.
              </div>
            }
            columns={[
              {
                key: "id",
                header: "ID",
                render: (w) => <span className="font-mono text-[12px] font-semibold">{w.id}</span>,
              },
              {
                key: "u",
                header: "Utilizador",
                render: (w) => (
                  <span className="flex items-center gap-2">
                    <Avatar userId={w.userId} size={26} />
                    <span className="truncate">{userName(db, w.userId)}</span>
                  </span>
                ),
              },
              {
                key: "m",
                header: "Método",
                render: (w) =>
                  w.method === "qr" ? (
                    <Badge tone="brand">QR presencial</Badge>
                  ) : (
                    <Badge tone="info">Transferência</Badge>
                  ),
                hideOnMobile: true,
              },
              {
                key: "v",
                header: "Valor",
                render: (w) => <b className="tabular-nums">{kz(w.amount)}</b>,
              },
              {
                key: "d",
                header: "Data/hora",
                render: (w) => dateTime(w.createdAt),
                hideOnMobile: true,
              },
              {
                key: "x",
                header: "Unidade / destino",
                hideOnMobile: true,
                render: (w) =>
                  w.method === "qr" ? (
                    (db.units.find((u) => u.id === (w.validatedUnitId ?? w.unitId))?.name ?? "—")
                  ) : (
                    <span className="text-[12px]">
                      <span className="font-mono">{maskIban(w.iban)}</span>
                      {w.target === "third" && (
                        <Badge tone="warning" className="ml-1.5">
                          Terceiro: {w.beneficiary}
                        </Badge>
                      )}
                    </span>
                  ),
              },
              { key: "s", header: "Estado", render: (w) => <WithdrawalBadge w={w} /> },
            ]}
          />
        )}

        {tab === "audit" && (
          <Table
            dense
            rows={audit}
            rowKey={(l) => l.id}
            empty={
              <div className="p-6 text-center text-[13px] text-stone-500">
                Sem registos neste filtro.
              </div>
            }
            columns={[
              {
                key: "d",
                header: "Data",
                render: (l) => (
                  <span className="whitespace-nowrap text-[12px]">{dateTime(l.at)}</span>
                ),
              },
              {
                key: "a",
                header: "Autor",
                render: (l) => (l.actorId === "system" ? "Sistema" : userName(db, l.actorId)),
              },
              {
                key: "x",
                header: "Ação",
                render: (l) => (
                  <Badge
                    tone={
                      /intervenção|rejeitad|cancelad/i.test(l.action)
                        ? "warning"
                        : /concluíd|validad|libertados/i.test(l.action)
                          ? "success"
                          : "neutral"
                    }
                  >
                    {l.action.replace(/^Financeiro: /, "")}
                  </Badge>
                ),
              },
              {
                key: "t",
                header: "Descrição",
                render: (l) => <span className="text-[12.5px]">{l.description}</span>,
              },
              {
                key: "r",
                header: "Referência",
                hideOnMobile: true,
                render: (l) =>
                  l.refs.withdrawalId ? (
                    <Link
                      to={`/admin/wallets?tab=withdrawals&w=${l.refs.withdrawalId}`}
                      className="font-mono text-[12px] font-semibold text-forest-700 hover:underline"
                    >
                      {l.refs.withdrawalId}
                    </Link>
                  ) : l.refs.orderId ? (
                    <Link
                      to={`/admin/orders/${l.refs.orderId}`}
                      className="font-mono text-[12px] font-semibold text-forest-700 hover:underline"
                    >
                      {l.refs.orderId}
                    </Link>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        )}
      </Card>
      <p className="flex items-center gap-1.5 text-[12px] text-stone-500">
        <ScrollText className="size-3.5" /> Os saldos só podem ser alterados através de operações
        registadas com motivo. Todas as ações ficam na auditoria.
      </p>

      {/* Withdrawal detail */}
      <Modal
        open={!!selected}
        onClose={() => close()}
        title="Detalhe da operação"
        subtitle={
          selected ? `${userName(db, selected.userId)} · ${methodLabel(selected)}` : undefined
        }
        size="lg"
        footer={
          selected?.method === "transfer" &&
          ["requested", "processing"].includes(selected.status) ? (
            <>
              <Button
                variant="outline"
                className="text-red-700"
                icon={<XCircle className="size-4" />}
                onClick={() => setReject("")}
              >
                Rejeitar
              </Button>
              {selected.status === "requested" ? (
                <Button
                  icon={<PlayCircle className="size-4" />}
                  onClick={() => processTransfer(admin.id, selected.id)}
                >
                  Iniciar processamento
                </Button>
              ) : (
                <Button
                  icon={<CheckCircle2 className="size-4" />}
                  onClick={() => completeTransfer(admin.id, selected.id)}
                >
                  Marcar como concluída
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {selected && <WithdrawalDetail w={selected} viewer={admin} />}
      </Modal>
      <Modal
        open={reject != null}
        onClose={() => setReject(null)}
        title="Rejeitar transferência"
        size="sm"
        footer={
          <Button
            variant="danger"
            onClick={() => {
              if (!selected) return;
              const r = rejectTransfer(admin.id, selected.id, reject ?? "");
              if (r.ok) setReject(null);
            }}
          >
            Rejeitar
          </Button>
        }
      >
        <Field label="Motivo (comunicado ao utilizador)" required>
          <Textarea
            value={reject ?? ""}
            onChange={(e) => setReject(e.target.value)}
            placeholder="Ex.: IBAN não corresponde ao titular indicado."
          />
        </Field>
      </Modal>

      {/* Payment detail */}
      <Modal
        open={!!selectedOrder}
        onClose={() => close()}
        title={`Pagamento ${selectedOrder?.id ?? ""}`}
        size="md"
      >
        {selectedOrder && (
          <div className="space-y-3">
            <PaymentCard order={selectedOrder as Order} user={admin} />
            <Button
              variant="outline"
              icon={<FileSearch className="size-4" />}
              onClick={() => navigate(`/admin/orders/${selectedOrder.id}`)}
            >
              Abrir pedido
            </Button>
          </div>
        )}
      </Modal>

      {/* Wallet detail */}
      <Modal
        open={!!wu}
        onClose={() => setWalletUser(null)}
        title={wu ? `Carteira · ${wu.name}` : ""}
        subtitle={wu ? `${ROLE_LABEL[wu.role]} · ${wu.id}` : undefined}
        size="lg"
      >
        {wu && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar userId={wu.id} size={48} />
              <div className="min-w-0 flex-1 text-[13px] text-stone-600">
                IBAN:{" "}
                {wu.iban ? (
                  <span className="font-mono">{maskIban(wu.iban.iban)}</span>
                ) : (
                  "não registado"
                )}{" "}
                · recebido {kz(walletOf(db, wu.id).received)} · levantado{" "}
                {kz(walletOf(db, wu.id).withdrawn)}
              </div>
              <Button
                size="sm"
                variant="outline"
                icon={<CreditCard className="size-4" />}
                onClick={() => setAdjust({ sign: 1, amount: "", reason: "" })}
              >
                Ajuste de saldo
              </Button>
            </div>
            <WalletSummary userId={wu.id} />
            <div>
              <div className="mb-1.5 text-[12px] font-bold tracking-wide text-stone-500 uppercase">
                Movimentos
              </div>
              <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200">
                {[
                  ...walletOf(db, wu.id).credits.map((c) => ({
                    at: c.createdAt,
                    node: (
                      <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-[12.5px]">
                        <ArrowDownLeft className="size-4 text-leaf-600" />
                        <span className="min-w-0 flex-1 truncate">
                          {c.description}
                          {c.reason ? ` — ${c.reason}` : ""}
                        </span>
                        <b className="tabular-nums">{kz(c.amount)}</b>
                        <Badge tone={WALLET_TX_STATUS[c.status].tone}>
                          {WALLET_TX_STATUS[c.status].label}
                        </Badge>
                      </li>
                    ),
                  })),
                  ...walletOf(db, wu.id).withdrawals.map((w) => ({
                    at: w.createdAt,
                    node: (
                      <li key={w.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setWalletUser(null);
                            navigate(`/admin/wallets?tab=withdrawals&w=${w.id}`);
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2 text-left text-[12.5px] hover:bg-stone-50"
                        >
                          {w.method === "qr" ? (
                            <QrCode className="size-4 text-stone-500" />
                          ) : (
                            <Landmark className="size-4 text-stone-500" />
                          )}
                          <span className="min-w-0 flex-1 truncate">
                            {w.id} · {methodLabel(w)} · {dateFull(w.createdAt)}
                          </span>
                          <b className="tabular-nums">−{kz(w.amount)}</b>
                          <WithdrawalBadge w={w} />
                        </button>
                      </li>
                    ),
                  })),
                ]
                  .sort((a, b) => b.at - a.at)
                  .map((x) => x.node)}
              </ul>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        open={!!adjust}
        onClose={() => setAdjust(null)}
        title="Ajuste de saldo"
        subtitle={wu ? `${wu.name} · disponível ${kz(walletOf(db, wu.id).available)}` : undefined}
        size="sm"
        footer={
          <Button
            onClick={() => {
              if (!adjust || !wu) return;
              const r = adminAdjustWallet(
                admin.id,
                wu.id,
                adjust.sign * Number(adjust.amount),
                adjust.reason,
              );
              if (r.ok) setAdjust(null);
            }}
          >
            Registar ajuste
          </Button>
        }
      >
        {adjust && (
          <div className="space-y-3">
            <Segmented
              value={adjust.sign === 1 ? "c" : "d"}
              onChange={(v) => setAdjust({ ...adjust, sign: v === "c" ? 1 : -1 })}
              options={[
                { value: "c", label: "Crédito" },
                { value: "d", label: "Débito" },
              ]}
            />
            <Field label="Valor (Kz)" required>
              <Input
                type="number"
                min={1}
                value={adjust.amount}
                onChange={(e) => setAdjust({ ...adjust, amount: e.target.value })}
              />
            </Field>
            <Field label="Motivo (obrigatório, fica na auditoria)" required>
              <Textarea
                value={adjust.reason}
                onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}
                placeholder="Ex.: correção de taxa cobrada em duplicado no pedido ORD-000033."
              />
            </Field>
            <Alert tone="warning">
              O ajuste é registado como intervenção administrativa, com autor, data e motivo.
            </Alert>
          </div>
        )}
      </Modal>
    </div>
  );
}
