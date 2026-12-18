import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Coins,
  Handshake,
  MapPin,
  Package,
  Phone,
  Route,
  Send,
  Star,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import type { Transport, User } from "../data/types";
import { useDB } from "../store/db";
import {
  ACTIVE_TRIP,
  contactFor,
  findOrder,
  findProduct,
  findUser,
  lastMonths,
  monthKey,
  openRequestsFor,
  TRANSPORT_STATUS,
  transporterRating,
  userName,
} from "../store/selectors";
import {
  counterOffer,
  declineRequest,
  setTransporterAvailability,
  submitOffer,
  transporterAcceptCounter,
  transporterConfirm,
  withdrawOffer,
} from "../store/actions";
import { PROVINCE_NAMES } from "../data/geo";
import {
  Alert,
  Avatar,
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
  Stars,
  Stat,
  StatusBadge,
  Table,
  Textarea,
  Toggle,
} from "../components/ui";
import { HistoryList, NotificationsPage, ProfilePage } from "../components/Common";
import { ChatView } from "../components/Chat";
import {
  OfferStatus,
  TransportCard,
  TransportMap,
  TransportTracker,
} from "../components/Logistics";
import { MapLegend, MapView, type MapLine, type MapMarker } from "../components/MapView";
import { splitRoute } from "../data/geo";
import { TransportsList } from "./Agent";
import { ago, dateFull, kz, num, todayISO } from "../lib/format";
import { Link, navigate } from "../lib/router";
import { WalletSummary } from "../components/Wallet";

const fee = (db: ReturnType<typeof useDB>, t: Transport) => {
  const o = findOrder(db, t.orderId);
  const pct = o?.fees?.transportFeePct ?? db.settings.transportFeePct;
  const gross = t.finalAmount ?? 0;
  return {
    gross,
    fee: Math.round((gross * pct) / 100),
    net: gross - Math.round((gross * pct) / 100),
    pct,
  };
};

export function TrDashboard({ user }: { user: User }) {
  const db = useDB();
  const mine = db.transports.filter((t) => t.transporterId === user.id);
  const open = openRequestsFor(db, user.id).filter(
    (t) =>
      t.status === "open" &&
      !t.offers.some(
        (o) => o.transporterId === user.id && ["pending", "agreed"].includes(o.status),
      ),
  );
  const offers = db.transports.flatMap((t) =>
    t.offers.filter((o) => o.transporterId === user.id).map((o) => ({ o, t })),
  );
  const active = mine.filter((t) => ACTIVE_TRIP.includes(t.status));
  const done = mine.filter((t) => t.status === "completed");
  const revenue = done.reduce((s, t) => s + fee(db, t).net, 0);
  const rating = transporterRating(db, user.id);
  const tr = user.transporter!;
  const action = offers.filter(
    ({ o, t }) =>
      (o.status === "pending" && o.lastBy === "requester") ||
      (o.status === "selected" && t.status === "awaiting_transporter"),
  );
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Transportador ${user.id}`}
        title={`Olá, ${user.name.split(" ")[0]}`}
        subtitle={`${tr.vehicleType} · ${num(tr.capacityKg)} kg · ${tr.plate}`}
      />
      <Card className={cn(tr.available ? "border-leaf-200 bg-leaf-50/50" : "border-stone-200")}>
        <Toggle
          checked={tr.available}
          onChange={(v) => setTransporterAvailability(user.id, { available: v })}
          label={tr.available ? "Disponível para novas solicitações" : "Indisponível"}
          description={`Zonas: ${tr.zones.join(", ")}. Só recebe solicitações quando está disponível.`}
        />
      </Card>
      {action.length > 0 && (
        <Alert
          tone="warning"
          title={`${action.length} proposta(s) requer(em) a sua resposta`}
          action={
            <Button size="sm" onClick={() => navigate("/transporter/proposals")}>
              Responder
            </Button>
          }
        >
          Contrapropostas recebidas ou transportes selecionados a aguardar a sua confirmação.
        </Alert>
      )}
      <Card>
        <CardHeader
          title="Carteira digital"
          subtitle="Valores pendentes ficam disponíveis após a confirmação de receção pelo comprador"
          icon={<Wallet className="size-4" />}
          action={
            <Button size="sm" variant="outline" onClick={() => navigate("/transporter/wallet")}>
              Abrir carteira
            </Button>
          }
        />
        <WalletSummary userId={user.id} onOpen={() => navigate("/transporter/wallet")} />
      </Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Solicitações disponíveis"
          value={open.length}
          icon={<ClipboardList className="size-4" />}
          tone="brand"
          onClick={() => navigate("/transporter/requests")}
        />
        <Stat
          label="Propostas enviadas"
          value={offers.filter(({ o }) => ["pending", "agreed"].includes(o.status)).length}
          icon={<Handshake className="size-4" />}
          onClick={() => navigate("/transporter/proposals")}
        />
        <Stat
          label="Transportes confirmados"
          value={mine.filter((t) => t.status === "confirmed").length}
          icon={<CheckCircle2 className="size-4" />}
        />
        <Stat
          label="Em andamento"
          value={active.length}
          icon={<Truck className="size-4" />}
          tone="warning"
          onClick={() => navigate("/transporter/trips")}
        />
        <Stat
          label="Entregas concluídas"
          value={done.length}
          icon={<Check className="size-4" />}
          tone="success"
          onClick={() => navigate("/transporter/history")}
        />
        <Stat
          label="Receita líquida"
          value={kz(revenue)}
          hint="Após taxa de intermediação"
          icon={<Wallet className="size-4" />}
          onClick={() => navigate("/transporter/revenue")}
        />
        <Stat
          label="Avaliação"
          value={rating ? `${rating.avg.toFixed(1)} ★` : "—"}
          hint={rating ? `${rating.count} avaliações` : undefined}
          icon={<Star className="size-4" />}
        />
        <Stat
          label="Notificações"
          value={db.notifications.filter((n) => n.userId === user.id && !n.read).length}
          onClick={() => navigate("/transporter/notifications")}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {active[0] ? (
          <div className="space-y-2">
            <div className="text-[13px] font-bold">Viagem em curso</div>
            <TransportCard t={active[0]} user={user} />
            <TransportMap t={active[0]} className="h-56" />
          </div>
        ) : (
          <EmptyState
            icon={<Route className="size-5" />}
            title="Sem viagens em curso"
            text="Os transportes confirmados aparecem aqui."
          />
        )}
        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader
              title="Novas solicitações"
              action={
                <Button size="xs" variant="ghost" onClick={() => navigate("/transporter/requests")}>
                  Ver todas
                </Button>
              }
            />
          </div>
          {open.length === 0 ? (
            <div className="px-5 pb-5 text-sm text-stone-500">
              Sem solicitações abertas na sua zona.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {open.slice(0, 4).map((t) => (
                <ListRow key={t.id} onClick={() => navigate("/transporter/requests")}>
                  <span className="inline-flex size-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                    <Package className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold">
                      {t.origin.label} → {t.destination.label}
                    </div>
                    <div className="text-xs text-stone-500">
                      {t.quantityLabel} · {num(t.weightKg)} kg · {num(t.distanceKm)} km ·{" "}
                      {t.budget ? `orçamento ${kz(t.budget)}` : "sem orçamento"}
                    </div>
                  </div>
                </ListRow>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function OfferModal({ user, t, onClose }: { user: User; t: Transport; onClose: () => void }) {
  const db = useDB();
  const tr = user.transporter!;
  const [amount, setAmount] = useState(String(t.budget ?? Math.round(t.distanceKm * 320)));
  const [date, setDate] = useState(t.pickupDate >= todayISO() ? t.pickupDate : todayISO(1));
  const [vehicle, setVehicle] = useState(`${tr.vehicleType} (${tr.plate})`);
  const [note, setNote] = useState("");
  return (
    <Modal
      open
      onClose={onClose}
      title="Enviar proposta de transporte"
      subtitle={`${t.origin.label} → ${t.destination.label} · ${num(t.distanceKm)} km · ${num(t.weightKg)} kg`}
      footer={
        <Button
          icon={<Send className="size-4" />}
          onClick={() => {
            const r = submitOffer(user.id, t.id, {
              amount: Number(amount),
              vehicle,
              pickupDate: date,
              note,
            });
            if (r.ok) onClose();
          }}
        >
          Enviar proposta
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Valor proposto (Kz)"
          hint={t.budget ? `Orçamento do comprador: ${kz(t.budget)}` : undefined}
        >
          <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Data de recolha">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Veículo" className="col-span-2">
          <Input value={vehicle} onChange={(e) => setVehicle(e.target.value)} />
        </Field>
        <Field label="Condições / mensagem" className="col-span-2">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex.: inclui ajudante para carga e descarga."
          />
        </Field>
        <div className="col-span-2 rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
          Taxa de intermediação AgroUpp: {db.settings.transportFeePct}% · valor líquido estimado:{" "}
          <b>{kz(Number(amount) * (1 - db.settings.transportFeePct / 100))}</b>
        </div>
      </div>
    </Modal>
  );
}

export function TrRequests({ user }: { user: User }) {
  const db = useDB();
  const [offerFor, setOfferFor] = useState<Transport | null>(null);
  const [mapFor, setMapFor] = useState<string | null>(null);
  const list = openRequestsFor(db, user.id).sort((a, b) => b.updatedAt - a.updatedAt);
  const tr = user.transporter!;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Solicitações de transporte"
        subtitle="Pedidos confirmados que precisam de transporte. Nenhum transportador é atribuído sem aceitar."
      />
      {!tr.available && (
        <Alert
          tone="warning"
          title="Está indisponível"
          action={
            <Button
              size="sm"
              onClick={() => setTransporterAvailability(user.id, { available: true })}
            >
              Ficar disponível
            </Button>
          }
        >
          Ative a disponibilidade para enviar propostas.
        </Alert>
      )}
      {list.length === 0 && (
        <EmptyState
          icon={<ClipboardList className="size-5" />}
          title="Sem solicitações abertas"
          text="Será notificado quando houver novas solicitações nas suas zonas."
        />
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {list.map((t) => {
          const o = findOrder(db, t.orderId)!;
          const p = findProduct(db, o.productId);
          const myOffer = t.offers.find(
            (x) => x.transporterId === user.id && x.status !== "withdrawn",
          );
          const tooHeavy = tr.capacityKg < t.weightKg;
          return (
            <Card key={t.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[15px] font-bold text-stone-900">
                    <MapPin className="size-4 shrink-0 text-forest-600" />
                    <span>
                      {t.origin.label} <ArrowRight className="inline size-3.5 text-stone-400" />{" "}
                      {t.destination.label}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                    <IdTag id={t.id} /> pedido {t.orderId}
                  </div>
                </div>
                <StatusBadge map={TRANSPORT_STATUS} value={t.status} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-3">
                {[
                  ["Produto", p?.name],
                  ["Quantidade", t.quantityLabel],
                  ["Peso", `${num(t.weightKg)} kg`],
                  ["Tipo de carga", t.cargoType],
                  ["Data de recolha", dateFull(t.pickupDate)],
                  ["Distância estimada", `${num(t.distanceKm)} km`],
                  ["Valor proposto", t.budget ? kz(t.budget) : "A propor"],
                  [
                    "Paga",
                    t.payer === "buyer"
                      ? "Comprador"
                      : t.payer === "farmer"
                        ? "Agricultor"
                        : "50/50",
                  ],
                  ["Contacto", "Disponível após confirmação"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-stone-50 px-2.5 py-2">
                    <div className="text-[11px] text-stone-500">{k}</div>
                    <div className="font-semibold text-stone-800">{v}</div>
                  </div>
                ))}
              </div>
              {t.conditions && (
                <p className="mt-2 text-xs text-stone-600">Condições: {t.conditions}</p>
              )}
              {tooHeavy && (
                <p className="mt-2 text-xs font-semibold text-red-600">
                  Carga superior à capacidade do seu veículo ({num(tr.capacityKg)} kg).
                </p>
              )}
              {mapFor === t.id && <TransportMap t={t} className="mt-3 h-56" />}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                {myOffer ? (
                  <>
                    <OfferStatus status={myOffer.status} lastBy={myOffer.lastBy} />
                    <span className="text-[13px] font-semibold">{kz(myOffer.amount)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto"
                      onClick={() => navigate("/transporter/proposals")}
                    >
                      Ver negociação
                    </Button>
                  </>
                ) : t.status === "open" ? (
                  <>
                    {t.budget && (
                      <Button
                        size="sm"
                        icon={<Check className="size-3.5" />}
                        disabled={tooHeavy || !tr.available}
                        onClick={() =>
                          submitOffer(user.id, t.id, {
                            amount: t.budget!,
                            vehicle: `${tr.vehicleType} (${tr.plate})`,
                            pickupDate: t.pickupDate,
                            note: "Aceito o valor proposto.",
                          })
                        }
                      >
                        Aceitar {kz(t.budget)}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={t.budget ? "outline" : "primary"}
                      disabled={tooHeavy || !tr.available}
                      onClick={() => setOfferFor(t)}
                    >
                      Enviar proposta
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<X className="size-3.5" />}
                      onClick={() => declineRequest(user.id, t.id)}
                    >
                      Rejeitar
                    </Button>
                  </>
                ) : (
                  <span className="text-xs text-stone-500">
                    Outro transportador foi selecionado e aguarda confirmação.
                  </span>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className={myOffer ? "" : "ml-auto"}
                  onClick={() => setMapFor(mapFor === t.id ? null : t.id)}
                >
                  {mapFor === t.id ? "Ocultar mapa" : "Ver rota"}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
      {offerFor && <OfferModal user={user} t={offerFor} onClose={() => setOfferFor(null)} />}
    </div>
  );
}

export function TrProposals({ user }: { user: User }) {
  const db = useDB();
  const [counter, setCounter] = useState<{
    tId: string;
    oId: string;
    amount: string;
    note: string;
  } | null>(null);
  const items = db.transports
    .flatMap((t) => t.offers.filter((o) => o.transporterId === user.id).map((o) => ({ t, o })))
    .sort((a, b) => b.o.createdAt - a.o.createdAt);
  const needs = items.filter(
    ({ t, o }) =>
      (o.status === "pending" && o.lastBy === "requester") ||
      (o.status === "selected" && t.status === "awaiting_transporter"),
  );
  const waiting = items.filter(
    ({ o }) => (o.status === "pending" && o.lastBy === "transporter") || o.status === "agreed",
  );
  const closed = items.filter((x) => !needs.includes(x) && !waiting.includes(x));
  const Row = ({ t, o }: (typeof items)[number]) => {
    const order = findOrder(db, t.orderId)!;
    return (
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[15px] font-bold">
              {t.origin.label} → {t.destination.label}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
              <IdTag id={t.id} /> {t.quantityLabel} · {num(t.weightKg)} kg · recolha{" "}
              {dateFull(o.pickupDate)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-extrabold tabular-nums">{kz(o.amount)}</div>
            <OfferStatus status={o.status} lastBy={o.lastBy} />
          </div>
        </div>
        <div className="mt-3 grid gap-2 text-[12.5px] sm:grid-cols-4">
          <div className="rounded-lg bg-stone-50 px-2.5 py-2">
            <div className="text-[11px] text-stone-500">Valor inicial</div>
            <b>{t.budget ? kz(t.budget) : "—"}</b>
          </div>
          <div className="rounded-lg bg-stone-50 px-2.5 py-2">
            <div className="text-[11px] text-stone-500">Valor atual / final</div>
            <b>{kz(t.finalAmount ?? o.amount)}</b>
          </div>
          <div className="rounded-lg bg-stone-50 px-2.5 py-2">
            <div className="text-[11px] text-stone-500">Responsável pelo pagamento</div>
            <b>
              {t.payer === "buyer" ? "Comprador" : t.payer === "farmer" ? "Agricultor" : "50/50"}
            </b>
          </div>
          <div className="rounded-lg bg-stone-50 px-2.5 py-2">
            <div className="text-[11px] text-stone-500">Destino</div>
            <b>{t.destination.municipality}</b>
          </div>
        </div>
        <ol className="mt-3 space-y-1 border-l-2 border-stone-200 pl-3 text-xs">
          {o.history.map((h, i) => (
            <li key={i} className="text-stone-600">
              <b className="text-stone-800">
                {h.side === "transporter" ? "Você" : userName(db, h.by)}
              </b>{" "}
              ·{" "}
              {h.side === "transporter"
                ? i === 0
                  ? "proposta"
                  : "contraproposta"
                : "contraproposta"}{" "}
              {kz(h.amount)}
              {h.note ? ` — ${h.note}` : ""} · {ago(h.at)}
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3">
          {o.status === "selected" && t.status === "awaiting_transporter" && (
            <>
              <Button
                size="sm"
                icon={<CheckCircle2 className="size-3.5" />}
                onClick={() => transporterConfirm(user.id, t.id)}
              >
                Confirmar transporte ({kz(t.finalAmount)})
              </Button>
              <Button size="sm" variant="ghost" onClick={() => withdrawOffer(user.id, t.id, o.id)}>
                Recusar
              </Button>
            </>
          )}
          {o.status === "pending" && o.lastBy === "requester" && (
            <>
              <Button
                size="sm"
                icon={<Check className="size-3.5" />}
                onClick={() => transporterAcceptCounter(user.id, t.id, o.id)}
              >
                Aceitar {kz(o.amount)}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCounter({
                    tId: t.id,
                    oId: o.id,
                    amount: String(Math.round((o.amount * 1.05) / 1000) * 1000),
                    note: "",
                  })
                }
              >
                Contraproposta
              </Button>
            </>
          )}
          {["pending", "agreed"].includes(o.status) && (
            <Button size="sm" variant="ghost" onClick={() => withdrawOffer(user.id, t.id, o.id)}>
              Retirar proposta
            </Button>
          )}
          {t.transporterId === user.id && !["awaiting_transporter"].includes(t.status) && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Route className="size-3.5" />}
              onClick={() => navigate(`/transporter/trips/${t.id}`)}
            >
              Abrir viagem
            </Button>
          )}
          <span className="ml-auto self-center text-[11px] text-stone-400">
            Pedido {order.id} · {userName(db, order.buyerId)}
          </span>
        </div>
      </Card>
    );
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Propostas e negociação"
        subtitle="Valor inicial, propostas, contrapropostas e valor final associado ao pedido"
      />
      <section className="space-y-3">
        <h2 className="text-[13px] font-bold tracking-wide text-amber-700 uppercase">
          Requerem a sua resposta ({needs.length})
        </h2>
        {needs.length === 0 ? (
          <p className="text-sm text-stone-500">Nada pendente.</p>
        ) : (
          needs.map((x) => <Row key={x.o.id} {...x} />)
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-[13px] font-bold tracking-wide text-stone-500 uppercase">
          A aguardar o comprador/agricultor ({waiting.length})
        </h2>
        {waiting.length === 0 ? (
          <p className="text-sm text-stone-500">Sem propostas em espera.</p>
        ) : (
          waiting.map((x) => <Row key={x.o.id} {...x} />)
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-[13px] font-bold tracking-wide text-stone-500 uppercase">
          Encerradas ({closed.length})
        </h2>
        {closed.map((x) => (
          <Row key={x.o.id} {...x} />
        ))}
      </section>
      <Modal
        open={!!counter}
        onClose={() => setCounter(null)}
        title="Contraproposta"
        footer={
          <Button
            onClick={() => {
              if (!counter) return;
              const r = counterOffer(
                user.id,
                counter.tId,
                counter.oId,
                Number(counter.amount),
                counter.note,
              );
              if (r.ok) setCounter(null);
            }}
          >
            Enviar
          </Button>
        }
      >
        {counter && (
          <div className="space-y-3">
            <Field label="Valor (Kz)">
              <Input
                type="number"
                value={counter.amount}
                onChange={(e) => setCounter({ ...counter, amount: e.target.value })}
              />
            </Field>
            <Field label="Mensagem">
              <Textarea
                value={counter.note}
                onChange={(e) => setCounter({ ...counter, note: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function TrMap({ user }: { user: User }) {
  const db = useDB();
  const mine = db.transports.filter(
    (t) => t.transporterId === user.id && ["confirmed", ...ACTIVE_TRIP].includes(t.status),
  );
  const open = openRequestsFor(db, user.id).filter((t) => t.status === "open");
  const markers: MapMarker[] = [];
  const lines: MapLine[] = [];
  mine.forEach((t) => {
    const { done, rest, pos } = splitRoute(
      t.route,
      ["picked_up", "started", "in_transit", "arrived", "delivered"].includes(t.status)
        ? t.progress
        : 0,
    );
    lines.push(
      { id: `${t.id}r`, points: rest, color: "#78716c", dashed: true, weight: 3 },
      { id: `${t.id}d`, points: done, color: "#1f5e40", weight: 5 },
    );
    markers.push({
      id: t.id,
      lat: pos[0],
      lng: pos[1],
      kind: "truck",
      label: `${t.id} · ${Math.round(t.progress)}% (simulado)`,
      pulse: t.simRunning,
      onClick: () => navigate(`/transporter/trips/${t.id}`),
    });
    markers.push({
      id: `${t.id}-d`,
      lat: t.destination.lat,
      lng: t.destination.lng,
      kind: "destination",
      label: t.destination.label,
    });
  });
  open.forEach((t) => {
    lines.push({
      id: `${t.id}o`,
      points: t.route,
      color: "#d97706",
      dashed: true,
      weight: 2,
      opacity: 0.7,
    });
    markers.push({
      id: `${t.id}-o`,
      lat: t.origin.lat,
      lng: t.origin.lng,
      kind: "origin",
      color: "#d97706",
      label: `Solicitação: ${t.origin.label} → ${t.destination.label} (${num(t.weightKg)} kg)`,
      onClick: () => navigate("/transporter/requests"),
    });
  });
  return (
    <div className="space-y-4">
      <PageHeader title="Mapa" subtitle="As suas viagens e as solicitações abertas na sua zona" />
      <MapView
        className="h-[560px]"
        wheelZoom
        markers={markers}
        lines={lines}
        fitKey={`tr-${mine.length}-${open.length}`}
        center={[user.place.lat, user.place.lng]}
      >
        <MapLegend
          items={[
            { kind: "truck", label: "A sua viagem (simulada)" },
            { kind: "destination", label: "Destino" },
            { kind: "product", label: "Solicitação aberta" },
          ]}
        />
      </MapView>
    </div>
  );
}

export function TrTrips({ user, id }: { user: User; id?: string }) {
  const db = useDB();
  const mine = db.transports
    .filter((t) => t.transporterId === user.id && ["confirmed", ...ACTIVE_TRIP].includes(t.status))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (id) return <TripPage user={user} id={id} />;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Viagens"
        subtitle="Gestão das viagens confirmadas: estados, recolha, GPS e entrega"
      />
      {mine.length === 0 ? (
        <EmptyState
          icon={<Route className="size-5" />}
          title="Sem viagens ativas"
          action={
            <Button onClick={() => navigate("/transporter/requests")}>Ver solicitações</Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {mine.map((t) => (
            <TransportCard key={t.id} t={t} user={user} />
          ))}
        </div>
      )}
    </div>
  );
}

function TripPage({ user, id }: { user: User; id: string }) {
  const db = useDB();
  const t = db.transports.find((x) => x.id === id);
  if (!t) return <Alert tone="danger">Transporte não encontrado.</Alert>;
  if (t.transporterId !== user.id)
    return (
      <Alert
        tone="warning"
        title="Este transporte não lhe está atribuído"
        action={
          <Button size="sm" onClick={() => navigate("/transporter/requests")}>
            Ver solicitações
          </Button>
        }
      >
        Pode enviar propostas a solicitações abertas. A atribuição só acontece após a sua
        confirmação.
      </Alert>
    );
  const o = findOrder(db, t.orderId)!;
  const farmer = findUser(db, o.farmerId)!;
  const buyer = findUser(db, o.buyerId)!;
  const agent = findUser(db, o.agentId);
  const f = fee(db, t);
  const confirmed = !["awaiting_transporter", "open", "pending_order"].includes(t.status);
  const cf = contactFor(db, user, farmer);
  const cb = contactFor(db, user, buyer);
  return (
    <div className="space-y-4">
      <Link
        to="/transporter/trips"
        className="text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        ← Viagens
      </Link>
      <PageHeader
        title={`Viagem ${t.id}`}
        subtitle={`Pedido ${o.id} · ${findProduct(db, o.productId)?.name} · ${t.quantityLabel}`}
      />
      {t.status === "awaiting_transporter" && (
        <Alert
          tone="warning"
          title="Confirme o transporte"
          action={
            <Button size="sm" onClick={() => transporterConfirm(user.id, t.id)}>
              Confirmar
            </Button>
          }
        >
          Foi selecionado por {kz(t.finalAmount)}. O transporte só fica atribuído após a sua
          confirmação.
        </Alert>
      )}
      <TransportTracker transportId={t.id} user={user} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Contactos"
            subtitle={
              confirmed
                ? "Partilhados após confirmação do transporte"
                : "Disponíveis após confirmação"
            }
          />
          <div className="space-y-3">
            {[
              ["Agricultor (origem)", farmer, cf],
              ["Comprador (destino)", buyer, cb],
            ].map(([label, u, c]) => {
              const usr = u as User;
              const cc = c as ReturnType<typeof contactFor>;
              return (
                <div key={usr.id} className="flex items-center gap-3">
                  <Avatar userId={usr.id} name={usr.name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-stone-400 uppercase">
                      {label as string}
                    </div>
                    <div className="text-sm font-bold">{usr.name}</div>
                    <div className="text-xs text-stone-500">
                      {cc.phone
                        ? cc.phone
                        : cc.viaAgent
                          ? `Via agente ${cc.viaAgent.name}: ${cc.viaAgent.phone}`
                          : cc.reason}
                    </div>
                  </div>
                  {(cc.phone || cc.viaAgent) && (
                    <a
                      href={`tel:${(cc.phone ?? cc.viaAgent!.phone).replace(/\s/g, "")}`}
                      className="rounded-lg border border-stone-300 p-2 text-stone-700 hover:bg-stone-50"
                      aria-label="Ligar"
                    >
                      <Phone className="size-4" />
                    </a>
                  )}
                </div>
              );
            })}
            {agent && (
              <p className="text-xs text-stone-500">
                Agente responsável pelo agricultor: {agent.name} ({agent.id}) — pode confirmar a
                recolha em nome do agricultor.
              </p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Valor do transporte" />
          <KV
            cols={1}
            items={[
              ["Valor acordado", kz(f.gross)],
              [`Taxa de intermediação AgroUpp (${f.pct}%)`, `− ${kz(f.fee)}`],
              ["Valor líquido a receber", <b className="text-forest-800">{kz(f.net)}</b>],
              [
                "Responsável pelo pagamento",
                t.payer === "buyer"
                  ? "Comprador"
                  : t.payer === "farmer"
                    ? "Agricultor"
                    : "Comprador e agricultor (50/50)",
              ],
              ["Condições", t.conditions || "—"],
            ]}
          />
        </Card>
      </div>
    </div>
  );
}

export function TrHistory({ user }: { user: User }) {
  const db = useDB();
  const rows = db.transports
    .filter((t) => t.transporterId === user.id && ["completed", "cancelled"].includes(t.status))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <div className="space-y-5">
      <PageHeader title="Histórico de viagens" />
      <Card padded={false}>
        <Table
          rows={rows}
          rowKey={(t) => t.id}
          onRowClick={(t) => navigate(`/transporter/trips/${t.id}`)}
          empty={<EmptyState title="Sem viagens concluídas" />}
          columns={[
            {
              key: "i",
              header: "Viagem",
              render: (t) => (
                <div>
                  <IdTag id={t.id} />
                  <div className="text-[11px] text-stone-400">{dateFull(t.updatedAt)}</div>
                </div>
              ),
            },
            {
              key: "r",
              header: "Rota",
              render: (t) => `${t.origin.label} → ${t.destination.label}`,
            },
            { key: "c", header: "Carga", render: (t) => t.quantityLabel },
            { key: "v", header: "Valor", render: (t) => kz(t.finalAmount) },
            {
              key: "a",
              header: "Avaliação",
              render: (t) => {
                const r = findOrder(db, t.orderId)?.rating?.transporter;
                return r ? <Stars value={r} size={12} /> : "—";
              },
            },
            {
              key: "s",
              header: "Estado",
              render: (t) => <StatusBadge map={TRANSPORT_STATUS} value={t.status} />,
            },
          ]}
        />
      </Card>
      <HistoryList
        user={user}
        title="Registo de ações"
        subtitle="Propostas, confirmações e atualizações de viagem"
      />
    </div>
  );
}

export function TrRevenue({ user }: { user: User }) {
  const db = useDB();
  const done = db.transports.filter((t) => t.transporterId === user.id && t.status === "completed");
  const upcoming = db.transports.filter(
    (t) => t.transporterId === user.id && ["confirmed", ...ACTIVE_TRIP].includes(t.status),
  );
  const sum = (list: Transport[], k: "gross" | "fee" | "net") =>
    list.reduce((s, t) => s + fee(db, t)[k], 0);
  const months = lastMonths(6).map((m) => ({
    name: m.label,
    Líquido: done
      .filter((t) => monthKey(t.updatedAt) === m.key)
      .reduce((s, t) => s + fee(db, t).net, 0),
  }));
  return (
    <div className="space-y-5">
      <PageHeader
        title="Receita"
        subtitle={`Valores acordados menos a taxa de intermediação AgroUpp (${db.settings.transportFeePct}% para novos transportes)`}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Faturado (bruto)"
          value={kz(sum(done, "gross"))}
          icon={<Coins className="size-4" />}
        />
        <Stat label="Taxas AgroUpp" value={kz(sum(done, "fee"))} />
        <Stat
          label="Receita líquida"
          value={kz(sum(done, "net"))}
          tone="success"
          icon={<Wallet className="size-4" />}
        />
        <Stat label="Prevista (em curso)" value={kz(sum(upcoming, "net"))} tone="warning" />
      </div>
      <Card>
        <CardHeader title="Receita líquida por mês" />
        <div className="h-60">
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
              <Bar dataKey="Líquido" fill="#2e7350" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card padded={false}>
        <Table
          rows={[...upcoming, ...done]}
          rowKey={(t) => t.id}
          onRowClick={(t) => navigate(`/transporter/trips/${t.id}`)}
          columns={[
            { key: "i", header: "Viagem", render: (t) => <IdTag id={t.id} /> },
            {
              key: "r",
              header: "Rota",
              render: (t) => `${t.origin.label} → ${t.destination.label}`,
            },
            { key: "g", header: "Bruto", render: (t) => kz(fee(db, t).gross) },
            { key: "f", header: "Taxa", render: (t) => `− ${kz(fee(db, t).fee)}` },
            { key: "n", header: "Líquido", render: (t) => <b>{kz(fee(db, t).net)}</b> },
            {
              key: "s",
              header: "Estado",
              render: (t) => <StatusBadge map={TRANSPORT_STATUS} value={t.status} />,
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function TrAvailability({ user }: { user: User }) {
  const tr = user.transporter!;
  const [zones, setZones] = useState(tr.zones);
  const [from, setFrom] = useState(tr.availableFrom ?? "");
  const [note, setNote] = useState(tr.availabilityNote ?? "");
  const [cap, setCap] = useState(String(tr.capacityKg));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Disponibilidade" subtitle="Controla as solicitações que recebe" />
      <Card>
        <Toggle
          checked={tr.available}
          onChange={(v) => setTransporterAvailability(user.id, { available: v })}
          label={tr.available ? "Disponível" : "Indisponível"}
          description="Quando indisponível, não recebe notificações de novas solicitações nem pode enviar propostas."
        />
      </Card>
      <Card>
        <CardHeader title="Zonas, capacidade e agenda" />
        <Field label="Zonas de atuação">
          <div className="flex flex-wrap gap-2">
            {PROVINCE_NAMES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() =>
                  setZones(zones.includes(p) ? zones.filter((x) => x !== p) : [...zones, p])
                }
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold",
                  zones.includes(p)
                    ? "border-forest-700 bg-forest-800 text-white"
                    : "border-stone-300 text-stone-700",
                )}
              >
                {p}
              </button>
            ))}
          </div>
        </Field>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="Capacidade disponível (kg)">
            <Input type="number" value={cap} onChange={(e) => setCap(e.target.value)} />
          </Field>
          <Field label="Disponível a partir de">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Nota" className="col-span-2">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: em manutenção até quinta-feira"
            />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            disabled={!zones.length || Number(cap) <= 0}
            onClick={() =>
              setTransporterAvailability(user.id, {
                zones,
                availableFrom: from || undefined,
                availabilityNote: note || undefined,
                capacityKg: Number(cap),
              })
            }
          >
            Guardar
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function TransporterPage({ user, page, id }: { user: User; page: string; id?: string }) {
  switch (page) {
    case "dashboard":
      return <TrDashboard user={user} />;
    case "requests":
      return <TrRequests user={user} />;
    case "proposals":
      return <TrProposals user={user} />;
    case "transports":
      return id ? (
        <TripPage user={user} id={id} />
      ) : (
        <TransportsList user={user} base="/transporter/transports" />
      );
    case "map":
      return <TrMap user={user} />;
    case "trips":
      return <TrTrips user={user} id={id} />;
    case "chat":
      return (
        <div>
          <PageHeader
            title="Mensagens"
            subtitle="Conversas com compradores, agricultores e agentes sobre os seus transportes"
          />
          <ChatView user={user} convId={id} basePath="/transporter/chat" />
        </div>
      );
    case "history":
      return <TrHistory user={user} />;
    case "revenue":
      return <TrRevenue user={user} />;
    case "availability":
      return <TrAvailability user={user} />;
    case "notifications":
      return <NotificationsPage user={user} />;
    case "profile":
      return <ProfilePage user={user} />;
    default:
      return null;
  }
}
