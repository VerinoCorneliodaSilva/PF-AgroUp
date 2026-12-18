import { useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Coins,
  Handshake,
  Package,
  PackagePlus,
  Phone,
  Send,
  ShieldCheck,
  Truck,
  UserCheck,
  Wallet,
  WifiOff,
} from "lucide-react";
import type { User } from "../data/types";
import { useDB } from "../store/db";
import {
  ACTIVE_TRIP,
  findUser,
  NEGOTIATION_STATUSES,
  orderFinance,
  orderNextActor,
  ordersFor,
  PAYMENT_STATUS,
  productDisplay,
  RESERVING_STATUSES,
  transportsFor,
  userName,
} from "../store/selectors";
import { createRequest } from "../store/actions";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  IdTag,
  ListRow,
  PageHeader,
  Segmented,
  Select,
  Stat,
  StatusBadge,
  Table,
  Textarea,
} from "../components/ui";
import { ProductCard, PublishWizard } from "../components/Products";
import {
  HistoryList,
  NotificationsPage,
  OrdersList,
  ProfilePage,
  RepresentationCard,
} from "../components/Common";
import { ChatView } from "../components/Chat";
import { TransportTracker } from "../components/Logistics";
import { OrderRoute, ProductManageRoute, TrackerRoute, TransportsList } from "./Agent";
import { ORDER_STATUS } from "../store/selectors";
import { ago, dateFull, kz } from "../lib/format";
import { navigate } from "../lib/router";
import { WalletSummary } from "../components/Wallet";

function farmerMoney(db: ReturnType<typeof useDB>, user: User) {
  const orders = ordersFor(db, user);
  const completed = orders.filter((o) => o.status === "completed");
  const received = completed
    .filter((o) => ["paid", "manual_confirmed"].includes(o.payment))
    .reduce((s, o) => s + orderFinance(db, o).farmerNet, 0);
  const pending = completed
    .filter((o) => !["paid", "manual_confirmed", "refunded"].includes(o.payment))
    .reduce((s, o) => s + orderFinance(db, o).farmerNet, 0);
  const expected = orders
    .filter((o) => RESERVING_STATUSES.includes(o.status))
    .reduce((s, o) => s + orderFinance(db, o).farmerNet, 0);
  return { completed, received, pending, expected };
}

export function FarmerDashboard({ user }: { user: User }) {
  const db = useDB();
  const products = db.products.filter((p) => p.farmerId === user.id && p.status !== "removed");
  const orders = ordersFor(db, user);
  const mine = orders.filter((o) => orderNextActor(db, o).who === "farmer");
  const money = farmerMoney(db, user);
  const agent = findUser(db, user.farmer?.agentId);
  const active = transportsFor(db, user).filter((t) => ACTIVE_TRIP.includes(t.status));
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Agricultor ${user.id}`}
        title={`Olá, ${user.name.split(" ")[0]}`}
        subtitle={`${user.place.locality}, ${user.place.municipality} · ${user.farmer?.accessType === "assisted" ? "utilização assistida" : "utilização autónoma"}`}
        actions={
          <Button
            icon={<PackagePlus className="size-4" />}
            onClick={() => navigate("/farmer/publish")}
          >
            Publicar produto
          </Button>
        }
      />
      {agent && (
        <Card className="border-forest-200 bg-forest-50/60">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Avatar userId={agent.id} name={agent.name} size={44} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-forest-700">O seu agente AgroUpp</div>
              <div className="flex flex-wrap items-center gap-1.5 font-bold">
                {agent.name} <IdTag id={agent.id} />
              </div>
              <div className="text-xs text-stone-600">
                {agent.agent?.zone} · publica, acompanha pedidos e comunica em seu nome com a sua
                autorização
              </div>
            </div>
            <div className="flex gap-2">
              <a
                href={`tel:${agent.phone.replace(/\s/g, "")}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest-800 px-3 text-sm font-semibold text-white"
              >
                <Phone className="size-4" /> Ligar
              </a>
              <Button size="md" variant="outline" onClick={() => navigate("/farmer/agent")}>
                Pedir apoio
              </Button>
            </div>
          </div>
          {!user.farmer?.hasSmartphone && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-600">
              <WifiOff className="size-3.5" /> Sem acesso digital regular: o seu agente recebe os
              pedidos e confirma consigo por telefone ou visita.
            </p>
          )}
        </Card>
      )}
      <Card>
        <CardHeader
          title="Carteira digital"
          subtitle="Valores pendentes ficam disponíveis após a confirmação de receção pelo comprador"
          icon={<Wallet className="size-4" />}
          action={
            <Button size="sm" variant="outline" onClick={() => navigate("/farmer/wallet")}>
              Abrir carteira
            </Button>
          }
        />
        <WalletSummary userId={user.id} onOpen={() => navigate("/farmer/wallet")} />
      </Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat
          label="Produtos publicados"
          value={products.length}
          icon={<Package className="size-4" />}
          onClick={() => navigate("/farmer/products")}
        />
        <Stat
          label="Disponíveis"
          value={
            products.filter((p) => ["available", "scheduled"].includes(productDisplay(db, p)))
              .length
          }
          tone="success"
        />
        <Stat
          label="Vendidos"
          value={
            db.products.filter((p) => p.farmerId === user.id && productDisplay(db, p) === "sold")
              .length
          }
          tone="brand"
        />
        <Stat
          label="Pedidos recebidos"
          value={orders.length}
          icon={<ClipboardList className="size-4" />}
          onClick={() => navigate("/farmer/orders")}
        />
        <Stat
          label="Pendentes de confirmação"
          value={
            orders.filter((o) => ["awaiting_farmer", "awaiting_confirmation"].includes(o.status))
              .length
          }
          tone="warning"
        />
        <Stat
          label="Negociações"
          value={orders.filter((o) => NEGOTIATION_STATUSES.includes(o.status)).length}
          icon={<Handshake className="size-4" />}
          onClick={() => navigate("/farmer/negotiations")}
        />
        <Stat
          label="Vendas concluídas"
          value={money.completed.length}
          icon={<CheckCircle2 className="size-4" />}
          onClick={() => navigate("/farmer/sales")}
        />
        <Stat
          label="Transportes ativos"
          value={active.length}
          icon={<Truck className="size-4" />}
          onClick={() => navigate("/farmer/transports")}
        />
        <Stat
          label="Valores recebidos"
          value={kz(money.received)}
          icon={<Wallet className="size-4" />}
          tone="success"
        />
        <Stat
          label="Valores pendentes"
          value={kz(money.pending + money.expected)}
          hint={`${kz(money.expected)} em pedidos em curso`}
          icon={<Coins className="size-4" />}
          tone="warning"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader
              title="Pedidos que precisam da sua resposta"
              subtitle="Tem o controlo da confirmação final da venda"
            />
          </div>
          {mine.length === 0 ? (
            <div className="px-5 pb-5 text-sm text-stone-500">Nada pendente.</div>
          ) : (
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {mine.map((o) => (
                <ListRow key={o.id} onClick={() => navigate(`/farmer/orders/${o.id}`)}>
                  <img
                    src={db.products.find((p) => p.id === o.productId)?.photos[0]}
                    alt=""
                    className="size-10 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold">{userName(db, o.buyerId)}</div>
                    <div className="text-xs text-stone-500">
                      {o.agreedQuantity} × {kz(o.agreedUnitPrice)} · {ago(o.createdAt)}
                    </div>
                  </div>
                  <StatusBadge map={ORDER_STATUS} value={o.status} />
                </ListRow>
              ))}
            </div>
          )}
        </Card>
        <div>
          {active[0] ? (
            <TransportTracker transportId={active[0].id} user={user} compact />
          ) : (
            <EmptyState
              icon={<Truck className="size-5" />}
              title="Sem transportes em curso"
              text="Quando um transportador recolher os seus produtos, poderá acompanhar a viagem aqui."
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function FarmerProducts({ user }: { user: User }) {
  const db = useDB();
  const [f, setF] = useState<"all" | "listed" | "closed">("all");
  const list = db.products
    .filter((p) => p.farmerId === user.id)
    .filter((p) =>
      f === "listed"
        ? ["available", "scheduled", "reserved"].includes(productDisplay(db, p))
        : f === "closed"
          ? ["sold", "sold_out", "removed"].includes(productDisplay(db, p))
          : true,
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Os meus produtos"
        subtitle="Inclui publicações feitas pelo seu agente em sua representação"
        actions={
          <Button
            icon={<PackagePlus className="size-4" />}
            onClick={() => navigate("/farmer/publish")}
          >
            Publicar produto
          </Button>
        }
      />
      <Segmented
        value={f}
        onChange={setF}
        options={[
          { value: "all", label: "Todos" },
          { value: "listed", label: "Em venda" },
          { value: "closed", label: "Vendidos / fechados" },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((p) => (
          <div key={p.id} className="relative">
            <ProductCard p={p} onClick={() => navigate(`/farmer/products/${p.id}`)} />
            {p.agentId && (
              <div className="mt-1.5 flex items-center gap-1 px-1 text-[11px] font-semibold text-forest-700">
                <ShieldCheck className="size-3" /> Publicado por um agente AgroUpp em sua
                representação
              </div>
            )}
          </div>
        ))}
      </div>
      {list.length === 0 && (
        <EmptyState
          icon={<Package className="size-5" />}
          title="Sem produtos"
          action={
            <Button onClick={() => navigate("/farmer/publish")}>Publicar o primeiro produto</Button>
          }
        />
      )}
    </div>
  );
}

export function FarmerSales({ user }: { user: User }) {
  const db = useDB();
  const money = farmerMoney(db, user);
  const rows = money.completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendas"
        subtitle="Vendas concluídas e valores líquidos (depois de taxas e transporte, quando aplicável)"
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Vendas concluídas" value={rows.length} />
        <Stat
          label="Valor bruto"
          value={kz(rows.reduce((s, o) => s + orderFinance(db, o).productValue, 0))}
        />
        <Stat label="Recebido" value={kz(money.received)} tone="success" />
        <Stat
          label="Pendente"
          value={kz(money.pending)}
          hint={`+ ${kz(money.expected)} previstos`}
          tone="warning"
        />
      </div>
      <Card padded={false}>
        <Table
          rows={rows}
          rowKey={(o) => o.id}
          onRowClick={(o) => navigate(`/farmer/orders/${o.id}`)}
          empty={<EmptyState title="Ainda sem vendas concluídas" />}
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
            {
              key: "p",
              header: "Produto",
              render: (o) => db.products.find((p) => p.id === o.productId)?.name,
            },
            { key: "b", header: "Comprador", render: (o) => userName(db, o.buyerId) },
            {
              key: "q",
              header: "Quantidade",
              render: (o) => `${o.agreedQuantity} × ${kz(o.agreedUnitPrice)}`,
            },
            { key: "v", header: "Bruto", render: (o) => kz(orderFinance(db, o).productValue) },
            {
              key: "n",
              header: "Líquido",
              render: (o) => <b className="text-forest-800">{kz(orderFinance(db, o).farmerNet)}</b>,
            },
            {
              key: "s",
              header: "Pagamento",
              render: (o) => <StatusBadge map={PAYMENT_STATUS} value={o.payment} />,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function FarmerAgent({ user }: { user: User }) {
  const db = useDB();
  const [kind, setKind] = useState<"publish" | "visit" | "update">("publish");
  const [text, setText] = useState("");
  const reqs = db.requests.filter((r) => r.farmerId === user.id).sort((a, b) => b.at - a.at);
  const agent = findUser(db, user.farmer?.agentId);
  return (
    <div className="space-y-4">
      <PageHeader
        title="O meu agente"
        subtitle="Representação assistida: o agente ajuda, mas a decisão de venda é sempre sua"
      />
      <RepresentationCard user={user} />
      {agent && (
        <Card>
          <CardHeader title="Pedir apoio ao agente" icon={<UserCheck className="size-4" />} />
          <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
            <Field label="Tipo de pedido">
              <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="publish">Publicar produto</option>
                <option value="visit">Visita à lavra</option>
                <option value="update">Atualizar publicação</option>
              </Select>
            </Field>
            <Field label="Descrição">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Ex.: tenho 15 sacos de feijão prontos. Pode vir fotografar?"
                className="min-h-16"
              />
            </Field>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              icon={<Send className="size-4" />}
              disabled={!text.trim()}
              onClick={() => {
                if (createRequest(user.id, kind, text).ok) setText("");
              }}
            >
              Enviar ao agente
            </Button>
          </div>
          {reqs.length > 0 && (
            <div className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
              {reqs.map((r) => (
                <div key={r.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                  <Badge
                    tone={
                      r.status === "open" ? "warning" : r.status === "done" ? "success" : "muted"
                    }
                  >
                    {r.status === "open" ? "Aberto" : r.status === "done" ? "Tratado" : "Cancelado"}
                  </Badge>
                  <span className="flex-1">{r.text}</span>
                  {r.productId && (
                    <button
                      type="button"
                      className="font-mono text-xs font-semibold text-forest-700 hover:underline"
                      onClick={() => navigate(`/farmer/products/${r.productId}`)}
                    >
                      {r.productId}
                    </button>
                  )}
                  <span className="text-xs text-stone-400">{ago(r.at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
      {!agent && (
        <Alert tone="info">
          Não tem agente atribuído. Pode pedir apoio presencial através do Apoio AgroUpp.
        </Alert>
      )}
    </div>
  );
}

export function FarmerPage({ user, page, id }: { user: User; page: string; id?: string }) {
  switch (page) {
    case "dashboard":
      return <FarmerDashboard user={user} />;
    case "products":
      return id ? <ProductManageRoute user={user} id={id} /> : <FarmerProducts user={user} />;
    case "publish":
      return (
        <div>
          <PageHeader
            title="Publicar produto"
            subtitle="Fotografe o produto real e indique quantidade, preço e disponibilidade"
          />
          <PublishWizard user={user} />
        </div>
      );
    case "orders":
      return id ? (
        <OrderRoute user={user} id={id} base="/farmer/orders" />
      ) : (
        <OrdersList
          user={user}
          title="Pedidos recebidos"
          subtitle="Confirme, rejeite ou proponha alterações. A quantidade só é reservada após a sua confirmação."
          base="/farmer/orders"
        />
      );
    case "negotiations":
      return (
        <OrdersList
          user={user}
          title="Negociações"
          base="/farmer/orders"
          statuses={["awaiting_farmer", ...NEGOTIATION_STATUSES]}
        />
      );
    case "chat":
      return (
        <div>
          <PageHeader title="Chat" subtitle="Conversas associadas aos seus pedidos e transportes" />
          <ChatView user={user} convId={id} basePath="/farmer/chat" />
        </div>
      );
    case "transports":
      return id ? (
        <TrackerRoute user={user} id={id} />
      ) : (
        <TransportsList user={user} base="/farmer/transports" />
      );
    case "sales":
      return <FarmerSales user={user} />;
    case "history":
      return <HistoryList user={user} />;
    case "agent":
      return <FarmerAgent user={user} />;
    case "notifications":
      return <NotificationsPage user={user} />;
    case "profile":
      return <ProfilePage user={user} />;
    default:
      return null;
  }
}
