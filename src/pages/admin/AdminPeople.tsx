import { useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Edit3,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  ShieldX,
  UserCheck,
  WifiOff,
} from "lucide-react";
import type { Place, Role, User } from "../../data/types";
import { useDB } from "../../store/db";
import {
  agentStats,
  BUYER_KIND,
  farmerRating,
  ordersFor,
  orderFinance,
  ORDER_STATUS,
  PRODUCT_STATUS,
  productDisplay,
  ROLE_LABEL,
  stockOf,
  TICKET_CATEGORY,
  TICKET_STATUS,
  TRANSPORT_STATUS,
  TRANSPORTER_KIND,
  transporterRating,
  transportsFor,
  userName,
} from "../../store/selectors";
import {
  assignAgent,
  createAgent,
  reassignFarmer,
  setUserStatus,
  setVerification,
  updateUserAdmin,
} from "../../store/actions";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Chips,
  Field,
  IdTag,
  Input,
  KV,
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
import { emptyPlace, LocationPicker } from "../../components/LocationPicker";
import { PROVINCE_NAMES } from "../../data/geo";
import { ago, dateFull, dateTime, kz, kzShort, num } from "../../lib/format";
import { Link, navigate, useQuery } from "../../lib/router";
import { SinglePhotoField } from "../../components/PhotoCapture";
import { WalletSummary } from "../../components/Wallet";
import { hasWallet, maskIban } from "../../store/selectors";

const STATUS_MAP = {
  active: { label: "Ativa", tone: "success" as const },
  pending: { label: "Pendente", tone: "warning" as const },
  suspended: { label: "Suspensa", tone: "danger" as const },
};
const VERIF_MAP = {
  verified: { label: "Verificado", tone: "success" as const },
  pending: { label: "Por verificar", tone: "warning" as const },
  rejected: { label: "Rejeitado", tone: "danger" as const },
  unverified: { label: "Não verificado", tone: "muted" as const },
};

function UserCell({ u }: { u: User }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar userId={u.id} name={u.name} photo={u.photo} size={34} />
      <div className="min-w-0">
        <div className="truncate font-bold text-stone-900">{u.name}</div>
        <IdTag id={u.id} />
      </div>
    </div>
  );
}

export function AdminUsers() {
  const db = useDB();
  const query = useQuery();
  const [q, setQ] = useState("");
  const [role, setRole] = useState<string>("all");
  const [status, setStatus] = useState("all");
  const [verif, setVerif] = useState(query.get("v") ?? "all");
  const [prov, setProv] = useState("all");
  const users = db.users.filter((u) => u.role !== "admin");
  const list = users
    .filter(
      (u) =>
        (role === "all" || u.role === role) &&
        (status === "all" || u.status === status) &&
        (verif === "all" || u.verification === verif) &&
        (prov === "all" || u.place.province === prov),
    )
    .filter(
      (u) =>
        !q ||
        `${u.name} ${u.id} ${u.phone} ${u.place.locality}`.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div>
      <PageHeader
        title="Utilizadores"
        subtitle={`${users.length} contas registadas · ${users.filter((u) => u.verification === "pending").length} por verificar`}
      />
      <Card className="mb-4">
        <div className="grid gap-3 md:grid-cols-[1fr_repeat(4,180px)]">
          <SearchInput value={q} onChange={setQ} placeholder="Nome, ID, telefone ou localidade" />
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="all">Todos os tipos</option>
            {(["farmer", "buyer", "agent", "transporter"] as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">Estado da conta</option>
            <option value="active">Ativa</option>
            <option value="pending">Pendente</option>
            <option value="suspended">Suspensa</option>
          </Select>
          <Select value={verif} onChange={(e) => setVerif(e.target.value)}>
            <option value="all">Verificação</option>
            <option value="verified">Verificado</option>
            <option value="pending">Por verificar</option>
            <option value="rejected">Rejeitado</option>
          </Select>
          <Select value={prov} onChange={(e) => setProv(e.target.value)}>
            <option value="all">Todas as províncias</option>
            {PROVINCE_NAMES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </div>
      </Card>
      <Card padded={false}>
        <Table
          rows={list}
          rowKey={(u) => u.id}
          onRowClick={(u) => navigate(`/admin/users/${u.id}`)}
          columns={[
            { key: "u", header: "Utilizador", render: (u) => <UserCell u={u} /> },
            {
              key: "r",
              header: "Tipo",
              render: (u) => <Badge tone="brand">{ROLE_LABEL[u.role]}</Badge>,
            },
            {
              key: "l",
              header: "Localização",
              render: (u) => (
                <span className="text-stone-600">
                  {u.place.locality}, {u.place.municipality}
                </span>
              ),
            },
            {
              key: "s",
              header: "Conta",
              render: (u) => <StatusBadge map={STATUS_MAP} value={u.status} />,
            },
            {
              key: "v",
              header: "Verificação",
              render: (u) => <StatusBadge map={VERIF_MAP} value={u.verification} />,
            },
            {
              key: "d",
              header: "Registo",
              render: (u) => <span className="text-stone-500">{dateFull(u.createdAt)}</span>,
              hideOnMobile: true,
            },
            {
              key: "a",
              header: "Atividade",
              render: (u) => <span className="text-stone-500">{ago(u.lastActiveAt)}</span>,
              hideOnMobile: true,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminUserDetail({ userId, admin }: { userId: string; admin: User }) {
  const db = useDB();
  const u = db.users.find((x) => x.id === userId);
  const [tab, setTab] = useState("profile");
  const [edit, setEdit] = useState<{
    name: string;
    phone: string;
    email: string;
    adminNotes: string;
    place: Place;
  } | null>(null);
  const [suspend, setSuspend] = useState<string | null>(null);
  const [agentEdit, setAgentEdit] = useState<{ zone: string; unitId: string } | null>(null);
  const [farmerAgent, setFarmerAgent] = useState<string | null>(null);
  if (!u) return <Alert tone="danger">Utilizador não encontrado.</Alert>;
  const orders = ordersFor(db, u);
  const products = db.products.filter((p) => p.farmerId === u.id || p.publishedBy === u.id);
  const transports = transportsFor(db, u);
  const sales = orders.filter((o) => o.status === "completed");
  const tickets = db.tickets.filter((t) => t.userId === u.id || t.reportedUserId === u.id);
  const logs = db.logs
    .filter((l) => l.actorId === u.id || l.refs.userId === u.id)
    .sort((a, b) => b.at - a.at);
  const agent = db.users.find((x) => x.id === u.farmer?.agentId);
  const unit = db.units.find((x) => x.id === u.agent?.unitId);
  const stats = u.role === "agent" ? agentStats(db, u.id) : undefined;
  const rating =
    u.role === "farmer"
      ? farmerRating(db, u.id)
      : u.role === "transporter"
        ? transporterRating(db, u.id)
        : null;

  const roleInfo: [string, React.ReactNode][] =
    u.role === "farmer"
      ? [
          [
            "Tipo de acesso",
            u.farmer?.accessType === "assisted" ? (
              <Badge tone="warning">Assistido por agente</Badge>
            ) : (
              <Badge tone="success">Autónomo</Badge>
            ),
          ],
          [
            "Agente responsável",
            agent ? (
              <Link
                to={`/admin/users/${agent.id}`}
                className="font-semibold text-forest-700 hover:underline"
              >
                {agent.name} ({agent.id})
              </Link>
            ) : (
              "—"
            ),
          ],
          ["Lavra", u.farmer?.farmLocation],
          ["Área", u.farmer?.farmArea],
          ["Culturas", u.farmer?.crops.join(", ")],
          ["Smartphone", u.farmer?.hasSmartphone ? "Sim" : "Não — depende do agente"],
          [
            "Consentimento de representação",
            u.farmer?.representation.consentMethod
              ? `${u.farmer.representation.consentMethod}${u.farmer.representation.consentAt ? ` (${dateFull(u.farmer.representation.consentAt)})` : ""}`
              : "—",
          ],
          [
            "Permissões do agente",
            u.farmer
              ? [
                  u.farmer.representation.allowPublish && "publicar",
                  u.farmer.representation.allowNegotiationRelay && "registar decisões",
                  u.farmer.representation.allowPhoneShare && "partilhar telefone",
                ]
                  .filter(Boolean)
                  .join(", ") || "nenhuma"
              : "—",
          ],
        ]
      : u.role === "agent"
        ? [
            ["Zona de atuação", u.agent?.zone],
            ["Unidade", unit ? `${unit.name} (${unit.id})` : "—"],
            ["Agricultores representados", stats?.farmers.length],
            ["Publicações realizadas", stats?.published.length],
            ["Pedidos acompanhados", stats?.orders.length],
            ["Vendas intermediadas", `${stats?.completed.length} · ${kz(stats?.volume ?? 0)}`],
            ["Comissão acumulada", kz(stats?.commission ?? 0)],
            [
              "Dispositivo",
              db.devices[u.id]
                ? `${db.devices[u.id].online ? "Online" : "Offline"} · última sincronização ${ago(db.devices[u.id].lastSyncAt)}`
                : "—",
            ],
          ]
        : u.role === "buyer"
          ? [
              ["Tipo", BUYER_KIND[u.buyer?.kind ?? "individual"]],
              ["Empresa", u.buyer?.company ?? "—"],
              ["Contacto", u.buyer?.contactPerson ?? "—"],
              ["NIF", u.buyer?.nif ?? "—"],
              ["Interesses", u.buyer?.interests.join(", ")],
            ]
          : [
              ["Tipo", TRANSPORTER_KIND[u.transporter?.kind ?? "individual"]],
              ["Empresa", u.transporter?.company ?? "—"],
              ["Veículo", `${u.transporter?.vehicleType} · ${u.transporter?.plate}`],
              ["Capacidade", `${num(u.transporter?.capacityKg ?? 0)} kg`],
              ["Documentação", u.transporter?.documents.join(", ")],
              ["Zonas", u.transporter?.zones.join(", ")],
              ["Disponibilidade", u.transporter?.available ? "Disponível" : "Indisponível"],
            ];

  return (
    <div className="space-y-4">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> Utilizadores
      </Link>
      <Card>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <Avatar userId={u.id} name={u.name} photo={u.photo} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold text-stone-900">{u.name}</h1>
              <Badge tone="brand">{ROLE_LABEL[u.role]}</Badge>
              <StatusBadge map={STATUS_MAP} value={u.status} />
              <StatusBadge map={VERIF_MAP} value={u.verification} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-stone-500">
              <IdTag id={u.id} copy />
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" />
                {u.phone}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" />
                {u.place.locality}, {u.place.municipality}, {u.place.province}
              </span>
              <span>Registo {dateFull(u.createdAt)}</span>
              {u.registeredBy && (
                <span>
                  Registado por {userName(db, u.registeredBy)} ({u.registeredBy})
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {u.verification === "pending" && (
              <>
                <Button
                  icon={<ShieldCheck className="size-4" />}
                  onClick={() => setVerification(admin.id, u.id, "verified")}
                >
                  Aprovar verificação
                </Button>
                <Button
                  variant="outline"
                  icon={<ShieldX className="size-4" />}
                  onClick={() => setVerification(admin.id, u.id, "rejected")}
                >
                  Rejeitar
                </Button>
              </>
            )}
            <Button
              variant="outline"
              icon={<Edit3 className="size-4" />}
              onClick={() =>
                setEdit({
                  name: u.name,
                  phone: u.phone,
                  email: u.email ?? "",
                  adminNotes: u.adminNotes ?? "",
                  place: u.place,
                })
              }
            >
              Editar
            </Button>
            {u.status === "suspended" ? (
              <Button variant="secondary" onClick={() => setUserStatus(admin.id, u.id, "active")}>
                Reativar
              </Button>
            ) : (
              <Button
                variant="ghost"
                className="text-red-700 hover:bg-red-50"
                icon={<Ban className="size-4" />}
                onClick={() => setSuspend("")}
              >
                Suspender
              </Button>
            )}
          </div>
        </div>
        {u.adminNotes && (
          <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
            Nota administrativa: {u.adminNotes}
          </div>
        )}
      </Card>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Produtos" value={products.length} />
        <Stat label="Pedidos" value={orders.length} />
        <Stat label="Vendas / compras concluídas" value={sales.length} />
        <Stat label="Transportes" value={transports.length} />
        <Stat
          label="Avaliação"
          value={rating ? `${rating.avg.toFixed(1)} ★` : "—"}
          hint={rating ? `${rating.count} avaliações` : undefined}
        />
      </div>
      {hasWallet(u) && (
        <Card>
          <CardHeader
            title="Carteira digital"
            subtitle={
              u.iban
                ? `IBAN ${maskIban(u.iban.iban)} · ${u.iban.holder}`
                : "Sem IBAN registado (levantamento por QR disponível)"
            }
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(`/admin/wallets?tab=withdrawals`)}
              >
                Ver levantamentos
              </Button>
            }
          />
          <WalletSummary userId={u.id} />
        </Card>
      )}
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "profile", label: "Perfil" },
          { value: "activity", label: "Atividade", count: logs.length },
          { value: "products", label: "Produtos", count: products.length },
          { value: "orders", label: "Pedidos", count: orders.length },
          { value: "sales", label: "Vendas", count: sales.length },
          { value: "transports", label: "Transportes", count: transports.length },
          { value: "reports", label: "Denúncias / tickets", count: tickets.length },
        ]}
      />
      {tab === "profile" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Dados pessoais" />
            <KV
              items={[
                ["Nome", u.name],
                ["Telefone", u.phone],
                ["Email", u.email ?? "—"],
                ["Documento", u.idDocument ?? "—"],
                ["Província", u.place.province],
                ["Município", u.place.municipality],
                ["Comuna", u.place.commune],
                ["Localidade", u.place.locality],
                ["Endereço", u.place.address || "—"],
                ["GPS", `${u.place.lat.toFixed(4)}, ${u.place.lng.toFixed(4)}`],
                ["Partilha de telefone", u.sharePhone ? "Autorizada" : "Não autorizada"],
                ["Última atividade", dateTime(u.lastActiveAt)],
              ]}
            />
          </Card>
          <Card>
            <CardHeader
              title={`Informação de ${ROLE_LABEL[u.role].toLowerCase()}`}
              action={
                u.role === "agent" ? (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setAgentEdit({ zone: u.agent?.zone ?? "", unitId: u.agent?.unitId ?? "" })
                    }
                  >
                    Atribuir zona
                  </Button>
                ) : u.role === "farmer" ? (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setFarmerAgent(u.farmer?.agentId ?? "")}
                  >
                    Alterar agente
                  </Button>
                ) : undefined
              }
            />
            <KV cols={1} items={roleInfo} />
          </Card>
        </div>
      )}
      {tab === "activity" && (
        <Card>
          <ol className="space-y-3">
            {logs.slice(0, 100).map((l) => (
              <li key={l.id} className="text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="muted">{l.action}</Badge>
                  <span className="text-stone-800">{l.description}</span>
                </div>
                <div className="text-[11px] text-stone-400">
                  {dateTime(l.at)} · {userName(db, l.actorId)}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}
      {tab === "products" && (
        <Card padded={false}>
          <Table
            rows={products}
            rowKey={(p) => p.id}
            onRowClick={(p) => navigate(`/admin/products/${p.id}`)}
            columns={[
              {
                key: "p",
                header: "Produto",
                render: (p) => (
                  <div>
                    <b>{p.name}</b> <IdTag id={p.id} />
                  </div>
                ),
              },
              { key: "f", header: "Agricultor", render: (p) => userName(db, p.farmerId) },
              {
                key: "b",
                header: "Publicado por",
                render: (p) => (p.agentId ? `Agente ${p.agentId}` : "Agricultor"),
              },
              {
                key: "s",
                header: "Stock",
                render: (p) => {
                  const s = stockOf(db, p);
                  return `${s.available} disp. · ${s.sold} vend.`;
                },
              },
              {
                key: "st",
                header: "Estado",
                render: (p) => <StatusBadge map={PRODUCT_STATUS} value={productDisplay(db, p)} />,
              },
            ]}
          />
        </Card>
      )}
      {(tab === "orders" || tab === "sales") && (
        <Card padded={false}>
          <Table
            rows={tab === "orders" ? orders : sales}
            rowKey={(o) => o.id}
            onRowClick={(o) => navigate(`/admin/orders/${o.id}`)}
            columns={[
              { key: "o", header: "Pedido", render: (o) => <IdTag id={o.id} /> },
              {
                key: "p",
                header: "Produto",
                render: (o) => db.products.find((p) => p.id === o.productId)?.name,
              },
              { key: "b", header: "Comprador", render: (o) => userName(db, o.buyerId) },
              { key: "f", header: "Agricultor", render: (o) => userName(db, o.farmerId) },
              { key: "v", header: "Valor", render: (o) => kz(orderFinance(db, o).productValue) },
              {
                key: "s",
                header: "Estado",
                render: (o) => <StatusBadge map={ORDER_STATUS} value={o.status} />,
              },
            ]}
          />
        </Card>
      )}
      {tab === "transports" && (
        <Card padded={false}>
          <Table
            rows={transports}
            rowKey={(t) => t.id}
            onRowClick={(t) => navigate(`/admin/transports/${t.id}`)}
            columns={[
              { key: "t", header: "Transporte", render: (t) => <IdTag id={t.id} /> },
              {
                key: "r",
                header: "Rota",
                render: (t) => `${t.origin.label} → ${t.destination.label}`,
              },
              { key: "tr", header: "Transportador", render: (t) => userName(db, t.transporterId) },
              { key: "v", header: "Valor", render: (t) => kz(t.finalAmount) },
              {
                key: "s",
                header: "Estado",
                render: (t) => <StatusBadge map={TRANSPORT_STATUS} value={t.status} />,
              },
            ]}
          />
        </Card>
      )}
      {tab === "reports" && (
        <Card padded={false}>
          <Table
            rows={tickets}
            rowKey={(t) => t.id}
            onRowClick={(t) => navigate(`/admin/support/${t.id}`)}
            columns={[
              { key: "i", header: "Ticket", render: (t) => <IdTag id={t.id} /> },
              { key: "s", header: "Assunto", render: (t) => <b>{t.subject}</b> },
              { key: "c", header: "Categoria", render: (t) => TICKET_CATEGORY[t.category] },
              {
                key: "st",
                header: "Estado",
                render: (t) => <StatusBadge map={TICKET_STATUS} value={t.status} />,
              },
            ]}
          />
        </Card>
      )}

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Editar informações administrativas"
        size="lg"
        footer={
          <Button
            onClick={() => {
              if (!edit) return;
              const r = updateUserAdmin(admin.id, u.id, {
                name: edit.name,
                phone: edit.phone,
                email: edit.email || undefined,
                adminNotes: edit.adminNotes || undefined,
                place: edit.place,
              });
              if (r.ok) setEdit(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        {edit && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Nome">
                <Input
                  value={edit.name}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                />
              </Field>
              <Field label="Telefone">
                <Input
                  value={edit.phone}
                  onChange={(e) => setEdit({ ...edit, phone: e.target.value })}
                />
              </Field>
              <Field label="Email">
                <Input
                  value={edit.email}
                  onChange={(e) => setEdit({ ...edit, email: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Nota administrativa (interna)">
              <Textarea
                value={edit.adminNotes}
                onChange={(e) => setEdit({ ...edit, adminNotes: e.target.value })}
              />
            </Field>
            <LocationPicker value={edit.place} onChange={(place) => setEdit({ ...edit, place })} />
          </div>
        )}
      </Modal>
      <Modal
        open={suspend != null}
        onClose={() => setSuspend(null)}
        title={`Suspender ${u.name}?`}
        footer={
          <Button
            variant="danger"
            disabled={!suspend?.trim()}
            onClick={() => {
              const r = setUserStatus(admin.id, u.id, "suspended", suspend ?? "");
              if (r.ok) setSuspend(null);
            }}
          >
            Suspender conta
          </Button>
        }
      >
        <Field
          label="Motivo"
          required
          hint="O utilizador é notificado e deixa de poder iniciar sessão."
        >
          <Textarea value={suspend ?? ""} onChange={(e) => setSuspend(e.target.value)} />
        </Field>
      </Modal>
      <AgentAssignModal
        open={!!agentEdit}
        value={agentEdit}
        onChange={setAgentEdit}
        onSave={() =>
          agentEdit &&
          assignAgent(admin.id, u.id, agentEdit.zone, agentEdit.unitId || undefined).ok &&
          setAgentEdit(null)
        }
      />
      <Modal
        open={farmerAgent != null}
        onClose={() => setFarmerAgent(null)}
        title="Agente responsável"
        footer={
          <Button
            onClick={() => {
              const r = reassignFarmer(admin.id, u.id, farmerAgent || null);
              if (r.ok) setFarmerAgent(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        <Field label="Agente">
          <Select value={farmerAgent ?? ""} onChange={(e) => setFarmerAgent(e.target.value)}>
            <option value="">Sem agente (uso autónomo)</option>
            {db.users
              .filter((x) => x.role === "agent" && x.verification === "verified")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.id}) — {a.agent?.zone}
                </option>
              ))}
          </Select>
        </Field>
      </Modal>
    </div>
  );
}

function AgentAssignModal({
  open,
  value,
  onChange,
  onSave,
}: {
  open: boolean;
  value: { zone: string; unitId: string } | null;
  onChange: (v: { zone: string; unitId: string } | null) => void;
  onSave: () => void;
}) {
  const db = useDB();
  return (
    <Modal
      open={open}
      onClose={() => onChange(null)}
      title="Atribuir zona e unidade"
      footer={<Button onClick={onSave}>Guardar</Button>}
    >
      {value && (
        <div className="space-y-3">
          <Field label="Zona de atuação">
            <Textarea
              value={value.zone}
              onChange={(e) => onChange({ ...value, zone: e.target.value })}
            />
          </Field>
          <Field label="Unidade">
            <Select
              value={value.unitId}
              onChange={(e) => onChange({ ...value, unitId: e.target.value })}
            >
              <option value="">Sem unidade</option>
              {db.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.id}){u.agentId ? ` — atual: ${userName(db, u.agentId)}` : ""}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
    </Modal>
  );
}

export function AdminFarmers() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [access, setAccess] = useState<"all" | "autonomous" | "assisted">("all");
  const [agent, setAgent] = useState("all");
  const farmers = db.users.filter((u) => u.role === "farmer");
  const list = farmers.filter(
    (f) =>
      (access === "all" || f.farmer?.accessType === access) &&
      (agent === "all" || f.farmer?.agentId === agent) &&
      (!q || `${f.name} ${f.id} ${f.place.locality}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div>
      <PageHeader
        title="Agricultores"
        subtitle="Identifique quem utiliza a plataforma diretamente e quem depende de um agente"
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Agricultores" value={farmers.length} />
        <Stat
          label="Assistidos por agente"
          value={farmers.filter((f) => f.farmer?.accessType === "assisted").length}
          tone="warning"
          icon={<UserCheck className="size-4" />}
        />
        <Stat
          label="Sem smartphone"
          value={farmers.filter((f) => !f.farmer?.hasSmartphone).length}
          icon={<WifiOff className="size-4" />}
        />
        <Stat
          label="Por verificar"
          value={farmers.filter((f) => f.verification === "pending").length}
          tone="warning"
        />
      </div>
      <div className="mb-3 flex flex-col gap-3 md:flex-row">
        <SearchInput value={q} onChange={setQ} className="md:w-80" />
        <Segmented
          value={access}
          onChange={setAccess}
          options={[
            { value: "all", label: "Todos" },
            { value: "autonomous", label: "Autónomos" },
            { value: "assisted", label: "Assistidos" },
          ]}
        />
        <Select value={agent} onChange={(e) => setAgent(e.target.value)} className="md:w-64">
          <option value="all">Todos os agentes</option>
          {db.users
            .filter((u) => u.role === "agent")
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.id})
              </option>
            ))}
        </Select>
      </div>
      <Card padded={false}>
        <Table
          rows={list}
          rowKey={(u) => u.id}
          onRowClick={(u) => navigate(`/admin/users/${u.id}`)}
          columns={[
            { key: "u", header: "Agricultor", render: (u) => <UserCell u={u} /> },
            {
              key: "l",
              header: "Localização",
              render: (u) => (
                <span className="text-stone-600">
                  {u.place.locality}, {u.place.municipality}
                </span>
              ),
            },
            {
              key: "p",
              header: "Telefone",
              render: (u) => <span className="whitespace-nowrap text-stone-600">{u.phone}</span>,
              hideOnMobile: true,
            },
            {
              key: "a",
              header: "Acesso",
              render: (u) =>
                u.farmer?.accessType === "assisted" ? (
                  <Badge tone="warning">Assistido</Badge>
                ) : (
                  <Badge tone="success">Autónomo</Badge>
                ),
            },
            {
              key: "ag",
              header: "Agente",
              render: (u) =>
                u.farmer?.agentId ? (
                  <span className="text-stone-700">
                    {userName(db, u.farmer.agentId)}{" "}
                    <span className="font-mono text-[11px] text-stone-400">{u.farmer.agentId}</span>
                  </span>
                ) : (
                  "—"
                ),
            },
            {
              key: "pr",
              header: "Produtos",
              render: (u) =>
                db.products.filter((p) => p.farmerId === u.id && p.status !== "removed").length,
            },
            {
              key: "v",
              header: "Vendido",
              render: (u) =>
                kzShort(
                  db.orders
                    .filter((o) => o.farmerId === u.id && o.status === "completed")
                    .reduce((s, o) => s + orderFinance(db, o).productValue, 0),
                ),
            },
            {
              key: "o",
              header: "Pedidos",
              render: (u) =>
                db.orders.filter((o) => o.farmerId === u.id && o.status !== "draft").length,
            },
            {
              key: "s",
              header: "Verificação",
              render: (u) => <StatusBadge map={VERIF_MAP} value={u.verification} />,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminAgents({ admin }: { admin: User }) {
  const db = useDB();
  const agents = db.users.filter((u) => u.role === "agent");
  const [create, setCreate] = useState<{
    name: string;
    phone: string;
    email: string;
    idDocument: string;
    place: Place;
    zone: string;
    unitId: string;
    photo?: string;
  } | null>(null);
  const [assign, setAssign] = useState<{ id: string; zone: string; unitId: string } | null>(null);
  return (
    <div>
      <PageHeader
        title="Agentes"
        subtitle="Representantes operacionais da AgroUpp no terreno"
        actions={
          <Button
            icon={<Plus className="size-4" />}
            onClick={() =>
              setCreate({
                name: "",
                phone: "+244 ",
                email: "",
                idDocument: "",
                place: emptyPlace(),
                zone: "",
                unitId: "",
              })
            }
          >
            Criar agente
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {agents.map((a) => {
          const s = agentStats(db, a.id);
          const unit = db.units.find((u) => u.id === a.agent?.unitId);
          const dev = db.devices[a.id];
          return (
            <Card key={a.id}>
              <div className="flex items-start gap-3">
                <Avatar userId={a.id} name={a.name} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-stone-900">{a.name}</span>
                    <StatusBadge map={STATUS_MAP} value={a.status} />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                    <IdTag id={a.id} /> {a.phone}
                  </div>
                </div>
              </div>
              <div className="mt-3 space-y-1 text-[12.5px] text-stone-600">
                <div>
                  <b className="text-stone-800">Zona:</b> {a.agent?.zone}
                </div>
                <div>
                  <b className="text-stone-800">Unidade:</b> {unit ? `${unit.name}` : "—"}
                </div>
                <div>
                  <b className="text-stone-800">Dispositivo:</b>{" "}
                  {dev
                    ? `${dev.online ? "online" : "offline"} · sincronizado ${ago(dev.lastSyncAt)}${dev.queue.filter((x) => x.status !== "synced").length ? ` · ${dev.queue.filter((x) => x.status !== "synced").length} pendente(s)` : ""}`
                    : "—"}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  ["Agricult.", s.farmers.length],
                  ["Publicaç.", s.published.length],
                  ["Pedidos", s.orders.length],
                  ["Vendas", s.completed.length],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-stone-50 py-2">
                    <div className="text-base font-extrabold tabular-nums">{v}</div>
                    <div className="text-[10.5px] text-stone-500">{k}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-lg bg-forest-50 px-3 py-2 text-[12.5px]">
                <span className="text-forest-800">Comissão: {kz(s.commission)}</span>
                <span className="text-stone-500">pendente {kz(s.pendingCommission)}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/admin/users/${a.id}`)}
                >
                  Ver perfil
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setAssign({
                      id: a.id,
                      zone: a.agent?.zone ?? "",
                      unitId: a.agent?.unitId ?? "",
                    })
                  }
                >
                  Atribuir zona
                </Button>
                {a.verification === "pending" && (
                  <Button
                    size="sm"
                    icon={<BadgeCheck className="size-3.5" />}
                    onClick={() => setVerification(admin.id, a.id, "verified")}
                  >
                    Aprovar
                  </Button>
                )}
                {a.status === "suspended" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setUserStatus(admin.id, a.id, "active")}
                  >
                    Ativar
                  </Button>
                ) : (
                  a.status === "active" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-700"
                      onClick={() =>
                        setUserStatus(admin.id, a.id, "suspended", "Suspenso pela administração")
                      }
                    >
                      Suspender
                    </Button>
                  )
                )}
              </div>
            </Card>
          );
        })}
      </div>
      <AgentAssignModal
        open={!!assign}
        value={assign}
        onChange={(v) => setAssign(v ? { ...assign!, ...v } : null)}
        onSave={() =>
          assign &&
          assignAgent(admin.id, assign.id, assign.zone, assign.unitId || undefined).ok &&
          setAssign(null)
        }
      />
      <Modal
        open={!!create}
        onClose={() => setCreate(null)}
        title="Criar agente"
        subtitle="O agente fica verificado e ativo. Palavra-passe inicial: demo1234"
        size="lg"
        footer={
          <Button
            disabled={
              !create?.name.trim() ||
              (create?.phone.replace(/\D/g, "").length ?? 0) < 12 ||
              !create?.zone.trim() ||
              !create?.photo
            }
            onClick={() => {
              if (!create) return;
              const r = createAgent(admin.id, {
                name: create.name,
                phone: create.phone,
                email: create.email || undefined,
                idDocument: create.idDocument || undefined,
                place: create.place,
                zone: create.zone,
                unitId: create.unitId || undefined,
                photo: create.photo,
              });
              if (r.ok) {
                setCreate(null);
                navigate(`/admin/users/${r.value}`);
              }
            }}
          >
            Criar agente
          </Button>
        }
      >
        {create && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Nome completo" required>
                <Input
                  value={create.name}
                  onChange={(e) => setCreate({ ...create, name: e.target.value })}
                />
              </Field>
              <Field label="Telefone" required>
                <Input
                  value={create.phone}
                  onChange={(e) => setCreate({ ...create, phone: e.target.value })}
                />
              </Field>
              <Field label="Email">
                <Input
                  value={create.email}
                  onChange={(e) => setCreate({ ...create, email: e.target.value })}
                />
              </Field>
              <Field label="Documento (BI)">
                <Input
                  value={create.idDocument}
                  onChange={(e) => setCreate({ ...create, idDocument: e.target.value })}
                />
              </Field>
              <Field label="Zona de atuação" required>
                <Input
                  value={create.zone}
                  onChange={(e) => setCreate({ ...create, zone: e.target.value })}
                />
              </Field>
              <Field label="Unidade">
                <Select
                  value={create.unitId}
                  onChange={(e) => setCreate({ ...create, unitId: e.target.value })}
                >
                  <option value="">Sem unidade</option>
                  {db.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div>
              <div className="mb-1.5 text-[13px] font-semibold text-stone-700">
                Fotografia de perfil do agente <span className="text-red-600">*</span>
              </div>
              <SinglePhotoField
                value={create.photo}
                onChange={(photo) => setCreate({ ...create, photo })}
                shape="circle"
                facing="user"
                label="Fotografia de perfil"
                hint="Obrigatória. Usada na identificação do agente perante agricultores e na validação de levantamentos."
                required
              />
            </div>
            <LocationPicker
              value={create.place}
              onChange={(place) => setCreate({ ...create, place })}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminBuyers() {
  const db = useDB();
  const [q, setQ] = useState("");
  const buyers = db.users.filter(
    (u) =>
      u.role === "buyer" && (!q || `${u.name} ${u.id}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div>
      <PageHeader title="Compradores" subtitle="Mercados, retalho, instituições e comerciantes" />
      <SearchInput value={q} onChange={setQ} className="mb-3 md:w-80" />
      <Card padded={false}>
        <Table
          rows={buyers}
          rowKey={(u) => u.id}
          onRowClick={(u) => navigate(`/admin/users/${u.id}`)}
          columns={[
            { key: "u", header: "Comprador", render: (u) => <UserCell u={u} /> },
            { key: "t", header: "Tipo", render: (u) => BUYER_KIND[u.buyer?.kind ?? "individual"] },
            {
              key: "c",
              header: "Empresa / contacto",
              render: (u) => (
                <span className="text-stone-600">
                  {u.buyer?.company ?? "—"} · {u.buyer?.contactPerson}
                </span>
              ),
              hideOnMobile: true,
            },
            {
              key: "l",
              header: "Localização",
              render: (u) => `${u.place.municipality}, ${u.place.province}`,
            },
            {
              key: "o",
              header: "Pedidos",
              render: (u) =>
                db.orders.filter((o) => o.buyerId === u.id && o.status !== "draft").length,
            },
            {
              key: "v",
              header: "Compras concluídas",
              render: (u) =>
                kzShort(
                  db.orders
                    .filter((o) => o.buyerId === u.id && o.status === "completed")
                    .reduce((s, o) => s + orderFinance(db, o).productValue, 0),
                ),
            },
            {
              key: "s",
              header: "Verificação",
              render: (u) => <StatusBadge map={VERIF_MAP} value={u.verification} />,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminTransporters() {
  const db = useDB();
  const [avail, setAvail] = useState<"all" | "yes" | "no">("all");
  const list = db.users.filter(
    (u) =>
      u.role === "transporter" &&
      (avail === "all" || (avail === "yes") === !!u.transporter?.available),
  );
  return (
    <div>
      <PageHeader
        title="Transportadores"
        subtitle="Indivíduos, proprietários de viaturas e empresas de transporte"
      />
      <Chips
        value={avail as never}
        onChange={(v) => setAvail(v as typeof avail)}
        options={[
          { value: "all" as never, label: "Todos" },
          { value: "yes" as never, label: "Disponíveis" },
          { value: "no" as never, label: "Indisponíveis" },
        ]}
      />
      <Card padded={false} className="mt-3">
        <Table
          rows={list}
          rowKey={(u) => u.id}
          onRowClick={(u) => navigate(`/admin/users/${u.id}`)}
          columns={[
            { key: "u", header: "Transportador", render: (u) => <UserCell u={u} /> },
            {
              key: "t",
              header: "Tipo",
              render: (u) => TRANSPORTER_KIND[u.transporter?.kind ?? "individual"],
            },
            {
              key: "v",
              header: "Veículo",
              render: (u) => (
                <span className="text-stone-600">
                  {u.transporter?.vehicleType} · {num(u.transporter?.capacityKg ?? 0)} kg ·{" "}
                  <span className="font-mono text-[11px]">{u.transporter?.plate}</span>
                </span>
              ),
            },
            {
              key: "z",
              header: "Zonas",
              render: (u) => (
                <span className="text-stone-600">{u.transporter?.zones.join(", ")}</span>
              ),
              hideOnMobile: true,
            },
            {
              key: "a",
              header: "Disponibilidade",
              render: (u) =>
                u.transporter?.available ? (
                  <Badge tone="success" dot>
                    Disponível
                  </Badge>
                ) : (
                  <Badge tone="muted" dot>
                    Indisponível
                  </Badge>
                ),
            },
            {
              key: "n",
              header: "Viagens",
              render: (u) =>
                db.transports.filter((t) => t.transporterId === u.id && t.status === "completed")
                  .length,
            },
            {
              key: "r",
              header: "Avaliação",
              render: (u) => {
                const r = transporterRating(db, u.id);
                return r ? `${r.avg.toFixed(1)} ★` : "—";
              },
            },
          ]}
        />
      </Card>
    </div>
  );
}
