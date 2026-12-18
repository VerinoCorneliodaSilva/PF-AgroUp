import { useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  Handshake,
  Heart,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBasket,
  SlidersHorizontal,
  Store,
  Truck,
} from "lucide-react";
import type { User } from "../data/types";
import { useDB } from "../store/db";
import {
  ACTIVE_ORDER_STATUSES,
  ACTIVE_TRIP,
  contactFor,
  farmerRating,
  findUser,
  isListed,
  NEGOTIATION_STATUSES,
  orderFinance,
  orderNextActor,
  ordersFor,
  PENDING_STATUSES,
  PRODUCT_STATUS,
  productDisplay,
  RESERVING_STATUSES,
  stockOf,
  transportsFor,
  userName,
} from "../store/selectors";
import { openConversation, toggleFavorite } from "../store/actions";
import { CATEGORY_LIST } from "../data/seed";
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
  IdTag,
  KV,
  ListRow,
  PageHeader,
  SearchInput,
  Stars,
  Stat,
  StatusBadge,
  Table,
} from "../components/ui";
import {
  CreateOrderModal,
  Gallery,
  MarketFilterPanel,
  ProductCard,
  StockBar,
  useMarketFilters,
} from "../components/Products";
import { HistoryList, NotificationsPage, OrdersList, ProfilePage } from "../components/Common";
import { ChatView } from "../components/Chat";
import { TransportTracker } from "../components/Logistics";
import { MapView } from "../components/MapView";
import { OrderRoute, TrackerRoute, TransportsList } from "./Agent";
import { ORDER_STATUS } from "../store/selectors";
import { ago, dateFull, kz, num } from "../lib/format";
import { Link, navigate } from "../lib/router";

export function BuyerDashboard({ user }: { user: User }) {
  const db = useDB();
  const orders = ordersFor(db, user);
  const listed = db.products.filter((p) => isListed(db, p));
  const recommended = listed.filter((p) => user.buyer?.interests.includes(p.category)).slice(0, 4);
  const mine = orders.filter(
    (o) => orderNextActor(db, o).who === "buyer" && !["completed", "cancelled"].includes(o.status),
  );
  const active = transportsFor(db, user).filter((t) => ACTIVE_TRIP.includes(t.status));
  const purchases = orders.filter((o) => o.status === "completed");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Comprador ${user.id}`}
        title={`Olá, ${user.buyer?.contactPerson?.split(" ")[0] ?? user.name}`}
        subtitle={`${user.buyer?.company ?? user.name} · ${user.place.municipality}, ${user.place.province}`}
        actions={
          <Button
            icon={<Store className="size-4" />}
            onClick={() => navigate("/buyer/marketplace")}
          >
            Explorar marketplace
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat
          label="Produtos disponíveis"
          value={listed.length}
          icon={<Package className="size-4" />}
          tone="brand"
          onClick={() => navigate("/buyer/marketplace")}
        />
        <Stat
          label="Pedidos enviados"
          value={orders.filter((o) => o.status !== "draft").length}
          icon={<ClipboardList className="size-4" />}
          onClick={() => navigate("/buyer/orders")}
        />
        <Stat
          label="Pendentes"
          value={orders.filter((o) => PENDING_STATUSES.includes(o.status)).length}
          tone="warning"
        />
        <Stat
          label="Confirmados"
          value={orders.filter((o) => RESERVING_STATUSES.includes(o.status)).length}
          tone="success"
        />
        <Stat
          label="Negociações"
          value={orders.filter((o) => NEGOTIATION_STATUSES.includes(o.status)).length}
          icon={<Handshake className="size-4" />}
          onClick={() => navigate("/buyer/negotiations")}
        />
        <Stat
          label="Transportes ativos"
          value={active.length}
          icon={<Truck className="size-4" />}
          onClick={() => navigate("/buyer/transports")}
        />
        <Stat
          label="Compras concluídas"
          value={purchases.length}
          hint={kz(purchases.reduce((s, o) => s + orderFinance(db, o).buyerTotal, 0))}
          icon={<CheckCircle2 className="size-4" />}
          onClick={() => navigate("/buyer/purchases")}
        />
        <Stat
          label="Favoritos"
          value={(db.favorites[user.id] ?? []).length}
          icon={<Heart className="size-4" />}
          onClick={() => navigate("/buyer/favorites")}
        />
        <Stat label="Rascunhos" value={orders.filter((o) => o.status === "draft").length} />
        <Stat
          label="Notificações por ler"
          value={db.notifications.filter((n) => n.userId === user.id && !n.read).length}
          onClick={() => navigate("/buyer/notifications")}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader title="Requer a sua ação" />
          </div>
          {mine.length === 0 ? (
            <div className="px-5 pb-5 text-sm text-stone-500">Nada pendente.</div>
          ) : (
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {mine.map((o) => (
                <ListRow key={o.id} onClick={() => navigate(`/buyer/orders/${o.id}`)}>
                  <img
                    src={db.products.find((p) => p.id === o.productId)?.photos[0]}
                    alt=""
                    className="size-10 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold">
                      {db.products.find((p) => p.id === o.productId)?.name} ·{" "}
                      {userName(db, o.farmerId)}
                    </div>
                    <div className="text-xs text-stone-500">{orderNextActor(db, o).text}</div>
                  </div>
                  <StatusBadge map={ORDER_STATUS} value={o.status} />
                </ListRow>
              ))}
            </div>
          )}
        </Card>
        {active[0] ? (
          <TransportTracker transportId={active[0].id} user={user} compact />
        ) : (
          <EmptyState icon={<Truck className="size-5" />} title="Sem entregas em curso" />
        )}
      </div>
      {recommended.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-bold">Para si — {user.buyer?.interests.join(", ")}</h2>
            <Button size="sm" variant="ghost" onClick={() => navigate("/buyer/marketplace")}>
              Ver todos
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {recommended.map((p) => (
              <ProductCard
                key={p.id}
                p={p}
                user={user}
                onClick={() => navigate(`/buyer/product/${p.id}`)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function BuyerMarketplace({ user, advanced }: { user: User; advanced?: boolean }) {
  const db = useDB();
  const f = useMarketFilters(db.products);
  const [open, setOpen] = useState(!!advanced);
  const [view, setView] = useState<"grid" | "map">("grid");
  return (
    <div className="space-y-4">
      <PageHeader
        title={advanced ? "Pesquisa avançada" : "Marketplace"}
        subtitle="Produtos publicados por agricultores e agentes AgroUpp, com fotografias do local"
      />
      <div className="flex flex-col gap-3 md:flex-row">
        <SearchInput
          value={f.q}
          onChange={f.setQ}
          placeholder="Pesquisar produto, variedade, aldeia, agricultor ou ID"
          className="flex-1"
        />
        <div className="flex gap-2">
          <Button
            variant={open ? "secondary" : "outline"}
            icon={<SlidersHorizontal className="size-4" />}
            onClick={() => setOpen(!open)}
          >
            Filtros
          </Button>
          <Button
            variant="outline"
            onClick={() => setView(view === "grid" ? "map" : "grid")}
            icon={view === "grid" ? <MapPin className="size-4" /> : <Package className="size-4" />}
          >
            {view === "grid" ? "Mapa" : "Grelha"}
          </Button>
        </div>
      </div>
      <Chips
        value={f.cat as never}
        onChange={(v) => f.setCat(v)}
        options={[
          { value: "all" as never, label: "Todas" },
          ...CATEGORY_LIST.map((c) => ({
            value: c as never,
            label: c,
            count: db.products.filter((p) => p.category === c && isListed(db, p)).length,
          })),
        ]}
      />
      {open && (
        <Card>
          <MarketFilterPanel f={f} />
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="ghost" onClick={f.reset}>
              Limpar filtros
            </Button>
          </div>
        </Card>
      )}
      <div className="text-[13px] text-stone-500">{f.list.length} produto(s) encontrado(s)</div>
      {view === "map" ? (
        <MapView
          className="h-[520px]"
          markers={f.list.map((p) => ({
            id: p.id,
            lat: p.place.lat,
            lng: p.place.lng,
            kind: "product",
            label: `${p.name} · ${kz(p.price)} · ${stockOf(db, p).available} disp.`,
            onClick: () => navigate(`/buyer/product/${p.id}`),
          }))}
          fitKey={f.list.map((p) => p.id).join()}
        />
      ) : f.list.length === 0 ? (
        <EmptyState
          icon={<Package className="size-5" />}
          title="Nenhum produto corresponde à pesquisa"
          action={
            <Button variant="outline" onClick={f.reset}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {f.list.map((p) => (
            <ProductCard
              key={p.id}
              p={p}
              user={user}
              onClick={() => navigate(`/buyer/product/${p.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function BuyerProduct({ user, productId }: { user: User; productId: string }) {
  const db = useDB();
  const p = db.products.find((x) => x.id === productId);
  const [order, setOrder] = useState(false);
  if (!p) return <Alert tone="danger">Produto não encontrado.</Alert>;
  const farmer = findUser(db, p.farmerId)!;
  const agent = findUser(db, p.agentId ?? farmer.farmer?.agentId);
  const s = stockOf(db, p);
  const disp = productDisplay(db, p);
  const rating = farmerRating(db, farmer.id);
  const contact = contactFor(db, user, farmer);
  const fav = (db.favorites[user.id] ?? []).includes(p.id);
  const myActive = db.orders.filter(
    (o) =>
      o.productId === p.id && o.buyerId === user.id && ACTIVE_ORDER_STATUSES.includes(o.status),
  );
  const reviews = db.orders
    .filter((o) => o.farmerId === farmer.id && o.rating?.farmer)
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    .slice(0, 4);
  const sales = db.orders.filter(
    (o) => o.farmerId === farmer.id && o.status === "completed",
  ).length;
  const contactAgent = () => {
    if (!agent) return;
    const id = openConversation(
      [user.id, agent.id],
      { type: "product", id: p.id },
      "Contacto com agente",
    );
    navigate(`/buyer/chat/${id}`);
  };
  return (
    <div className="space-y-4">
      <Link
        to="/buyer/marketplace"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> Marketplace
      </Link>
      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-4">
          <Gallery p={p} />
          <Card>
            <CardHeader title="Descrição" />
            <p className="text-sm leading-relaxed text-stone-700">{p.description}</p>
            <div className="mt-4">
              <KV
                items={[
                  ["Variedade", p.variety],
                  ["Qualidade", p.quality],
                  ["Estado do produto", p.condition],
                  ["Armazenamento", p.storage],
                  ["Data de colheita", dateFull(p.harvestDate)],
                  [
                    "Disponibilidade",
                    p.availability === "immediate"
                      ? "Imediata"
                      : `A partir de ${dateFull(p.availableFrom!)}`,
                  ],
                  ["Unidade", `${p.unit} (${p.unitWeightKg} kg)`],
                  ["Ponto de recolha", p.pickupPoint],
                  [
                    "Condições",
                    p.negotiable
                      ? "Preço negociável · confirmação final pelo agricultor"
                      : "Preço fixo",
                  ],
                  ["Observações", p.notes || "—"],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Localização"
              subtitle="Localidade aproximada — a localização exata é partilhada após confirmação"
            />
            <MapView
              className="h-56"
              markers={[
                {
                  id: p.id,
                  lat: p.place.lat,
                  lng: p.place.lng,
                  kind: "product",
                  label: `${p.place.locality}, ${p.place.municipality}`,
                },
              ]}
              circles={[{ id: "a", lat: p.place.lat, lng: p.place.lng, radiusKm: 3 }]}
              fitKey={p.id}
            />
            <div className="mt-2 text-[13px] text-stone-600">
              {p.place.locality}, comuna de {p.place.commune}, {p.place.municipality} —{" "}
              {p.place.province}
            </div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge map={PRODUCT_STATUS} value={disp} />
              <Badge tone="muted">{p.category}</Badge>
              <IdTag id={p.id} />
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-stone-900">{p.name}</h1>
            <div className="mt-1 text-[13px] text-stone-500">Publicado {ago(p.createdAt)}</div>
            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-forest-800 tabular-nums">
                {kz(p.price)}
              </span>
              <span className="text-sm text-stone-500">/ {p.unit}</span>
              {p.negotiable && (
                <Badge tone="brand" className="ml-2">
                  Negociável
                </Badge>
              )}
            </div>
            <div className="mt-4">
              <StockBar p={p} />
            </div>
            <div className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-[13px] text-stone-700">
              <b>{num(s.available)}</b> {p.unit} disponíveis para novos pedidos (
              {num(s.available * p.unitWeightKg)} kg)
            </div>
            {myActive.length > 0 && (
              <Alert tone="info" title="Já tem pedidos ativos para este produto">
                {myActive.map((o) => (
                  <Link
                    key={o.id}
                    to={`/buyer/orders/${o.id}`}
                    className="mr-2 font-semibold underline"
                  >
                    {o.id}
                  </Link>
                ))}
              </Alert>
            )}
            <div className="mt-4 flex gap-2">
              <Button
                size="lg"
                className="flex-1"
                disabled={!isListed(db, p) || user.status !== "active"}
                onClick={() => setOrder(true)}
              >
                Fazer pedido
              </Button>
              <Button
                size="lg"
                variant="outline"
                aria-label="Favorito"
                onClick={() => toggleFavorite(user.id, p.id)}
                icon={<Heart className={cn("size-4", fav && "fill-red-500 text-red-500")} />}
              >
                <span className="hidden sm:inline">{fav ? "Favorito" : "Guardar"}</span>
              </Button>
            </div>
            {!isListed(db, p) && (
              <p className="mt-2 text-xs text-stone-500">
                Este produto não está disponível para novos pedidos.
              </p>
            )}
          </Card>
          <Card>
            <CardHeader title="Agricultor" />
            <div className="flex items-start gap-3">
              <Avatar userId={farmer.id} name={farmer.name} photo={farmer.photo} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-stone-900">{farmer.name}</span>
                  <IdTag id={farmer.id} />
                  {farmer.verification === "verified" && (
                    <Badge tone="success">
                      <BadgeCheck className="size-3" /> Verificado
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 text-[13px] text-stone-500">
                  {farmer.place.locality}, {farmer.place.municipality} · membro desde{" "}
                  {dateFull(farmer.createdAt)}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-stone-600">
                  {rating ? (
                    <>
                      <Stars value={rating.avg} size={14} /> {rating.avg.toFixed(1)} ({rating.count}{" "}
                      avaliações)
                    </>
                  ) : (
                    "Sem avaliações"
                  )}
                  <span>· {sales} venda(s) concluída(s)</span>
                </div>
                <div className="mt-1 text-[13px] text-stone-600">
                  Culturas: {farmer.farmer?.crops.join(", ")} · {farmer.farmer?.farmArea}
                </div>
              </div>
            </div>
            <div className="mt-3 rounded-lg bg-stone-50 p-3 text-[13px]">
              {contact.phone ? (
                <a
                  href={`tel:${contact.phone.replace(/\s/g, "")}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-forest-700"
                >
                  <Phone className="size-4" /> {contact.phone}
                </a>
              ) : (
                <span className="text-stone-600">{contact.reason}</span>
              )}
            </div>
          </Card>
          {agent && (
            <Card className="border-forest-200">
              <CardHeader
                title="Agente responsável"
                subtitle={
                  p.agentId
                    ? "Publicado por um agente AgroUpp em representação do agricultor"
                    : "Representa este agricultor"
                }
                icon={<ShieldCheck className="size-4" />}
              />
              <div className="flex items-center gap-3">
                <Avatar userId={agent.id} name={agent.name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    {agent.name} <IdTag id={agent.id} />
                  </div>
                  <div className="text-xs text-stone-500">{agent.agent?.zone}</div>
                </div>
              </div>
              <p className="mt-2 text-[12.5px] text-stone-600">
                O agente intermedeia o contacto se o agricultor não tiver acesso digital. Os agentes
                AgroUpp identificam-se sempre com o seu ID e nunca pedem pagamentos adiantados.
              </p>
              <Button
                className="mt-3"
                size="sm"
                variant="secondary"
                icon={<MessageSquare className="size-4" />}
                onClick={contactAgent}
              >
                Contactar agente
              </Button>
            </Card>
          )}
          <Card>
            <CardHeader title="Avaliações do agricultor" />
            {reviews.length === 0 ? (
              <p className="text-sm text-stone-500">Ainda sem avaliações.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((o) => (
                  <div key={o.id} className="text-[13px]">
                    <div className="flex items-center gap-2">
                      <Stars value={o.rating!.farmer!} size={13} />
                      <span className="font-semibold">{userName(db, o.buyerId)}</span>
                      <span className="text-xs text-stone-400">
                        {o.completedAt ? dateFull(o.completedAt) : ""}
                      </span>
                    </div>
                    <div className="text-stone-600">
                      {db.products.find((x) => x.id === o.productId)?.name} · {o.agreedQuantity}{" "}
                      unid.{" "}
                      {o.rating?.comment
                        ? `— “${o.rating.comment}”`
                        : o.delivery?.notes
                          ? `— “${o.delivery.notes}”`
                          : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
      {order && (
        <CreateOrderModal product={p} buyer={user} open={order} onClose={() => setOrder(false)} />
      )}
    </div>
  );
}

export function BuyerFavorites({ user }: { user: User }) {
  const db = useDB();
  const list = (db.favorites[user.id] ?? [])
    .map((id) => db.products.find((p) => p.id === id))
    .filter(Boolean) as typeof db.products;
  return (
    <div>
      <PageHeader
        title="Favoritos"
        subtitle="Produtos guardados para acompanhar disponibilidade e preço"
      />
      {list.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-5" />}
          title="Sem favoritos"
          action={
            <Button onClick={() => navigate("/buyer/marketplace")}>Explorar marketplace</Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {list.map((p) => (
            <ProductCard
              key={p.id}
              p={p}
              user={user}
              onClick={() => navigate(`/buyer/product/${p.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function BuyerPurchases({ user }: { user: User }) {
  const db = useDB();
  const rows = ordersFor(db, user).filter((o) => ["completed", "disputed"].includes(o.status));
  const total = rows
    .filter((o) => o.status === "completed")
    .reduce((s, o) => s + orderFinance(db, o).buyerTotal, 0);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Compras"
        subtitle="Histórico de compras concluídas e respetivos custos totais"
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Compras" value={rows.length} icon={<ShoppingBasket className="size-4" />} />
        <Stat label="Total pago (estimado)" value={kz(total)} />
        <Stat
          label="Em produtos"
          value={kz(rows.reduce((s, o) => s + orderFinance(db, o).productValue, 0))}
        />
        <Stat
          label="Em transporte"
          value={kz(rows.reduce((s, o) => s + orderFinance(db, o).buyerTransport, 0))}
        />
      </div>
      <Card padded={false}>
        <Table
          rows={rows}
          rowKey={(o) => o.id}
          onRowClick={(o) => navigate(`/buyer/orders/${o.id}`)}
          empty={<EmptyState title="Ainda sem compras concluídas" />}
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
            { key: "f", header: "Agricultor", render: (o) => userName(db, o.farmerId) },
            {
              key: "q",
              header: "Quantidade",
              render: (o) => `${o.delivery?.quantity ?? o.agreedQuantity} / ${o.agreedQuantity}`,
            },
            {
              key: "t",
              header: "Total",
              render: (o) => <b>{kz(orderFinance(db, o).buyerTotal)}</b>,
            },
            {
              key: "r",
              header: "Avaliação",
              render: (o) => (o.rating?.farmer ? <Stars value={o.rating.farmer} size={12} /> : "—"),
            },
            {
              key: "s",
              header: "Estado",
              render: (o) => <StatusBadge map={ORDER_STATUS} value={o.status} />,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function BuyerPage({ user, page, id }: { user: User; page: string; id?: string }) {
  switch (page) {
    case "dashboard":
      return <BuyerDashboard user={user} />;
    case "marketplace":
      return <BuyerMarketplace user={user} />;
    case "search":
      return <BuyerMarketplace user={user} advanced />;
    case "product":
      return id ? <BuyerProduct user={user} productId={id} /> : null;
    case "favorites":
      return <BuyerFavorites user={user} />;
    case "orders":
      return id ? (
        <OrderRoute user={user} id={id} base="/buyer/orders" />
      ) : (
        <OrdersList
          user={user}
          title="Pedidos"
          subtitle="Acompanhe cada estado: do envio à conclusão"
          base="/buyer/orders"
        />
      );
    case "negotiations":
      return (
        <OrdersList
          user={user}
          title="Negociações"
          base="/buyer/orders"
          statuses={["awaiting_farmer", ...NEGOTIATION_STATUSES]}
        />
      );
    case "chat":
      return (
        <div>
          <PageHeader
            title="Chat"
            subtitle="Conversas com agricultores, agentes, transportadores e apoio"
          />
          <ChatView user={user} convId={id} basePath="/buyer/chat" />
        </div>
      );
    case "transports":
      return id ? (
        <TrackerRoute user={user} id={id} />
      ) : (
        <TransportsList user={user} base="/buyer/transports" />
      );
    case "purchases":
      return <BuyerPurchases user={user} />;
    case "history":
      return <HistoryList user={user} />;
    case "notifications":
      return <NotificationsPage user={user} />;
    case "profile":
      return <ProfilePage user={user} />;
    default:
      return null;
  }
}
