import { useState, type ReactNode } from "react";
import {
  AlertOctagon,
  ArrowLeft,
  Ban,
  Bell,
  CheckCircle2,
  ClipboardList,
  Handshake,
  HelpCircle,
  MessageSquare,
  PackageCheck,
  Phone,
  PhoneCall,
  Send,
  Star,
  Truck,
  UserRound,
  XCircle,
} from "lucide-react";
import type { Order, User } from "../data/types";
import { useDB } from "../store/db";
import {
  contactFor,
  findProduct,
  findUser,
  ORDER_STATUS,
  orderFinance,
  orderNextActor,
  stockOf,
  userName,
} from "../store/selectors";
import {
  acceptFarmerProposal,
  buyerPropose,
  cancelOrder,
  CHANNEL_LABEL,
  confirmPickup,
  confirmReceipt,
  deleteDraft,
  farmerDecision,
  informBuyer,
  openConversation,
  openDispute,
  rateOrder,
  recordContact,
  rejectProposal,
  remindFarmer,
  resolveDispute,
  submitDraft,
  type FarmerDecision,
} from "../store/actions";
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
  Select,
  Stars,
  StatusBadge,
  Stepper,
  Textarea,
} from "./ui";
import { ChatThread, participantId } from "./Chat";
import { DeliveryEvidenceCard, FinanceSummary, OfferPanel, TransportTracker } from "./Logistics";
import { SinglePhotoField } from "./PhotoCapture";
import { PaymentCard } from "./Payments";
import { ago, dateFull, dateTime, kz, todayISO } from "../lib/format";
import { Link, navigate } from "../lib/router";

const AGRO_STEPS = [
  "Enviado",
  "Agricultor",
  "Confirmado",
  "Transportador",
  "Recolha",
  "Em trânsito",
  "Entregue",
  "Concluído",
];
const OWN_STEPS = ["Enviado", "Agricultor", "Confirmado", "Recolha pelo comprador", "Concluído"];

function stepIndex(o: Order) {
  if (o.transportMode === "agroupp") {
    const m: Partial<Record<Order["status"], number>> = {
      draft: 0,
      sent: 1,
      awaiting_farmer: 1,
      accepted: 1,
      negotiating: 1,
      awaiting_confirmation: 1,
      confirmed: 3,
      awaiting_transport: 3,
      pickup: 4,
      in_transit: 5,
      delivered: 7,
      completed: 8,
      disputed: 7,
    };
    return m[o.status] ?? 0;
  }
  const m: Partial<Record<Order["status"], number>> = {
    draft: 0,
    sent: 1,
    awaiting_farmer: 1,
    accepted: 1,
    negotiating: 1,
    awaiting_confirmation: 1,
    confirmed: 3,
    in_transit: 4,
    delivered: 4,
    completed: 5,
    disputed: 4,
  };
  return m[o.status] ?? 0;
}

type DecisionState = {
  type: FarmerDecision;
  quantity: string;
  price: string;
  note: string;
  message: string;
  reason: string;
  channel: string;
  ack: boolean;
};

export function OrderDetail({
  orderId,
  user,
  backTo,
}: {
  orderId: string;
  user: User;
  backTo: string;
}) {
  const db = useDB();
  const o = db.orders.find((x) => x.id === orderId);
  const [decision, setDecision] = useState<DecisionState | null>(null);
  const [buyerProp, setBuyerProp] = useState<{
    quantity: string;
    price: string;
    note: string;
  } | null>(null);
  const [cancel, setCancel] = useState<string | null>(null);
  const [receipt, setReceipt] = useState(false);
  const [dispute, setDispute] = useState<string | null>(null);
  const [rate, setRate] = useState<{ farmer: number; transporter: number; comment: string } | null>(
    null,
  );
  const [contact, setContact] = useState<{
    target: "farmer" | "buyer";
    channel: string;
    result: string;
    note: string;
  } | null>(null);
  const [inform, setInform] = useState<string | null>(null);
  const [resolve, setResolve] = useState<{
    resolution: "complete" | "refund";
    note: string;
  } | null>(null);
  const [ownPickup, setOwnPickup] = useState(false);

  if (!o) return <Alert tone="danger">Pedido não encontrado ou sem permissão de acesso.</Alert>;
  const p = findProduct(db, o.productId)!;
  const farmer = findUser(db, o.farmerId)!;
  const buyer = findUser(db, o.buyerId)!;
  const agent = findUser(db, o.agentId ?? farmer.farmer?.agentId);
  const t = o.transportId ? db.transports.find((x) => x.id === o.transportId) : undefined;
  const tr = findUser(db, t?.transporterId);
  const stock = stockOf(db, p);
  const isBuyer = user.id === o.buyerId;
  const isFarmer = user.id === o.farmerId;
  const isAgent = user.role === "agent" && farmer.farmer?.agentId === user.id;
  const isAdmin = user.role === "admin";
  const farmerSide = isFarmer || isAgent;
  const pendingFarmer = o.proposals.find((x) => x.status === "pending" && x.role === "farmer");
  const pendingBuyer = o.proposals.find((x) => x.status === "pending" && x.role === "buyer");
  const openStatuses: Order["status"][] = [
    "awaiting_farmer",
    "sent",
    "accepted",
    "negotiating",
    "awaiting_confirmation",
  ];
  const isOpen = openStatuses.includes(o.status);
  const next = orderNextActor(db, o);
  const myTurn = (next.who === "farmer" && farmerSide) || (next.who === "buyer" && isBuyer);
  const hoursWaiting = (Date.now() - o.createdAt) / 3600_000;
  const noResponse =
    o.status === "awaiting_farmer" && hoursWaiting > db.settings.negotiation.agentEscalationHours;
  const lastContact = [...o.contactAttempts].sort((a, b) => b.at - a.at)[0];
  const steps = o.transportMode === "agroupp" ? AGRO_STEPS : OWN_STEPS;
  const canReceive =
    isBuyer &&
    (o.transportMode === "own"
      ? ["confirmed", "in_transit"].includes(o.status)
      : o.status === "delivered" && t?.status === "delivered");
  const pid = participantId(user);
  const conv = o.conversationId
    ? db.conversations.find((c) => c.id === o.conversationId)
    : undefined;
  const RESULT: Record<string, string> = {
    reached: "Contactado",
    no_answer: "Sem resposta",
    callback: "Ligar mais tarde",
    unavailable: "Indisponível",
    sent: "Enviado",
  };

  const openDecision = (type: FarmerDecision) =>
    setDecision({
      type,
      quantity: String(pendingBuyer?.quantity ?? o.agreedQuantity),
      price: String(pendingBuyer?.unitPrice ?? o.agreedUnitPrice),
      note: "",
      message: "",
      reason: "",
      channel: "call",
      ack: false,
    });

  const submitDecision = () => {
    if (!decision) return;
    const r = farmerDecision(user.id, o.id, decision.type, {
      quantity: Number(decision.quantity),
      unitPrice: Number(decision.price),
      note: decision.note,
      message: decision.message,
      reason: decision.reason,
      channel: isAgent ? decision.channel : undefined,
    });
    if (r.ok) setDecision(null);
  };

  const contactAgent = () => {
    if (!agent) return;
    const id = openConversation(
      [o.buyerId, agent.id],
      { type: "order", id: o.id },
      "Contacto com agente",
    );
    navigate(`/buyer/chat/${id}`);
  };

  const actions: ReactNode[] = [];
  if (isBuyer && o.status === "draft") {
    actions.push(
      <Button
        key="send"
        icon={<Send className="size-4" />}
        onClick={() => submitDraft(user.id, o.id)}
      >
        Enviar pedido
      </Button>,
      <Button
        key="del"
        variant="outline"
        onClick={() => deleteDraft(user.id, o.id) && navigate(backTo)}
      >
        Eliminar rascunho
      </Button>,
    );
  }
  if (farmerSide && isOpen) {
    if (!pendingFarmer)
      actions.push(
        <Button
          key="confirm"
          icon={<CheckCircle2 className="size-4" />}
          onClick={() => openDecision("confirm")}
        >
          {pendingBuyer ? "Aceitar proposta e confirmar venda" : "Confirmar venda"}
        </Button>,
      );
    if (o.status === "awaiting_farmer")
      actions.push(
        <Button
          key="accept"
          variant="secondary"
          icon={<Handshake className="size-4" />}
          onClick={() => openDecision("accept")}
        >
          Aceitar e negociar
        </Button>,
      );
    actions.push(
      <Button key="propose" variant="outline" onClick={() => openDecision("propose")}>
        Propor alteração
      </Button>,
    );
    if (!o.chatOpen)
      actions.push(
        <Button
          key="clarify"
          variant="outline"
          icon={<HelpCircle className="size-4" />}
          onClick={() => openDecision("clarify")}
        >
          Pedir esclarecimento
        </Button>,
      );
    if (pendingBuyer)
      actions.push(
        <Button
          key="rejprop"
          variant="ghost"
          onClick={() =>
            rejectProposal(user.id, o.id, pendingBuyer.id, isAgent ? "call" : undefined)
          }
        >
          Rejeitar proposta
        </Button>,
      );
    actions.push(
      <Button
        key="reject"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        icon={<XCircle className="size-4" />}
        onClick={() => openDecision("reject")}
      >
        Rejeitar pedido
      </Button>,
    );
  }
  if (farmerSide && o.transportMode === "own" && o.status === "confirmed")
    actions.push(
      <Button
        key="handover"
        icon={<PackageCheck className="size-4" />}
        onClick={() => (isAgent ? setOwnPickup(true) : confirmPickup(user.id, o.id))}
      >
        Confirmar entrega ao comprador
      </Button>,
    );
  if (isBuyer && isOpen) {
    if (pendingFarmer) {
      actions.push(
        <Button
          key="acc"
          icon={<CheckCircle2 className="size-4" />}
          onClick={() => acceptFarmerProposal(user.id, o.id, pendingFarmer.id)}
        >
          Aceitar contraproposta
        </Button>,
        <Button
          key="rej"
          variant="outline"
          onClick={() => rejectProposal(user.id, o.id, pendingFarmer.id)}
        >
          Rejeitar
        </Button>,
      );
    }
    actions.push(
      <Button
        key="prop"
        variant="outline"
        onClick={() =>
          setBuyerProp({
            quantity: String(o.agreedQuantity),
            price: String(pendingFarmer?.unitPrice ?? o.agreedUnitPrice),
            note: "",
          })
        }
      >
        {pendingFarmer ? "Nova proposta" : "Propor condições"}
      </Button>,
    );
    if (agent)
      actions.push(
        <Button
          key="agent"
          variant="ghost"
          icon={<UserRound className="size-4" />}
          onClick={contactAgent}
        >
          Contactar agente
        </Button>,
      );
  }
  if (canReceive)
    actions.push(
      <Button
        key="receive"
        icon={<PackageCheck className="size-4" />}
        onClick={() => setReceipt(true)}
      >
        Confirmar receção
      </Button>,
    );
  if (
    (isBuyer || isFarmer) &&
    [...openStatuses, "confirmed", "awaiting_transport"].includes(o.status)
  )
    actions.push(
      <Button
        key="cancel"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        icon={<Ban className="size-4" />}
        onClick={() => setCancel("")}
      >
        Cancelar pedido
      </Button>,
    );
  if (
    (isBuyer || isFarmer) &&
    ["confirmed", "awaiting_transport", "pickup", "in_transit", "delivered"].includes(o.status)
  )
    actions.push(
      <Button
        key="disp"
        variant="ghost"
        icon={<AlertOctagon className="size-4" />}
        onClick={() => setDispute("")}
      >
        Abrir disputa
      </Button>,
    );
  if (isBuyer && o.status === "completed" && !o.rating?.farmer)
    actions.push(
      <Button
        key="rate"
        variant="secondary"
        icon={<Star className="size-4" />}
        onClick={() => setRate({ farmer: 5, transporter: 5, comment: "" })}
      >
        Avaliar
      </Button>,
    );

  return (
    <div className="space-y-4">
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> Voltar
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <img
            src={p.photos[0]}
            alt={p.name}
            className="size-14 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
                Pedido {o.id}
              </h1>
              <StatusBadge map={ORDER_STATUS} value={o.status} />
            </div>
            <p className="mt-0.5 text-sm text-stone-500">
              {p.name} · {o.agreedQuantity} × {p.unit} · {buyer.name} ← {farmer.name} · criado{" "}
              {dateTime(o.createdAt)}
            </p>
          </div>
        </div>
      </div>

      <Card>
        {o.status === "cancelled" ? (
          <Alert tone="danger" title="Pedido cancelado">
            {o.cancelReason}. A quantidade reservada foi libertada para novos pedidos.
          </Alert>
        ) : o.status === "disputed" ? (
          <Alert
            tone="danger"
            title="Pedido em disputa"
            action={
              isAdmin ? (
                <Button size="sm" onClick={() => setResolve({ resolution: "complete", note: "" })}>
                  Resolver disputa
                </Button>
              ) : undefined
            }
          >
            {o.dispute?.reason} {o.dispute?.ticketId && <>Ticket {o.dispute.ticketId}.</>}
          </Alert>
        ) : (
          <>
            <Stepper steps={steps} current={stepIndex(o)} />
            {o.status !== "completed" && (
              <div className="mt-4">
                <Alert
                  tone={myTurn ? "warning" : "info"}
                  title={myTurn ? "Ação necessária" : "Próximo passo"}
                >
                  {next.text}
                </Alert>
              </div>
            )}
            {o.status === "completed" && (
              <div className="mt-4">
                <Alert tone="success" title="Pedido concluído">
                  Receção confirmada {o.completedAt ? dateTime(o.completedAt) : ""}. Stock, receita
                  e comissões atualizados.
                </Alert>
              </div>
            )}
          </>
        )}
        {isAgent && noResponse && (
          <div className="mt-3">
            <Alert
              tone="warning"
              title={`Agricultor sem resposta há ${Math.round(hoursWaiting)} h`}
              action={
                <Button
                  size="sm"
                  icon={<Bell className="size-3.5" />}
                  onClick={() => remindFarmer(user.id, o.id)}
                >
                  Enviar lembrete
                </Button>
              }
            >
              Contacte {farmer.name} ({farmer.phone}) e registe o resultado. Informe o comprador
              sobre a situação.
            </Alert>
          </div>
        )}
        {isBuyer && agent && isOpen && (
          <div className="mt-3 rounded-lg bg-stone-50 px-3 py-2.5 text-[12.5px] text-stone-600">
            Agricultor representado pelo agente{" "}
            <span className="font-semibold text-stone-800">{agent.name}</span>{" "}
            <IdTag id={agent.id} />.
            {lastContact ? (
              <>
                {" "}
                Última tentativa de contacto:{" "}
                <span className="font-semibold">{RESULT[lastContact.result]}</span> (
                {CHANNEL_LABEL[lastContact.channel]}, {ago(lastContact.at)}).
              </>
            ) : (
              " Ainda sem tentativas de contacto registadas."
            )}
          </div>
        )}
        {actions.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">{actions}</div>
        )}
        {farmerSide && pendingFarmer && isOpen && (
          <p className="mt-3 text-[12.5px] text-amber-700">
            A contraproposta do agricultor aguarda resposta do comprador.
          </p>
        )}
        {isAgent && isOpen && (
          <p className="mt-3 text-[12px] text-stone-500">
            Como agente, regista decisões comunicadas pelo agricultor. A decisão final da venda
            pertence sempre ao agricultor.
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Produto e condições" icon={<ClipboardList className="size-4" />} />
            <div className="mb-4 flex items-center gap-3 rounded-lg bg-stone-50 p-3">
              <img src={p.photos[0]} alt="" className="size-12 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-stone-900">{p.name}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                  <IdTag id={p.id} /> {p.variety} · anunciado a {kz(p.price)}/{p.unit}
                </div>
              </div>
              <div className="hidden text-right text-xs text-stone-500 sm:block">
                Disponível agora:{" "}
                <span className="font-bold text-stone-800">{stock.available}</span>
                <br />
                Reservado: {stock.reserved}
              </div>
            </div>
            <KV
              items={[
                ["Quantidade pedida", `${o.quantity} × ${p.unit}`],
                ["Quantidade acordada", <b>{`${o.agreedQuantity} × ${p.unit}`}</b>],
                ["Preço proposto pelo comprador", `${kz(o.unitPrice)} / ${p.unit}`],
                ["Preço acordado", <b>{`${kz(o.agreedUnitPrice)} / ${p.unit}`}</b>],
                ["Data pretendida", dateFull(o.desiredDate)],
                [
                  "Transporte",
                  o.transportMode === "own"
                    ? "Transporte próprio do comprador"
                    : "Solicitado através do AgroUpp",
                ],
                [
                  "Ponto de recolha",
                  `${p.pickupPoint} · ${p.place.locality}, ${p.place.municipality}`,
                ],
                [
                  "Destino",
                  `${o.destination.label} (${o.destination.municipality}, ${o.destination.province})`,
                ],
                ["Condições", o.conditions || "—"],
                ["Observações", o.notes || "—"],
              ]}
            />
          </Card>

          {(o.proposals.length > 0 ||
            ["accepted", "negotiating", "awaiting_confirmation"].includes(o.status)) && (
            <Card>
              <CardHeader
                title="Negociação"
                subtitle={`Máximo de ${db.settings.negotiation.maxRounds} rondas`}
                icon={<Handshake className="size-4" />}
              />
              {o.proposals.length === 0 ? (
                <p className="text-sm text-stone-500">
                  Sem propostas de alteração. Use o chat para combinar detalhes.
                </p>
              ) : (
                <ol className="space-y-2">
                  {o.proposals.map((pr) => (
                    <li
                      key={pr.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5",
                        pr.status === "pending"
                          ? "border-amber-200 bg-amber-50"
                          : "border-stone-200",
                      )}
                    >
                      <div className="min-w-0 text-[13px]">
                        <div className="font-semibold text-stone-900">
                          {pr.role === "farmer" ? "Agricultor" : "Comprador"}: {pr.quantity} ×{" "}
                          {kz(pr.unitPrice)} = {kz(pr.quantity * pr.unitPrice)}
                        </div>
                        <div className="text-xs text-stone-500">
                          {pr.note && <>“{pr.note}” · </>}
                          {pr.via && <>comunicado ao agente {pr.via} · </>}
                          {ago(pr.at)}
                        </div>
                      </div>
                      <Badge
                        tone={
                          pr.status === "pending"
                            ? "warning"
                            : pr.status === "accepted"
                              ? "success"
                              : "muted"
                        }
                      >
                        {pr.status === "pending"
                          ? "Pendente"
                          : pr.status === "accepted"
                            ? "Aceite"
                            : pr.status === "rejected"
                              ? "Rejeitada"
                              : "Substituída"}
                      </Badge>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}

          <Card>
            <CardHeader
              title="Transporte"
              icon={<Truck className="size-4" />}
              subtitle={
                o.transportMode === "own" ? "Transporte próprio do comprador" : "Transporte AgroUpp"
              }
            />
            {o.transportMode === "own" ? (
              <Alert tone="brand">
                A recolha é organizada pelo comprador. Não é aplicada tarifa de transporte. Ponto de
                recolha: {p.pickupPoint}.
              </Alert>
            ) : t &&
              t.transporterId &&
              !["open", "awaiting_transporter", "pending_order"].includes(t.status) ? (
              <TransportTracker transportId={t.id} user={user} compact />
            ) : (
              <OfferPanel order={o} user={user} />
            )}
          </Card>

          <DeliveryEvidenceCard order={o} transport={t} />

          {o.delivery && (
            <Card>
              <CardHeader title="Registo de receção" icon={<PackageCheck className="size-4" />} />
              <KV
                items={[
                  [
                    "Quantidade entregue",
                    `${o.delivery.quantity} de ${o.agreedQuantity} × ${p.unit}`,
                  ],
                  ["Estado do produto", o.delivery.condition],
                  ["Data", dateFull(o.delivery.date)],
                  ["Registado por", `${userName(db, o.delivery.by)} · ${dateTime(o.delivery.at)}`],
                  ["Observações", o.delivery.notes || "—"],
                  [
                    "Avaliação",
                    o.rating?.farmer ? (
                      <Stars value={o.rating.farmer} size={14} />
                    ) : (
                      "Sem avaliação"
                    ),
                  ],
                ]}
              />
              {o.delivery.proof && (
                <img
                  src={o.delivery.proof}
                  alt="Comprovativo"
                  className="mt-3 h-32 rounded-lg object-cover"
                />
              )}
            </Card>
          )}

          {agent && (isAgent || isAdmin || isBuyer || isFarmer) && (
            <Card>
              <CardHeader
                title="Intermediação do agente"
                subtitle={`${agent.name} (${agent.id}) · intermediário responsável`}
                icon={<PhoneCall className="size-4" />}
                action={
                  isAgent ? (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          setContact({
                            target: "farmer",
                            channel: "call",
                            result: "reached",
                            note: "",
                          })
                        }
                      >
                        Registar contacto
                      </Button>
                      <Button size="xs" variant="outline" onClick={() => setInform("")}>
                        Informar comprador
                      </Button>
                    </div>
                  ) : undefined
                }
              />
              {o.contactAttempts.length === 0 ? (
                <p className="text-sm text-stone-500">Sem contactos registados.</p>
              ) : (
                <ol className="space-y-2.5">
                  {[...o.contactAttempts].reverse().map((c) => (
                    <li key={c.id} className="flex gap-3 text-[13px]">
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          c.result === "reached" || c.result === "sent"
                            ? "bg-leaf-500"
                            : "bg-amber-500",
                        )}
                      />
                      <div>
                        <div className="font-semibold text-stone-800">
                          {CHANNEL_LABEL[c.channel]} ·{" "}
                          {c.target === "farmer" ? "agricultor" : "comprador"} · {RESULT[c.result]}
                        </div>
                        <div className="text-stone-600">{c.note}</div>
                        <div className="text-[11px] text-stone-400">
                          {dateTime(c.at)} · {userName(db, c.agentId)}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {isAgent && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3">
                  <a
                    href={`tel:${farmer.phone.replace(/\s/g, "")}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-forest-800 px-3 text-[13px] font-semibold text-white hover:bg-forest-900"
                  >
                    <Phone className="size-3.5" /> Ligar ao agricultor
                  </a>
                  {isOpen && (
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Bell className="size-3.5" />}
                      onClick={() => remindFarmer(user.id, o.id)}
                    >
                      Enviar notificação/SMS
                    </Button>
                  )}
                </div>
              )}
            </Card>
          )}

          <Card>
            <CardHeader title="Histórico do pedido" subtitle="Rastreabilidade de todas as ações" />
            <ol className="relative space-y-4 border-l-2 border-stone-200 pl-5">
              {[...o.events].reverse().map((e, i) => (
                <li key={i} className="relative">
                  <span className="absolute top-1 -left-[27px] size-3 rounded-full border-2 border-white bg-forest-600 ring-1 ring-forest-200" />
                  <div className="text-[13px] text-stone-800">{e.text}</div>
                  <div className="text-[11px] text-stone-400">
                    {dateTime(e.at)} · {userName(db, e.by)}
                    {e.via && ` · registado por ${userName(db, e.via)} (${e.via})`}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Intervenientes" />
            <div className="space-y-3">
              <Party
                label="Agricultor"
                u={farmer}
                viewer={user}
                extra={
                  p.agentId
                    ? "Publicado por agente em sua representação"
                    : farmer.farmer?.accessType === "assisted"
                      ? "Utilização assistida"
                      : "Utilização autónoma"
                }
              />
              <Party label="Comprador" u={buyer} viewer={user} extra={buyer.buyer?.company} />
              {agent && (
                <Party
                  label="Agente responsável"
                  u={agent}
                  viewer={user}
                  extra={agent.agent?.zone}
                />
              )}
              {tr && (
                <Party
                  label="Transportador"
                  u={tr}
                  viewer={user}
                  extra={`${tr.transporter?.vehicleType} · ${tr.transporter?.plate}`}
                />
              )}
            </div>
          </Card>
          <FinanceSummary order={o} user={user} />
          {o.status !== "draft" && <PaymentCard order={o} user={user} />}
          {isAdmin && (
            <Card>
              <CardHeader title="Administração" />
              <div className="space-y-3">
                {!["completed", "cancelled"].includes(o.status) && (
                  <Button
                    variant="outline"
                    className="text-red-700"
                    block
                    icon={<Ban className="size-4" />}
                    onClick={() => setCancel("")}
                  >
                    Cancelar pedido (administração)
                  </Button>
                )}
              </div>
            </Card>
          )}
          {conv && (conv.participants.includes(pid) || isAdmin) ? (
            <div>
              <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-stone-800">
                <MessageSquare className="size-4 text-forest-600" /> Chat do pedido
              </div>
              <ChatThread convId={conv.id} user={user} height="h-[440px]" hideHeader />
            </div>
          ) : null}
        </div>
      </div>

      {/* Decision modal (farmer or agent on behalf) */}
      <Modal
        open={!!decision}
        onClose={() => setDecision(null)}
        title={
          decision
            ? {
                confirm: "Confirmar venda",
                accept: "Aceitar pedido para negociação",
                propose: "Propor alteração",
                clarify: "Pedir esclarecimento",
                reject: "Rejeitar pedido",
              }[decision.type]
            : ""
        }
        subtitle={
          isAgent ? `Registo em nome de ${farmer.name} (${farmer.id})` : `${o.id} · ${buyer.name}`
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDecision(null)}>
              Cancelar
            </Button>
            <Button
              variant={decision?.type === "reject" ? "danger" : "primary"}
              disabled={isAgent && !decision?.ack}
              onClick={submitDecision}
            >
              {decision?.type === "confirm"
                ? "Confirmar venda"
                : decision?.type === "reject"
                  ? "Rejeitar"
                  : "Enviar"}
            </Button>
          </>
        }
      >
        {decision && (
          <div className="space-y-4">
            {decision.type === "confirm" && (
              <ConfirmSummary
                lines={[
                  ["Quantidade", `${pendingBuyer?.quantity ?? o.agreedQuantity} × ${p.unit}`],
                  ["Preço", `${kz(pendingBuyer?.unitPrice ?? o.agreedUnitPrice)} / ${p.unit}`],
                  [
                    "Valor dos produtos",
                    kz(
                      (pendingBuyer?.quantity ?? o.agreedQuantity) *
                        (pendingBuyer?.unitPrice ?? o.agreedUnitPrice),
                    ),
                  ],
                  [
                    "Valor líquido estimado",
                    kz(
                      orderFinance(db, o, {
                        quantity: pendingBuyer?.quantity,
                        unitPrice: pendingBuyer?.unitPrice,
                      }).farmerNet,
                    ),
                  ],
                  [
                    "Stock disponível",
                    `${stock.available} ${p.unit} (após confirmação: ${stock.available - (pendingBuyer?.quantity ?? o.agreedQuantity)})`,
                  ],
                  [
                    "Transporte",
                    o.transportMode === "own"
                      ? "Recolha pelo comprador"
                      : "Solicitação publicada aos transportadores",
                  ],
                ]}
              />
            )}
            {decision.type === "propose" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Quantidade (${p.unit})`} hint={`Disponível: ${stock.available}`}>
                  <Input
                    type="number"
                    min={1}
                    max={stock.available}
                    value={decision.quantity}
                    onChange={(e) => setDecision({ ...decision, quantity: e.target.value })}
                  />
                </Field>
                <Field label="Preço por unidade (Kz)" hint={`Anunciado: ${kz(p.price)}`}>
                  <Input
                    type="number"
                    min={1}
                    value={decision.price}
                    onChange={(e) => setDecision({ ...decision, price: e.target.value })}
                  />
                </Field>
                <Field label="Mensagem ao comprador" className="col-span-2">
                  <Textarea
                    value={decision.note}
                    onChange={(e) => setDecision({ ...decision, note: e.target.value })}
                    placeholder="Ex.: posso entregar 15 sacos esta semana e o resto na próxima."
                  />
                </Field>
                <div className="col-span-2 rounded-lg bg-stone-50 p-3 text-[13px]">
                  Novo valor: <b>{kz(Number(decision.quantity) * Number(decision.price))}</b>
                </div>
              </div>
            )}
            {decision.type === "clarify" && (
              <Field label="Pergunta para o comprador" required>
                <Textarea
                  value={decision.message}
                  onChange={(e) => setDecision({ ...decision, message: e.target.value })}
                  placeholder="Ex.: pode recolher no sábado? Os sacos ficam na unidade AgroUpp."
                />
              </Field>
            )}
            {decision.type === "accept" && (
              <p className="text-sm text-stone-700">
                O pedido fica aberto para negociação e o chat é ativado. A quantidade só é reservada
                quando confirmar a venda.
              </p>
            )}
            {decision.type === "reject" && (
              <Field label="Motivo" required>
                <Select
                  value={decision.reason}
                  onChange={(e) => setDecision({ ...decision, reason: e.target.value })}
                >
                  <option value="">Selecione…</option>
                  <option>Preço proposto demasiado baixo</option>
                  <option>Quantidade indisponível</option>
                  <option>Data de recolha impossível</option>
                  <option>Produto já vendido a outro comprador</option>
                  <option>Outro motivo</option>
                </Select>
              </Field>
            )}
            {isAgent && (
              <div className="space-y-3 rounded-xl border border-stone-200 p-3">
                <Field label="Como o agricultor comunicou esta decisão?" required>
                  <Select
                    value={decision.channel}
                    onChange={(e) => setDecision({ ...decision, channel: e.target.value })}
                  >
                    <option value="call">Chamada telefónica</option>
                    <option value="visit">Visita presencial</option>
                    <option value="sms">SMS</option>
                  </Select>
                </Field>
                <label className="flex items-start gap-2 text-[13px] text-stone-700">
                  <input
                    type="checkbox"
                    checked={decision.ack}
                    onChange={(e) => setDecision({ ...decision, ack: e.target.checked })}
                    className="mt-0.5 size-4 accent-forest-700"
                  />
                  Confirmo que esta decisão foi tomada pelo agricultor {farmer.name}. O registo fica
                  associado ao meu ID ({user.id}).
                </label>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!buyerProp}
        onClose={() => setBuyerProp(null)}
        title="Propor condições"
        footer={
          <>
            <Button variant="outline" onClick={() => setBuyerProp(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!buyerProp) return;
                const r = buyerPropose(
                  user.id,
                  o.id,
                  Number(buyerProp.quantity),
                  Number(buyerProp.price),
                  buyerProp.note,
                );
                if (r.ok) setBuyerProp(null);
              }}
            >
              Enviar proposta
            </Button>
          </>
        }
      >
        {buyerProp && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Quantidade (${p.unit})`} hint={`Disponível: ${stock.available}`}>
              <Input
                type="number"
                min={1}
                value={buyerProp.quantity}
                onChange={(e) => setBuyerProp({ ...buyerProp, quantity: e.target.value })}
              />
            </Field>
            <Field label="Preço por unidade (Kz)">
              <Input
                type="number"
                min={1}
                value={buyerProp.price}
                onChange={(e) => setBuyerProp({ ...buyerProp, price: e.target.value })}
              />
            </Field>
            <Field label="Mensagem" className="col-span-2">
              <Textarea
                value={buyerProp.note}
                onChange={(e) => setBuyerProp({ ...buyerProp, note: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={cancel != null}
        onClose={() => setCancel(null)}
        title="Cancelar pedido"
        subtitle="A quantidade reservada será libertada e todos os intervenientes serão notificados."
        footer={
          <>
            <Button variant="outline" onClick={() => setCancel(null)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              disabled={!cancel?.trim()}
              onClick={() => {
                const r = cancelOrder(user.id, o.id, cancel ?? "");
                if (r.ok) setCancel(null);
              }}
            >
              Cancelar pedido
            </Button>
          </>
        }
      >
        <Field label="Motivo do cancelamento" required>
          <Textarea value={cancel ?? ""} onChange={(e) => setCancel(e.target.value)} />
        </Field>
      </Modal>

      <ReceiptModal
        open={receipt}
        onClose={() => setReceipt(false)}
        order={o}
        user={user}
        unit={p.unit}
        hasTransport={!!tr}
      />

      <Modal
        open={dispute != null}
        onClose={() => setDispute(null)}
        title="Abrir disputa"
        subtitle="Um ticket prioritário será aberto no apoio AgroUpp."
        footer={
          <>
            <Button variant="outline" onClick={() => setDispute(null)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              disabled={!dispute?.trim()}
              onClick={() => {
                const r = openDispute(user.id, o.id, dispute ?? "");
                if (r.ok) setDispute(null);
              }}
            >
              Abrir disputa
            </Button>
          </>
        }
      >
        <Field label="Descreva o problema" required>
          <Textarea value={dispute ?? ""} onChange={(e) => setDispute(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={!!rate}
        onClose={() => setRate(null)}
        title="Avaliar pedido"
        footer={
          <Button
            onClick={() => {
              if (!rate) return;
              const r = rateOrder(
                user.id,
                o.id,
                rate.farmer,
                tr ? rate.transporter : undefined,
                rate.comment,
              );
              if (r.ok) setRate(null);
            }}
          >
            Guardar avaliação
          </Button>
        }
      >
        {rate && (
          <div className="space-y-4">
            <Field label={`Agricultor — ${farmer.name}`}>
              <Stars
                value={rate.farmer}
                onChange={(v) => setRate({ ...rate, farmer: v })}
                size={24}
              />
            </Field>
            {tr && (
              <Field label={`Transportador — ${tr.name}`}>
                <Stars
                  value={rate.transporter}
                  onChange={(v) => setRate({ ...rate, transporter: v })}
                  size={24}
                />
              </Field>
            )}
            <Field label="Comentário">
              <Textarea
                value={rate.comment}
                onChange={(e) => setRate({ ...rate, comment: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!contact}
        onClose={() => setContact(null)}
        title="Registar tentativa de contacto"
        footer={
          <Button
            onClick={() => {
              if (!contact) return;
              const r = recordContact(user.id, {
                orderId: o.id,
                farmerId: o.farmerId,
                channel: contact.channel as never,
                result: contact.result as never,
                note: contact.note,
                target: contact.target,
              });
              if (r.ok) setContact(null);
            }}
          >
            Registar
          </Button>
        }
      >
        {contact && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Contacto com">
              <Select
                value={contact.target}
                onChange={(e) =>
                  setContact({ ...contact, target: e.target.value as "farmer" | "buyer" })
                }
              >
                <option value="farmer">Agricultor</option>
                <option value="buyer">Comprador</option>
              </Select>
            </Field>
            <Field label="Canal">
              <Select
                value={contact.channel}
                onChange={(e) => setContact({ ...contact, channel: e.target.value })}
              >
                <option value="call">Chamada telefónica</option>
                <option value="visit">Visita presencial</option>
                <option value="sms">SMS</option>
              </Select>
            </Field>
            <Field label="Resultado" className="col-span-2">
              <Select
                value={contact.result}
                onChange={(e) => setContact({ ...contact, result: e.target.value })}
              >
                <option value="reached">Contactado com sucesso</option>
                <option value="no_answer">Sem resposta</option>
                <option value="callback">Pediu para ligar mais tarde</option>
                <option value="unavailable">Indisponível / sem rede</option>
              </Select>
            </Field>
            <Field label="Notas" className="col-span-2">
              <Textarea
                value={contact.note}
                onChange={(e) => setContact({ ...contact, note: e.target.value })}
                placeholder="O que foi combinado?"
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={inform != null}
        onClose={() => setInform(null)}
        title="Informar o comprador"
        subtitle={`${buyer.name} receberá a mensagem identificada com o seu ID de agente`}
        footer={
          <Button
            onClick={() => {
              const r = informBuyer(user.id, o.id, inform ?? "");
              if (r.ok) setInform(null);
            }}
          >
            Enviar
          </Button>
        }
      >
        <Textarea
          value={inform ?? ""}
          onChange={(e) => setInform(e.target.value)}
          placeholder="Ex.: a agricultora está sem rede; vou visitá-la hoje à tarde e dou resposta até às 17h."
        />
      </Modal>

      <Modal
        open={!!resolve}
        onClose={() => setResolve(null)}
        title="Resolver disputa"
        footer={
          <Button
            disabled={!resolve?.note.trim()}
            onClick={() => {
              if (!resolve) return;
              const r = resolveDispute(user.id, o.id, resolve.resolution, resolve.note);
              if (r.ok) setResolve(null);
            }}
          >
            Registar resolução
          </Button>
        }
      >
        {resolve && (
          <div className="space-y-3">
            <Field label="Decisão">
              <Select
                value={resolve.resolution}
                onChange={(e) =>
                  setResolve({ ...resolve, resolution: e.target.value as "complete" | "refund" })
                }
              >
                <option value="complete">Aceitar entrega e concluir pedido</option>
                <option value="refund">Reembolsar comprador</option>
              </Select>
            </Field>
            <Field label="Fundamentação" required>
              <Textarea
                value={resolve.note}
                onChange={(e) => setResolve({ ...resolve, note: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={ownPickup}
        onClose={() => setOwnPickup(false)}
        title="Registar entrega ao comprador"
        footer={
          <Button
            onClick={() => {
              const r = confirmPickup(user.id, o.id, "visit");
              if (r.ok) setOwnPickup(false);
            }}
          >
            Registar entrega
          </Button>
        }
      >
        <p className="text-sm text-stone-700">
          Confirme que {farmer.name} entregou {o.agreedQuantity} × {p.unit} ao transporte próprio do
          comprador. O registo fica identificado com o seu ID de agente ({user.id}).
        </p>
      </Modal>
    </div>
  );
}

function ConfirmSummary({ lines }: { lines: [string, string][] }) {
  return (
    <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
      {lines.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 px-3 py-2 text-[13px]">
          <span className="text-stone-500">{k}</span>
          <span className="text-right font-semibold text-stone-900">{v}</span>
        </div>
      ))}
    </div>
  );
}

function Party({
  label,
  u,
  viewer,
  extra,
}: {
  label: string;
  u: User;
  viewer: User;
  extra?: string;
}) {
  const db = useDB();
  const c = contactFor(db, viewer, u);
  return (
    <div className="flex items-start gap-3">
      <Avatar userId={u.id} name={u.name} photo={u.photo} size={36} />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold tracking-wide text-stone-400 uppercase">
          {label}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-bold text-stone-900">{u.name}</span>
          <IdTag id={u.id} />
          {u.verification === "verified" && <Badge tone="success">Verificado</Badge>}
        </div>
        <div className="text-xs text-stone-500">
          {u.place.locality}, {u.place.municipality}
          {extra ? ` · ${extra}` : ""}
        </div>
        <div className="mt-0.5 text-xs">
          {c.phone ? (
            <a
              href={`tel:${c.phone.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1 font-semibold text-forest-700 hover:underline"
            >
              <Phone className="size-3" /> {c.phone}
            </a>
          ) : (
            <span className="text-stone-400">{c.reason}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ReceiptModal({
  open,
  onClose,
  order,
  user,
  unit,
  hasTransport,
}: {
  open: boolean;
  onClose: () => void;
  order: Order;
  user: User;
  unit: string;
  hasTransport: boolean;
}) {
  const db = useDB();
  const t = order.transportId ? db.transports.find((x) => x.id === order.transportId) : undefined;
  const [q, setQ] = useState(String(order.agreedQuantity));
  const [condition, setCondition] = useState("Bom estado");
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [proof, setProof] = useState<string | undefined>();
  const [asAgreed, setAsAgreed] = useState<boolean | null>(null);
  const [ack, setAck] = useState(false);
  const [rf, setRf] = useState(5);
  const [rt, setRt] = useState(5);
  const divergent =
    asAgreed === false || Number(q) < order.agreedQuantity || condition === "Danificado";
  const missing = !proof
    ? "Adicione a fotografia da mercadoria recebida."
    : asAgreed === null
      ? "Indique se a mercadoria está conforme o acordado."
      : divergent && !notes.trim()
        ? "Descreva a divergência nas observações."
        : !ack
          ? "Confirme a fotografia e os dados da receção."
          : "";
  const paid = !!order.paymentRef?.paidAt;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirmar receção"
      subtitle={`${order.id} · ${order.agreedQuantity} × ${unit} acordados`}
      size="lg"
      footer={
        <>
          <span className="mr-auto hidden text-[12px] text-stone-500 sm:block">{missing}</span>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant={divergent ? "warning" : "primary"}
            disabled={!!missing}
            onClick={() => {
              const r = confirmReceipt(user.id, order.id, {
                quantity: Number(q),
                condition,
                date,
                notes,
                proof: proof!,
                asAgreed: !!asAgreed,
                ratingFarmer: rf,
                ratingTransporter: hasTransport ? rt : undefined,
              });
              if (r.ok) onClose();
            }}
          >
            {divergent ? "Registar com divergência" : "Confirmar receção e concluir"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {t?.deliveryEvidence && (
          <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
            <img
              src={t.deliveryEvidence.photo}
              alt="Evidência do transportador"
              className="size-14 rounded-lg object-cover"
            />
            <div className="text-[12.5px] text-stone-600">
              <b className="text-stone-800">Evidência do transportador</b> ·{" "}
              {dateTime(t.deliveryEvidence.at)}
              <br />
              Compare com a mercadoria que recebeu.
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={`Quantidade entregue (${unit})`} required>
            <Input
              type="number"
              min={0}
              max={order.agreedQuantity}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </Field>
          <Field label="Estado do produto" required>
            <Select value={condition} onChange={(e) => setCondition(e.target.value)}>
              <option>Bom estado</option>
              <option>Estado aceitável</option>
              <option>Danificado</option>
            </Select>
          </Field>
          <Field label="Data de receção" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-stone-700">
            Fotografia da mercadoria recebida <span className="text-red-600">*</span>
          </div>
          <SinglePhotoField
            value={proof}
            onChange={(p) => {
              setProof(p);
              setAck(false);
            }}
            label="Fotografia da receção"
            cameraTitle="Fotografar a mercadoria recebida"
            hint="Fotografe os produtos recebidos (sacos, caixas, guia assinada). É obrigatória para concluir."
            required
          />
        </div>
        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-stone-700">
            A mercadoria está conforme o acordado? <span className="text-red-600">*</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              {
                v: true,
                label: "Sim, conforme o acordado",
                text: "Quantidade, qualidade e estado corretos.",
              },
              {
                v: false,
                label: "Não, há divergências",
                text: "O pedido fica em disputa e os fundos retidos.",
              },
            ].map((o) => (
              <button
                key={String(o.v)}
                type="button"
                onClick={() => setAsAgreed(o.v)}
                className={cn(
                  "rounded-xl border p-3 text-left transition",
                  asAgreed === o.v
                    ? o.v
                      ? "border-forest-500 bg-forest-50 ring-2 ring-forest-500/20"
                      : "border-amber-500 bg-amber-50 ring-2 ring-amber-500/20"
                    : "border-stone-200 hover:bg-stone-50",
                )}
              >
                <div className="text-[13px] font-bold text-stone-900">{o.label}</div>
                <div className="text-[12px] text-stone-500">{o.text}</div>
              </button>
            ))}
          </div>
        </div>
        <Field label="Observações" required={divergent}>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              divergent
                ? "Descreva o que não está conforme."
                : "Ex.: sacos em bom estado, pesagem conforme."
            }
          />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-stone-700">
              Avaliar agricultor
            </div>
            <Stars value={rf} onChange={setRf} size={22} />
          </div>
          {hasTransport && (
            <div>
              <div className="mb-1.5 text-[13px] font-semibold text-stone-700">
                Avaliar transportador
              </div>
              <Stars value={rt} onChange={setRt} size={22} />
            </div>
          )}
        </div>
        <label
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3 text-[13px]",
            proof ? "border-forest-200 bg-forest-50/60" : "border-stone-200 text-stone-400",
          )}
        >
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-forest-700"
            checked={ack}
            disabled={!proof}
            onChange={(e) => setAck(e.target.checked)}
          />
          <span>
            Confirmo que a fotografia foi tirada na receção desta mercadoria e que os dados
            indicados são verdadeiros.
          </span>
        </label>
        {divergent ? (
          <Alert tone="warning">
            O pedido ficará “Em disputa”, será aberto um ticket no apoio AgroUpp e os valores
            continuam pendentes até à decisão.
          </Alert>
        ) : (
          <Alert tone="brand">
            {paid
              ? "Ao confirmar, os valores pendentes passam a disponíveis nas carteiras do agricultor e do transportador."
              : "O pagamento ainda não foi confirmado: os valores serão creditados nas carteiras após a confirmação do pagamento."}
          </Alert>
        )}
      </div>
    </Modal>
  );
}
