import { useState } from "react";
import {
  Bell,
  Camera,
  CheckCheck,
  Landmark,
  Pencil,
  Trash2,
  ClipboardList,
  History,
  KeyRound,
  LifeBuoy,
  MessageSquarePlus,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import type { Order, OrderStatus, TicketCategory, User } from "../data/types";
import { useDB } from "../store/db";
import {
  BUYER_KIND,
  findProduct,
  findUser,
  ORDER_STATUS,
  orderFinance,
  orderNextActor,
  ROLE_LABEL,
  TICKET_CATEGORY,
  TICKET_STATUS,
  TRANSPORTER_KIND,
  userName,
} from "../store/selectors";
import {
  removeIban,
  setIban,
  updateProfilePhoto,
  createTicket,
  markAllNotificationsRead,
  markNotificationRead,
  updateProfile,
  updateRepresentation,
} from "../store/actions";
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
  Segmented,
  Select,
  StatusBadge,
  Table,
  Textarea,
  Toggle,
} from "./ui";
import { LocationPicker } from "./LocationPicker";
import { ChatThread } from "./Chat";
import { ago, dateFull, dateTime, kz } from "../lib/format";
import { SinglePhotoField } from "./PhotoCapture";
import { formatIban } from "../data/seed";
import { hasWallet, isValidIban, maskIban } from "../store/selectors";
import { navigate } from "../lib/router";

// ---------------- Notifications ----------------
export function NotificationsPage({ user }: { user: User }) {
  const db = useDB();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [type, setType] = useState<string>("all");
  const mine = db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.at - a.at);
  const list = mine.filter(
    (n) => (filter === "unread" ? !n.read : true) && (type === "all" || n.type === type),
  );
  const TYPES: Record<string, string> = {
    order: "Pedidos",
    transport: "Transportes",
    chat: "Mensagens",
    product: "Produtos",
    agent: "Agente",
    user: "Utilizadores",
    support: "Apoio",
    payment: "Pagamentos",
    system: "Sistema",
  };
  const present = [...new Set(mine.map((n) => n.type))];
  const toneDot = {
    info: "bg-slate-400",
    success: "bg-leaf-500",
    warning: "bg-amber-500",
    danger: "bg-red-500",
  };
  return (
    <div>
      <PageHeader
        title="Notificações"
        subtitle="Geradas automaticamente pelas ações realizadas na plataforma"
        actions={
          <Button
            variant="outline"
            icon={<CheckCheck className="size-4" />}
            onClick={() => markAllNotificationsRead(user.id)}
          >
            Marcar todas como lidas
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todas", count: mine.length },
            { value: "unread", label: "Não lidas", count: mine.filter((n) => !n.read).length },
          ]}
        />
        <Chips
          value={type as never}
          onChange={(v) => setType(v)}
          options={[
            { value: "all", label: "Todos os tipos" },
            ...present.map((t) => ({ value: t as never, label: TYPES[t] })),
          ]}
        />
      </div>
      <Card padded={false}>
        {list.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={<Bell className="size-5" />} title="Sem notificações" />
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {list.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.link) navigate(n.link);
                }}
                className={cn(
                  "flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-stone-50 sm:px-5",
                  !n.read && "bg-forest-50/40",
                )}
              >
                {n.actorId ? (
                  <span className="relative shrink-0">
                    <Avatar userId={n.actorId} size={36} />
                    {!n.read && (
                      <span
                        className={cn(
                          "absolute -top-0.5 -right-0.5 size-3 rounded-full ring-2 ring-white",
                          toneDot[n.tone ?? "info"],
                        )}
                      />
                    )}
                  </span>
                ) : (
                  <span
                    className={cn(
                      "mt-1.5 size-2.5 shrink-0 rounded-full",
                      n.read ? "bg-stone-200" : toneDot[n.tone ?? "info"],
                    )}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "text-sm",
                        n.read ? "font-semibold text-stone-700" : "font-bold text-stone-900",
                      )}
                    >
                      {n.title}
                    </span>
                    <Badge tone="muted">{TYPES[n.type]}</Badge>
                  </div>
                  <div className="mt-0.5 text-[13px] text-stone-600">{n.body}</div>
                </div>
                <span className="shrink-0 text-xs text-stone-400">{ago(n.at)}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------------- Orders list ----------------
export function OrdersList({
  user,
  statuses,
  title,
  subtitle,
  base,
  emptyText,
}: {
  user: User;
  statuses?: OrderStatus[];
  title: string;
  subtitle?: string;
  base: string;
  emptyText?: string;
}) {
  const db = useDB();
  const [q, setQ] = useState("");
  const [st, setSt] = useState<string>("all");
  const all = (user.role === "admin" ? db.orders : db.orders.filter((o) => visibleTo(db, o, user)))
    .filter((o) => !statuses || statuses.includes(o.status))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const counts: Record<string, number> = {};
  all.forEach((o) => (counts[o.status] = (counts[o.status] ?? 0) + 1));
  const list = all.filter(
    (o) =>
      (st === "all" || o.status === st) &&
      (!q ||
        `${o.id} ${findProduct(db, o.productId)?.name} ${userName(db, o.buyerId)} ${userName(db, o.farmerId)}`
          .toLowerCase()
          .includes(q.toLowerCase())),
  );
  const counterpart = (o: Order) =>
    user.role === "buyer"
      ? userName(db, o.farmerId)
      : user.role === "farmer"
        ? userName(db, o.buyerId)
        : `${userName(db, o.buyerId)} ← ${userName(db, o.farmerId)}`;
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Pesquisar por ID, produto ou interveniente"
          className="lg:w-96"
        />
        <Chips
          value={st as never}
          onChange={(v) => setSt(v)}
          options={[
            { value: "all" as never, label: "Todos", count: all.length },
            ...Object.keys(counts).map((k) => ({
              value: k as never,
              label: ORDER_STATUS[k as OrderStatus].label,
              count: counts[k],
            })),
          ]}
        />
      </div>
      <Card padded={false}>
        <Table
          rows={list}
          rowKey={(o) => o.id}
          onRowClick={(o) => navigate(`${base}/${o.id}`)}
          empty={
            <EmptyState
              icon={<ClipboardList className="size-5" />}
              title="Sem pedidos"
              text={emptyText}
            />
          }
          columns={[
            {
              key: "id",
              header: "Pedido",
              render: (o) => {
                const p = findProduct(db, o.productId);
                return (
                  <div className="flex items-center gap-3">
                    <img src={p?.photos[0]} alt="" className="size-10 rounded-lg object-cover" />
                    <div>
                      <div className="font-bold text-stone-900">{p?.name}</div>
                      <IdTag id={o.id} />
                    </div>
                  </div>
                );
              },
            },
            {
              key: "cp",
              header:
                user.role === "buyer"
                  ? "Agricultor"
                  : user.role === "farmer"
                    ? "Comprador"
                    : "Comprador ← Agricultor",
              render: (o) => <span className="text-stone-700">{counterpart(o)}</span>,
            },
            {
              key: "q",
              header: "Quantidade",
              render: (o) => `${o.agreedQuantity} × ${findProduct(db, o.productId)?.unit}`,
            },
            {
              key: "v",
              header: "Valor",
              render: (o) => (
                <span className="font-semibold tabular-nums">
                  {kz(orderFinance(db, o).productValue)}
                </span>
              ),
            },
            {
              key: "t",
              header: "Transporte",
              render: (o) =>
                o.transportMode === "own" ? (
                  <Badge tone="muted">Próprio</Badge>
                ) : (
                  <Badge tone="brand">AgroUpp</Badge>
                ),
              hideOnMobile: true,
            },
            {
              key: "s",
              header: "Estado",
              render: (o) => {
                const n = orderNextActor(db, o);
                const mine =
                  (n.who === "buyer" && user.role === "buyer") ||
                  (n.who === "farmer" && (user.role === "farmer" || user.role === "agent"));
                return (
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge map={ORDER_STATUS} value={o.status} />
                    {mine && !["completed", "cancelled"].includes(o.status) && (
                      <span className="text-[11px] font-bold text-amber-700">
                        Requer a sua ação
                      </span>
                    )}
                  </div>
                );
              },
            },
            {
              key: "d",
              header: "Atualizado",
              render: (o) => <span className="text-stone-500">{ago(o.updatedAt)}</span>,
              hideOnMobile: true,
            },
          ]}
        />
      </Card>
    </div>
  );
}

function visibleTo(db: ReturnType<typeof useDB>, o: Order, u: User) {
  if (u.role === "buyer") return o.buyerId === u.id;
  if (u.role === "farmer") return o.farmerId === u.id && o.status !== "draft";
  if (u.role === "agent")
    return (
      (o.agentId === u.id || findUser(db, o.farmerId)?.farmer?.agentId === u.id) &&
      o.status !== "draft"
    );
  return false;
}

// ---------------- History ----------------
export function HistoryList({
  user,
  title = "Histórico",
  subtitle,
}: {
  user: User;
  title?: string;
  subtitle?: string;
}) {
  const db = useDB();
  const [q, setQ] = useState("");
  const myOrders = new Set(
    db.orders
      .filter((o) => o.buyerId === user.id || o.farmerId === user.id || o.agentId === user.id)
      .map((o) => o.id),
  );
  const myProducts = new Set(
    db.products.filter((p) => p.farmerId === user.id || p.publishedBy === user.id).map((p) => p.id),
  );
  const myTransports = new Set(
    db.transports
      .filter((t) => t.transporterId === user.id || myOrders.has(t.orderId))
      .map((t) => t.id),
  );
  const logs = db.logs
    .filter(
      (l) =>
        l.actorId === user.id ||
        l.refs.userId === user.id ||
        (l.refs.orderId && myOrders.has(l.refs.orderId)) ||
        (l.refs.productId && myProducts.has(l.refs.productId)) ||
        (l.refs.transportId && myTransports.has(l.refs.transportId)),
    )
    .filter((l) => !q || `${l.description} ${l.action}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.at - a.at);
  return (
    <div>
      <PageHeader
        title={title}
        subtitle={
          subtitle ?? "Registo de todas as ações sobre os seus produtos, pedidos e transportes"
        }
      />
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Pesquisar no histórico"
        className="mb-3 sm:w-96"
      />
      <Card>
        {logs.length === 0 ? (
          <EmptyState icon={<History className="size-5" />} title="Sem registos" />
        ) : (
          <ol className="relative space-y-4 border-l-2 border-stone-200 pl-5">
            {logs.slice(0, 200).map((l) => (
              <li key={l.id} className="relative">
                <span className="absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-white bg-forest-600 ring-1 ring-forest-200" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-bold text-stone-900">{l.action}</span>
                  {l.refs.orderId && <IdTag id={l.refs.orderId} />}
                  {l.refs.productId && <IdTag id={l.refs.productId} />}
                </div>
                <div className="text-[13px] text-stone-700">{l.description}</div>
                <div className="text-[11px] text-stone-400">
                  {dateTime(l.at)} · por {userName(db, l.actorId)} ({l.actorId})
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

// ---------------- Support (user side) ----------------
export function SupportPage({ user }: { user: User }) {
  const db = useDB();
  const mine = db.tickets
    .filter((t) => t.userId === user.id)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const [sel, setSel] = useState<string | undefined>(mine[0]?.id);
  const [form, setForm] = useState<{
    subject: string;
    category: TicketCategory;
    orderId: string;
    message: string;
  } | null>(null);
  const myOrders = db.orders.filter(
    (o) =>
      o.buyerId === user.id ||
      o.farmerId === user.id ||
      o.agentId === user.id ||
      db.transports.find((t) => t.id === o.transportId)?.transporterId === user.id,
  );
  const ticket = db.tickets.find((t) => t.id === sel);
  return (
    <div>
      <PageHeader
        title="Apoio AgroUpp"
        subtitle="Abra um pedido de apoio associado a um pedido, produto ou à sua conta"
        actions={
          <Button
            icon={<MessageSquarePlus className="size-4" />}
            onClick={() => setForm({ subject: "", category: "order", orderId: "", message: "" })}
          >
            Novo pedido de apoio
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Card padded={false}>
          {mine.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={<LifeBuoy className="size-5" />} title="Sem pedidos de apoio" />
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {mine.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSel(t.id)}
                  className={cn(
                    "block w-full px-4 py-3 text-left hover:bg-stone-50",
                    sel === t.id && "bg-forest-50/70",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <IdTag id={t.id} />
                    <StatusBadge map={TICKET_STATUS} value={t.status} />
                  </div>
                  <div className="mt-1 text-[13px] font-semibold text-stone-900">{t.subject}</div>
                  <div className="text-xs text-stone-500">
                    {TICKET_CATEGORY[t.category]} · {ago(t.updatedAt)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
        <div>
          {ticket ? (
            <div className="space-y-3">
              <Card>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold">{ticket.subject}</h2>
                  <StatusBadge map={TICKET_STATUS} value={ticket.status} />
                </div>
                <div className="mt-1 text-xs text-stone-500">
                  {ticket.id} · {TICKET_CATEGORY[ticket.category]}
                  {ticket.orderId && ` · Pedido ${ticket.orderId}`} · aberto{" "}
                  {dateFull(ticket.createdAt)}
                </div>
              </Card>
              <ChatThread
                convId={ticket.conversationId}
                user={user}
                height="h-[480px]"
                hideHeader
              />
            </div>
          ) : (
            <EmptyState
              icon={<LifeBuoy className="size-5" />}
              title="Selecione ou abra um pedido de apoio"
              text="A equipa AgroUpp responde pelo chat. Em caso de urgência ligue para a linha de apoio (demo): +244 900 000 000."
            />
          )}
        </div>
      </div>
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title="Novo pedido de apoio"
        footer={
          <Button
            disabled={!form?.subject.trim() || !form?.message.trim()}
            onClick={() => {
              if (!form) return;
              const r = createTicket(user.id, {
                userId: user.id,
                subject: form.subject,
                category: form.category,
                priority: form.category === "report" ? "urgent" : "medium",
                orderId: form.orderId || undefined,
                message: form.message,
              });
              if (r.ok) {
                setForm(null);
                setSel(r.value);
              }
            }}
          >
            Enviar
          </Button>
        }
      >
        {form && (
          <div className="space-y-3">
            <Field label="Categoria">
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as TicketCategory })}
              >
                {Object.entries(TICKET_CATEGORY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pedido associado (opcional)">
              <Select
                value={form.orderId}
                onChange={(e) => setForm({ ...form, orderId: e.target.value })}
              >
                <option value="">Nenhum</option>
                {myOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {findProduct(db, o.productId)?.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assunto" required>
              <Input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </Field>
            <Field label="Descrição" required>
              <Textarea
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------- Profile ----------------
export function ProfilePage({ user }: { user: User }) {
  const db = useDB();
  const [edit, setEdit] = useState<User | null>(null);
  const [pw, setPw] = useState<{ current: string; next: string } | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const agent = findUser(db, user.farmer?.agentId);
  const unit = db.units.find((u) => u.id === user.agent?.unitId);
  const roleItems: [string, React.ReactNode][] =
    user.role === "farmer" && user.farmer
      ? [
          [
            "Tipo de utilização",
            user.farmer.accessType === "assisted" ? "Assistida (com agente)" : "Autónoma",
          ],
          ["Localização da lavra", user.farmer.farmLocation],
          ["Área cultivada", user.farmer.farmArea],
          ["Culturas", user.farmer.crops.join(", ")],
          ["Smartphone / internet", user.farmer.hasSmartphone ? "Sim" : "Não"],
          ["Agente responsável", agent ? `${agent.name} (${agent.id})` : "—"],
        ]
      : user.role === "buyer" && user.buyer
        ? [
            ["Tipo de comprador", BUYER_KIND[user.buyer.kind]],
            ["Empresa / instituição", user.buyer.company ?? "—"],
            ["Pessoa de contacto", user.buyer.contactPerson ?? "—"],
            ["NIF", user.buyer.nif ?? "—"],
            ["Interesses", user.buyer.interests.join(", ")],
          ]
        : user.role === "transporter" && user.transporter
          ? [
              ["Tipo", TRANSPORTER_KIND[user.transporter.kind]],
              ["Empresa", user.transporter.company ?? "—"],
              ["Veículo", user.transporter.vehicleType],
              ["Capacidade", `${user.transporter.capacityKg.toLocaleString("pt-PT")} kg`],
              ["Matrícula", user.transporter.plate],
              ["Documentação", user.transporter.documents.join(", ")],
              ["Zonas de atuação", user.transporter.zones.join(", ")],
            ]
          : user.role === "agent" && user.agent
            ? [
                ["Zona de atuação", user.agent.zone],
                ["Unidade", unit ? `${unit.name} (${unit.id})` : "—"],
                ["Documento", user.idDocument ?? "—"],
                [
                  "Agricultores representados",
                  String(db.users.filter((u) => u.farmer?.agentId === user.id).length),
                ],
              ]
            : [];
  return (
    <div className="space-y-4">
      <PageHeader
        title="Perfil"
        subtitle="Os seus dados pessoais não são apresentados publicamente sem autorização"
        actions={
          <Button variant="outline" onClick={() => setEdit(structuredClone(user))}>
            Editar perfil
          </Button>
        }
      />
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => setPhotoOpen(true)}
            className="group relative w-fit shrink-0 rounded-full"
            aria-label="Alterar fotografia de perfil"
          >
            <Avatar userId={user.id} name={user.name} photo={user.photo} size={84} />
            <span className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full bg-forest-800 text-white ring-4 ring-white transition group-hover:bg-forest-900">
              <Camera className="size-4" />
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-stone-900">{user.name}</h2>
              {user.verification === "verified" ? (
                <Badge tone="success">
                  <ShieldCheck className="size-3" /> Verificado
                </Badge>
              ) : (
                <Badge tone="warning">Verificação pendente</Badge>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-stone-500">
              <IdTag id={user.id} copy /> {ROLE_LABEL[user.role]} · membro desde{" "}
              {dateFull(user.createdAt)}
            </div>
          </div>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Contacto e localização" />
          <KV
            items={[
              ["Telefone", user.phone],
              ["Email", user.email ?? "Não indicado"],
              ["Província", user.place.province],
              ["Município", user.place.municipality],
              ["Comuna", user.place.commune],
              ["Aldeia / bairro", user.place.locality],
              ["Endereço", user.place.address || "—"],
              ["GPS", `${user.place.lat.toFixed(4)}, ${user.place.lng.toFixed(4)}`],
            ]}
          />
          <div className="mt-4 border-t border-stone-100 pt-4">
            <Toggle
              checked={user.sharePhone}
              onChange={(v) =>
                updateProfile(user.id, { sharePhone: v }, "Preferência de privacidade atualizada.")
              }
              label="Partilhar telefone após pedido aceite"
              description="Se desativado, os outros utilizadores só o contactam pelo chat."
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={`Informação de ${ROLE_LABEL[user.role].toLowerCase()}`} />
          <KV cols={1} items={roleItems} />
        </Card>
      </div>
      {hasWallet(user) && <IbanCard target={user} actor={user} />}
      {user.role === "farmer" && user.farmer && <RepresentationCard user={user} />}
      <ProfilePhotoModal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        target={user}
        actor={user}
      />
      <Card>
        <CardHeader title="Segurança" icon={<KeyRound className="size-4" />} />
        <Button variant="outline" onClick={() => setPw({ current: "", next: "" })}>
          Alterar palavra-passe
        </Button>
      </Card>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Editar perfil"
        size="lg"
        footer={
          <Button
            onClick={() => {
              if (!edit) return;
              const r = updateProfile(user.id, {
                name: edit.name,
                phone: edit.phone,
                email: edit.email,
                place: edit.place,
                buyer: edit.buyer,
                transporter: edit.transporter,
                farmer: edit.farmer,
              });
              if (r.ok) setEdit(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        {edit && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar userId={edit.id} name={edit.name} size={56} />
              <Button
                size="sm"
                variant="outline"
                icon={<Camera className="size-4" />}
                onClick={() => {
                  setEdit(null);
                  setPhotoOpen(true);
                }}
              >
                Alterar fotografia
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Nome completo">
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
              <Field label="Email (opcional)">
                <Input
                  value={edit.email ?? ""}
                  onChange={(e) => setEdit({ ...edit, email: e.target.value })}
                />
              </Field>
            </div>
            {edit.farmer && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Localização da lavra">
                  <Input
                    value={edit.farmer.farmLocation}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        farmer: { ...edit.farmer!, farmLocation: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label="Área cultivada">
                  <Input
                    value={edit.farmer.farmArea}
                    onChange={(e) =>
                      setEdit({ ...edit, farmer: { ...edit.farmer!, farmArea: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Culturas (separadas por vírgula)" className="sm:col-span-2">
                  <Input
                    value={edit.farmer.crops.join(", ")}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        farmer: {
                          ...edit.farmer!,
                          crops: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                      })
                    }
                  />
                </Field>
              </div>
            )}
            {edit.buyer && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Empresa / instituição">
                  <Input
                    value={edit.buyer.company ?? ""}
                    onChange={(e) =>
                      setEdit({ ...edit, buyer: { ...edit.buyer!, company: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Pessoa de contacto">
                  <Input
                    value={edit.buyer.contactPerson ?? ""}
                    onChange={(e) =>
                      setEdit({ ...edit, buyer: { ...edit.buyer!, contactPerson: e.target.value } })
                    }
                  />
                </Field>
              </div>
            )}
            {edit.transporter && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Veículo">
                  <Input
                    value={edit.transporter.vehicleType}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        transporter: { ...edit.transporter!, vehicleType: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label="Capacidade (kg)">
                  <Input
                    type="number"
                    value={edit.transporter.capacityKg}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        transporter: { ...edit.transporter!, capacityKg: Number(e.target.value) },
                      })
                    }
                  />
                </Field>
                <Field label="Matrícula">
                  <Input
                    value={edit.transporter.plate}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        transporter: { ...edit.transporter!, plate: e.target.value },
                      })
                    }
                  />
                </Field>
              </div>
            )}
            <LocationPicker value={edit.place} onChange={(place) => setEdit({ ...edit, place })} />
          </div>
        )}
      </Modal>
      <Modal
        open={!!pw}
        onClose={() => setPw(null)}
        title="Alterar palavra-passe"
        footer={
          <Button
            disabled={!pw || pw.next.length < 6}
            onClick={() => {
              if (!pw) return;
              if (pw.current !== user.password) return alert("Palavra-passe atual incorreta.");
              const r = updateProfile(user.id, { password: pw.next }, "Palavra-passe alterada.");
              if (r.ok) setPw(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        {pw && (
          <div className="space-y-3">
            <Field label="Palavra-passe atual">
              <Input
                type="password"
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
              />
            </Field>
            <Field label="Nova palavra-passe" hint="Mínimo 6 caracteres">
              <Input
                type="password"
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function RepresentationCard({ user }: { user: User }) {
  const db = useDB();
  const agent = findUser(db, user.farmer?.agentId);
  const [revoke, setRevoke] = useState(false);
  if (!user.farmer) return null;
  const r = user.farmer.representation;
  return (
    <Card>
      <CardHeader
        title="Permissões de representação"
        subtitle="Controle o que o agente AgroUpp pode fazer em seu nome"
        icon={<UserCheck className="size-4" />}
      />
      {agent ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-forest-50 p-3">
            <Avatar userId={agent.id} name={agent.name} size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-stone-900">
                {agent.name} <IdTag id={agent.id} />
              </div>
              <div className="text-xs text-stone-600">
                Agente AgroUpp · {agent.agent?.zone} · consentimento: {r.consentMethod ?? "—"}{" "}
                {r.consentAt ? `(${dateFull(r.consentAt)})` : ""}
              </div>
            </div>
            <a
              href={`tel:${agent.phone.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-forest-800 px-3 py-2 text-xs font-semibold text-white"
            >
              <Phone className="size-3.5" /> {agent.phone}
            </a>
          </div>
          <Toggle
            checked={r.allowPublish}
            onChange={(v) => updateRepresentation(user.id, { allowPublish: v })}
            label="Publicar e atualizar produtos em meu nome"
            description="O agente fotografa e regista os produtos. As publicações pertencem-lhe."
          />
          <Toggle
            checked={r.allowNegotiationRelay}
            onChange={(v) => updateRepresentation(user.id, { allowNegotiationRelay: v })}
            label="Registar as minhas decisões comunicadas por telefone ou visita"
            description="O agente regista confirmações, rejeições e contrapropostas que eu comunicar."
          />
          <Toggle
            checked={r.allowPhoneShare}
            onChange={(v) => updateRepresentation(user.id, { allowPhoneShare: v })}
            label="Partilhar o meu telefone com compradores após pedido aceite"
          />
          <Button
            variant="ghost"
            className="text-red-700 hover:bg-red-50"
            onClick={() => setRevoke(true)}
          >
            Terminar representação e passar a modo autónomo
          </Button>
        </div>
      ) : (
        <Alert tone="info">
          Utiliza a plataforma de forma autónoma. Se precisar de apoio presencial, um agente AgroUpp
          pode representá-lo — contacte o apoio.
        </Alert>
      )}
      <Modal
        open={revoke}
        onClose={() => setRevoke(false)}
        title="Terminar representação?"
        footer={
          <Button
            variant="danger"
            onClick={() => {
              updateRepresentation(user.id, "revoke");
              setRevoke(false);
            }}
          >
            Terminar representação
          </Button>
        }
      >
        <p className="text-sm text-stone-700">
          O agente deixa de poder publicar ou registar decisões em seu nome. As publicações
          existentes continuam a pertencer-lhe.
        </p>
      </Modal>
    </Card>
  );
}

/** Profile photo replacement: camera or gallery, preview, confirm. Reflected everywhere via Avatar userId. */
export function ProfilePhotoModal({
  open,
  onClose,
  target,
  actor,
}: {
  open: boolean;
  onClose: () => void;
  target: User;
  actor: User;
}) {
  const [photo, setPhoto] = useState<string | undefined>();
  const close = () => {
    setPhoto(undefined);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title="Fotografia de perfil"
      subtitle={
        actor.id === target.id
          ? "Aparece no perfil, nas conversas, pedidos e avaliações"
          : `Atualizar a fotografia de ${target.name}`
      }
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancelar
          </Button>
          <Button
            disabled={!photo}
            onClick={() => {
              const r = updateProfilePhoto(actor.id, target.id, photo!);
              if (r.ok) close();
            }}
          >
            Guardar fotografia
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!photo && target.photo && (
          <div className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 text-[13px] text-stone-600">
            <Avatar userId={target.id} size={44} /> Fotografia atual. Tire uma nova ou escolha outra
            da galeria.
          </div>
        )}
        <SinglePhotoField
          value={photo}
          onChange={setPhoto}
          shape="circle"
          facing="user"
          label="Nova fotografia"
          cameraTitle="Tirar fotografia de perfil"
          hint="Rosto visível, de frente e com boa luz."
          required
        />
      </div>
    </Modal>
  );
}

/** Optional IBAN for farmers and transporters. Withdrawal by QR remains available without it. */
export function IbanCard({ target, actor }: { target: User; actor: User }) {
  const [form, setForm] = useState<{ iban: string; holder: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [show, setShow] = useState(false);
  const iban = target.iban;
  const clean = form?.iban.replace(/\s/g, "").toUpperCase() ?? "";
  return (
    <Card>
      <CardHeader
        title="Conta bancária (IBAN)"
        subtitle="Opcional · usada nas transferências da carteira"
        icon={<Landmark className="size-4" />}
        action={
          <Button
            size="sm"
            variant={iban ? "outline" : "primary"}
            icon={iban ? <Pencil className="size-3.5" /> : <Landmark className="size-3.5" />}
            onClick={() =>
              setForm({
                iban: iban ? formatIban(iban.iban) : "",
                holder: iban?.holder ?? target.name,
              })
            }
          >
            {iban ? "Substituir" : "Registar IBAN"}
          </Button>
        }
      />
      {iban ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
          <div className="min-w-0">
            <div className="font-mono text-[15px] font-bold tracking-wide text-stone-900">
              {show ? formatIban(iban.iban) : maskIban(iban.iban)}
            </div>
            <div className="text-[12px] text-stone-500">
              Titular: {iban.holder} · atualizado {dateFull(iban.updatedAt)}
            </div>
          </div>
          <div className="flex gap-1.5">
            <Button size="xs" variant="ghost" onClick={() => setShow((v) => !v)}>
              {show ? "Ocultar" : "Mostrar"}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              className="text-red-700"
              icon={<Trash2 className="size-3.5" />}
              onClick={() => setConfirmRemove(true)}
            >
              Remover
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-stone-600">
          Sem IBAN registado. Pode sempre levantar o dinheiro presencialmente com código QR, ou
          indicar um IBAN no momento da transferência.
        </p>
      )}
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={iban ? "Substituir IBAN" : "Registar IBAN"}
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)}>
              Cancelar
            </Button>
            <Button
              disabled={!form || !isValidIban(clean) || form.holder.trim().length < 3}
              onClick={() => {
                if (!form) return;
                const r = setIban(actor.id, target.id, clean, form.holder);
                if (r.ok) setForm(null);
              }}
            >
              Guardar IBAN
            </Button>
          </>
        }
      >
        {form && (
          <div className="space-y-3">
            <Field
              label="IBAN"
              required
              error={
                form.iban && !isValidIban(clean)
                  ? "Formato angolano: AO06 seguido de 21 dígitos (25 caracteres)"
                  : undefined
              }
              hint="Ex.: AO06 0040 0000 1234 5678 9012 3"
            >
              <Input
                value={form.iban}
                onChange={(e) =>
                  setForm({
                    ...form,
                    iban: formatIban(e.target.value.replace(/[^0-9a-z]/gi, "").slice(0, 25)),
                  })
                }
                className="font-mono tracking-wide"
                placeholder="AO06 0000 0000 0000 0000 0000 0"
                inputMode="text"
              />
            </Field>
            <Field label="Titular da conta" required>
              <Input
                value={form.holder}
                onChange={(e) => setForm({ ...form, holder: e.target.value })}
              />
            </Field>
            <p className="text-[12px] text-stone-500">
              Os dados bancários são protegidos: a administração só os consulta com registo de
              auditoria.
            </p>
          </div>
        )}
      </Modal>
      <Modal
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title="Remover IBAN?"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmRemove(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const r = removeIban(actor.id, target.id);
                if (r.ok) setConfirmRemove(false);
              }}
            >
              Remover
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-stone-600">
          Não é possível remover um IBAN associado a uma transferência em curso.
        </p>
      </Modal>
    </Card>
  );
}
