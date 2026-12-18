import { useMemo, useState } from "react";
import {
  Building2,
  Caravan,
  Edit3,
  ExternalLink,
  Layers,
  MapPin,
  Plus,
  Store,
  X,
} from "lucide-react";
import type { Place, Unit, UnitStatus, User } from "../../data/types";
import { useDB } from "../../store/db";
import {
  ACTIVE_ORDER_STATUSES,
  ACTIVE_TRIP,
  farmersServedByUnit,
  findOrder,
  findProduct,
  isTransportOverdue,
  ORDER_STATUS,
  PRODUCT_STATUS,
  productDisplay,
  stockOf,
  TRANSPORT_STATUS,
  UNIT_STATUS,
  UNIT_TYPE,
  userName,
} from "../../store/selectors";
import { saveUnit, setUnitStatus } from "../../store/actions";
import { splitRoute } from "../../data/geo";
import { PROVINCE_NAMES, municipalitiesOf } from "../../data/geo";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Chips,
  cn,
  DemoTag,
  Field,
  IdTag,
  Input,
  KV,
  Modal,
  PageHeader,
  Progress,
  SearchInput,
  Segmented,
  Select,
  StatusBadge,
  Table,
  Textarea,
} from "../../components/ui";
import { MapLegend, MapView, type MapLine, type MapMarker } from "../../components/MapView";
import { emptyPlace, LocationPicker } from "../../components/LocationPicker";

import { ago, dateFull, dateTime, kz, num, todayISO } from "../../lib/format";
import { Link, navigate, useQuery } from "../../lib/router";

export function AdminProducts() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [st, setSt] = useState("all");
  const [pub, setPub] = useState<"all" | "agent" | "farmer">("all");
  const list = db.products
    .filter(
      (p) =>
        (cat === "all" || p.category === cat) &&
        (st === "all" || productDisplay(db, p) === st) &&
        (pub === "all" || (pub === "agent" ? !!p.agentId : !p.agentId)),
    )
    .filter(
      (p) =>
        !q ||
        `${p.name} ${p.id} ${p.farmerId} ${userName(db, p.farmerId)}`
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div>
      <PageHeader
        title="Produtos"
        subtitle={`${db.products.length} publicações · cada produto pertence a um agricultor`}
      />
      <Card className="mb-4">
        <div className="grid gap-3 md:grid-cols-[1fr_200px_200px_auto]">
          <SearchInput value={q} onChange={setQ} placeholder="Produto, ID ou agricultor" />
          <Select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">Todas as categorias</option>
            {db.settings.categories.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </Select>
          <Select value={st} onChange={(e) => setSt(e.target.value)}>
            <option value="all">Todos os estados</option>
            {Object.entries(PRODUCT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
          <Segmented
            value={pub}
            onChange={setPub}
            options={[
              { value: "all", label: "Todos" },
              { value: "agent", label: "Assistidos" },
              { value: "farmer", label: "Autónomos" },
            ]}
          />
        </div>
      </Card>
      <Card padded={false}>
        <Table
          rows={list}
          rowKey={(p) => p.id}
          onRowClick={(p) => navigate(`/admin/products/${p.id}`)}
          columns={[
            {
              key: "p",
              header: "Produto",
              render: (p) => (
                <div className="flex items-center gap-3">
                  <img src={p.photos[0]} alt="" className="size-10 rounded-lg object-cover" />
                  <div>
                    <div className="font-bold">{p.name}</div>
                    <IdTag id={p.id} />
                  </div>
                </div>
              ),
            },
            {
              key: "f",
              header: "Agricultor",
              render: (p) => (
                <div>
                  <div className="font-semibold">{userName(db, p.farmerId)}</div>
                  <span className="font-mono text-[11px] text-stone-400">{p.farmerId}</span>
                </div>
              ),
            },
            {
              key: "a",
              header: "Publicado por",
              render: (p) =>
                p.agentId ? (
                  <Badge tone="warning">Agente {p.agentId}</Badge>
                ) : (
                  <Badge tone="success">Agricultor</Badge>
                ),
            },
            {
              key: "l",
              header: "Localização",
              render: (p) => (
                <span className="text-stone-600">
                  {p.place.locality}, {p.place.municipality}
                </span>
              ),
              hideOnMobile: true,
            },
            {
              key: "pr",
              header: "Preço",
              render: (p) => (
                <span className="whitespace-nowrap">
                  {kz(p.price)} / {p.unit}
                </span>
              ),
            },
            {
              key: "s",
              header: "Stock (disp./res./vend.)",
              render: (p) => {
                const s = stockOf(db, p);
                return (
                  <span className="tabular-nums">
                    {s.available} / {s.reserved} / {s.sold}
                  </span>
                );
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
    </div>
  );
}

export function AdminTransports() {
  const db = useDB();
  const [f, setF] = useState<"active" | "open" | "done" | "all">("active");
  const list = db.transports
    .filter((t) =>
      f === "all"
        ? true
        : f === "active"
          ? ACTIVE_TRIP.includes(t.status) || t.status === "confirmed"
          : f === "open"
            ? ["open", "awaiting_transporter", "pending_order"].includes(t.status)
            : ["completed", "cancelled"].includes(t.status),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const active = db.transports.filter((t) => ACTIVE_TRIP.includes(t.status));
  const markers: MapMarker[] = [];
  const lines: MapLine[] = [];
  active.forEach((t) => {
    const { done, rest, pos } = splitRoute(
      t.route,
      ["to_origin", "at_origin"].includes(t.status) ? 0 : t.progress,
    );
    lines.push(
      { id: `${t.id}-r`, points: rest, color: "#78716c", dashed: true, weight: 3 },
      { id: `${t.id}-d`, points: done, color: "#1f5e40", weight: 4 },
    );
    markers.push({
      id: t.id,
      lat: pos[0],
      lng: pos[1],
      kind: "truck",
      label: `${t.id} · ${Math.round(t.progress)}% (simulado)`,
      pulse: t.simRunning,
      onClick: () => navigate(`/admin/transports/${t.id}`),
    });
    markers.push({
      id: `${t.id}-dest`,
      lat: t.destination.lat,
      lng: t.destination.lng,
      kind: "destination",
      label: t.destination.label,
    });
  });
  return (
    <div className="space-y-4">
      <PageHeader
        title="Monitoramento de transportes"
        subtitle="Posições GPS simuladas no protótipo — atualizadas pelo transportador"
        actions={<DemoTag>Localização simulada — protótipo</DemoTag>}
      />
      {active.length > 0 && (
        <MapView
          className="h-[320px]"
          markers={markers}
          lines={lines}
          fitKey={`adm-tr-${active.length}`}
        >
          <MapLegend
            items={[
              { kind: "truck", label: "Veículo em viagem (simulado)" },
              { kind: "destination", label: "Destino" },
            ]}
          />
        </MapView>
      )}
      <Segmented
        value={f}
        onChange={setF}
        options={[
          {
            value: "active",
            label: "Em andamento",
            count: db.transports.filter(
              (t) => ACTIVE_TRIP.includes(t.status) || t.status === "confirmed",
            ).length,
          },
          {
            value: "open",
            label: "Em seleção",
            count: db.transports.filter((t) =>
              ["open", "awaiting_transporter", "pending_order"].includes(t.status),
            ).length,
          },
          { value: "done", label: "Concluídos/cancelados" },
          { value: "all", label: "Todos" },
        ]}
      />
      <Card padded={false}>
        <Table
          rows={list}
          rowKey={(t) => t.id}
          onRowClick={(t) => navigate(`/admin/transports/${t.id}`)}
          columns={[
            {
              key: "i",
              header: "Transporte",
              render: (t) => (
                <div className="space-y-1">
                  <IdTag id={t.id} />
                  <div className="font-mono text-[11px] text-stone-400">{t.orderId}</div>
                </div>
              ),
            },
            {
              key: "r",
              header: "Rota",
              render: (t) => (
                <div className="min-w-[180px]">
                  <div className="font-semibold">
                    {t.origin.label} → {t.destination.label}
                  </div>
                  <div className="text-xs text-stone-500">
                    {num(t.distanceKm)} km · {t.quantityLabel}
                  </div>
                </div>
              ),
            },
            { key: "tr", header: "Transportador", render: (t) => userName(db, t.transporterId) },
            {
              key: "p",
              header: "Agricultor → Comprador",
              render: (t) => {
                const o = findOrder(db, t.orderId);
                return (
                  <span className="text-stone-600">
                    {userName(db, o?.farmerId)} → {userName(db, o?.buyerId)}
                  </span>
                );
              },
              hideOnMobile: true,
            },
            {
              key: "h",
              header: "Recolha / previsão",
              render: (t) => (
                <div className="text-xs text-stone-600 whitespace-nowrap">
                  {t.pickupAt ? dateTime(t.pickupAt) : dateFull(t.pickupDate)}
                  <br />
                  {t.etaAt ? `ETA ${dateTime(t.etaAt)}` : "—"}
                </div>
              ),
            },
            {
              key: "g",
              header: "Progresso / GPS",
              render: (t) => (
                <div className="w-32">
                  <Progress value={t.progress} />
                  <div className="mt-1 text-[11px] text-stone-500">
                    {Math.round(t.progress)}% ·{" "}
                    {t.pings.length ? ago(t.pings[t.pings.length - 1].at) : "sem GPS"}
                  </div>
                </div>
              ),
            },
            {
              key: "s",
              header: "Estado",
              render: (t) => (
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge map={TRANSPORT_STATUS} value={t.status} />
                  {isTransportOverdue(t) && <Badge tone="danger">Em atraso</Badge>}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

type Layer = "units" | "agents" | "farmers" | "products" | "orders" | "transports";
type Sel = { kind: string; id: string } | null;

export function AdminMap() {
  const db = useDB();
  const [layers, setLayers] = useState<Record<Layer, boolean>>({
    units: true,
    agents: true,
    farmers: true,
    products: true,
    orders: true,
    transports: true,
  });
  const [prov, setProv] = useState("all");
  const [mun, setMun] = useState("all");
  const [unitStatus, setUnitStatusF] = useState("all");
  const [sel, setSel] = useState<Sel>(null);
  const inArea = (p: { province: string; municipality: string }) =>
    (prov === "all" || p.province === prov) && (mun === "all" || p.municipality === mun);
  const { markers, lines, circles } = useMemo(() => {
    const m: MapMarker[] = [];
    const l: MapLine[] = [];
    const c: { id: string; lat: number; lng: number; radiusKm: number; color?: string }[] = [];
    const pick = (kind: string, id: string) => () => setSel({ kind, id });
    if (layers.units)
      db.units
        .filter((u) => inArea(u.place) && (unitStatus === "all" || u.status === unitStatus))
        .forEach((u) => {
          m.push({
            id: u.id,
            lat: u.place.lat,
            lng: u.place.lng,
            kind: u.type === "mobile" ? "mobile" : u.type === "fixed" ? "unit" : "point",
            label: `${u.name} · ${UNIT_STATUS[u.status].label}`,
            color:
              u.status === "offline"
                ? "#b91c1c"
                : u.status === "maintenance"
                  ? "#d97706"
                  : u.status === "disabled"
                    ? "#a8a29e"
                    : undefined,
            selected: sel?.id === u.id,
            onClick: pick("unit", u.id),
          });
          c.push({ id: `c-${u.id}`, lat: u.place.lat, lng: u.place.lng, radiusKm: u.coverageKm });
        });
    if (layers.agents)
      db.users
        .filter((u) => u.role === "agent" && inArea(u.place))
        .forEach((u) =>
          m.push({
            id: u.id,
            lat: u.place.lat + 0.006,
            lng: u.place.lng - 0.006,
            kind: "agent",
            label: `Agente ${u.name}`,
            selected: sel?.id === u.id,
            onClick: pick("user", u.id),
          }),
        );
    if (layers.farmers)
      db.users
        .filter((u) => u.role === "farmer" && inArea(u.place))
        .forEach((u) =>
          m.push({
            id: u.id,
            lat: u.place.lat,
            lng: u.place.lng,
            kind: "farmer",
            label: `${u.name} (${u.farmer?.accessType === "assisted" ? "assistido" : "autónomo"})`,
            selected: sel?.id === u.id,
            onClick: pick("user", u.id),
          }),
        );
    if (layers.products)
      db.products
        .filter(
          (p) =>
            ["available", "scheduled", "reserved"].includes(productDisplay(db, p)) &&
            inArea(p.place),
        )
        .forEach((p, i) =>
          m.push({
            id: p.id,
            lat: p.place.lat - 0.005 - (i % 3) * 0.002,
            lng: p.place.lng + 0.005 + (i % 2) * 0.003,
            kind: "product",
            label: `${p.name} · ${stockOf(db, p).available} disp.`,
            selected: sel?.id === p.id,
            onClick: pick("product", p.id),
          }),
        );
    if (layers.orders)
      db.orders
        .filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status) && inArea(o.destination))
        .forEach((o, i) =>
          m.push({
            id: o.id,
            lat: o.destination.lat + 0.01 * (i % 3),
            lng: o.destination.lng - 0.01 * (i % 2),
            kind: "order",
            label: `${o.id} · ${ORDER_STATUS[o.status].label}`,
            selected: sel?.id === o.id,
            onClick: pick("order", o.id),
          }),
        );
    if (layers.transports)
      db.transports
        .filter(
          (t) => ACTIVE_TRIP.includes(t.status) && (inArea(t.origin) || inArea(t.destination)),
        )
        .forEach((t) => {
          const { done, rest, pos } = splitRoute(
            t.route,
            ["to_origin", "at_origin"].includes(t.status) ? 0 : t.progress,
          );
          l.push(
            { id: `${t.id}-r`, points: rest, color: "#78716c", dashed: true, weight: 3 },
            { id: `${t.id}-d`, points: done, color: "#1f5e40", weight: 4 },
          );
          m.push({
            id: t.id,
            lat: pos[0],
            lng: pos[1],
            kind: "truck",
            label: `${userName(db, t.transporterId)} · ${Math.round(t.progress)}% (simulado)`,
            pulse: t.simRunning,
            selected: sel?.id === t.id,
            onClick: pick("transport", t.id),
          });
        });
    return { markers: m, lines: l, circles: c };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, layers, prov, mun, unitStatus, sel]);

  const LAYERS: { k: Layer; label: string }[] = [
    { k: "units", label: "Unidades e cabines" },
    { k: "agents", label: "Agentes" },
    { k: "farmers", label: "Agricultores" },
    { k: "products", label: "Produtos" },
    { k: "orders", label: "Pedidos ativos" },
    { k: "transports", label: "Transportes" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mapa operacional"
        subtitle="Distribuição geográfica da operação do piloto de Lucapa e rotas ativas"
        actions={<DemoTag>Localizações de demonstração · GPS simulado</DemoTag>}
      />
      <Card>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-stone-500">
              <Layers className="size-3.5" /> Camadas
            </div>
            <div className="flex flex-wrap gap-2">
              {LAYERS.map((x) => (
                <button
                  key={x.k}
                  type="button"
                  onClick={() => setLayers({ ...layers, [x.k]: !layers[x.k] })}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition",
                    layers[x.k]
                      ? "border-forest-800 bg-forest-800 text-white"
                      : "border-stone-300 bg-white text-stone-600",
                  )}
                >
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 xl:w-[560px]">
            <Field label="Estado operacional">
              <Select value={unitStatus} onChange={(e) => setUnitStatusF(e.target.value)}>
                <option value="all">Todos</option>
                {Object.entries(UNIT_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Província">
              <Select
                value={prov}
                onChange={(e) => {
                  setProv(e.target.value);
                  setMun("all");
                }}
              >
                <option value="all">Todas</option>
                {PROVINCE_NAMES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
            <Field label="Município">
              <Select
                value={mun}
                onChange={(e) => setMun(e.target.value)}
                disabled={prov === "all"}
              >
                <option value="all">Todos</option>
                {prov !== "all" &&
                  municipalitiesOf(prov).map((m) => <option key={m.name}>{m.name}</option>)}
              </Select>
            </Field>
          </div>
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <MapView
          className="h-[560px]"
          wheelZoom
          markers={markers}
          lines={lines}
          circles={circles}
          fitKey={`${prov}-${mun}-${Object.values(layers).join()}-${unitStatus}`}
        >
          <MapLegend
            items={[
              { kind: "unit", label: "Unidade fixa" },
              { kind: "mobile", label: "Cabine móvel" },
              { kind: "point", label: "Ponto" },
              { kind: "agent", label: "Agente" },
              { kind: "farmer", label: "Agricultor" },
              { kind: "product", label: "Produto" },
              { kind: "order", label: "Pedido (destino)" },
              { kind: "truck", label: "Transporte" },
            ]}
          />
        </MapView>
        <MapDetailPanel
          sel={sel}
          onClose={() => setSel(null)}
          counts={{ markers: markers.length }}
        />
      </div>
    </div>
  );
}

function MapDetailPanel({
  sel,
  onClose,
  counts,
}: {
  sel: Sel;
  onClose: () => void;
  counts: { markers: number };
}) {
  const db = useDB();
  if (!sel)
    return (
      <Card>
        <CardHeader title="Detalhes" subtitle="Clique num marcador do mapa" />
        <div className="grid grid-cols-2 gap-2 text-center text-[12px]">
          {[
            ["Unidades", db.units.length],
            ["Agentes", db.users.filter((u) => u.role === "agent").length],
            ["Agricultores", db.users.filter((u) => u.role === "farmer").length],
            [
              "Transportes ativos",
              db.transports.filter((t) => ACTIVE_TRIP.includes(t.status)).length,
            ],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-stone-50 py-3">
              <div className="text-xl font-extrabold">{v}</div>
              <div className="text-stone-500">{k}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-stone-500">
          {counts.markers} marcadores visíveis com os filtros atuais.
        </p>
      </Card>
    );
  let title = "";
  let body: React.ReactNode = null;
  let link = "";
  if (sel.kind === "unit") {
    const u = db.units.find((x) => x.id === sel.id)!;
    title = u.name;
    link = `/admin/units?u=${u.id}`;
    body = (
      <>
        <div className="mb-3 flex flex-wrap gap-1.5">
          <IdTag id={u.id} />
          <Badge tone="brand">{UNIT_TYPE[u.type]}</Badge>
          <StatusBadge map={UNIT_STATUS} value={u.status} />
        </div>
        <KV
          cols={1}
          items={[
            ["Localização", `${u.place.locality}, ${u.place.municipality}`],
            ["Coordenadas", `${u.place.lat.toFixed(4)}, ${u.place.lng.toFixed(4)}`],
            ["Cobertura", u.coverage],
            ["Agente", u.agentId ? `${userName(db, u.agentId)} (${u.agentId})` : "Sem agente"],
            ["Agricultores atendidos", farmersServedByUnit(db, u.id).length],
            ["Última atividade", ago(u.lastActivityAt)],
          ]}
        />
      </>
    );
  } else if (sel.kind === "user") {
    const u = db.users.find((x) => x.id === sel.id)!;
    title = u.name;
    link = `/admin/users/${u.id}`;
    body = (
      <KV
        cols={1}
        items={[
          ["ID", u.id],
          [
            "Tipo",
            u.role === "agent"
              ? "Agente"
              : `Agricultor ${u.farmer?.accessType === "assisted" ? "assistido" : "autónomo"}`,
          ],
          ["Localidade", `${u.place.locality}, ${u.place.municipality}`],
          ...(u.role === "farmer"
            ? ([
                ["Agente", u.farmer?.agentId ? userName(db, u.farmer.agentId) : "—"],
                [
                  "Produtos ativos",
                  db.products.filter(
                    (p) =>
                      p.farmerId === u.id &&
                      ["available", "scheduled", "reserved"].includes(productDisplay(db, p)),
                  ).length,
                ],
              ] as [string, React.ReactNode][])
            : ([
                ["Zona", u.agent?.zone],
                ["Agricultores", db.users.filter((f) => f.farmer?.agentId === u.id).length],
              ] as [string, React.ReactNode][])),
        ]}
      />
    );
  } else if (sel.kind === "product") {
    const p = findProduct(db, sel.id)!;
    const s = stockOf(db, p);
    title = p.name;
    link = `/admin/products/${p.id}`;
    body = (
      <>
        <img src={p.photos[0]} alt="" className="mb-3 h-32 w-full rounded-lg object-cover" />
        <KV
          cols={1}
          items={[
            ["ID", p.id],
            ["Agricultor", `${userName(db, p.farmerId)} (${p.farmerId})`],
            ["Publicado por", p.agentId ? `Agente ${p.agentId}` : "Agricultor"],
            ["Disponível", `${s.available} de ${s.total} × ${p.unit}`],
            ["Preço", `${kz(p.price)} / ${p.unit}`],
          ]}
        />
      </>
    );
  } else if (sel.kind === "order") {
    const o = findOrder(db, sel.id)!;
    title = `Pedido ${o.id}`;
    link = `/admin/orders/${o.id}`;
    body = (
      <KV
        cols={1}
        items={[
          ["Estado", <StatusBadge map={ORDER_STATUS} value={o.status} />],
          ["Produto", findProduct(db, o.productId)?.name],
          ["Comprador", userName(db, o.buyerId)],
          ["Agricultor", userName(db, o.farmerId)],
          ["Destino", o.destination.label],
          ["Transporte", o.transportMode === "own" ? "Próprio" : "AgroUpp"],
        ]}
      />
    );
  } else if (sel.kind === "transport") {
    const t = db.transports.find((x) => x.id === sel.id)!;
    title = `${t.origin.label} → ${t.destination.label}`;
    link = `/admin/transports/${t.id}`;
    body = (
      <>
        <div className="mb-2 flex flex-wrap gap-1.5">
          <IdTag id={t.id} /> <StatusBadge map={TRANSPORT_STATUS} value={t.status} />
        </div>
        <Progress value={t.progress} />
        <div className="mt-1 mb-3 text-xs text-stone-500">
          {Math.round(t.progress)}% · localização simulada
        </div>
        <KV
          cols={1}
          items={[
            ["Pedido", t.orderId],
            ["Transportador", userName(db, t.transporterId)],
            ["Carga", t.quantityLabel],
            ["Previsão", t.etaAt ? dateTime(t.etaAt) : "—"],
          ]}
        />
      </>
    );
  }
  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-bold">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-stone-400 hover:text-stone-700"
          aria-label="Fechar"
        >
          <X className="size-4" />
        </button>
      </div>
      {body}
      {link && (
        <Button
          className="mt-4"
          block
          variant="secondary"
          iconRight={<ExternalLink className="size-3.5" />}
          onClick={() => navigate(link)}
        >
          Abrir detalhes
        </Button>
      )}
    </Card>
  );
}

type UnitForm = Omit<Unit, "id" | "activity" | "lastActivityAt"> & { id?: string };

export function AdminUnits({ admin }: { admin: User }) {
  const db = useDB();
  const query = useQuery();
  const [form, setForm] = useState<UnitForm | null>(null);
  const [detail, setDetail] = useState<string | null>(query.get("u"));
  const [statusChange, setStatusChange] = useState<{
    id: string;
    status: UnitStatus;
    note: string;
  } | null>(null);
  const [type, setType] = useState("all");
  const units = db.units.filter((u) => type === "all" || u.type === type);
  const unit = db.units.find((u) => u.id === detail);
  const blank = (): UnitForm => ({
    name: "",
    type: "point",
    place: emptyPlace(),
    coverage: "",
    coverageKm: 10,
    status: "operational",
    installedAt: todayISO(),
    notes: "",
  });
  return (
    <div className="space-y-4">
      <PageHeader
        title="Unidades físicas e cabines"
        subtitle="Pontos de atendimento onde agentes registam agricultores, produtos e recolhas"
        actions={
          <>
            <DemoTag>Unidades de demonstração — não existem fisicamente</DemoTag>
            <Button icon={<Plus className="size-4" />} onClick={() => setForm(blank())}>
              Nova unidade
            </Button>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
        <MapView
          className="h-[380px]"
          markers={units.map((u) => ({
            id: u.id,
            lat: u.place.lat,
            lng: u.place.lng,
            kind: u.type === "mobile" ? "mobile" : u.type === "fixed" ? "unit" : "point",
            label: u.name,
            selected: detail === u.id,
            color:
              u.status === "offline"
                ? "#b91c1c"
                : u.status === "maintenance"
                  ? "#d97706"
                  : undefined,
            onClick: () => setDetail(u.id),
          }))}
          circles={units.map((u) => ({
            id: u.id,
            lat: u.place.lat,
            lng: u.place.lng,
            radiusKm: u.coverageKm,
          }))}
          fitKey={`units-${units.length}`}
        />
        <div className="grid grid-cols-2 gap-3 self-start">
          {Object.entries(UNIT_STATUS).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-stone-200 bg-white p-3">
              <StatusBadge map={UNIT_STATUS} value={k} />
              <div className="mt-2 text-2xl font-extrabold">
                {db.units.filter((u) => u.status === k).length}
              </div>
            </div>
          ))}
          <div className="rounded-xl border border-stone-200 bg-white p-3">
            <div className="text-xs font-semibold text-stone-500">Agricultores atendidos</div>
            <div className="mt-2 text-2xl font-extrabold">
              {db.units.reduce((s, u) => s + farmersServedByUnit(db, u.id).length, 0)}
            </div>
          </div>
        </div>
      </div>
      <Chips
        value={type as never}
        onChange={(v) => setType(v)}
        options={[
          { value: "all" as never, label: "Todas" },
          { value: "fixed" as never, label: "Unidades fixas" },
          { value: "mobile" as never, label: "Cabines móveis" },
          { value: "point" as never, label: "Pontos de atendimento" },
        ]}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {units.map((u) => {
          const Icon = u.type === "mobile" ? Caravan : u.type === "fixed" ? Building2 : Store;
          return (
            <Card key={u.id} className={cn(detail === u.id && "ring-2 ring-forest-500")}>
              <div className="flex items-start gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-stone-900">{u.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                    <IdTag id={u.id} /> {UNIT_TYPE[u.type]}
                  </div>
                </div>
                <StatusBadge map={UNIT_STATUS} value={u.status} />
              </div>
              <div className="mt-3 space-y-1 text-[12.5px] text-stone-600">
                <div className="flex items-center gap-1.5">
                  <MapPin className="size-3.5" /> {u.place.locality}, {u.place.municipality} ·{" "}
                  {u.place.lat.toFixed(3)}, {u.place.lng.toFixed(3)}
                </div>
                <div>Cobertura: {u.coverage}</div>
                <div>
                  Agente:{" "}
                  {u.agentId ? (
                    `${userName(db, u.agentId)} (${u.agentId})`
                  ) : (
                    <span className="text-amber-700">sem agente</span>
                  )}
                </div>
                <div>
                  {farmersServedByUnit(db, u.id).length} agricultores atendidos · ativa desde{" "}
                  {dateFull(u.installedAt)}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setDetail(u.id)}>
                  Acompanhar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Edit3 className="size-3.5" />}
                  onClick={() =>
                    setForm({
                      id: u.id,
                      name: u.name,
                      type: u.type,
                      place: u.place,
                      coverage: u.coverage,
                      coverageKm: u.coverageKm,
                      agentId: u.agentId,
                      status: u.status,
                      installedAt: u.installedAt,
                      notes: u.notes,
                    })
                  }
                >
                  Editar
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={!!unit}
        onClose={() => setDetail(null)}
        title={unit?.name ?? ""}
        subtitle={unit ? `${unit.id} · ${UNIT_TYPE[unit.type]}` : ""}
        size="lg"
      >
        {unit && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge map={UNIT_STATUS} value={unit.status} />
              <Button
                size="xs"
                variant="outline"
                onClick={() => setStatusChange({ id: unit.id, status: unit.status, note: "" })}
              >
                Alterar estado
              </Button>
            </div>
            <KV
              items={[
                ["Província / município", `${unit.place.province} / ${unit.place.municipality}`],
                ["Localização", `${unit.place.locality} — ${unit.place.address ?? ""}`],
                ["Coordenadas GPS", `${unit.place.lat.toFixed(5)}, ${unit.place.lng.toFixed(5)}`],
                ["Zona de cobertura", `${unit.coverage} (${unit.coverageKm} km)`],
                [
                  "Agente responsável",
                  unit.agentId ? (
                    <Link
                      to={`/admin/users/${unit.agentId}`}
                      className="font-semibold text-forest-700 hover:underline"
                    >
                      {userName(db, unit.agentId)} ({unit.agentId})
                    </Link>
                  ) : (
                    "Sem agente"
                  ),
                ],
                ["Data de instalação", dateFull(unit.installedAt)],
                ["Observações", unit.notes],
                ["Última atividade", dateTime(unit.lastActivityAt)],
              ]}
            />
            <div>
              <div className="mb-2 text-sm font-bold">
                Agricultores atendidos ({farmersServedByUnit(db, unit.id).length})
              </div>
              <div className="flex flex-wrap gap-2">
                {farmersServedByUnit(db, unit.id).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => navigate(`/admin/users/${f.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-2 py-1 text-xs font-semibold hover:bg-stone-50"
                  >
                    <Avatar userId={f.id} name={f.name} size={18} /> {f.name}
                  </button>
                ))}
                {farmersServedByUnit(db, unit.id).length === 0 && (
                  <span className="text-xs text-stone-500">
                    Nenhum (atribua um agente à unidade).
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="mb-2 text-sm font-bold">Atividade recente</div>
              <ol className="space-y-2 border-l-2 border-stone-200 pl-4">
                {unit.activity.map((a, i) => (
                  <li key={i} className="text-[13px]">
                    {a.text}
                    <div className="text-[11px] text-stone-400">{dateTime(a.at)}</div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!statusChange}
        onClose={() => setStatusChange(null)}
        title="Alterar estado operacional"
        footer={
          <Button
            onClick={() => {
              if (!statusChange) return;
              const r = setUnitStatus(
                admin.id,
                statusChange.id,
                statusChange.status,
                statusChange.note,
              );
              if (r.ok) setStatusChange(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        {statusChange && (
          <div className="space-y-3">
            <Field label="Estado">
              <Select
                value={statusChange.status}
                onChange={(e) =>
                  setStatusChange({ ...statusChange, status: e.target.value as UnitStatus })
                }
              >
                {Object.entries(UNIT_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nota">
              <Textarea
                value={statusChange.note}
                onChange={(e) => setStatusChange({ ...statusChange, note: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Editar unidade" : "Nova unidade"}
        size="lg"
        footer={
          <Button
            disabled={!form?.name.trim() || !form?.coverage.trim()}
            onClick={() => {
              if (!form) return;
              const r = saveUnit(admin.id, form);
              if (r.ok) {
                setForm(null);
                setDetail(r.value);
              }
            }}
          >
            Guardar unidade
          </Button>
        }
      >
        {form && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Nome" required>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Tipo">
                <Select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as Unit["type"] })}
                >
                  <option value="fixed">Unidade fixa</option>
                  <option value="mobile">Cabine móvel</option>
                  <option value="point">Ponto de atendimento</option>
                </Select>
              </Field>
              <Field label="Zona de cobertura" required>
                <Input
                  value={form.coverage}
                  onChange={(e) => setForm({ ...form, coverage: e.target.value })}
                />
              </Field>
              <Field label="Raio de cobertura (km)">
                <Input
                  type="number"
                  value={form.coverageKm}
                  onChange={(e) => setForm({ ...form, coverageKm: Number(e.target.value) })}
                />
              </Field>
              <Field label="Agente responsável">
                <Select
                  value={form.agentId ?? ""}
                  onChange={(e) => setForm({ ...form, agentId: e.target.value || undefined })}
                >
                  <option value="">Sem agente</option>
                  {db.users
                    .filter((u) => u.role === "agent")
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id})
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Estado">
                <Select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as UnitStatus })}
                >
                  {Object.entries(UNIT_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Data de instalação">
                <Input
                  type="date"
                  value={form.installedAt}
                  onChange={(e) => setForm({ ...form, installedAt: e.target.value })}
                />
              </Field>
            </div>
            <LocationPicker
              value={form.place as Place}
              onChange={(place) => setForm({ ...form, place })}
            />
            <Field label="Observações">
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
