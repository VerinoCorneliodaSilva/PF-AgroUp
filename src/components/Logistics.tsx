import { useState } from "react";
import {
  ArrowRight,
  Check,
  Camera,
  CircleDot,
  Clock,
  Download,
  FastForward,
  Flag,
  MapPin,
  MessageSquare,
  Navigation,
  Pause,
  Phone,
  Play,
  PackageCheck,
  Radio,
  Route as RouteIcon,
  Truck,
  X,
} from "lucide-react";
import type { Order, Transport, User } from "../data/types";
import { useDB } from "../store/db";
import {
  contactFor,
  findOrder,
  findProduct,
  findUser,
  orderFinance,
  ROLE_LABEL,
  TRANSPORT_STATUS,
  transporterRating,
  TRIP_STEPS,
  userName,
} from "../store/selectors";
import {
  advanceTrip,
  confirmDelivery,
  confirmPickup,
  counterOffer,
  openConversation,
  rejectOffer,
  selectOffer,
  setSimulation,
  simulateArrival,
  stepProgress,
} from "../store/actions";
import { nearestLabel, splitRoute } from "../data/geo";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  Field,
  IdTag,
  Input,
  KV,
  Modal,
  Progress,
  Stars,
  StatusBadge,
  Stepper,
  Textarea,
  Select,
} from "./ui";
import { MapView, MapLegend, type MapMarker } from "./MapView";
import { ago, dateFull, dateTime, downloadDataUrl, kz, num, time } from "../lib/format";
import { SinglePhotoField } from "./PhotoCapture";
import { Link, navigate } from "../lib/router";
import { CHANNEL_LABEL } from "../store/actions";

const TRIP_LABELS = [
  "Confirmado",
  "A caminho",
  "Na origem",
  "Recolha",
  "Iniciada",
  "Em trânsito",
  "Chegada",
  "Entregue",
  "Concluída",
];

export function tripIndex(t: Transport) {
  const i = TRIP_STEPS.indexOf(t.status);
  if (t.status === "completed") return TRIP_STEPS.length;
  return i < 0 ? -1 : i;
}

function truckPos(t: Transport): [number, number] | null {
  if (["to_origin", "at_origin"].includes(t.status)) return [t.origin.lat, t.origin.lng];
  if (
    ["picked_up", "started", "in_transit", "arrived", "delivered", "completed"].includes(t.status)
  )
    return splitRoute(t.route, t.progress).pos;
  return null;
}

export function TransportMap({
  t,
  className = "h-[340px]",
  fitKey,
}: {
  t: Transport;
  className?: string;
  fitKey?: string;
}) {
  const pos = truckPos(t);
  const { done, rest } = splitRoute(
    t.route,
    ["picked_up", "started", "in_transit", "arrived", "delivered", "completed"].includes(t.status)
      ? t.progress
      : 0,
  );
  const markers: MapMarker[] = [
    {
      id: "o",
      lat: t.origin.lat,
      lng: t.origin.lng,
      kind: "origin",
      label: `Origem: ${t.origin.label}`,
    },
    {
      id: "d",
      lat: t.destination.lat,
      lng: t.destination.lng,
      kind: "destination",
      label: `Destino: ${t.destination.label}`,
    },
  ];
  if (pos)
    markers.push({
      id: "truck",
      lat: pos[0],
      lng: pos[1],
      kind: "truck",
      label: `Veículo · ${Math.round(t.progress)}% · simulado`,
      pulse: ["started", "in_transit"].includes(t.status),
    });
  return (
    <MapView
      className={className}
      markers={markers}
      lines={[
        { id: "rest", points: rest, color: "#78716c", dashed: true, weight: 3, opacity: 0.7 },
        { id: "done", points: done, color: "#1f5e40", weight: 5 },
      ]}
      fitKey={fitKey ?? t.id}
    >
      {pos && (
        <div className="absolute top-3 left-3 z-[500] inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11.5px] font-bold text-amber-950 shadow">
          <Radio className="size-3.5" />
          Localização simulada — protótipo
        </div>
      )}
      <MapLegend
        items={[
          { kind: "origin", label: "Origem" },
          { kind: "destination", label: "Destino" },
          { kind: "truck", label: "Veículo (simulado)" },
        ]}
      />
    </MapView>
  );
}

const NEXT_LABEL: Partial<Record<Transport["status"], string>> = {
  confirmed: "Iniciar deslocação à origem",
  to_origin: "Cheguei à origem",
  at_origin: "Confirmar recolha dos produtos",
  picked_up: "Iniciar viagem",
};

export function TransportTracker({
  transportId,
  user,
  compact,
}: {
  transportId: string;
  user: User;
  compact?: boolean;
}) {
  const db = useDB();
  const t = db.transports.find((x) => x.id === transportId);
  const [pickupOpen, setPickupOpen] = useState(false);
  if (!t) return <Alert tone="danger">Transporte não encontrado.</Alert>;
  const order = findOrder(db, t.orderId)!;
  const product = findProduct(db, order.productId);
  const farmer = findUser(db, order.farmerId)!;
  const buyer = findUser(db, order.buyerId)!;
  const tr = findUser(db, t.transporterId);
  const isTransporter = user.id === t.transporterId;
  const contact = tr ? contactFor(db, user, tr) : undefined;
  const lastPing = t.pings[t.pings.length - 1];
  const pos = truckPos(t);
  const kmDone = Math.round((t.distanceKm * t.progress) / 100);
  const canFarmerPickup =
    t.status === "at_origin" &&
    (user.id === order.farmerId || (user.role === "agent" && farmer.farmer?.agentId === user.id));
  const step = tripIndex(t);
  const history = [
    ...t.events.map((e) => ({ at: e.at, text: e.text, by: e.by, kind: "event" as const })),
    ...t.pings.map((p) => ({
      at: p.at,
      text: `Posição simulada: ${p.label} (${p.progress}%)`,
      by: t.transporterId ?? "",
      kind: "gps" as const,
    })),
  ].sort((a, b) => b.at - a.at);

  const openChat = () => {
    const participants = [
      order.buyerId,
      order.farmerId,
      ...(order.agentId ? [order.agentId] : []),
      ...(t.transporterId ? [t.transporterId] : []),
    ];
    const existing = db.conversations.find(
      (c) =>
        c.context?.type === "transport" &&
        c.context.id === t.id &&
        c.participants.includes(user.id),
    );
    const id = existing?.id ?? openConversation(participants, { type: "transport", id: t.id });
    navigate(user.role === "agent" ? `/agent/communication/${id}` : `/${user.role}/chat/${id}`);
  };

  return (
    <div className="space-y-4">
      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Truck className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-stone-900">
                  {t.origin.label} <ArrowRight className="inline size-3.5 text-stone-400" />{" "}
                  {t.destination.label}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                <IdTag id={t.id} />
                <span>·</span>
                <IdTag id={order.id} />
                <span>
                  · {num(t.distanceKm)} km · {t.quantityLabel}
                </span>
              </div>
            </div>
          </div>
          <StatusBadge map={TRANSPORT_STATUS} value={t.status} />
        </div>
        <TransportMap
          t={t}
          className={
            compact ? "h-[260px] rounded-none border-0" : "h-[380px] rounded-none border-0"
          }
          fitKey={`${t.id}-${compact}`}
        />
        <div className="grid gap-4 border-t border-stone-100 p-4 sm:grid-cols-4 sm:p-5">
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-stone-600">
              <span>Progresso da viagem</span>
              <span className="text-stone-900 tabular-nums">{Math.round(t.progress)}%</span>
            </div>
            <Progress value={t.progress} />
            <div className="mt-1.5 flex justify-between text-[11.5px] text-stone-500">
              <span>{num(kmDone)} km percorridos</span>
              <span>{num(Math.max(0, t.distanceKm - kmDone))} km restantes</span>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-500">Posição atual</div>
            <div className="mt-0.5 text-sm font-semibold text-stone-900">
              {pos
                ? ["to_origin", "at_origin"].includes(t.status)
                  ? `Origem: ${t.origin.label}`
                  : nearestLabel(pos)
                : "Viagem não iniciada"}
            </div>
            <div className="text-[11.5px] text-stone-500">
              {lastPing ? `Atualizado ${ago(lastPing.at)} · simulado` : "Sem atualizações GPS"}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-500">Previsão de chegada</div>
            <div className="mt-0.5 text-sm font-semibold text-stone-900">
              {t.status === "arrived" || t.status === "delivered" || t.status === "completed"
                ? "Chegou"
                : t.etaAt
                  ? dateTime(t.etaAt)
                  : "—"}
            </div>
            <div className="text-[11.5px] text-stone-500">
              Recolha: {t.pickupAt ? dateTime(t.pickupAt) : dateFull(t.pickupDate)}
            </div>
          </div>
        </div>
        <div className="border-t border-stone-100 px-2 py-4 sm:px-4">
          <Stepper steps={TRIP_LABELS} current={step} />
        </div>
        {isTransporter && <TripControls t={t} user={user} />}
        {canFarmerPickup && (
          <div className="border-t border-stone-100 bg-amber-50 p-4 sm:px-5">
            <Alert
              tone="warning"
              title="O transportador chegou à origem"
              action={
                <Button
                  onClick={() =>
                    user.role === "agent" ? setPickupOpen(true) : confirmPickup(user.id, order.id)
                  }
                >
                  Confirmar entrega ao transportador
                </Button>
              }
            >
              Confirme que {t.quantityLabel} foram entregues a {tr?.name}.
            </Alert>
          </div>
        )}
        {!isTransporter && (
          <div className="flex flex-wrap gap-2 border-t border-stone-100 px-4 py-3 sm:px-5">
            {compact && (
              <Button
                size="sm"
                variant="secondary"
                icon={<RouteIcon className="size-4" />}
                onClick={() =>
                  navigate(
                    user.role === "transporter"
                      ? `/transporter/trips/${t.id}`
                      : `/${user.role}/transports/${t.id}`,
                  )
                }
              >
                Detalhes do transporte
              </Button>
            )}
            {tr && user.role !== "admin" && (
              <Button
                size="sm"
                variant="outline"
                icon={<MessageSquare className="size-4" />}
                onClick={openChat}
              >
                Mensagem ao transportador
              </Button>
            )}
            {contact?.phone && (
              <a
                href={`tel:${contact.phone.replace(/\s/g, "")}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-[13px] font-semibold text-stone-800 hover:bg-stone-50"
              >
                <Phone className="size-4" />
                {contact.phone}
              </a>
            )}
          </div>
        )}
      </Card>

      {!compact && (
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <Card>
            <CardHeader title="Detalhes do transporte" icon={<Truck className="size-4" />} />
            <KV
              items={[
                [
                  "Pedido",
                  <Link
                    to={
                      user.role === "transporter"
                        ? `/transporter/trips/${t.id}`
                        : `/${user.role}/orders/${order.id}`
                    }
                    className="font-semibold text-forest-700 hover:underline"
                  >
                    {order.id} · {product?.name}
                  </Link>,
                ],
                ["Carga", `${t.quantityLabel} · ${num(t.weightKg)} kg · ${t.cargoType}`],
                ["Agricultor", `${farmer.name} (${farmer.id})`],
                ["Comprador", `${buyer.name} (${buyer.id})`],
                ["Transportador", tr ? `${tr.name} (${tr.id})` : "Por selecionar"],
                [
                  "Veículo",
                  tr?.transporter ? `${tr.transporter.vehicleType} · ${tr.transporter.plate}` : "—",
                ],
                ["Contacto do transportador", contact?.phone ?? (tr ? contact?.reason : "—")],
                ["Origem", `${t.origin.label} (${t.origin.province})`],
                ["Destino", `${t.destination.label} (${t.destination.province})`],
                [
                  "Hora da recolha",
                  t.pickupAt ? dateTime(t.pickupAt) : `Prevista: ${dateFull(t.pickupDate)}`,
                ],
                ["Previsão de chegada", t.etaAt ? dateTime(t.etaAt) : "—"],
                [
                  "Valor acordado",
                  t.finalAmount
                    ? `${kz(t.finalAmount)} · pago por ${t.payer === "buyer" ? "comprador" : t.payer === "farmer" ? "agricultor" : "ambos (50/50)"}`
                    : "Em negociação",
                ],
                ["Última atualização GPS", lastPing ? `${dateTime(lastPing.at)} (simulada)` : "—"],
                ["Condições", t.conditions || "—"],
              ]}
            />
          </Card>
          <Card>
            <CardHeader
              title="Histórico de atualizações"
              subtitle="Estados da viagem e posições simuladas"
              icon={<Clock className="size-4" />}
            />
            <ol className="scrollbar-thin max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {history.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span
                    className={cn(
                      "mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                      h.kind === "gps"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-forest-100 text-forest-700",
                    )}
                  >
                    {h.kind === "gps" ? (
                      <Navigation className="size-3" />
                    ) : (
                      <CircleDot className="size-3" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] text-stone-800">{h.text}</div>
                    <div className="text-[11px] text-stone-400">
                      {dateTime(h.at)}
                      {h.kind === "event" && h.by ? ` · ${userName(db, h.by)}` : ""}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
      {!compact && <DeliveryEvidenceCard order={order} transport={t} />}
      <AgentChannelModal
        open={pickupOpen}
        onClose={() => setPickupOpen(false)}
        title="Registar entrega ao transportador"
        text={`Confirme que o agricultor ${farmer.name} entregou ${t.quantityLabel} ao transportador.`}
        onConfirm={(channel) => {
          const r = confirmPickup(user.id, order.id, channel);
          if (r.ok) setPickupOpen(false);
        }}
      />
    </div>
  );
}

function TripControls({ t, user }: { t: Transport; user: User }) {
  const label = NEXT_LABEL[t.status];
  const moving = ["started", "in_transit"].includes(t.status);
  const [deliver, setDeliver] = useState(false);
  return (
    <div className="space-y-3 border-t border-stone-100 bg-stone-50/70 p-4 sm:px-5">
      {t.status === "arrived" && (
        <Alert
          tone="warning"
          title="Chegou ao destino"
          action={
            <Button icon={<Camera className="size-4" />} onClick={() => setDeliver(true)}>
              Confirmar entrega com fotografia
            </Button>
          }
        >
          Para concluir a entrega, fotografe os produtos entregues em {t.destination.label}. A
          fotografia fica associada ao pedido e ao transporte.
        </Alert>
      )}
      <DeliveryEvidenceModal open={deliver} onClose={() => setDeliver(false)} t={t} user={user} />
      <div className="flex flex-wrap items-center gap-2">
        {label && (
          <Button
            icon={<ArrowRight className="size-4" />}
            onClick={() => advanceTrip(user.id, t.id)}
          >
            {label}
          </Button>
        )}
        {moving && (
          <>
            {t.simRunning ? (
              <Button
                variant="warning"
                icon={<Pause className="size-4" />}
                onClick={() => setSimulation(user.id, t.id, false)}
              >
                Pausar simulação
              </Button>
            ) : (
              <Button
                icon={<Play className="size-4" />}
                onClick={() => setSimulation(user.id, t.id, true)}
              >
                {t.progress > 0 ? "Retomar simulação" : "Iniciar simulação de movimento"}
              </Button>
            )}
            <Button
              variant="outline"
              icon={<FastForward className="size-4" />}
              onClick={() => stepProgress(user.id, t.id, 10)}
            >
              Avançar percurso (+10%)
            </Button>
            <Button
              variant="outline"
              icon={<Flag className="size-4" />}
              onClick={() => simulateArrival(user.id, t.id)}
            >
              Simular chegada
            </Button>
          </>
        )}
        {t.status === "delivered" && (
          <Badge tone="warning">
            Evidência enviada · a aguardar confirmação de receção pelo comprador
          </Badge>
        )}
        {t.status === "completed" && (
          <Badge tone="success">
            <Check className="size-3" /> Viagem concluída
          </Badge>
        )}
      </div>
      {moving && (
        <p className="text-[11.5px] text-stone-500">
          GPS real indisponível no protótipo: a posição é simulada ao longo da rota e partilhada em
          tempo real com o agricultor, o comprador e a administração.
        </p>
      )}
      {t.status === "at_origin" && (
        <p className="text-[11.5px] text-stone-500">
          A recolha também pode ser confirmada pelo agricultor ou pelo agente responsável.
        </p>
      )}
    </div>
  );
}

export function DeliveryEvidenceModal({
  open,
  onClose,
  t,
  user,
}: {
  open: boolean;
  onClose: () => void;
  t: Transport;
  user: User;
}) {
  const [photo, setPhoto] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [ok, setOk] = useState(false);
  const step = !photo ? 0 : !ok ? 1 : 2;
  const close = () => {
    setPhoto(undefined);
    setNote("");
    setOk(false);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title="Confirmar entrega"
      subtitle={`${t.id} · ${t.quantityLabel} em ${t.destination.label}`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancelar
          </Button>
          <Button
            icon={<PackageCheck className="size-4" />}
            disabled={!photo || !ok}
            onClick={() => {
              const r = confirmDelivery(user.id, t.id, { photo: photo!, note });
              if (r.ok) close();
            }}
          >
            Concluir entrega
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Stepper steps={["Fotografia", "Confirmar evidência", "Concluir"]} current={step} />
        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-stone-700">
            Fotografia dos produtos entregues <span className="text-red-600">*</span>
          </div>
          <SinglePhotoField
            value={photo}
            onChange={(p) => {
              setPhoto(p);
              setOk(false);
            }}
            label="Fotografia da entrega"
            cameraTitle="Fotografar a entrega"
            hint="Tire a fotografia no local de entrega, com os produtos visíveis. Não use imagens da internet."
            required
          />
        </div>
        <Field label="Observações (opcional)">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Ex.: entregue ao responsável do armazém, 40 sacos descarregados."
          />
        </Field>
        <label
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3 text-[13px]",
            photo ? "border-forest-200 bg-forest-50/60" : "border-stone-200 text-stone-400",
          )}
        >
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-forest-700"
            checked={ok}
            disabled={!photo}
            onChange={(e) => setOk(e.target.checked)}
          />
          <span>
            Confirmo que a fotografia é real, foi tirada nesta entrega e mostra os produtos
            entregues ao comprador.
          </span>
        </label>
        <p className="text-[11.5px] text-stone-500">
          A evidência fica visível para o comprador, o agricultor e a administração. Os fundos só
          são libertados depois de o comprador confirmar a receção.
        </p>
      </div>
    </Modal>
  );
}

function EvidencePhoto({
  src,
  title,
  meta,
  note,
}: {
  src?: string;
  title: string;
  meta: string;
  note?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
      {src ? (
        <button type="button" onClick={() => setOpen(true)} className="block w-full">
          <img src={src} alt={title} className="aspect-[4/3] w-full object-cover" />
        </button>
      ) : (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 bg-stone-50 text-[12px] text-stone-400">
          <Camera className="size-6" />
          Por enviar
        </div>
      )}
      <div className="p-3">
        <div className="text-[13px] font-bold text-stone-900">{title}</div>
        <div className="text-[11.5px] text-stone-500">{meta}</div>
        {note && <div className="mt-1 text-[12px] text-stone-700">"{note}"</div>}
      </div>
      {src && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={title}
          subtitle={meta}
          size="xl"
          footer={
            <Button
              icon={<Download className="size-4" />}
              onClick={() =>
                downloadDataUrl(src, `${title.toLowerCase().replace(/\s+/g, "-")}.jpg`)
              }
            >
              Descarregar
            </Button>
          }
        >
          <img src={src} alt={title} className="mx-auto max-h-[70vh] rounded-lg object-contain" />
        </Modal>
      )}
    </div>
  );
}

/** Delivery evidence (transporter) and receipt evidence (buyer) for an order. */
export function DeliveryEvidenceCard({
  order,
  transport,
}: {
  order: Order;
  transport?: Transport;
}) {
  const db = useDB();
  const ev = transport?.deliveryEvidence;
  const rc = order.delivery;
  if (!ev && !rc?.proof) return null;
  return (
    <Card>
      <CardHeader
        title="Evidências de entrega"
        subtitle="Fotografias associadas ao pedido, ao transporte e ao registo de entrega"
        icon={<PackageCheck className="size-4" />}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {transport && (
          <EvidencePhoto
            src={ev?.photo}
            title="Entrega · transportador"
            meta={
              ev
                ? `${userName(db, ev.by)} · ${dateTime(ev.at)} · ${transport.destination.label}`
                : "A aguardar a confirmação de entrega"
            }
            note={ev?.note}
          />
        )}
        <EvidencePhoto
          src={rc?.proof}
          title="Receção · comprador"
          meta={
            rc
              ? `${userName(db, rc.by)} · ${dateTime(rc.at)} · ${rc.quantity} recebidos, ${rc.condition.toLowerCase()}`
              : "A aguardar a confirmação do comprador"
          }
          note={rc?.notes || undefined}
        />
      </div>
    </Card>
  );
}

export function AgentChannelModal({
  open,
  onClose,
  title,
  text,
  onConfirm,
  extra,
  confirmLabel = "Registar decisão",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  text: string;
  onConfirm: (channel: string) => void;
  extra?: React.ReactNode;
  confirmLabel?: string;
}) {
  const [channel, setChannel] = useState("call");
  const [ack, setAck] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Registo feito pelo agente em nome do agricultor"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!ack} onClick={() => onConfirm(channel)}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-stone-700">{text}</p>
        {extra}
        <Field label="Como o agricultor comunicou a decisão?" required>
          <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
            {Object.entries(CHANNEL_LABEL)
              .filter(([k]) => k !== "notification")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v[0].toUpperCase() + v.slice(1)}
                </option>
              ))}
          </Select>
        </Field>
        <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
          <input
            type="checkbox"
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
            className="mt-0.5 size-4 accent-forest-700"
          />
          Confirmo que esta decisão foi tomada pelo próprio agricultor. O registo fica identificado
          com o meu ID de agente.
        </label>
      </div>
    </Modal>
  );
}

// ---------------- Offers ----------------
export function OfferPanel({ order, user }: { order: Order; user: User }) {
  const db = useDB();
  const t = db.transports.find((x) => x.id === order.transportId);
  const [counter, setCounter] = useState<{ offerId: string; amount: string; note: string } | null>(
    null,
  );
  if (!t) return null;
  const canManage =
    user.id === order.buyerId ||
    user.id === order.farmerId ||
    (user.role === "agent" && findUser(db, order.farmerId)?.farmer?.agentId === user.id);
  const offers = [...t.offers].sort((a, b) => a.amount - b.amount);
  return (
    <div className="space-y-3">
      {t.status === "pending_order" && (
        <Alert tone="info">
          A solicitação de transporte será publicada aos transportadores quando o agricultor
          confirmar a venda.
        </Alert>
      )}
      {t.status === "open" && offers.length === 0 && (
        <Alert tone="info">
          Solicitação publicada. A aguardar propostas de transportadores disponíveis na zona.
        </Alert>
      )}
      <div className="grid gap-2 text-[13px] sm:grid-cols-3">
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-xs text-stone-500">Rota</div>
          <div className="font-semibold">
            {t.origin.label} → {t.destination.label}
          </div>
          <div className="text-xs text-stone-500">{num(t.distanceKm)} km estimados</div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-xs text-stone-500">Carga</div>
          <div className="font-semibold">{t.quantityLabel}</div>
          <div className="text-xs text-stone-500">
            {num(t.weightKg)} kg · {t.cargoType}
          </div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-xs text-stone-500">Valor inicial (orçamento)</div>
          <div className="font-semibold">{t.budget ? kz(t.budget) : "Sem orçamento"}</div>
          <div className="text-xs text-stone-500">
            Paga:{" "}
            {t.payer === "buyer" ? "comprador" : t.payer === "farmer" ? "agricultor" : "50/50"}
          </div>
        </div>
      </div>
      {offers.map((o) => {
        const tr = findUser(db, o.transporterId);
        const rating = transporterRating(db, o.transporterId);
        const canSelect =
          canManage &&
          t.status === "open" &&
          (o.status === "agreed" || (o.status === "pending" && o.lastBy === "transporter"));
        const canCounter =
          canManage && t.status === "open" && o.status === "pending" && o.lastBy === "transporter";
        return (
          <div
            key={o.id}
            className={cn(
              "rounded-xl border p-3.5",
              o.status === "selected"
                ? "border-forest-300 bg-forest-50/60"
                : o.status === "rejected" || o.status === "withdrawn"
                  ? "border-stone-200 bg-stone-50 opacity-70"
                  : "border-stone-200 bg-white",
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <Avatar userId={tr?.id} name={tr?.name ?? "?"} size={36} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-stone-900">{tr?.name}</span>
                    <IdTag id={o.transporterId} />
                    {tr?.verification === "verified" && <Badge tone="success">Verificado</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">
                    {o.vehicle} · capacidade {num(tr?.transporter?.capacityKg ?? 0)} kg · recolha{" "}
                    {dateFull(o.pickupDate)}
                  </div>
                  {rating && (
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
                      <Stars value={rating.avg} size={12} /> {rating.avg.toFixed(1)} ({rating.count}
                      )
                    </div>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-extrabold text-stone-900 tabular-nums">
                  {kz(o.amount)}
                </div>
                <OfferStatus status={o.status} lastBy={o.lastBy} />
              </div>
            </div>
            {o.history.length > 0 && (
              <ol className="mt-3 space-y-1 border-l-2 border-stone-200 pl-3 text-xs">
                {o.history.map((h, i) => (
                  <li key={i} className="text-stone-600">
                    <span className="font-semibold text-stone-800">
                      {h.side === "transporter" ? "Transportador" : userName(db, h.by)}
                    </span>{" "}
                    · {kz(h.amount)}
                    {h.note ? ` — ${h.note}` : ""}{" "}
                    <span className="text-stone-400">· {ago(h.at)}</span>
                  </li>
                ))}
              </ol>
            )}
            {(canSelect || canCounter) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {canSelect && (
                  <Button
                    size="sm"
                    icon={<Check className="size-3.5" />}
                    onClick={() => selectOffer(user.id, t.id, o.id)}
                  >
                    Selecionar por {kz(o.amount)}
                  </Button>
                )}
                {canCounter && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setCounter({
                        offerId: o.id,
                        amount: String(Math.round(o.amount * 0.9)),
                        note: "",
                      })
                    }
                  >
                    Contraproposta
                  </Button>
                )}
                {canManage && ["pending", "agreed"].includes(o.status) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<X className="size-3.5" />}
                    onClick={() => rejectOffer(user.id, t.id, o.id)}
                  >
                    Rejeitar
                  </Button>
                )}
              </div>
            )}
            {canManage && o.status === "pending" && o.lastBy === "requester" && (
              <p className="mt-2 text-xs text-amber-700">
                A aguardar resposta do transportador à contraproposta.
              </p>
            )}
          </div>
        );
      })}
      {t.status === "awaiting_transporter" && (
        <Alert tone="warning">
          O transportador selecionado tem de confirmar o transporte. Não é atribuído automaticamente
          sem a aceitação dele.
        </Alert>
      )}
      <Modal
        open={!!counter}
        onClose={() => setCounter(null)}
        title="Contraproposta de transporte"
        footer={
          <>
            <Button variant="outline" onClick={() => setCounter(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!counter) return;
                const r = counterOffer(
                  user.id,
                  t.id,
                  counter.offerId,
                  Number(counter.amount),
                  counter.note,
                );
                if (r.ok) setCounter(null);
              }}
            >
              Enviar contraproposta
            </Button>
          </>
        }
      >
        {counter && (
          <div className="space-y-3">
            <Field label="Valor proposto (Kz)" required>
              <Input
                type="number"
                min={0}
                value={counter.amount}
                onChange={(e) => setCounter({ ...counter, amount: e.target.value })}
              />
            </Field>
            <Field label="Mensagem">
              <Textarea
                value={counter.note}
                onChange={(e) => setCounter({ ...counter, note: e.target.value })}
                placeholder="Ex.: o nosso orçamento máximo é…"
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function OfferStatus({ status, lastBy }: { status: string; lastBy: string }) {
  if (status === "pending")
    return (
      <Badge tone="warning">
        {lastBy === "transporter" ? "Proposta do transportador" : "Contraproposta enviada"}
      </Badge>
    );
  if (status === "agreed") return <Badge tone="brand">Valor acordado</Badge>;
  if (status === "selected") return <Badge tone="success">Selecionado</Badge>;
  if (status === "rejected") return <Badge tone="muted">Não selecionado</Badge>;
  return <Badge tone="muted">Retirada</Badge>;
}

// ---------------- Finance ----------------
export function FinanceSummary({ order, user }: { order: Order; user: User }) {
  const db = useDB();
  const f = orderFinance(db, order);
  const product = findProduct(db, order.productId);
  const payerLabel = (p: string) =>
    p === "buyer" ? "Comprador" : p === "farmer" ? "Agricultor" : "Comprador e agricultor (50/50)";
  const serviceLabel =
    f.fees.servicePayer === "buyer"
      ? "Comprador"
      : f.fees.servicePayer === "farmer"
        ? "Agricultor"
        : "Repartida 50/50";
  const internal = user.role === "admin" || user.role === "agent";
  const row = (label: React.ReactNode, value: React.ReactNode, who?: string, strong?: boolean) => (
    <div className={cn("flex items-start justify-between gap-3 py-2", strong && "font-bold")}>
      <div className="min-w-0">
        <div className={cn("text-[13px]", strong ? "text-stone-900" : "text-stone-700")}>
          {label}
        </div>
        {who && <div className="text-[11px] text-stone-500">{who}</div>}
      </div>
      <div
        className={cn(
          "shrink-0 text-right text-[13px] tabular-nums",
          strong ? "text-stone-900" : "text-stone-800",
        )}
      >
        {value}
      </div>
    </div>
  );
  return (
    <Card>
      <CardHeader
        title="Resumo financeiro"
        subtitle={
          order.fees ? "Taxas fixadas na confirmação do pedido" : "Estimativa com as taxas atuais"
        }
      />
      <div className="divide-y divide-stone-100">
        {row(
          `Valor dos produtos (${order.agreedQuantity} × ${kz(order.agreedUnitPrice)})`,
          kz(f.productValue),
          `Pago pelo comprador ao agricultor · ${product?.unit}`,
        )}
        {row(
          "Valor do transporte",
          order.transportMode === "own"
            ? "Transporte próprio"
            : f.transportDefined
              ? kz(f.transportValue)
              : "Por definir",
          order.transportMode === "agroupp"
            ? `Pago por: ${payerLabel(f.payer)}`
            : "Sem tarifa de transporte AgroUpp",
        )}
        {row(
          `Taxa de serviço AgroUpp (${f.fees.saleCommissionPct}%)`,
          kz(f.serviceFee),
          `Paga por: ${serviceLabel}`,
        )}
        {order.transportMode === "agroupp" &&
          row(
            `Taxa de intermediação de transporte (${f.fees.transportFeePct}%)`,
            f.transportDefined ? kz(f.transportFee) : "—",
            "Deduzida ao valor recebido pelo transportador",
          )}
        {row("Total a pagar pelo comprador", kz(f.buyerTotal), undefined, true)}
        {row("Valor líquido para o agricultor", kz(f.farmerNet), undefined, true)}
        {order.transportMode === "agroupp" &&
          f.transportDefined &&
          row("Valor líquido para o transportador", kz(f.transporterNet))}
        {internal &&
          row(
            "Receita AgroUpp",
            kz(f.platformRevenue),
            "Taxa de serviço + intermediação de transporte",
          )}
        {internal &&
          order.agentId &&
          row(
            `Comissão do agente (${f.fees.agentCommissionPct}%)`,
            kz(f.agentCommission),
            `Paga pela AgroUpp ao agente ${order.agentId}`,
          )}
      </div>
      <p className="mt-3 text-[11.5px] leading-relaxed text-stone-500">
        O valor final é acordado entre os intervenientes. O protótipo não processa pagamentos reais.
        A criação de conta é gratuita para agricultores.
      </p>
    </Card>
  );
}

export function TransportCard({ t, user }: { t: Transport; user: User }) {
  const db = useDB();
  const order = findOrder(db, t.orderId);
  const tr = findUser(db, t.transporterId);
  const link =
    user.role === "transporter" ? `/transporter/trips/${t.id}` : `/${user.role}/transports/${t.id}`;
  return (
    <button
      type="button"
      onClick={() => navigate(link)}
      className="w-full rounded-xl border border-stone-200 bg-white p-4 text-left transition hover:border-forest-300 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
            <MapPin className="size-3.5 shrink-0 text-forest-600" />
            <span className="truncate">
              {t.origin.label} → {t.destination.label}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
            <IdTag id={t.id} /> <IdTag id={t.orderId} /> <span>{t.quantityLabel}</span>
          </div>
        </div>
        <StatusBadge map={TRANSPORT_STATUS} value={t.status} />
      </div>
      <div className="mt-3">
        <Progress value={t.progress} />
        <div className="mt-1.5 flex justify-between text-[11.5px] text-stone-500">
          <span>{tr ? `${tr.name}` : "Transportador por selecionar"}</span>
          <span className="tabular-nums">
            {Math.round(t.progress)}%{" "}
            {t.etaAt && ["started", "in_transit"].includes(t.status)
              ? `· chegada ${time(t.etaAt)}`
              : ""}
          </span>
        </div>
      </div>
      {order && (
        <div className="mt-1 text-[11px] text-stone-400">
          {ROLE_LABEL.buyer}: {userName(db, order.buyerId)}
        </div>
      )}
    </button>
  );
}
