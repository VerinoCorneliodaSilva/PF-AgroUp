import { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  ClipboardList,
  Cloud,
  CloudOff,
  Coins,
  FileEdit,
  Handshake,
  MapPin,
  Package,
  PackagePlus,
  Phone,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sprout,
  Trash2,
  Truck,
  UserPlus,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import type { Place, User } from "../data/types";
import { useDB } from "../store/db";
import {
  agentStats,
  ACTIVE_TRIP,
  lastMonths,
  monthKey,
  NEGOTIATION_STATUSES,
  orderFinance,
  ORDER_STATUS,
  ordersFor,
  PAYMENT_STATUS,
  productDisplay,
  representedFarmers,
  transportsFor,
  userName,
} from "../store/selectors";
import {
  CHANNEL_LABEL,
  deleteDraftLocal,
  discardOffline,
  queueOffline,
  registerFarmer,
  requestFarmerConfirmation,
  resolveRequest,
  setDeviceOnline,
  setFailNextSync,
  syncDevice,
  updateFarmerInfo,
  type FarmerRegistration,
} from "../store/actions";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  EmptyState,
  Field,
  IdTag,
  Input,
  KV,
  ListRow,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  Stat,
  StatusBadge,
  Table,
  Textarea,
  Toggle,
} from "../components/ui";
import { emptyPlace, LocationPicker } from "../components/LocationPicker";
import { SinglePhotoField } from "../components/PhotoCapture";
import { ProductCard, PublishWizard } from "../components/Products";
import { IbanCard, OrdersList, ProfilePhotoModal } from "../components/Common";
import { WalletPage, WalletSummary } from "../components/Wallet";
import { AgentWithdrawals } from "./AgentWithdrawals";
import { ChatView } from "../components/Chat";
import { TransportCard } from "../components/Logistics";
import { MapView } from "../components/MapView";
import { ago, dateFull, dateTime, kz } from "../lib/format";
import { Link, navigate, useQuery } from "../lib/router";

export function AgentDashboard({ user }: { user: User }) {
  const db = useDB();
  const s = agentStats(db, user.id);
  const dev = db.devices[user.id];
  const pending = dev?.queue.filter((q) => q.status !== "synced") ?? [];
  const requests = db.requests.filter((r) => r.agentId === user.id && r.status === "open");
  const orders = ordersFor(db, user);
  const attention = orders.filter(
    (o) =>
      ["awaiting_farmer", "negotiating", "awaiting_confirmation"].includes(o.status) ||
      (o.transportMode === "own" && o.status === "confirmed"),
  );
  const unit = db.units.find((u) => u.id === user.agent?.unitId);
  const products = db.products.filter(
    (p) => s.farmers.some((f) => f.id === p.farmerId) && p.status !== "removed",
  );
  const transports = transportsFor(db, user).filter((t) => ACTIVE_TRIP.includes(t.status));
  const logs = db.logs
    .filter((l) => l.actorId === user.id)
    .sort((a, b) => b.at - a.at)
    .slice(0, 6);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Agente ${user.id}`}
        title={`Olá, ${user.name.split(" ")[0]}`}
        subtitle={`${user.agent?.zone}${unit ? ` · ${unit.name}` : ""}`}
        actions={
          <Button
            icon={<PackagePlus className="size-4" />}
            onClick={() => navigate("/agent/publish")}
          >
            Publicar produto
          </Button>
        }
      />
      <Card className={cn(dev && !dev.online && "border-amber-300 bg-amber-50")}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span
            className={cn(
              "inline-flex size-10 items-center justify-center rounded-xl",
              dev?.online ? "bg-leaf-100 text-leaf-700" : "bg-amber-200 text-amber-800",
            )}
          >
            {dev?.online ? <Cloud className="size-5" /> : <CloudOff className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">
              {dev?.online ? "Ligado" : "Modo offline"} ·{" "}
              {pending.length ? `${pending.length} item(ns) por sincronizar` : "tudo sincronizado"}
            </div>
            <div className="text-xs text-stone-500">
              Última sincronização: {dev ? dateTime(dev.lastSyncAt) : "—"}
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("/agent/sync")}>
              Detalhes
            </Button>
            <Button
              size="sm"
              icon={<RefreshCw className="size-3.5" />}
              disabled={!dev?.online}
              onClick={() => syncDevice(user.id)}
            >
              Sincronizar
            </Button>
          </div>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Agricultores representados"
          value={s.farmers.length}
          icon={<Sprout className="size-4" />}
          tone="brand"
          onClick={() => navigate("/agent/farmers")}
        />
        <Stat
          label="Produtos publicados"
          value={products.length}
          hint={`${s.published.length} publicados por si`}
          icon={<Package className="size-4" />}
          onClick={() => navigate("/agent/products")}
        />
        <Stat
          label="Publicações pendentes"
          value={requests.length + pending.filter((p) => p.kind === "publish_product").length}
          hint="Pedidos dos agricultores + offline"
          icon={<PackagePlus className="size-4" />}
          tone="warning"
        />
        <Stat
          label="Pedidos ativos"
          value={s.active.length}
          icon={<ClipboardList className="size-4" />}
          onClick={() => navigate("/agent/orders")}
        />
        <Stat
          label="Negociações em curso"
          value={orders.filter((o) => NEGOTIATION_STATUSES.includes(o.status)).length}
          icon={<Handshake className="size-4" />}
          onClick={() => navigate("/agent/negotiations")}
        />
        <Stat
          label="Vendas concluídas"
          value={s.completed.length}
          hint={kz(s.volume)}
          icon={<CheckCircle2 className="size-4" />}
          tone="success"
        />
        <Stat
          label="Transportes ativos"
          value={transports.length}
          icon={<Truck className="size-4" />}
          onClick={() => navigate("/agent/transports")}
        />
        <Stat
          label="Comissões"
          value={kz(s.commission)}
          hint={`${kz(s.pendingCommission)} pendente`}
          icon={<Coins className="size-4" />}
          onClick={() => navigate("/agent/commissions")}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader
              title="Requer atenção"
              subtitle="Pedidos dos agricultores que representa"
              icon={<AlertTriangle className="size-4" />}
            />
          </div>
          {attention.length === 0 ? (
            <div className="px-5 pb-5 text-sm text-stone-500">Nada pendente.</div>
          ) : (
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {attention.map((o) => {
                const late =
                  o.status === "awaiting_farmer" &&
                  Date.now() - o.createdAt > db.settings.negotiation.agentEscalationHours * 3600e3;
                return (
                  <ListRow key={o.id} onClick={() => navigate(`/agent/orders/${o.id}`)}>
                    <img
                      src={db.products.find((p) => p.id === o.productId)?.photos[0]}
                      alt=""
                      className="size-10 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                        <b>{userName(db, o.farmerId)}</b> ← {userName(db, o.buyerId)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                        <IdTag id={o.id} /> {ago(o.createdAt)}
                        {late && <Badge tone="danger">Agricultor sem resposta</Badge>}
                      </div>
                    </div>
                    <StatusBadge map={ORDER_STATUS} value={o.status} />
                  </ListRow>
                );
              })}
            </div>
          )}
        </Card>
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader
              title="Solicitações dos agricultores"
              subtitle="Publicações e visitas pedidas"
              icon={<Bell className="size-4" />}
            />
          </div>
          {requests.length === 0 ? (
            <div className="px-5 pb-5 text-sm text-stone-500">Sem solicitações abertas.</div>
          ) : (
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {requests.map((r) => (
                <div key={r.id} className="px-4 py-3 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[13px]">
                      <Avatar userId={r.farmerId} name={userName(db, r.farmerId)} size={26} />
                      <b>{userName(db, r.farmerId)}</b>
                      <IdTag id={r.farmerId} />
                    </div>
                    <Badge tone="info">
                      {r.kind === "publish"
                        ? "Publicação"
                        : r.kind === "visit"
                          ? "Visita"
                          : "Atualização"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[13px] text-stone-700">{r.text}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      size="xs"
                      onClick={() => navigate(`/agent/publish?farmer=${r.farmerId}&req=${r.id}`)}
                    >
                      Publicar agora
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => resolveRequest(user.id, r.id, "done")}
                    >
                      Marcar tratado
                    </Button>
                    <span className="ml-auto text-[11px] text-stone-400">{ago(r.at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <Card>
        <CardHeader title="A sua atividade recente" />
        <ol className="space-y-2.5">
          {logs.map((l) => (
            <li key={l.id} className="text-[13px]">
              <span className="text-stone-800">{l.description}</span>
              <span className="ml-2 text-[11px] text-stone-400">{ago(l.at)}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

export function AgentFarmers({ user }: { user: User }) {
  const db = useDB();
  const [q, setQ] = useState("");
  const farmers = representedFarmers(db, user.id).filter(
    (f) =>
      !q ||
      `${f.name} ${f.id} ${f.phone} ${f.place.locality}`.toLowerCase().includes(q.toLowerCase()),
  );
  const offline = (db.devices[user.id]?.queue ?? []).filter(
    (x) => x.kind === "register_farmer" && x.status !== "synced",
  );
  return (
    <div>
      <PageHeader
        title="Agricultores representados"
        subtitle="Pesquise pelo nome, telefone ou ID (ex.: AGR-000145)"
        actions={
          <Button
            icon={<UserPlus className="size-4" />}
            onClick={() => navigate("/agent/register-farmer")}
          >
            Registar agricultor
          </Button>
        }
      />
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Nome, ID, telefone ou aldeia"
        className="mb-4 sm:w-96"
      />
      {offline.length > 0 && (
        <Alert
          tone="warning"
          title={`${offline.length} registo(s) guardado(s) offline`}
          action={
            <Button size="sm" variant="outline" onClick={() => navigate("/agent/sync")}>
              Sincronizar
            </Button>
          }
        >
          {offline.map((o) => o.payload.data.name).join(", ")} — o ID será atribuído na
          sincronização.
        </Alert>
      )}
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {farmers.map((f) => {
          const prods = db.products.filter((p) => p.farmerId === f.id && p.status !== "removed");
          const active = db.orders.filter(
            (o) =>
              o.farmerId === f.id &&
              [
                "awaiting_farmer",
                "accepted",
                "negotiating",
                "awaiting_confirmation",
                "confirmed",
                "awaiting_transport",
                "pickup",
                "in_transit",
                "delivered",
              ].includes(o.status),
          );
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => navigate(`/agent/farmers/${f.id}`)}
              className="rounded-xl border border-stone-200 bg-white p-4 text-left transition hover:border-forest-300 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <Avatar userId={f.id} name={f.name} photo={f.photo} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-stone-900">{f.name}</span>
                    {f.verification !== "verified" && <Badge tone="warning">Em verificação</Badge>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500">
                    <IdTag id={f.id} />{" "}
                    {f.farmer?.hasSmartphone ? (
                      <Smartphone className="size-3.5" />
                    ) : (
                      <WifiOff className="size-3.5" />
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-3 space-y-1 text-[12.5px] text-stone-600">
                <div className="flex items-center gap-1.5">
                  <MapPin className="size-3.5" /> {f.place.locality}, {f.place.municipality}
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="size-3.5" /> {f.phone}
                </div>
                <div>Culturas: {f.farmer?.crops.join(", ")}</div>
              </div>
              <div className="mt-3 flex gap-2 text-xs">
                <Badge tone="brand">{prods.length} produto(s)</Badge>
                <Badge tone={active.length ? "warning" : "muted"}>
                  {active.length} pedido(s) ativo(s)
                </Badge>
              </div>
            </button>
          );
        })}
      </div>
      {farmers.length === 0 && <EmptyState title="Nenhum agricultor encontrado" />}
    </div>
  );
}

export function AgentFarmerDetail({ user, farmerId }: { user: User; farmerId: string }) {
  const db = useDB();
  const f = db.users.find((u) => u.id === farmerId);
  const [tab, setTab] = useState("products");
  const [edit, setEdit] = useState<{
    phone: string;
    place: Place;
    farmLocation: string;
    farmArea: string;
    crops: string;
    hasSmartphone: boolean;
  } | null>(null);
  const [confirmReq, setConfirmReq] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  if (!f || f.farmer?.agentId !== user.id)
    return <Alert tone="danger">Este agricultor não é representado por si.</Alert>;
  const products = db.products.filter((p) => p.farmerId === f.id);
  const orders = db.orders
    .filter((o) => o.farmerId === f.id && o.status !== "draft")
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const sales = orders.filter((o) => o.status === "completed");
  const contacts = db.logs
    .filter((l) => l.refs.userId === f.id && l.actorId === user.id)
    .sort((a, b) => b.at - a.at);
  const r = f.farmer.representation;
  return (
    <div className="space-y-4">
      <Link
        to="/agent/farmers"
        className="text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        ← Agricultores
      </Link>
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar userId={f.id} name={f.name} photo={f.photo} size={60} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold">{f.name}</h1>
              {f.verification === "verified" ? (
                <Badge tone="success">Verificado</Badge>
              ) : (
                <Badge tone="warning">Em verificação</Badge>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-stone-500">
              <IdTag id={f.id} copy /> {f.place.locality}, {f.place.commune}, {f.place.municipality}{" "}
              · {f.farmer.hasSmartphone ? "tem smartphone" : "sem acesso digital"}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${f.phone.replace(/\s/g, "")}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-forest-800 px-4 text-sm font-semibold text-white hover:bg-forest-900"
            >
              <Phone className="size-4" /> Ligar {f.phone}
            </a>
            <Button variant="outline" onClick={() => setConfirmReq("")}>
              Solicitar confirmação
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
          <Button
            size="sm"
            icon={<PackagePlus className="size-4" />}
            disabled={!r.allowPublish}
            onClick={() => navigate(`/agent/publish?farmer=${f.id}`)}
          >
            Publicar produto
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<FileEdit className="size-4" />}
            onClick={() =>
              setEdit({
                phone: f.phone,
                place: f.place,
                farmLocation: f.farmer!.farmLocation,
                farmArea: f.farmer!.farmArea,
                crops: f.farmer!.crops.join(", "),
                hasSmartphone: f.farmer!.hasSmartphone,
              })
            }
          >
            Atualizar informações
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<Camera className="size-4" />}
            onClick={() => setPhotoOpen(true)}
          >
            Atualizar fotografia
          </Button>
        </div>
      </Card>
      <ProfilePhotoModal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        target={f}
        actor={user}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "products", label: "Produtos", count: products.length },
              { value: "orders", label: "Pedidos", count: orders.length },
              { value: "sales", label: "Vendas", count: sales.length },
              { value: "contacts", label: "Contactos e registos", count: contacts.length },
            ]}
          />
          {tab === "products" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {products.map((p) => (
                <ProductCard key={p.id} p={p} onClick={() => navigate(`/agent/products/${p.id}`)} />
              ))}
              {products.length === 0 && <EmptyState title="Sem produtos" />}
            </div>
          )}
          {(tab === "orders" || tab === "sales") && (
            <Card padded={false}>
              <Table
                rows={tab === "orders" ? orders : sales}
                rowKey={(o) => o.id}
                onRowClick={(o) => navigate(`/agent/orders/${o.id}`)}
                columns={[
                  { key: "o", header: "Pedido", render: (o) => <IdTag id={o.id} /> },
                  {
                    key: "p",
                    header: "Produto",
                    render: (o) => db.products.find((p) => p.id === o.productId)?.name,
                  },
                  { key: "b", header: "Comprador", render: (o) => userName(db, o.buyerId) },
                  {
                    key: "v",
                    header: "Valor",
                    render: (o) => kz(orderFinance(db, o).productValue),
                  },
                  {
                    key: "s",
                    header: "Estado",
                    render: (o) => <StatusBadge map={ORDER_STATUS} value={o.status} />,
                  },
                ]}
              />
            </Card>
          )}
          {tab === "contacts" && (
            <Card>
              <ol className="space-y-2.5">
                {contacts.map((l) => (
                  <li key={l.id} className="text-[13px]">
                    <Badge tone="muted">{l.action}</Badge>{" "}
                    <span className="text-stone-800">{l.description}</span>
                    <div className="text-[11px] text-stone-400">{dateTime(l.at)}</div>
                  </li>
                ))}
                {contacts.length === 0 && <p className="text-sm text-stone-500">Sem registos.</p>}
              </ol>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Carteira do agricultor"
              subtitle="Levantamentos com apoio do agente"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/agent/farmer-wallet/${f.id}`)}
                >
                  Abrir carteira
                </Button>
              }
            />
            <WalletSummary userId={f.id} onOpen={() => navigate(`/agent/farmer-wallet/${f.id}`)} />
          </Card>
          <IbanCard target={f} actor={user} />
          <Card>
            <CardHeader title="Localização" />
            <MapView
              className="h-48"
              markers={[
                {
                  id: f.id,
                  lat: f.place.lat,
                  lng: f.place.lng,
                  kind: "farmer",
                  label: f.place.address ?? f.place.locality,
                },
              ]}
              fitKey={f.id}
            />
            <div className="mt-3">
              <KV
                cols={1}
                items={[
                  ["Endereço", f.place.address || "—"],
                  ["Lavra", f.farmer.farmLocation],
                  ["Área", f.farmer.farmArea],
                  ["Culturas", f.farmer.crops.join(", ")],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Autorizações do agricultor"
              subtitle={`Consentimento: ${r.consentMethod ?? "—"}`}
            />
            <ul className="space-y-2 text-[13px]">
              {[
                [r.allowPublish, "Publicar e atualizar produtos"],
                [r.allowNegotiationRelay, "Registar decisões comunicadas"],
                [r.allowPhoneShare, "Partilhar telefone com compradores"],
              ].map(([ok, t]) => (
                <li key={t as string} className="flex items-center gap-2">
                  {ok ? (
                    <CheckCircle2 className="size-4 text-leaf-600" />
                  ) : (
                    <XCircle className="size-4 text-stone-300" />
                  )}
                  {t as string}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-stone-500">
              Apenas o agricultor pode alterar estas autorizações.
            </p>
          </Card>
        </div>
      </div>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Atualizar informações autorizadas"
        size="lg"
        footer={
          <Button
            onClick={() => {
              if (!edit) return;
              const res = updateFarmerInfo(user.id, f.id, {
                phone: edit.phone,
                place: edit.place,
                farmLocation: edit.farmLocation,
                farmArea: edit.farmArea,
                crops: edit.crops
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
                hasSmartphone: edit.hasSmartphone,
              });
              if (res.ok) setEdit(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        {edit && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Telefone">
                <Input
                  value={edit.phone}
                  onChange={(e) => setEdit({ ...edit, phone: e.target.value })}
                />
              </Field>
              <Field label="Área cultivada">
                <Input
                  value={edit.farmArea}
                  onChange={(e) => setEdit({ ...edit, farmArea: e.target.value })}
                />
              </Field>
              <Field label="Localização da lavra" className="sm:col-span-2">
                <Input
                  value={edit.farmLocation}
                  onChange={(e) => setEdit({ ...edit, farmLocation: e.target.value })}
                />
              </Field>
              <Field label="Culturas" className="sm:col-span-2">
                <Input
                  value={edit.crops}
                  onChange={(e) => setEdit({ ...edit, crops: e.target.value })}
                />
              </Field>
            </div>
            <Toggle
              checked={edit.hasSmartphone}
              onChange={(v) => setEdit({ ...edit, hasSmartphone: v })}
              label="Tem smartphone com internet"
            />
            <LocationPicker value={edit.place} onChange={(place) => setEdit({ ...edit, place })} />
          </div>
        )}
      </Modal>
      <Modal
        open={confirmReq != null}
        onClose={() => setConfirmReq(null)}
        title="Solicitar confirmação do agricultor"
        subtitle="Enviado por SMS (simulado) e notificação na conta do agricultor"
        footer={
          <Button
            onClick={() => {
              const res = requestFarmerConfirmation(user.id, f.id, confirmReq ?? "");
              if (res.ok) setConfirmReq(null);
            }}
          >
            Enviar
          </Button>
        }
      >
        <Textarea
          value={confirmReq ?? ""}
          onChange={(e) => setConfirmReq(e.target.value)}
          placeholder="Ex.: confirma que tem 30 sacos de milho prontos para recolha na sexta-feira?"
        />
      </Modal>
    </div>
  );
}

export function AgentRegisterFarmer({ user }: { user: User }) {
  const db = useDB();
  const query = useQuery();
  const dev = db.devices[user.id];
  const offline = !!dev && !dev.online;
  const [f, setF] = useState<FarmerRegistration & { photos: string[]; ack: boolean }>({
    name: "",
    phone: "+244 ",
    place: {
      ...emptyPlace(),
      province: user.place.province,
      municipality: user.place.municipality,
      commune: user.place.commune,
      locality: user.place.locality,
      lat: user.place.lat,
      lng: user.place.lng,
    },
    idDocument: "",
    farmLocation: "",
    farmArea: "",
    crops: [],
    hasSmartphone: false,
    allowPublish: true,
    allowNegotiationRelay: true,
    allowPhoneShare: false,
    consentMethod: "",
    photos: [],
    ack: false,
  });
  const valid =
    f.name.trim().length > 3 &&
    f.phone.replace(/\D/g, "").length >= 12 &&
    f.crops.length > 0 &&
    f.farmLocation.trim() &&
    f.consentMethod &&
    f.photos.length > 0 &&
    f.ack;
  const submit = () => {
    const data: FarmerRegistration = { ...f, photo: f.photos[0] };
    const { photos, ack, ...clean } = data as FarmerRegistration & {
      photos: string[];
      ack: boolean;
    };
    void photos;
    void ack;
    if (offline) {
      const tempId = `TMP-${Date.now().toString(36).toUpperCase()}`;
      queueOffline(
        user.id,
        "register_farmer",
        `Registar agricultor ${f.name} (${f.place.locality})`,
        { tempId, data: clean },
      );
      navigate(
        query.get("next") === "publish" ? `/agent/publish?farmer=${tempId}` : "/agent/farmers",
      );
      return;
    }
    const r = registerFarmer(user.id, clean);
    if (r.ok)
      navigate(
        query.get("next") === "publish"
          ? `/agent/publish?farmer=${r.value}`
          : `/agent/farmers/${r.value}`,
      );
  };
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Registar agricultor"
        subtitle="Registo assistido com autorização do agricultor. A conta fica pendente de verificação pela administração."
      />
      {user.verification !== "verified" && (
        <Alert tone="danger">
          A sua conta de agente ainda não foi aprovada. O registo será rejeitado.
        </Alert>
      )}
      {offline && (
        <Alert tone="warning" icon={<WifiOff className="size-4" />}>
          Sem ligação: o registo fica guardado no dispositivo e recebe o ID AGR-… na sincronização.
        </Alert>
      )}
      <Card>
        <CardHeader title="Identificação" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nome completo" required>
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Telefone (próprio ou de familiar)" required>
            <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field
            label="Documento de identificação (BI)"
            hint="Opcional se o agricultor não tiver documento consigo"
          >
            <Input
              value={f.idDocument}
              onChange={(e) => setF({ ...f, idDocument: e.target.value })}
            />
          </Field>
          <div className="flex items-end pb-2">
            <Toggle
              checked={f.hasSmartphone}
              onChange={(v) => setF({ ...f, hasSmartphone: v })}
              label="Tem smartphone com internet"
            />
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-2 text-[13px] font-semibold text-stone-700">
            Fotografia de perfil do agricultor <span className="text-red-600">*</span>
          </div>
          <SinglePhotoField
            value={f.photos[0]}
            onChange={(p) => setF({ ...f, photos: p ? [p] : [] })}
            shape="circle"
            facing="environment"
            label="Fotografia de perfil"
            cameraTitle="Fotografar o agricultor"
            hint="Obrigatória. Tire a fotografia ao agricultor no momento do registo, com o rosto visível."
            required
          />
        </div>
      </Card>
      <Card>
        <CardHeader title="Localização e lavra" />
        <LocationPicker value={f.place} onChange={(place) => setF({ ...f, place })} />
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Localização da lavra" required>
            <Input
              value={f.farmLocation}
              onChange={(e) => setF({ ...f, farmLocation: e.target.value })}
            />
          </Field>
          <Field label="Área cultivada">
            <Input
              value={f.farmArea}
              onChange={(e) => setF({ ...f, farmArea: e.target.value })}
              placeholder="Ex.: 2 ha"
            />
          </Field>
        </div>
        <Field label="Culturas" required className="mt-3">
          <div className="flex flex-wrap gap-2">
            {[
              "Milho",
              "Mandioca",
              "Feijão",
              "Batata-doce",
              "Amendoim",
              "Banana",
              "Tomate",
              "Hortícolas",
            ].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() =>
                  setF({
                    ...f,
                    crops: f.crops.includes(c) ? f.crops.filter((x) => x !== c) : [...f.crops, c],
                  })
                }
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[13px] font-semibold",
                  f.crops.includes(c)
                    ? "border-forest-700 bg-forest-800 text-white"
                    : "border-stone-300 text-stone-700",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </Field>
      </Card>
      <Card>
        <CardHeader
          title="Autorização e representação"
          subtitle="O agricultor decide o que o agente pode fazer em seu nome"
        />
        <div className="space-y-4">
          <Toggle
            checked={f.allowPublish}
            onChange={(v) => setF({ ...f, allowPublish: v })}
            label="Publicar e atualizar produtos em seu nome"
          />
          <Toggle
            checked={f.allowNegotiationRelay}
            onChange={(v) => setF({ ...f, allowNegotiationRelay: v })}
            label="Registar decisões que comunicar por telefone ou presencialmente"
          />
          <Toggle
            checked={f.allowPhoneShare}
            onChange={(v) => setF({ ...f, allowPhoneShare: v })}
            label="Partilhar o telefone com compradores após pedido aceite"
          />
          <Field label="Forma de consentimento" required>
            <Select
              value={f.consentMethod}
              onChange={(e) => setF({ ...f, consentMethod: e.target.value })}
            >
              <option value="">Selecione…</option>
              <option>Presencial, com assinatura</option>
              <option>Presencial, com impressão digital</option>
              <option>Presencial, na presença de testemunha da aldeia</option>
            </Select>
          </Field>
          <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            <input
              type="checkbox"
              checked={f.ack}
              onChange={(e) => setF({ ...f, ack: e.target.checked })}
              className="mt-0.5 size-4 accent-forest-700"
            />
            Expliquei ao agricultor o funcionamento do AgroUpp, as taxas aplicáveis (conta gratuita)
            e obtive a sua autorização para o registo.
          </label>
        </div>
      </Card>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!f.photos.length && (
          <span className="mr-auto text-[12.5px] text-stone-500">
            A fotografia de perfil é obrigatória.
          </span>
        )}
        <Button variant="outline" onClick={() => navigate("/agent/farmers")}>
          Cancelar
        </Button>
        <Button icon={<UserPlus className="size-4" />} disabled={!valid} onClick={submit}>
          {offline ? "Guardar offline" : "Registar agricultor"}
        </Button>
      </div>
    </div>
  );
}

export function AgentProducts({ user }: { user: User }) {
  const db = useDB();
  const [f, setF] = useState<"all" | "mine" | "listed" | "closed">("all");
  const farmers = representedFarmers(db, user.id).map((x) => x.id);
  const dev = db.devices[user.id];
  const pending = (dev?.queue ?? []).filter(
    (q) => q.kind === "publish_product" && q.status !== "synced",
  );
  const list = db.products
    .filter((p) => farmers.includes(p.farmerId) || p.publishedBy === user.id)
    .filter((p) =>
      f === "mine"
        ? p.publishedBy === user.id
        : f === "listed"
          ? ["available", "scheduled", "reserved"].includes(productDisplay(db, p))
          : f === "closed"
            ? ["sold", "sold_out", "removed"].includes(productDisplay(db, p))
            : true,
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Produtos"
        subtitle="Publicações dos agricultores que representa — pertencem aos agricultores"
        actions={
          <Button
            icon={<PackagePlus className="size-4" />}
            onClick={() => navigate("/agent/publish")}
          >
            Publicar produto
          </Button>
        }
      />
      {(pending.length > 0 || (dev?.drafts.length ?? 0) > 0) && (
        <Card>
          <CardHeader
            title="No dispositivo"
            subtitle="Ainda não visíveis no marketplace"
            icon={<CloudOff className="size-4" />}
          />
          <div className="space-y-2">
            {pending.map((q) => (
              <div
                key={q.id}
                className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px]"
              >
                <Badge tone={q.status === "error" ? "danger" : "warning"}>
                  {q.status === "error" ? "Erro de sincronização" : "Pendente de sincronização"}
                </Badge>
                <span className="flex-1">{q.label}</span>
              </div>
            ))}
            {dev?.drafts.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-[13px]"
              >
                <Badge tone="muted">Rascunho</Badge>
                <span className="flex-1">{d.label}</span>
                <span className="text-xs text-stone-400">{ago(d.savedAt)}</span>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => navigate(`/agent/publish?draft=${d.id}`)}
                >
                  Continuar
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Segmented
        value={f}
        onChange={setF}
        options={[
          { value: "all", label: "Todos" },
          { value: "listed", label: "No marketplace" },
          { value: "mine", label: "Publicados por mim" },
          { value: "closed", label: "Vendidos / fechados" },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((p) => (
          <ProductCard key={p.id} p={p} onClick={() => navigate(`/agent/products/${p.id}`)} />
        ))}
      </div>
      {list.length === 0 && (
        <EmptyState icon={<Package className="size-5" />} title="Sem produtos" />
      )}
    </div>
  );
}

export function AgentCommunication({ user, convId }: { user: User; convId?: string }) {
  const db = useDB();
  const attempts = db.orders
    .flatMap((o) =>
      o.contactAttempts
        .filter((c) => c.agentId === user.id)
        .map((c) => ({ ...c, orderId: o.id, farmerId: o.farmerId })),
    )
    .sort((a, b) => b.at - a.at);
  const RESULT: Record<string, string> = {
    reached: "Contactado",
    no_answer: "Sem resposta",
    callback: "Ligar mais tarde",
    unavailable: "Indisponível",
    sent: "Enviado",
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Comunicação"
        subtitle="Conversas com compradores, agricultores e transportadores em que é intermediário"
      />
      <ChatView user={user} convId={convId} basePath="/agent/communication" />
      <Card padded={false}>
        <div className="p-4 sm:p-5">
          <CardHeader
            title="Registo de contactos"
            subtitle="Chamadas, visitas e SMS registados como intermediário"
          />
        </div>
        <Table
          dense
          rows={attempts}
          rowKey={(a) => a.id}
          onRowClick={(a) => navigate(`/agent/orders/${a.orderId}`)}
          columns={[
            {
              key: "d",
              header: "Data",
              render: (a) => (
                <span className="whitespace-nowrap text-stone-500">{dateTime(a.at)}</span>
              ),
            },
            { key: "o", header: "Pedido", render: (a) => <IdTag id={a.orderId} /> },
            {
              key: "w",
              header: "Com",
              render: (a) => (a.target === "farmer" ? userName(db, a.farmerId) : "Comprador"),
            },
            { key: "c", header: "Canal", render: (a) => CHANNEL_LABEL[a.channel] },
            {
              key: "r",
              header: "Resultado",
              render: (a) => (
                <Badge tone={a.result === "reached" || a.result === "sent" ? "success" : "warning"}>
                  {RESULT[a.result]}
                </Badge>
              ),
            },
            {
              key: "n",
              header: "Notas",
              render: (a) => <span className="text-stone-600">{a.note}</span>,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function TransportsList({ user, base }: { user: User; base: string }) {
  const db = useDB();
  const [f, setF] = useState<"active" | "selection" | "done">("active");
  const all = transportsFor(db, user);
  const list = all.filter((t) =>
    f === "active"
      ? ["confirmed", ...ACTIVE_TRIP].includes(t.status)
      : f === "selection"
        ? ["pending_order", "open", "awaiting_transporter"].includes(t.status)
        : ["completed", "cancelled"].includes(t.status),
  );
  void base;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Transportes"
        subtitle="Acompanhamento partilhado: os mesmos estados aparecem para todos os intervenientes"
      />
      <Segmented
        value={f}
        onChange={setF}
        options={[
          {
            value: "active",
            label: "Em curso",
            count: all.filter((t) => ["confirmed", ...ACTIVE_TRIP].includes(t.status)).length,
          },
          {
            value: "selection",
            label: "Em seleção",
            count: all.filter((t) =>
              ["pending_order", "open", "awaiting_transporter"].includes(t.status),
            ).length,
          },
          {
            value: "done",
            label: "Concluídos",
            count: all.filter((t) => ["completed", "cancelled"].includes(t.status)).length,
          },
        ]}
      />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((t) =>
          f === "selection" && user.role !== "transporter" ? (
            <button
              key={t.id}
              type="button"
              onClick={() => navigate(`/${user.role}/orders/${t.orderId}`)}
              className="rounded-xl border border-stone-200 bg-white p-4 text-left hover:border-forest-300"
            >
              <div className="text-sm font-bold">
                {t.origin.label} → {t.destination.label}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                <IdTag id={t.orderId} /> {t.quantityLabel}
              </div>
              <div className="mt-2 flex items-center justify-between">
                <Badge tone="warning">
                  {t.offers.filter((o) => ["pending", "agreed"].includes(o.status)).length}{" "}
                  proposta(s)
                </Badge>
                <span className="text-xs font-semibold text-forest-700">Gerir propostas →</span>
              </div>
            </button>
          ) : (
            <TransportCard key={t.id} t={t} user={user} />
          ),
        )}
      </div>
      {list.length === 0 && (
        <EmptyState icon={<Truck className="size-5" />} title="Sem transportes nesta categoria" />
      )}
    </div>
  );
}

export function AgentCommissions({ user }: { user: User }) {
  const db = useDB();
  const s = agentStats(db, user.id);
  const months = lastMonths(6).map((m) => {
    const list = s.completed.filter((o) => monthKey(o.completedAt ?? o.updatedAt) === m.key);
    return {
      ...m,
      count: list.length,
      value: list.reduce((x, o) => x + orderFinance(db, o).agentCommission, 0),
      confirmed: list
        .filter((o) => ["paid", "manual_confirmed"].includes(o.payment))
        .reduce((x, o) => x + orderFinance(db, o).agentCommission, 0),
    };
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title="Atividade e comissões"
        subtitle={`Comissão de ${db.settings.agentCommissionPct}% sobre vendas assistidas concluídas, paga pela AgroUpp`}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Publicações realizadas" value={s.published.length} />
        <Stat label="Pedidos acompanhados" value={s.orders.length} />
        <Stat label="Vendas intermediadas" value={s.completed.length} hint={kz(s.volume)} />
        <Stat label="Comissão total" value={kz(s.commission)} tone="brand" />
        <Stat
          label="Comissão confirmada"
          value={kz(s.confirmedCommission)}
          hint="Pagamento confirmado"
          tone="success"
        />
        <Stat
          label="Comissão pendente"
          value={kz(s.pendingCommission)}
          hint="A aguardar pagamento do comprador"
          tone="warning"
        />
        <Stat
          label="Prevista (pedidos em curso)"
          value={kz(s.expected)}
          hint="Não contabilizada até conclusão"
        />
        <Stat label="Agricultores" value={s.farmers.length} />
      </div>
      <Card padded={false}>
        <div className="p-4 sm:p-5">
          <CardHeader title="Comissão por venda" />
        </div>
        <Table
          rows={s.completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))}
          rowKey={(o) => o.id}
          onRowClick={(o) => navigate(`/agent/orders/${o.id}`)}
          columns={[
            {
              key: "o",
              header: "Pedido",
              render: (o) => (
                <div>
                  <IdTag id={o.id} />
                  <div className="text-[11px] text-stone-400">
                    {dateFull(o.completedAt ?? o.updatedAt)}
                  </div>
                </div>
              ),
            },
            { key: "f", header: "Agricultor", render: (o) => userName(db, o.farmerId) },
            {
              key: "p",
              header: "Produto",
              render: (o) => db.products.find((p) => p.id === o.productId)?.name,
            },
            {
              key: "v",
              header: "Valor da venda",
              render: (o) => kz(orderFinance(db, o).productValue),
            },
            {
              key: "c",
              header: "Comissão",
              render: (o) => (
                <b className="text-forest-800">{kz(orderFinance(db, o).agentCommission)}</b>
              ),
            },
            {
              key: "s",
              header: "Estado",
              render: (o) =>
                ["paid", "manual_confirmed"].includes(o.payment) ? (
                  <Badge tone="success">Confirmada</Badge>
                ) : (
                  <Badge tone="warning">Pendente</Badge>
                ),
            },
            {
              key: "pay",
              header: "Pagamento",
              render: (o) => <StatusBadge map={PAYMENT_STATUS} value={o.payment} />,
              hideOnMobile: true,
            },
          ]}
        />
      </Card>
      <Card>
        <CardHeader title="Histórico de remuneração" subtitle="Por mês de conclusão" />
        <div className="divide-y divide-stone-100">
          {months.map((m) => (
            <div key={m.key} className="flex items-center justify-between py-2.5 text-[13px]">
              <span className="font-semibold capitalize">
                {m.label} {m.key.slice(0, 4)}
              </span>
              <span className="text-stone-500">{m.count} venda(s)</span>
              <span className="tabular-nums">
                {kz(m.value)}{" "}
                <span className="text-xs text-stone-400">({kz(m.confirmed)} confirmada)</span>
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AgentSync({ user }: { user: User }) {
  const db = useDB();
  const dev = db.devices[user.id];
  if (!dev) return <Alert tone="info">Dispositivo não inicializado.</Alert>;
  const pending = dev.queue.filter((q) => q.status !== "synced");
  const synced = dev.queue.filter((q) => q.status === "synced");
  const farmers = representedFarmers(db, user.id);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Sincronização e modo offline"
        subtitle="Trabalhe sem rede no campo; os dados só ficam visíveis aos outros após sincronizar"
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card className={cn(!dev.online && "border-amber-300")}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span
              className={cn(
                "inline-flex size-14 items-center justify-center rounded-2xl",
                dev.online ? "bg-leaf-100 text-leaf-700" : "bg-amber-100 text-amber-700",
              )}
            >
              {dev.online ? <Wifi className="size-7" /> : <WifiOff className="size-7" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-lg font-extrabold">
                {dev.online ? "Ligado à rede" : "Sem rede (modo offline)"}
              </div>
              <div className="text-[13px] text-stone-500">
                Última sincronização: <b>{dateTime(dev.lastSyncAt)}</b> ({ago(dev.lastSyncAt)}) ·{" "}
                {pending.length} pendente(s) · {pending.filter((p) => p.status === "error").length}{" "}
                com erro
              </div>
            </div>
            <Button
              size="lg"
              icon={<RefreshCw className="size-4" />}
              disabled={!dev.online || pending.length === 0}
              onClick={() => syncDevice(user.id)}
            >
              Sincronizar agora
            </Button>
          </div>
          <div className="mt-5 space-y-4 border-t border-stone-100 pt-4">
            <Toggle
              checked={!dev.online}
              onChange={(v) => setDeviceOnline(user.id, !v)}
              label="Simular ausência de rede"
              description="No protótipo, ativa o modo offline: registos e publicações ficam guardados no dispositivo."
            />
            <Toggle
              checked={dev.failNextSync}
              onChange={(v) => setFailNextSync(user.id, v)}
              label="Simular falha de rede na próxima sincronização"
              description="Para demonstrar erros e a repetição da sincronização."
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Dados disponíveis localmente" />
          <KV
            cols={1}
            items={[
              ["Agricultores representados", `${farmers.length} (com telefone e localização)`],
              [
                "Produtos dos agricultores",
                db.products.filter((p) => farmers.some((f) => f.id === p.farmerId)).length,
              ],
              ["Pedidos acompanhados", ordersFor(db, user).length],
              ["Rascunhos", dev.drafts.length],
              ["Itens por enviar", pending.length],
            ]}
          />
        </Card>
      </div>
      <Card padded={false}>
        <div className="p-4 sm:p-5">
          <CardHeader
            title="Fila de sincronização"
            subtitle="Itens guardados no dispositivo — não estão visíveis para outros utilizadores até serem sincronizados"
          />
        </div>
        {pending.length === 0 ? (
          <div className="px-5 pb-5 text-sm text-stone-500">Nada por sincronizar.</div>
        ) : (
          <div className="divide-y divide-stone-100 border-t border-stone-100">
            {pending.map((q) => (
              <div
                key={q.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={q.status === "error" ? "danger" : "warning"} dot>
                      {q.status === "error" ? "Erro" : "Pendente"}
                    </Badge>
                    <span className="text-[13px] font-semibold text-stone-900">{q.label}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">
                    {q.id} · guardado {ago(q.createdAt)} · {q.attempts} tentativa(s)
                    {q.error && <span className="font-semibold text-red-600"> · {q.error}</span>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="xs"
                    variant="outline"
                    icon={<RotateCcw className="size-3" />}
                    disabled={!dev.online}
                    onClick={() => syncDevice(user.id, q.id)}
                  >
                    Repetir
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={<Trash2 className="size-3" />}
                    onClick={() => discardOffline(user.id, q.id)}
                  >
                    Descartar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Rascunhos de publicação" />
          {dev.drafts.length === 0 ? (
            <p className="text-sm text-stone-500">Sem rascunhos.</p>
          ) : (
            <div className="space-y-2">
              {dev.drafts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-[13px]"
                >
                  <span className="flex-1 font-semibold">{d.label}</span>
                  <span className="text-xs text-stone-400">{ago(d.savedAt)}</span>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => navigate(`/agent/publish?draft=${d.id}`)}
                  >
                    Continuar
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => deleteDraftLocal(user.id, d.id)}
                    aria-label="Eliminar"
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Registo de sincronizações" />
          <ol className="space-y-2">
            {dev.syncLog.map((l, i) => (
              <li key={i} className="flex items-start gap-2 text-[13px]">
                {l.ok ? (
                  <CheckCircle2 className="mt-0.5 size-4 text-leaf-600" />
                ) : (
                  <XCircle className="mt-0.5 size-4 text-red-500" />
                )}
                <span className="flex-1">{l.text}</span>
                <span className="text-xs text-stone-400">{dateTime(l.at)}</span>
              </li>
            ))}
            {synced.slice(-5).map((q) => (
              <li key={q.id} className="flex items-start gap-2 text-[12px] text-stone-500">
                <CheckCircle2 className="mt-0.5 size-3.5 text-leaf-500" />
                <span className="flex-1">
                  {q.label} → {q.resultId}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

export function AgentPage({ user, page, id }: { user: User; page: string; id?: string }) {
  const query = useQuery();
  const db = useDB();
  switch (page) {
    case "dashboard":
      return <AgentDashboard user={user} />;
    case "farmers":
      return id ? <AgentFarmerDetail user={user} farmerId={id} /> : <AgentFarmers user={user} />;
    case "register-farmer":
      return <AgentRegisterFarmer user={user} />;
    case "publish":
      return (
        <div>
          <PageHeader
            title="Publicação assistida"
            subtitle="A publicação pertence ao agricultor e fica associada ao seu ID de agente"
          />
          <PublishWizard
            key={`${query.get("farmer")}-${query.get("draft")}`}
            user={user}
            presetFarmerId={query.get("farmer") ?? undefined}
            requestId={query.get("req") ?? undefined}
            draftId={query.get("draft") ?? undefined}
          />
        </div>
      );
    case "products":
      return id ? <ProductManageRoute user={user} id={id} /> : <AgentProducts user={user} />;
    case "orders":
      return id ? (
        <OrderRoute user={user} id={id} base="/agent/orders" />
      ) : (
        <OrdersList
          user={user}
          title="Pedidos"
          subtitle="Pedidos dos agricultores que representa. A decisão de venda é sempre do agricultor."
          base="/agent/orders"
        />
      );
    case "negotiations":
      return (
        <OrdersList
          user={user}
          title="Negociações"
          subtitle="Pedidos em negociação ou a aguardar confirmação"
          base="/agent/orders"
          statuses={["awaiting_farmer", ...NEGOTIATION_STATUSES]}
        />
      );
    case "communication":
      return <AgentCommunication user={user} convId={id} />;
    case "transports":
      return id ? (
        <TrackerRoute user={user} id={id} />
      ) : (
        <TransportsList user={user} base="/agent/transports" />
      );
    case "commissions":
      return <AgentCommissions user={user} />;
    case "withdrawals":
      return <AgentWithdrawals user={user} />;
    case "farmer-wallet": {
      const f = db.users.find((u) => u.id === id && u.farmer?.agentId === user.id);
      return f ? (
        <WalletPage user={user} owner={f} />
      ) : (
        <EmptyState
          title="Agricultor não encontrado"
          text="Só pode gerir a carteira dos agricultores que representa."
        />
      );
    }
    case "sync":
      return <AgentSync user={user} />;
    default:
      void db;
      return null;
  }
}

// Small route wrappers shared by role pages
import { OrderDetail } from "../components/OrderDetail";
import { ProductManage } from "../components/Products";
import { TransportTracker } from "../components/Logistics";

export function OrderRoute({ user, id, base }: { user: User; id: string; base: string }) {
  return <OrderDetail orderId={id} user={user} backTo={base} />;
}
export function ProductManageRoute({ user, id }: { user: User; id: string }) {
  return <ProductManage productId={id} user={user} backTo={`/${user.role}/products`} />;
}
export function TrackerRoute({ user, id }: { user: User; id: string }) {
  const db = useDB();
  const t = db.transports.find((x) => x.id === id);
  return (
    <div className="space-y-4">
      <Link
        to={`/${user.role}/transports`}
        className="text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        ← Transportes
      </Link>
      <PageHeader
        title={`Transporte ${id}`}
        subtitle={t ? `Pedido ${t.orderId} · acompanhamento partilhado em tempo real` : ""}
      />
      <TransportTracker transportId={id} user={user} />
    </div>
  );
}
