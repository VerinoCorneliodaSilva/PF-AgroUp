import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  CheckCircle2,
  Edit3,
  Heart,
  ImagePlus,
  MapPin,
  Package,
  ShieldCheck,
  Trash2,
  Truck,
  UserRound,
  WifiOff,
  Warehouse,
} from "lucide-react";
import type { Category, Place, Product, Stop, User } from "../data/types";
import { useDB, toast } from "../store/db";
import {
  computeFinance,
  currentFees,
  findUser,
  isListed,
  ORDER_STATUS,
  PRODUCT_STATUS,
  productDisplay,
  representedFarmers,
  stockOf,
  userName,
} from "../store/selectors";
import {
  createOrder,
  markSoldOffPlatform,
  publishProduct,
  queueOffline,
  saveDraft,
  setProductStatus,
  toggleFavorite,
  updateProduct,
  type ProductInput,
} from "../store/actions";
import { municipalitiesOf, PROVINCE_NAMES } from "../data/geo";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  DemoTag,
  Field,
  IdTag,
  Input,
  KV,
  Modal,
  SearchInput,
  Select,
  StatusBadge,
  Stepper,
  Textarea,
  Toggle,
} from "./ui";
import { LocationPicker } from "./LocationPicker";
import { PhotoCapture } from "./PhotoCapture";
import { ago, dateFull, dateTime, kz, num, todayISO } from "../lib/format";
import { Link, navigate } from "../lib/router";

export const CONDITIONS = [
  "Seco",
  "Seco e debulhado",
  "Seco ao sol",
  "Fresco",
  "Fresco, perecível",
  "Verde, para maturação",
  "Maduro",
  "Em secagem (colheita prevista)",
];

export function unitWeight(unit: string) {
  const m = unit.match(/(\d+)\s*kg/);
  if (m) return Number(m[1]);
  if (unit === "tonelada") return 1000;
  if (unit === "cacho") return 15;
  return 1;
}

export function ProductCard({
  p,
  user,
  onClick,
}: {
  p: Product;
  user?: User;
  onClick: () => void;
}) {
  const db = useDB();
  const farmer = findUser(db, p.farmerId);
  const s = stockOf(db, p);
  const disp = productDisplay(db, p);
  const fav = user?.role === "buyer" && (db.favorites[user.id] ?? []).includes(p.id);
  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-[0_1px_2px_rgba(16,24,16,0.04)] transition hover:border-forest-300 hover:shadow-lg">
      <button
        type="button"
        onClick={onClick}
        className="relative block aspect-[4/3] overflow-hidden bg-stone-100 text-left"
      >
        <img
          src={p.photos[0]}
          alt={p.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          <StatusBadge map={PRODUCT_STATUS} value={disp} />
        </div>
        {p.agentId && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-forest-900/85 px-1.5 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur">
            <ShieldCheck className="size-3" /> Agente {p.agentId}
          </span>
        )}
      </button>
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={onClick} className="min-w-0 text-left">
            <div className="truncate text-[15px] font-bold text-stone-900">{p.name}</div>
            <div className="truncate text-xs text-stone-500">{p.variety}</div>
          </button>
          {user?.role === "buyer" && (
            <button
              type="button"
              aria-label="Favorito"
              onClick={() => toggleFavorite(user.id, p.id)}
              className={cn(
                "rounded-lg p-1.5 transition",
                fav ? "text-red-500" : "text-stone-300 hover:text-stone-500",
              )}
            >
              <Heart className={cn("size-4", fav && "fill-red-500")} />
            </button>
          )}
        </div>
        <div className="mt-2 flex items-baseline gap-1">
          <span className="text-lg font-extrabold text-forest-800 tabular-nums">{kz(p.price)}</span>
          <span className="text-xs text-stone-500">/ {p.unit}</span>
          {p.negotiable && (
            <Badge tone="brand" className="ml-auto">
              Negociável
            </Badge>
          )}
        </div>
        <div className="mt-2 space-y-1 text-[12.5px] text-stone-600">
          <div className="flex items-center gap-1.5">
            <Package className="size-3.5 text-stone-400" />
            <span>
              <b className="text-stone-800">{num(s.available)}</b> de {num(s.total)} disponíveis
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="size-3.5 text-stone-400" />
            <span className="truncate">
              {p.place.locality}, {p.place.municipality}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <UserRound className="size-3.5 text-stone-400" />
            <span className="truncate">
              {farmer?.name} · <span className="font-mono text-[11px]">{p.farmerId}</span>
            </span>
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-stone-400">
          <span>{p.condition}</span>
          <span>Publicado {ago(p.createdAt)}</span>
        </div>
      </div>
    </div>
  );
}

export function StockBar({ p }: { p: Product }) {
  const db = useDB();
  const s = stockOf(db, p);
  const pct = (n: number) => (s.total ? (n / s.total) * 100 : 0);
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
        <div className="bg-forest-700" style={{ width: `${pct(s.sold)}%` }} title="Vendido" />
        <div className="bg-amber-400" style={{ width: `${pct(s.reserved)}%` }} title="Reservado" />
        <div className="bg-leaf-300" style={{ width: `${pct(s.available)}%` }} title="Disponível" />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-stone-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-leaf-300" />
          Disponível {num(s.available)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-400" />
          Reservado {num(s.reserved)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-forest-700" />
          Vendido {num(s.sold)}
        </span>
        {s.pending > 0 && (
          <span className="text-stone-500">
            · {s.pendingOrders} pedido(s) pendente(s) ({num(s.pending)}), sem reserva
          </span>
        )}
      </div>
    </div>
  );
}

export function Gallery({ p }: { p: Product }) {
  const [i, setI] = useState(0);
  const items = [
    ...p.photos.map((src) => ({ type: "img" as const, src })),
    ...(p.video ? [{ type: "video" as const, src: p.video }] : []),
  ];
  const cur = items[Math.min(i, items.length - 1)];
  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-stone-100">
        {cur?.type === "video" ? (
          <video src={cur.src} controls className="h-full w-full bg-black object-contain" />
        ) : (
          <img src={cur?.src} alt={p.name} className="h-full w-full object-cover" />
        )}
        {p.demoPhoto && cur?.type === "img" && (
          <span className="absolute right-2 bottom-2">
            <DemoTag>Fotografia ilustrativa (demo)</DemoTag>
          </span>
        )}
      </div>
      {items.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {items.map((it, j) => (
            <button
              key={j}
              type="button"
              onClick={() => setI(j)}
              className={cn(
                "size-16 shrink-0 overflow-hidden rounded-lg border-2",
                j === i ? "border-forest-600" : "border-transparent",
              )}
            >
              {it.type === "img" ? (
                <img src={it.src} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-stone-800 text-[10px] font-bold text-white">
                  VÍDEO
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------- Product management view ----------------
export function ProductManage({
  productId,
  user,
  backTo,
}: {
  productId: string;
  user: User;
  backTo: string;
}) {
  const db = useDB();
  const p = db.products.find((x) => x.id === productId);
  const [edit, setEdit] = useState<Partial<Product> | null>(null);
  const [media, setMedia] = useState<{ photos: string[]; video?: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  if (!p) return <Alert tone="danger">Produto não encontrado.</Alert>;
  const farmer = findUser(db, p.farmerId)!;
  const agent = findUser(db, p.agentId);
  const s = stockOf(db, p);
  const disp = productDisplay(db, p);
  const orders = db.orders
    .filter((o) => o.productId === p.id && o.status !== "draft")
    .sort((a, b) => b.createdAt - a.createdAt);
  const logs = db.logs.filter((l) => l.refs.productId === p.id).sort((a, b) => b.at - a.at);
  const isAgent = user.role === "agent" && farmer.farmer?.agentId === user.id;
  const canManage =
    user.role === "admin" ||
    user.id === p.farmerId ||
    (isAgent && !!farmer.farmer?.representation.allowPublish);
  const offline = isAgent && db.devices[user.id] && !db.devices[user.id].online;
  const orderBase = user.role === "admin" ? "/admin/orders" : `/${user.role}/orders`;

  const save = (patch: Partial<Product>, summary: string) => {
    if (offline) {
      queueOffline(user.id, "update_product", `${summary} — ${p.name} (${p.id})`, {
        productId: p.id,
        patch,
        farmerId: p.farmerId,
      });
      return true;
    }
    return updateProduct(user.id, p.id, patch, summary).ok;
  };

  return (
    <div className="space-y-4">
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> Voltar
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">{p.name}</h1>
            <StatusBadge map={PRODUCT_STATUS} value={disp} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-stone-500">
            <IdTag id={p.id} copy /> · {p.variety} · publicado {dateFull(p.createdAt)}
          </div>
        </div>
        {canManage && p.status !== "removed" && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              icon={<Edit3 className="size-4" />}
              onClick={() =>
                setEdit({
                  price: p.price,
                  quantityTotal: p.quantityTotal,
                  negotiable: p.negotiable,
                  availability: p.availability,
                  availableFrom: p.availableFrom,
                  harvestDate: p.harvestDate,
                  condition: p.condition,
                  description: p.description,
                  notes: p.notes,
                  pickupPoint: p.pickupPoint,
                })
              }
            >
              Editar
            </Button>
            <Button
              variant="outline"
              icon={<ImagePlus className="size-4" />}
              onClick={() => setMedia({ photos: p.photos, video: p.video })}
            >
              Fotos e vídeo
            </Button>
            {p.status === "active" ? (
              <Button variant="outline" onClick={() => setProductStatus(user.id, p.id, "sold_out")}>
                Marcar esgotado
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setProductStatus(user.id, p.id, "active")}>
                Reativar
              </Button>
            )}
          </div>
        )}
      </div>

      {p.agentId && (
        <Alert tone="brand" icon={<ShieldCheck className="size-4" />}>
          {user.id === p.farmerId ? (
            <>
              <b>Publicado por um agente AgroUpp em sua representação.</b> Agente {agent?.name} (
              {p.agentId}). A publicação pertence-lhe e pode geri-la diretamente.
            </>
          ) : (
            <>
              Publicação assistida: pertence a <b>{farmer.name}</b> ({farmer.id}); publicada pelo
              agente <b>{agent?.name}</b> ({p.agentId}).
            </>
          )}
        </Alert>
      )}
      {offline && (
        <Alert tone="warning" icon={<WifiOff className="size-4" />}>
          Modo offline: as alterações ficam guardadas no dispositivo até à sincronização.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <Card>
            <Gallery p={p} />
          </Card>
          <Card>
            <CardHeader title="Pedidos deste produto" subtitle={`${orders.length} pedido(s)`} />
            {orders.length === 0 ? (
              <p className="text-sm text-stone-500">Ainda sem pedidos.</p>
            ) : (
              <div className="-mx-4 divide-y divide-stone-100 sm:-mx-5">
                {orders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => navigate(`${orderBase}/${o.id}`)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50 sm:px-5"
                  >
                    <IdTag id={o.id} />
                    <div className="min-w-0 flex-1 text-[13px]">
                      <div className="truncate font-semibold text-stone-800">
                        {userName(db, o.buyerId)}
                      </div>
                      <div className="text-xs text-stone-500">
                        {o.agreedQuantity} × {kz(o.agreedUnitPrice)} · {ago(o.createdAt)}
                      </div>
                    </div>
                    <StatusBadge map={ORDER_STATUS} value={o.status} />
                  </button>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHeader title="Histórico da publicação" />
            <ol className="space-y-2.5">
              {logs.map((l) => (
                <li key={l.id} className="text-[13px]">
                  <div className="text-stone-800">{l.description}</div>
                  <div className="text-[11px] text-stone-400">
                    {dateTime(l.at)} · {userName(db, l.actorId)} ({l.actorId})
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-extrabold text-forest-800">{kz(p.price)}</span>
                <span className="text-sm text-stone-500"> / {p.unit}</span>
              </div>
              {p.negotiable && <Badge tone="brand">Negociável</Badge>}
            </div>
            <div className="mt-4">
              <StockBar p={p} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[
                ["Total", s.total],
                ["Disponível", s.available],
                ["Vendido", s.sold],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-stone-50 py-2">
                  <div className="text-lg font-extrabold tabular-nums">{v}</div>
                  <div className="text-[11px] text-stone-500">{k}</div>
                </div>
              ))}
            </div>
            {canManage && p.status === "active" && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => markSoldOffPlatform(user.id, p.id)}
                  disabled={s.available === 0}
                >
                  Marcar restante como vendido
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-700 hover:bg-red-50"
                  icon={<Trash2 className="size-3.5" />}
                  onClick={() => setConfirmRemove(true)}
                >
                  Remover publicação
                </Button>
              </div>
            )}
          </Card>
          <Card>
            <CardHeader title="Detalhes" />
            <KV
              cols={1}
              items={[
                ["Agricultor", `${farmer.name} (${farmer.id})`],
                [
                  "Publicado por",
                  p.agentId ? `Agente ${agent?.name} (${p.agentId})` : `${farmer.name} (autónomo)`,
                ],
                ["Categoria", p.category],
                ["Descrição", p.description],
                ["Data de colheita", dateFull(p.harvestDate)],
                [
                  "Disponibilidade",
                  p.availability === "immediate"
                    ? "Imediata"
                    : `A partir de ${dateFull(p.availableFrom!)}`,
                ],
                ["Estado / qualidade", `${p.condition} · ${p.quality}`],
                ["Armazenamento", p.storage],
                [
                  "Localização",
                  `${p.place.locality}, ${p.place.commune}, ${p.place.municipality} (${p.place.province})`,
                ],
                ["Ponto de recolha", p.pickupPoint],
                ["Observações", p.notes || "—"],
                ["Última atualização", dateTime(p.updatedAt)],
              ]}
            />
          </Card>
        </div>
      </div>

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Editar publicação"
        subtitle={`Vendido + reservado: ${s.sold + s.reserved} ${p.unit}. A quantidade total não pode ser inferior.`}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setEdit(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!edit) return;
                const changes: string[] = [];
                if (edit.price !== p.price)
                  changes.push(`preço ${kz(p.price)} → ${kz(edit.price ?? 0)}`);
                if (edit.quantityTotal !== p.quantityTotal)
                  changes.push(`quantidade total ${p.quantityTotal} → ${edit.quantityTotal}`);
                if (edit.availability !== p.availability || edit.availableFrom !== p.availableFrom)
                  changes.push("disponibilidade atualizada");
                if (edit.condition !== p.condition) changes.push(`estado: ${edit.condition}`);
                if (
                  edit.description !== p.description ||
                  edit.notes !== p.notes ||
                  edit.pickupPoint !== p.pickupPoint ||
                  edit.harvestDate !== p.harvestDate ||
                  edit.negotiable !== p.negotiable
                )
                  changes.push("detalhes atualizados");
                if (!changes.length) return setEdit(null);
                if (save(edit, changes.join(", "))) setEdit(null);
              }}
            >
              Guardar alterações
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`Preço por ${p.unit} (Kz)`}>
              <Input
                type="number"
                value={edit.price}
                onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })}
              />
            </Field>
            <Field
              label={`Quantidade total (${p.unit})`}
              hint={`Disponível após alteração: ${Math.max(0, (edit.quantityTotal ?? 0) - s.sold - s.reserved)}`}
            >
              <Input
                type="number"
                value={edit.quantityTotal}
                onChange={(e) => setEdit({ ...edit, quantityTotal: Number(e.target.value) })}
              />
            </Field>
            <Field label="Disponibilidade">
              <Select
                value={edit.availability}
                onChange={(e) =>
                  setEdit({ ...edit, availability: e.target.value as Product["availability"] })
                }
              >
                <option value="immediate">Imediata</option>
                <option value="scheduled">A partir de uma data</option>
              </Select>
            </Field>
            {edit.availability === "scheduled" ? (
              <Field label="Disponível a partir de">
                <Input
                  type="date"
                  value={edit.availableFrom ?? ""}
                  onChange={(e) => setEdit({ ...edit, availableFrom: e.target.value })}
                />
              </Field>
            ) : (
              <Field label="Data de colheita">
                <Input
                  type="date"
                  value={edit.harvestDate}
                  onChange={(e) => setEdit({ ...edit, harvestDate: e.target.value })}
                />
              </Field>
            )}
            <Field label="Estado do produto">
              <Select
                value={edit.condition}
                onChange={(e) => setEdit({ ...edit, condition: e.target.value })}
              >
                {[...new Set([edit.condition ?? "", ...CONDITIONS])].filter(Boolean).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Ponto de recolha">
              <Input
                value={edit.pickupPoint}
                onChange={(e) => setEdit({ ...edit, pickupPoint: e.target.value })}
              />
            </Field>
            <div className="sm:col-span-2">
              <Toggle
                checked={!!edit.negotiable}
                onChange={(v) => setEdit({ ...edit, negotiable: v })}
                label="Preço negociável"
              />
            </div>
            <Field label="Descrição" className="sm:col-span-2">
              <Textarea
                value={edit.description}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              />
            </Field>
            <Field label="Observações" className="sm:col-span-2">
              <Textarea
                value={edit.notes ?? ""}
                onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
      <Modal
        open={!!media}
        onClose={() => setMedia(null)}
        title="Fotografias e vídeo"
        size="lg"
        footer={
          <Button
            disabled={!media?.photos.length}
            onClick={() => {
              if (!media) return;
              if (
                save(
                  { photos: media.photos, video: media.video, demoPhoto: false },
                  `fotografias atualizadas (${media.photos.length})${media.video ? " e vídeo" : ""}`,
                )
              )
                setMedia(null);
            }}
          >
            Guardar
          </Button>
        }
      >
        {media && (
          <PhotoCapture
            photos={media.photos}
            onChange={(photos) => setMedia({ ...media, photos })}
            video={media.video}
            onVideo={(video) => setMedia({ ...media, video })}
          />
        )}
      </Modal>
      <Modal
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title="Remover publicação?"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmRemove(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const r = setProductStatus(
                  user.id,
                  p.id,
                  "removed",
                  user.role === "admin" ? "pela administração" : "",
                );
                if (r.ok) setConfirmRemove(false);
              }}
            >
              Remover
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-700">
          A publicação deixa de aparecer no marketplace. O histórico de pedidos e vendas é mantido.
          Não é possível remover com pedidos ativos.
        </p>
      </Modal>
    </div>
  );
}

// ---------------- Publish wizard ----------------
interface DraftData {
  farmerId: string;
  name: string;
  category: Category;
  variety: string;
  description: string;
  quantity: string;
  unit: string;
  unitWeightKg: string;
  price: string;
  negotiable: boolean;
  availability: "immediate" | "scheduled";
  availableFrom: string;
  harvestDate: string;
  condition: string;
  quality: string;
  storage: string;
  place: Place;
  pickupPoint: string;
  notes: string;
  photos: string[];
  video?: string;
}

export function PublishWizard({
  user,
  presetFarmerId,
  requestId,
  draftId,
}: {
  user: User;
  presetFarmerId?: string;
  requestId?: string;
  draftId?: string;
}) {
  const db = useDB();
  const isAgent = user.role === "agent";
  const device = isAgent ? db.devices[user.id] : undefined;
  const offline = !!device && !device.online;
  const draft = draftId ? device?.drafts.find((d) => d.id === draftId) : undefined;
  const farmers = isAgent ? representedFarmers(db, user.id) : [user];
  const offlineFarmers = isAgent
    ? (device?.queue ?? []).filter((q) => q.kind === "register_farmer" && q.status !== "synced")
    : [];
  const initialFarmer = draft?.data?.farmerId ?? presetFarmerId ?? (isAgent ? "" : user.id);
  const fp = findUser(db, initialFarmer);
  const cats = db.settings.categories.filter((c) => c.active);
  const [d, setD] = useState<DraftData>(
    () =>
      (draft?.data as DraftData) ?? {
        farmerId: initialFarmer,
        name: "",
        category: cats[0]?.name ?? "Cereais",
        variety: "",
        description: "",
        quantity: "",
        unit: cats[0]?.units[0] ?? "saco 50 kg",
        unitWeightKg: String(unitWeight(cats[0]?.units[0] ?? "saco 50 kg")),
        price: "",
        negotiable: true,
        availability: "immediate",
        availableFrom: todayISO(7),
        harvestDate: todayISO(-3),
        condition: "Seco",
        quality: "1.ª qualidade",
        storage: "",
        place: fp?.place ?? user.place,
        pickupPoint: fp?.place.address ?? "",
        notes: "",
        photos: [],
      },
  );
  const steps = isAgent
    ? ["Agricultor", "Produto", "Fotografias", "Confirmação", "Publicação"]
    : ["Produto", "Fotografias", "Confirmação", "Publicação"];
  const [step, setStep] = useState(isAgent && initialFarmer ? 1 : 0);
  const [q, setQ] = useState("");
  const [checks, setChecks] = useState({
    identity: false,
    product: false,
    consent: "" as string,
    code: "",
    codeSent: false,
  });
  const [result, setResult] = useState<{ id?: string; queued?: boolean } | null>(null);
  const [dId, setDId] = useState(draftId);
  const S = isAgent
    ? { farmer: 0, product: 1, photos: 2, confirm: 3, done: 4 }
    : { farmer: -1, product: 0, photos: 1, confirm: 2, done: 3 };
  const farmer = findUser(db, d.farmerId);
  const offFarmer = offlineFarmers.find((x) => x.payload.tempId === d.farmerId);
  const farmerName = farmer?.name ?? offFarmer?.payload.data.name ?? "";
  const set = (patch: Partial<DraftData>) => setD((x) => ({ ...x, ...patch }));
  const catUnits = cats.find((c) => c.name === d.category)?.units ?? ["kg"];
  const demoCode = "4827";

  const productValid =
    d.name.trim() &&
    Number(d.quantity) > 0 &&
    Number(d.price) > 0 &&
    d.unit &&
    d.pickupPoint.trim();
  const canNext =
    step === S.farmer
      ? !!d.farmerId && (offFarmer || farmer?.farmer?.representation.allowPublish)
      : step === S.product
        ? !!productValid
        : step === S.photos
          ? d.photos.length > 0
          : step === S.confirm
            ? isAgent
              ? checks.identity &&
                checks.product &&
                !!checks.consent &&
                (checks.consent !== "sms" || checks.code === demoCode)
              : checks.product
            : false;

  const input = (): ProductInput => ({
    name: d.name.trim(),
    category: d.category,
    variety: d.variety.trim(),
    description: d.description.trim(),
    unit: d.unit,
    unitWeightKg: Number(d.unitWeightKg) || unitWeight(d.unit),
    quantityTotal: Number(d.quantity),
    price: Number(d.price),
    negotiable: d.negotiable,
    availability: d.availability,
    availableFrom: d.availability === "scheduled" ? d.availableFrom : undefined,
    harvestDate: d.harvestDate,
    condition: d.condition,
    quality: d.quality,
    storage: d.storage || "Não indicado",
    place: d.place,
    pickupPoint: d.pickupPoint.trim(),
    notes: d.notes.trim() || undefined,
    photos: d.photos,
    video: d.video,
  });

  const publish = () => {
    if (offline || offFarmer) {
      queueOffline(
        user.id,
        "publish_product",
        `Publicar ${d.name} (${d.quantity} × ${d.unit}) para ${farmerName}`,
        { farmerId: d.farmerId, data: input(), requestId },
      );
      setResult({ queued: true });
      setStep(S.done);
      return;
    }
    const r = publishProduct(user.id, d.farmerId, input(), requestId);
    if (r.ok) {
      setResult({ id: r.value });
      setStep(S.done);
    }
  };

  const filteredFarmers = farmers.filter(
    (f) => !q || `${f.name} ${f.id} ${f.phone}`.toLowerCase().includes(q.toLowerCase()),
  );

  if (step === S.done && result) {
    const p = result.id ? db.products.find((x) => x.id === result.id) : undefined;
    return (
      <Card className="mx-auto max-w-2xl">
        <div className="flex flex-col items-center py-4 text-center">
          <span
            className={cn(
              "inline-flex size-14 items-center justify-center rounded-full",
              result.queued ? "bg-amber-100 text-amber-700" : "bg-leaf-100 text-leaf-700",
            )}
          >
            {result.queued ? <WifiOff className="size-7" /> : <CheckCircle2 className="size-7" />}
          </span>
          <h2 className="mt-3 text-xl font-extrabold text-stone-900">
            {result.queued ? "Guardado no dispositivo" : "Produto publicado"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-stone-500">
            {result.queued
              ? "Sem ligação: a publicação fica pendente e só aparece no marketplace após a sincronização."
              : "A publicação já está visível no marketplace, na conta do agricultor, no painel do agente e na administração."}
          </p>
        </div>
        <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
          {[
            ["Produto", `${d.name} · ${d.quantity} × ${d.unit}`],
            ["ID do produto", p ? p.id : "Atribuído na sincronização"],
            ["Agricultor", farmerName],
            [
              "ID do agricultor",
              d.farmerId.startsWith("TMP-") ? "Pendente de sincronização" : d.farmerId,
            ],
            ...(isAgent
              ? [
                  ["Publicado por", `Agente ${user.name}`],
                  ["ID do agente", user.id],
                ]
              : []),
            ["Estado", result.queued ? "Pendente de sincronização" : "Disponível"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 px-4 py-2.5 text-[13px]">
              <span className="text-stone-500">{k}</span>
              <span className="text-right font-semibold text-stone-900">{v}</span>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {p && (
            <Button onClick={() => navigate(`/${user.role}/products/${p.id}`)}>
              Ver publicação
            </Button>
          )}
          {result.queued && (
            <Button onClick={() => navigate("/agent/sync")}>Ver sincronização</Button>
          )}
          <Button variant="outline" onClick={() => navigate(`/${user.role}/products`)}>
            Os meus produtos
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <Stepper steps={steps} current={step} />
      </Card>
      {offline && (
        <Alert tone="warning" icon={<WifiOff className="size-4" />}>
          Modo offline: pode concluir o registo. A publicação fica guardada no dispositivo até
          sincronizar.
        </Alert>
      )}

      {step === S.farmer && (
        <Card>
          <CardHeader
            title="1. Identificar o agricultor"
            subtitle="Pesquise pelo nome, telefone ou ID (ex.: AGR-000145)"
          />
          <SearchInput value={q} onChange={setQ} placeholder="Nome, telefone ou ID do agricultor" />
          <div className="mt-3 max-h-[380px] divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200">
            {[
              ...filteredFarmers.map((f) => ({
                id: f.id,
                name: f.name,
                sub: `${f.place.locality} · ${f.phone}`,
                ok: !!f.farmer?.representation.allowPublish,
                pending: f.verification !== "verified",
                offline: false,
              })),
              ...offlineFarmers.map((x) => ({
                id: x.payload.tempId as string,
                name: x.payload.data.name as string,
                sub: "Registado offline — por sincronizar",
                ok: true,
                pending: true,
                offline: true,
              })),
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  f.ok &&
                  set({
                    farmerId: f.id,
                    place: findUser(db, f.id)?.place ?? d.place,
                    pickupPoint: findUser(db, f.id)?.place.address ?? d.pickupPoint,
                  })
                }
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-3 text-left transition",
                  d.farmerId === f.id ? "bg-forest-50" : "hover:bg-stone-50",
                  !f.ok && "opacity-60",
                )}
              >
                <Avatar userId={f.id} name={f.name} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-stone-900">{f.name}</span>
                    <IdTag id={f.offline ? "TEMP" : f.id} />
                    {f.pending && <Badge tone="warning">Em verificação</Badge>}
                  </div>
                  <div className="text-xs text-stone-500">{f.sub}</div>
                  {!f.ok && (
                    <div className="text-xs font-semibold text-red-600">
                      Sem autorização para publicação assistida
                    </div>
                  )}
                </div>
                {d.farmerId === f.id && <Check className="size-5 text-forest-700" />}
              </button>
            ))}
            {filteredFarmers.length === 0 && offlineFarmers.length === 0 && (
              <div className="p-6 text-center text-sm text-stone-500">
                Nenhum agricultor encontrado.
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-stone-600">
            <span>O agricultor ainda não tem conta?</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate("/agent/register-farmer?next=publish")}
            >
              Registar agricultor
            </Button>
          </div>
        </Card>
      )}

      {step === S.product && (
        <Card>
          <CardHeader
            title={`${isAgent ? "2" : "1"}. Identificar o produto`}
            subtitle={
              isAgent
                ? `Em representação de ${farmerName} (${d.farmerId.startsWith("TMP-") ? "pendente" : d.farmerId})`
                : "Informação completa ajuda os compradores a decidir"
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome do produto" required>
              <Input
                value={d.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="Ex.: Milho amarelo"
              />
            </Field>
            <Field label="Categoria" required>
              <Select
                value={d.category}
                onChange={(e) => {
                  const c = cats.find((x) => x.name === e.target.value);
                  set({
                    category: e.target.value as Category,
                    unit: c?.units[0] ?? d.unit,
                    unitWeightKg: String(unitWeight(c?.units[0] ?? d.unit)),
                  });
                }}
              >
                {cats.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Variedade">
              <Input
                value={d.variety}
                onChange={(e) => set({ variety: e.target.value })}
                placeholder="Ex.: ciclo médio, casca roxa"
              />
            </Field>
            <Field label="Qualidade">
              <Select value={d.quality} onChange={(e) => set({ quality: e.target.value })}>
                <option>1.ª qualidade</option>
                <option>2.ª qualidade</option>
                <option>Misto</option>
              </Select>
            </Field>
            <Field label="Descrição" className="sm:col-span-2">
              <Textarea
                value={d.description}
                onChange={(e) => set({ description: e.target.value })}
                placeholder="Como foi colhido, seco, embalado…"
              />
            </Field>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <Field label="Quantidade" required>
                <Input
                  type="number"
                  min={1}
                  value={d.quantity}
                  onChange={(e) => set({ quantity: e.target.value })}
                  placeholder="30"
                />
              </Field>
              <Field label="Unidade" required>
                <Select
                  value={d.unit}
                  onChange={(e) =>
                    set({ unit: e.target.value, unitWeightKg: String(unitWeight(e.target.value)) })
                  }
                >
                  {catUnits.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Peso/unid. (kg)">
                <Input
                  type="number"
                  value={d.unitWeightKg}
                  onChange={(e) => set({ unitWeightKg: e.target.value })}
                />
              </Field>
            </div>
            <Field label={`Preço pretendido por ${d.unit} (Kz)`} required>
              <Input
                type="number"
                min={1}
                value={d.price}
                onChange={(e) => set({ price: e.target.value })}
                placeholder="12500"
              />
            </Field>
            <div className="flex items-end pb-2">
              <Toggle
                checked={d.negotiable}
                onChange={(v) => set({ negotiable: v })}
                label="Preço negociável"
              />
            </div>
            <Field label="Disponibilidade">
              <Select
                value={d.availability}
                onChange={(e) => set({ availability: e.target.value as DraftData["availability"] })}
              >
                <option value="immediate">Imediata</option>
                <option value="scheduled">A partir de uma data</option>
              </Select>
            </Field>
            {d.availability === "scheduled" ? (
              <Field label="Disponível a partir de">
                <Input
                  type="date"
                  value={d.availableFrom}
                  onChange={(e) => set({ availableFrom: e.target.value })}
                />
              </Field>
            ) : (
              <div />
            )}
            <Field label="Data de colheita">
              <Input
                type="date"
                value={d.harvestDate}
                onChange={(e) => set({ harvestDate: e.target.value })}
              />
            </Field>
            <Field label="Estado do produto">
              <Select value={d.condition} onChange={(e) => set({ condition: e.target.value })}>
                {CONDITIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Condições de armazenamento" className="sm:col-span-2">
              <Input
                value={d.storage}
                onChange={(e) => set({ storage: e.target.value })}
                placeholder="Ex.: armazém de adobe, sacos sobre estrados"
              />
            </Field>
          </div>
          <div className="mt-5 border-t border-stone-100 pt-4">
            <div className="mb-3 text-sm font-bold text-stone-800">
              Localização e ponto de recolha
            </div>
            <LocationPicker value={d.place} onChange={(place) => set({ place })} />
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Ponto de recolha" required>
                <Input
                  value={d.pickupPoint}
                  onChange={(e) => set({ pickupPoint: e.target.value })}
                  placeholder="Ex.: Unidade AgroUpp de Fucaúma"
                />
              </Field>
              <Field label="Observações">
                <Input value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
              </Field>
            </div>
          </div>
        </Card>
      )}

      {step === S.photos && (
        <Card>
          <CardHeader
            title={`${isAgent ? "3" : "2"}. Fotografias reais do produto`}
            subtitle="Capture na lavra ou no armazém. Mínimo 1 fotografia."
            icon={<Camera className="size-4" />}
          />
          <PhotoCapture
            photos={d.photos}
            onChange={(photos) => set({ photos })}
            video={d.video}
            onVideo={(video) => set({ video })}
          />
        </Card>
      )}

      {step === S.confirm && (
        <Card>
          <CardHeader title={`${isAgent ? "4" : "3"}. Confirmar antes de publicar`} />
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <img
              src={d.photos[0]}
              alt=""
              className="aspect-square w-full rounded-xl object-cover"
            />
            <KV
              items={[
                [
                  "Agricultor",
                  `${farmerName} (${d.farmerId.startsWith("TMP-") ? "pendente" : d.farmerId})`,
                ],
                ["Produto", `${d.name}${d.variety ? ` — ${d.variety}` : ""}`],
                [
                  "Quantidade",
                  `${d.quantity} × ${d.unit} (${num(Number(d.quantity) * Number(d.unitWeightKg))} kg)`,
                ],
                [
                  "Preço",
                  `${kz(Number(d.price))} / ${d.unit}${d.negotiable ? " · negociável" : ""}`,
                ],
                ["Localização", `${d.place.locality}, ${d.place.municipality}`],
                [
                  "Disponibilidade",
                  d.availability === "immediate"
                    ? "Imediata"
                    : `A partir de ${dateFull(d.availableFrom)}`,
                ],
                ["Fotografias", `${d.photos.length}${d.video ? " + vídeo" : ""}`],
                ["Ponto de recolha", d.pickupPoint],
              ]}
            />
          </div>
          <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
            {isAgent && (
              <>
                <label className="flex items-start gap-2 text-[13px] text-stone-700">
                  <input
                    type="checkbox"
                    checked={checks.identity}
                    onChange={(e) => setChecks({ ...checks, identity: e.target.checked })}
                    className="mt-0.5 size-4 accent-forest-700"
                  />
                  Confirmei a identidade do agricultor ({farmerName}) e que o produto lhe pertence.
                </label>
                <Field
                  label="Confirmação do agricultor"
                  required
                  hint="O agricultor deve autorizar esta publicação."
                >
                  <Select
                    value={checks.consent}
                    onChange={(e) => setChecks({ ...checks, consent: e.target.value })}
                  >
                    <option value="">Selecione…</option>
                    <option value="presencial">Presencial (agricultor presente)</option>
                    <option value="call">Por chamada telefónica</option>
                    <option value="sms">Código por SMS</option>
                  </Select>
                </Field>
                {checks.consent === "sms" && (
                  <div className="flex flex-wrap items-end gap-2 rounded-lg bg-stone-50 p-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setChecks({ ...checks, codeSent: true });
                        toast(
                          `SMS simulado enviado a ${farmer?.phone ?? "agricultor"}. Código de demonstração: ${demoCode}`,
                          "info",
                        );
                      }}
                    >
                      {checks.codeSent ? "Reenviar código" : "Enviar código ao agricultor"}
                    </Button>
                    <Field label="Código indicado pelo agricultor" className="w-44">
                      <Input
                        value={checks.code}
                        onChange={(e) => setChecks({ ...checks, code: e.target.value })}
                        placeholder="0000"
                      />
                    </Field>
                    {checks.code === demoCode && <Badge tone="success">Código válido</Badge>}
                  </div>
                )}
              </>
            )}
            <label className="flex items-start gap-2 text-[13px] text-stone-700">
              <input
                type="checkbox"
                checked={checks.product}
                onChange={(e) => setChecks({ ...checks, product: e.target.checked })}
                className="mt-0.5 size-4 accent-forest-700"
              />
              As fotografias, quantidade, preço e disponibilidade correspondem à realidade.
            </label>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          icon={<ArrowLeft className="size-4" />}
          disabled={step === 0}
          onClick={() => setStep((s) => s - 1)}
        >
          Anterior
        </Button>
        <div className="flex flex-wrap gap-2">
          {isAgent && step > 0 && (
            <Button
              variant="ghost"
              onClick={() =>
                setDId(
                  saveDraft(
                    user.id,
                    d.name ? `${d.name} — ${farmerName}` : `Rascunho — ${farmerName}`,
                    d,
                    dId,
                  ),
                )
              }
            >
              Guardar rascunho
            </Button>
          )}
          {step < S.confirm ? (
            <Button
              iconRight={<ArrowRight className="size-4" />}
              disabled={!canNext}
              onClick={() => setStep((s) => s + 1)}
            >
              Continuar
            </Button>
          ) : (
            <Button icon={<Check className="size-4" />} disabled={!canNext} onClick={publish}>
              {offline || offFarmer ? "Guardar para sincronizar" : "Publicar produto"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- Create order ----------------
export function CreateOrderModal({
  product,
  buyer,
  open,
  onClose,
}: {
  product: Product;
  buyer: User;
  open: boolean;
  onClose: () => void;
}) {
  const db = useDB();
  const s = stockOf(db, product);
  const [step, setStep] = useState(0);
  const [qty, setQty] = useState(String(Math.min(s.available, 20) || 1));
  const [price, setPrice] = useState(String(product.price));
  const [conditions, setConditions] = useState("");
  const [date, setDate] = useState(
    product.availability === "scheduled" && product.availableFrom
      ? product.availableFrom
      : todayISO(3),
  );
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<"own" | "agroupp" | "">("");
  const [destProv, setDestProv] = useState(buyer.place.province);
  const [destMun, setDestMun] = useState(buyer.place.municipality);
  const [destLabel, setDestLabel] = useState(
    buyer.buyer?.company ?? `${buyer.place.locality}, ${buyer.place.municipality}`,
  );
  const [pickupDate, setPickupDate] = useState(todayISO(2));
  const [cargo, setCargo] = useState(
    ["Hortícolas", "Frutas"].includes(product.category) ? "Carga perecível" : "Carga seca ensacada",
  );
  const [budget, setBudget] = useState("");
  const [payer, setPayer] = useState<"buyer" | "farmer" | "shared">("buyer");
  const [tConditions, setTConditions] = useState("");
  const q = Number(qty);
  const pr = Number(price);
  const qtyError =
    q <= 0
      ? "Indique uma quantidade."
      : q > s.available
        ? `Máximo disponível: ${s.available}`
        : undefined;
  const fin = computeFinance(
    currentFees(db.settings),
    q * pr,
    0,
    !!product.agentId,
    payer,
    mode === "own",
  );

  const destination = (): Stop => {
    const m = municipalitiesOf(destProv).find((x) => x.name === destMun);
    const sameAsBuyer = destProv === buyer.place.province && destMun === buyer.place.municipality;
    return {
      label: destLabel || destMun,
      province: destProv,
      municipality: destMun,
      lat: sameAsBuyer ? buyer.place.lat : (m?.lat ?? buyer.place.lat),
      lng: sameAsBuyer ? buyer.place.lng : (m?.lng ?? buyer.place.lng),
    };
  };

  const submit = (draft: boolean) => {
    const r = createOrder(buyer.id, {
      productId: product.id,
      quantity: q,
      unitPrice: pr,
      conditions,
      desiredDate: date,
      notes,
      transportMode: mode as "own" | "agroupp",
      destination: destination(),
      transport:
        mode === "agroupp"
          ? {
              pickupDate,
              cargoType: cargo,
              budget: budget ? Number(budget) : undefined,
              payer,
              conditions: tConditions,
            }
          : undefined,
      draft,
    });
    if (r.ok) {
      onClose();
      navigate(`/buyer/orders/${r.value}`);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Pedido: ${product.name}`}
      subtitle={`${product.id} · ${userName(db, product.farmerId)} · ${s.available} ${product.unit} disponíveis`}
      size="lg"
      footer={
        <>
          {step > 0 && (
            <Button
              variant="outline"
              icon={<ArrowLeft className="size-4" />}
              onClick={() => setStep(step - 1)}
            >
              Anterior
            </Button>
          )}
          {step < 2 ? (
            <Button
              iconRight={<ArrowRight className="size-4" />}
              disabled={step === 0 ? !!qtyError || pr <= 0 : !mode}
              onClick={() => setStep(step + 1)}
            >
              Continuar
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => submit(true)}>
                Guardar rascunho
              </Button>
              <Button icon={<Check className="size-4" />} onClick={() => submit(false)}>
                Enviar pedido
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="mb-4">
        <Stepper steps={["Detalhes", "Transporte", "Revisão"]} current={step} />
      </div>
      {step === 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label={`Quantidade pretendida (${product.unit})`}
            required
            error={qtyError}
            hint={`Disponível: ${s.available}`}
          >
            <Input
              type="number"
              min={1}
              max={s.available}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </Field>
          <Field
            label="Preço proposto por unidade (Kz)"
            hint={
              product.negotiable ? `Anunciado: ${kz(product.price)} · negociável` : "Preço fixo"
            }
          >
            <Input
              type="number"
              value={price}
              disabled={!product.negotiable}
              onChange={(e) => setPrice(e.target.value)}
            />
          </Field>
          <Field label="Data pretendida" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="rounded-lg bg-stone-50 p-3 text-[13px]">
            <div className="text-stone-500">Valor dos produtos</div>
            <div className="text-lg font-extrabold text-stone-900">{kz(q * pr)}</div>
          </div>
          <Field label="Condições" className="sm:col-span-2">
            <Textarea
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="Ex.: sacos pesados na recolha, pagamento após receção."
            />
          </Field>
          <Field label="Observações" className="sm:col-span-2">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <p className="text-xs text-stone-500 sm:col-span-2">
            O pedido não reserva stock: a quantidade só fica reservada quando o agricultor confirmar
            a venda.
          </p>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-4">
          <div className="text-[15px] font-bold text-stone-900">
            Como pretende realizar o transporte?
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                v: "own" as const,
                t: "Tenho transporte próprio",
                d: "A recolha é organizada por si. Sem tarifa de transporte.",
                I: Warehouse,
              },
              {
                v: "agroupp" as const,
                t: "Solicitar transporte através do AgroUpp",
                d: "Transportadores disponíveis enviam propostas que pode negociar.",
                I: Truck,
              },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => setMode(o.v)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border-2 p-4 text-left transition",
                  mode === o.v
                    ? "border-forest-700 bg-forest-50"
                    : "border-stone-200 hover:border-stone-300",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
                    mode === o.v ? "bg-forest-800 text-white" : "bg-stone-100 text-stone-600",
                  )}
                >
                  <o.I className="size-4.5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-stone-900">{o.t}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">{o.d}</span>
                </span>
              </button>
            ))}
          </div>
          {mode === "own" && (
            <Alert tone="brand">
              A recolha será organizada pelo comprador no ponto de recolha: {product.pickupPoint} (
              {product.place.locality}, {product.place.municipality}).
            </Alert>
          )}
          {mode === "agroupp" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Origem">
                <Input
                  value={`${product.place.locality}, ${product.place.municipality}`}
                  disabled
                />
              </Field>
              <Field label="Designação do destino">
                <Input value={destLabel} onChange={(e) => setDestLabel(e.target.value)} />
              </Field>
              <Field label="Província de destino">
                <Select
                  value={destProv}
                  onChange={(e) => {
                    setDestProv(e.target.value);
                    setDestMun(municipalitiesOf(e.target.value)[0]?.name ?? "");
                  }}
                >
                  {PROVINCE_NAMES.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Município de destino">
                <Select value={destMun} onChange={(e) => setDestMun(e.target.value)}>
                  {municipalitiesOf(destProv).map((m) => (
                    <option key={m.name}>{m.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Data pretendida para recolha">
                <Input
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                />
              </Field>
              <Field label="Tipo de carga">
                <Select value={cargo} onChange={(e) => setCargo(e.target.value)}>
                  <option>Carga seca ensacada</option>
                  <option>Carga perecível</option>
                  <option>Carga a granel</option>
                  <option>Caixas / grades</option>
                </Select>
              </Field>
              <Field label="Quantidade / peso">
                <Input
                  value={`${q} × ${product.unit} · ${num(q * product.unitWeightKg)} kg`}
                  disabled
                />
              </Field>
              <Field
                label="Orçamento indicativo (Kz)"
                hint="Valor inicial para negociação (opcional)"
              >
                <Input
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="Ex.: 150000"
                />
              </Field>
              <Field label="Quem paga o transporte?">
                <Select value={payer} onChange={(e) => setPayer(e.target.value as typeof payer)}>
                  <option value="buyer">Comprador</option>
                  <option value="farmer">Agricultor</option>
                  <option value="shared">Repartido 50/50</option>
                </Select>
              </Field>
              <Field label="Condições do transporte">
                <Input
                  value={tConditions}
                  onChange={(e) => setTConditions(e.target.value)}
                  placeholder="Ex.: descarga incluída"
                />
              </Field>
              <p className="text-xs text-stone-500 sm:col-span-2">
                A solicitação é publicada aos transportadores quando o agricultor confirmar a venda.
                Nenhum transportador é atribuído sem aceitar.
              </p>
            </div>
          )}
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4">
          <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 text-[13px]">
            {[
              ["Produto", `${product.name} (${product.id})`],
              ["Agricultor", `${userName(db, product.farmerId)} (${product.farmerId})`],
              ...(product.agentId
                ? [["Agente responsável", `${userName(db, product.agentId)} (${product.agentId})`]]
                : []),
              ["Quantidade", `${q} × ${product.unit}`],
              ["Preço proposto", `${kz(pr)} / ${product.unit}`],
              ["Data pretendida", dateFull(date)],
              [
                "Transporte",
                mode === "own"
                  ? "Transporte próprio"
                  : `AgroUpp: ${product.place.locality} → ${destLabel} (${destMun})`,
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 px-3 py-2">
                <span className="text-stone-500">{k}</span>
                <span className="text-right font-semibold text-stone-900">{v}</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-stone-50 p-4 text-[13px]">
            <div className="mb-2 font-bold text-stone-900">Estimativa financeira</div>
            <div className="flex justify-between">
              <span>Valor dos produtos</span>
              <span className="tabular-nums">{kz(fin.productValue)}</span>
            </div>
            <div className="flex justify-between">
              <span>
                Taxa de serviço AgroUpp ({fin.fees.saleCommissionPct}%) —{" "}
                {fin.fees.servicePayer === "buyer"
                  ? "paga pelo comprador"
                  : fin.fees.servicePayer === "farmer"
                    ? "paga pelo agricultor"
                    : "repartida"}
              </span>
              <span className="tabular-nums">{kz(fin.serviceFee)}</span>
            </div>
            <div className="flex justify-between">
              <span>Transporte</span>
              <span>{mode === "own" ? "Sem tarifa" : "Definido após negociação"}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-stone-200 pt-2 font-bold">
              <span>Total estimado (sem transporte)</span>
              <span className="tabular-nums">{kz(fin.buyerTotal)}</span>
            </div>
          </div>
          <p className="text-xs text-stone-500">
            Ao enviar, o agricultor{product.agentId ? " e o agente responsável" : ""} são
            notificados. O pedido fica associado ao produto, ao agricultor e à sua conta.
          </p>
        </div>
      )}
    </Modal>
  );
}

export function FarmerChip({ userId }: { userId: string }) {
  const db = useDB();
  const u = findUser(db, userId);
  if (!u) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Avatar userId={u.id} name={u.name} size={20} />{" "}
      <span className="font-semibold">{u.name}</span>
      {u.verification === "verified" && <BadgeCheck className="size-3.5 text-forest-600" />}
    </span>
  );
}

export function useMarketFilters(products: Product[]) {
  const db = useDB();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [prov, setProv] = useState("all");
  const [mun, setMun] = useState("all");
  const [minQty, setMinQty] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [avail, setAvail] = useState("all");
  const [harvestAfter, setHarvestAfter] = useState("");
  const [cond, setCond] = useState("all");
  const [sort, setSort] = useState("recent");
  const list = useMemo(() => {
    let l = products.filter((p) => isListed(db, p));
    if (q)
      l = l.filter((p) =>
        `${p.name} ${p.variety} ${p.description} ${p.id} ${p.place.locality} ${userName(db, p.farmerId)}`
          .toLowerCase()
          .includes(q.toLowerCase()),
      );
    if (cat !== "all") l = l.filter((p) => p.category === cat);
    if (prov !== "all") l = l.filter((p) => p.place.province === prov);
    if (mun !== "all") l = l.filter((p) => p.place.municipality === mun);
    if (minQty) l = l.filter((p) => stockOf(db, p).available >= Number(minQty));
    if (maxPrice) l = l.filter((p) => p.price <= Number(maxPrice));
    if (avail !== "all") l = l.filter((p) => productDisplay(db, p) === avail);
    if (harvestAfter) l = l.filter((p) => p.harvestDate >= harvestAfter);
    if (cond !== "all")
      l = l.filter((p) =>
        cond === "fresh"
          ? /fresc|verde|maduro/i.test(p.condition)
          : /seco|secagem/i.test(p.condition),
      );
    if (sort === "price") l = [...l].sort((a, b) => a.price - b.price);
    else if (sort === "qty")
      l = [...l].sort((a, b) => stockOf(db, b).available - stockOf(db, a).available);
    else if (sort === "harvest")
      l = [...l].sort((a, b) => b.harvestDate.localeCompare(a.harvestDate));
    else l = [...l].sort((a, b) => b.createdAt - a.createdAt);
    return l;
  }, [products, db, q, cat, prov, mun, minQty, maxPrice, avail, harvestAfter, cond, sort]);
  const reset = () => {
    setQ("");
    setCat("all");
    setProv("all");
    setMun("all");
    setMinQty("");
    setMaxPrice("");
    setAvail("all");
    setHarvestAfter("");
    setCond("all");
  };
  return {
    list,
    q,
    setQ,
    cat,
    setCat,
    prov,
    setProv,
    mun,
    setMun,
    minQty,
    setMinQty,
    maxPrice,
    setMaxPrice,
    avail,
    setAvail,
    harvestAfter,
    setHarvestAfter,
    cond,
    setCond,
    sort,
    setSort,
    reset,
  };
}

export function MarketFilterPanel({ f }: { f: ReturnType<typeof useMarketFilters> }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Field label="Província">
        <Select
          value={f.prov}
          onChange={(e) => {
            f.setProv(e.target.value);
            f.setMun("all");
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
          value={f.mun}
          onChange={(e) => f.setMun(e.target.value)}
          disabled={f.prov === "all"}
        >
          <option value="all">Todos</option>
          {f.prov !== "all" &&
            municipalitiesOf(f.prov).map((m) => <option key={m.name}>{m.name}</option>)}
        </Select>
      </Field>
      <Field label="Quantidade mínima">
        <Input
          type="number"
          value={f.minQty}
          onChange={(e) => f.setMinQty(e.target.value)}
          placeholder="Ex.: 10"
        />
      </Field>
      <Field label="Preço máximo (Kz)">
        <Input
          type="number"
          value={f.maxPrice}
          onChange={(e) => f.setMaxPrice(e.target.value)}
          placeholder="Ex.: 15000"
        />
      </Field>
      <Field label="Disponibilidade">
        <Select value={f.avail} onChange={(e) => f.setAvail(e.target.value)}>
          <option value="all">Todas</option>
          <option value="available">Disponível agora</option>
          <option value="scheduled">Disponível em breve</option>
        </Select>
      </Field>
      <Field label="Colhido a partir de">
        <Input
          type="date"
          value={f.harvestAfter}
          onChange={(e) => f.setHarvestAfter(e.target.value)}
        />
      </Field>
      <Field label="Estado do produto">
        <Select value={f.cond} onChange={(e) => f.setCond(e.target.value)}>
          <option value="all">Todos</option>
          <option value="fresh">Fresco / perecível</option>
          <option value="dry">Seco</option>
        </Select>
      </Field>
      <Field label="Ordenar por">
        <Select value={f.sort} onChange={(e) => f.setSort(e.target.value)}>
          <option value="recent">Mais recentes</option>
          <option value="price">Menor preço</option>
          <option value="qty">Maior quantidade</option>
          <option value="harvest">Colheita mais recente</option>
        </Select>
      </Field>
    </div>
  );
}
