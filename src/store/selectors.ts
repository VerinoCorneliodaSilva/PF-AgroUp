import type {
  DB,
  FeeSnapshot,
  Order,
  OrderStatus,
  Product,
  Role,
  Settings,
  TicketCategory,
  Transport,
  TransportStatus,
  UnitStatus,
  User,
  Withdrawal,
  WithdrawalStatus,
} from "../data/types";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "brand" | "muted";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrador",
  agent: "Agente",
  farmer: "Agricultor",
  buyer: "Comprador",
  transporter: "Transportador",
};

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone; hint: string }> = {
  draft: { label: "Rascunho", tone: "muted", hint: "Pedido guardado mas não enviado." },
  sent: { label: "Enviado", tone: "info", hint: "Pedido enviado ao agricultor." },
  awaiting_farmer: {
    label: "Aguardando agricultor",
    tone: "warning",
    hint: "O agricultor ainda não respondeu.",
  },
  accepted: { label: "Aceite", tone: "info", hint: "Agricultor aceitou negociar. Chat ativo." },
  negotiating: {
    label: "Em negociação",
    tone: "warning",
    hint: "Há uma proposta de condições por responder.",
  },
  awaiting_confirmation: {
    label: "Aguardando confirmação",
    tone: "warning",
    hint: "Condições acordadas. Falta a confirmação final do agricultor.",
  },
  confirmed: {
    label: "Confirmado",
    tone: "success",
    hint: "Venda confirmada e quantidade reservada.",
  },
  awaiting_transport: {
    label: "Aguardando transporte",
    tone: "info",
    hint: "Seleção ou chegada do transportador.",
  },
  pickup: { label: "Em recolha", tone: "info", hint: "Transportador a caminho da origem." },
  in_transit: {
    label: "Em transporte",
    tone: "brand",
    hint: "Produtos recolhidos e a caminho do destino.",
  },
  delivered: {
    label: "Entregue",
    tone: "success",
    hint: "Entregue no destino. Aguarda confirmação de receção.",
  },
  completed: { label: "Concluído", tone: "success", hint: "Receção confirmada. Venda concluída." },
  cancelled: { label: "Cancelado", tone: "danger", hint: "Pedido cancelado. Reserva libertada." },
  disputed: {
    label: "Em disputa",
    tone: "danger",
    hint: "Divergência em análise pelo apoio AgroUpp.",
  },
};

export const TRANSPORT_STATUS: Record<TransportStatus, { label: string; tone: Tone }> = {
  pending_order: { label: "Aguarda confirmação do pedido", tone: "muted" },
  open: { label: "Aberto a propostas", tone: "warning" },
  awaiting_transporter: { label: "Aguarda confirmação do transportador", tone: "warning" },
  confirmed: { label: "Transporte confirmado", tone: "success" },
  to_origin: { label: "A caminho da origem", tone: "info" },
  at_origin: { label: "Chegou à origem", tone: "info" },
  picked_up: { label: "Recolha confirmada", tone: "brand" },
  started: { label: "Viagem iniciada", tone: "brand" },
  in_transit: { label: "Em trânsito", tone: "brand" },
  arrived: { label: "Chegada ao destino", tone: "success" },
  delivered: { label: "Entrega confirmada", tone: "success" },
  completed: { label: "Viagem concluída", tone: "success" },
  cancelled: { label: "Cancelado", tone: "danger" },
};

export const TRIP_STEPS: TransportStatus[] = [
  "confirmed",
  "to_origin",
  "at_origin",
  "picked_up",
  "started",
  "in_transit",
  "arrived",
  "delivered",
  "completed",
];

export const ACTIVE_TRIP: TransportStatus[] = [
  "to_origin",
  "at_origin",
  "picked_up",
  "started",
  "in_transit",
  "arrived",
  "delivered",
];

export const UNIT_STATUS: Record<UnitStatus, { label: string; tone: Tone }> = {
  operational: { label: "Operacional", tone: "success" },
  maintenance: { label: "Em manutenção", tone: "warning" },
  disabled: { label: "Desativada", tone: "muted" },
  offline: { label: "Sem conexão", tone: "danger" },
  moving: { label: "Em deslocação", tone: "info" },
};

export const UNIT_TYPE: Record<string, string> = {
  fixed: "Unidade fixa",
  mobile: "Cabine móvel",
  point: "Ponto de atendimento",
};

export const TICKET_CATEGORY: Record<TicketCategory, string> = {
  account: "Problemas com conta",
  product: "Problemas com produtos",
  order: "Pedidos",
  transport: "Transportes",
  payment: "Pagamentos",
  agent: "Agentes",
  report: "Denúncias",
  technical: "Problemas técnicos",
};

export const TICKET_STATUS: Record<string, { label: string; tone: Tone }> = {
  open: { label: "Aberto", tone: "warning" },
  in_progress: { label: "Em tratamento", tone: "info" },
  forwarded: { label: "Encaminhado", tone: "brand" },
  resolved: { label: "Resolvido", tone: "success" },
  closed: { label: "Encerrado", tone: "muted" },
};

export const PRIORITY: Record<string, { label: string; tone: Tone }> = {
  low: { label: "Baixa", tone: "muted" },
  medium: { label: "Média", tone: "info" },
  high: { label: "Alta", tone: "warning" },
  urgent: { label: "Urgente", tone: "danger" },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  to_confirm: { label: "Por confirmar", tone: "muted" },
  pending: { label: "Pendente", tone: "warning" },
  manual_confirmed: { label: "Confirmado manualmente", tone: "info" },
  paid: { label: "Pago", tone: "success" },
  disputed: { label: "Em disputa", tone: "danger" },
  refunded: { label: "Reembolsado", tone: "muted" },
};

export const BUYER_KIND: Record<string, string> = {
  individual: "Particular / comerciante",
  retail: "Retalho",
  wholesale: "Grossista",
  institutional: "Institucional",
  processor: "Indústria / transformação",
};

export const TRANSPORTER_KIND: Record<string, string> = {
  individual: "Individual",
  owner: "Proprietário de viatura",
  company: "Empresa",
};

export const PENDING_STATUSES: OrderStatus[] = [
  "sent",
  "awaiting_farmer",
  "accepted",
  "negotiating",
  "awaiting_confirmation",
];
export const RESERVING_STATUSES: OrderStatus[] = [
  "confirmed",
  "awaiting_transport",
  "pickup",
  "in_transit",
  "delivered",
];
export const NEGOTIATION_STATUSES: OrderStatus[] = [
  "accepted",
  "negotiating",
  "awaiting_confirmation",
];
export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  ...PENDING_STATUSES,
  ...RESERVING_STATUSES,
  "disputed",
];

export const userName = (db: DB, id?: string) => {
  if (!id) return "—";
  if (id === "system") return "Sistema AgroUpp";
  if (id === "SUPPORT") return "Apoio AgroUpp";
  const staff = db.settings.staff.find((s) => s.id === id);
  const u = db.users.find((x) => x.id === id);
  return u?.name ?? staff?.name ?? id;
};

export const findUser = (db: DB, id?: string) =>
  id ? db.users.find((u) => u.id === id) : undefined;
export const findProduct = (db: DB, id?: string) =>
  id ? db.products.find((p) => p.id === id) : undefined;
export const findOrder = (db: DB, id?: string) =>
  id ? db.orders.find((o) => o.id === id) : undefined;
export const findTransport = (db: DB, id?: string) =>
  id ? db.transports.find((t) => t.id === id) : undefined;

// ---------------- Stock ----------------
export function stockOf(db: DB, product: Product) {
  const rel = db.orders.filter((o) => o.productId === product.id);
  const sold = rel
    .filter((o) => o.status === "completed" || (o.status === "disputed" && o.delivery))
    .reduce((s, o) => s + o.agreedQuantity, 0);
  const reserved = rel
    .filter(
      (o) => RESERVING_STATUSES.includes(o.status) || (o.status === "disputed" && !o.delivery),
    )
    .reduce((s, o) => s + o.agreedQuantity, 0);
  const pending = rel
    .filter((o) => PENDING_STATUSES.includes(o.status))
    .reduce((s, o) => s + o.agreedQuantity, 0);
  const available = Math.max(0, product.quantityTotal - sold - reserved);
  return {
    total: product.quantityTotal,
    sold,
    reserved,
    pending,
    available,
    pendingOrders: rel.filter((o) => PENDING_STATUSES.includes(o.status)).length,
  };
}

export type ProductDisplay =
  | "available"
  | "scheduled"
  | "reserved"
  | "sold_out"
  | "sold"
  | "removed";
export const PRODUCT_STATUS: Record<ProductDisplay, { label: string; tone: Tone }> = {
  available: { label: "Disponível", tone: "success" },
  scheduled: { label: "Disponível em breve", tone: "info" },
  reserved: { label: "Totalmente reservado", tone: "warning" },
  sold_out: { label: "Esgotado", tone: "muted" },
  sold: { label: "Vendido", tone: "brand" },
  removed: { label: "Removido", tone: "danger" },
};

export function productDisplay(db: DB, p: Product): ProductDisplay {
  if (p.status === "removed") return "removed";
  const s = stockOf(db, p);
  if (p.status === "sold_out") return s.sold > 0 && s.sold >= p.quantityTotal ? "sold" : "sold_out";
  if (s.available === 0) return s.reserved > 0 ? "reserved" : "sold";
  if (
    p.availability === "scheduled" &&
    p.availableFrom &&
    new Date(p.availableFrom).getTime() > Date.now()
  )
    return "scheduled";
  return "available";
}

export function isListed(db: DB, p: Product) {
  const d = productDisplay(db, p);
  return d === "available" || d === "scheduled";
}

// ---------------- Finance ----------------
export function currentFees(s: Settings): FeeSnapshot {
  return {
    saleCommissionPct: s.saleCommissionPct,
    servicePayer: s.servicePayer,
    transportFeePct: s.transportFeePct,
    agentCommissionPct: s.agentCommissionPct,
  };
}

export function orderFinance(
  db: DB,
  order: Order,
  override?: { quantity?: number; unitPrice?: number; transportAmount?: number },
) {
  const fees = order.fees ?? currentFees(db.settings);
  const transport = order.transportId ? findTransport(db, order.transportId) : undefined;
  const quantity = override?.quantity ?? order.agreedQuantity;
  const unitPrice = override?.unitPrice ?? order.agreedUnitPrice;
  const productValue = quantity * unitPrice;
  const transportValue =
    order.transportMode === "agroupp"
      ? (override?.transportAmount ?? transport?.finalAmount ?? 0)
      : 0;
  const transportDefined =
    order.transportMode === "own" ||
    transport?.finalAmount != null ||
    override?.transportAmount != null;
  return computeFinance(
    fees,
    productValue,
    transportValue,
    !!order.agentId,
    transport?.payer ?? "buyer",
    transportDefined,
  );
}

export function computeFinance(
  fees: FeeSnapshot,
  productValue: number,
  transportValue: number,
  assisted: boolean,
  payer: "buyer" | "farmer" | "shared",
  transportDefined = true,
) {
  const serviceFee = Math.round((productValue * fees.saleCommissionPct) / 100);
  const transportFee = Math.round((transportValue * fees.transportFeePct) / 100);
  const agentCommission = assisted ? Math.round((productValue * fees.agentCommissionPct) / 100) : 0;
  const buyerService =
    fees.servicePayer === "buyer"
      ? serviceFee
      : fees.servicePayer === "split"
        ? Math.round(serviceFee / 2)
        : 0;
  const farmerService = serviceFee - buyerService;
  const buyerTransport =
    payer === "buyer" ? transportValue : payer === "shared" ? Math.round(transportValue / 2) : 0;
  const farmerTransport = transportValue - buyerTransport;
  return {
    fees,
    productValue,
    transportValue,
    transportDefined,
    serviceFee,
    transportFee,
    agentCommission,
    buyerService,
    farmerService,
    buyerTransport,
    farmerTransport,
    buyerTotal: productValue + buyerService + buyerTransport,
    farmerNet: productValue - farmerService - farmerTransport,
    transporterNet: transportValue - transportFee,
    platformRevenue: serviceFee + transportFee,
    platformNet: serviceFee + transportFee - agentCommission,
    payer,
  };
}

export const isFinanciallyCounted = (o: Order) =>
  o.status === "completed" && o.payment !== "refunded";

export function platformTotals(db: DB, filter?: (o: Order) => boolean) {
  const done = db.orders.filter((o) => isFinanciallyCounted(o) && (!filter || filter(o)));
  let volume = 0;
  let commission = 0;
  let transportFees = 0;
  let agentCommissions = 0;
  let transportVolume = 0;
  for (const o of done) {
    const f = orderFinance(db, o);
    volume += f.productValue;
    commission += f.serviceFee;
    transportFees += f.transportFee;
    agentCommissions += f.agentCommission;
    transportVolume += f.transportValue;
  }
  return {
    count: done.length,
    volume,
    commission,
    transportFees,
    agentCommissions,
    transportVolume,
    revenue: commission + transportFees,
  };
}

export function monthKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function lastMonths(n: number) {
  const out: { key: string; label: string }[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({
      key: monthKey(x.getTime()),
      label: x.toLocaleDateString("pt-PT", { month: "short" }).replace(".", ""),
    });
  }
  return out;
}

// ---------------- Role scoping ----------------
export function ordersFor(db: DB, user: User): Order[] {
  const list = db.orders.filter((o) => {
    switch (user.role) {
      case "admin":
        return true;
      case "buyer":
        return o.buyerId === user.id;
      case "farmer":
        return o.farmerId === user.id && o.status !== "draft";
      case "agent":
        return (
          (o.agentId === user.id || findUser(db, o.farmerId)?.farmer?.agentId === user.id) &&
          o.status !== "draft"
        );
      case "transporter":
        return !!o.transportId && findTransport(db, o.transportId)?.transporterId === user.id;
    }
  });
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function representedFarmers(db: DB, agentId: string) {
  return db.users.filter((u) => u.role === "farmer" && u.farmer?.agentId === agentId);
}

export function transportsFor(db: DB, user: User): Transport[] {
  const orderIds = new Set(ordersFor(db, user).map((o) => o.id));
  return db.transports
    .filter((t) => {
      if (user.role === "admin") return true;
      if (user.role === "transporter") return t.transporterId === user.id;
      return orderIds.has(t.orderId);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function openRequestsFor(db: DB, transporterId: string) {
  return db.transports.filter(
    (t) =>
      (t.status === "open" || t.status === "awaiting_transporter") &&
      !t.declinedBy.includes(transporterId),
  );
}

export function conversationsFor(db: DB, user: User) {
  const pid = user.role === "admin" ? "SUPPORT" : user.id;
  return db.conversations
    .filter(
      (c) =>
        c.participants.includes(pid) || (user.role === "admin" && c.participants.includes(user.id)),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function unreadCount(db: DB, user: User) {
  const pid = user.role === "admin" ? "SUPPORT" : user.id;
  const convIds = new Set(conversationsFor(db, user).map((c) => c.id));
  return db.messages.filter(
    (m) => convIds.has(m.conversationId) && m.senderId !== pid && !m.readBy.includes(pid),
  ).length;
}

// Who must act next on an order, used for banners and badges.
export function orderNextActor(
  db: DB,
  o: Order,
): { who: "farmer" | "buyer" | "transporter" | "none"; text: string } {
  const pending = o.proposals.find((p) => p.status === "pending");
  const t = findTransport(db, o.transportId);
  switch (o.status) {
    case "awaiting_farmer":
    case "sent":
      return { who: "farmer", text: "Aguarda resposta do agricultor ao pedido." };
    case "accepted":
      return {
        who: "farmer",
        text: "Pedido aceite para negociação. O agricultor pode confirmar a venda ou propor alterações.",
      };
    case "negotiating":
      if (pending)
        return pending.role === "buyer"
          ? {
              who: "farmer",
              text: "O comprador enviou uma proposta. Aguarda resposta do agricultor.",
            }
          : {
              who: "buyer",
              text: "O agricultor enviou uma contraproposta. Aguarda resposta do comprador.",
            };
      return { who: "farmer", text: "Negociação em curso." };
    case "awaiting_confirmation":
      return {
        who: "farmer",
        text: "Condições acordadas. Falta a confirmação final do agricultor.",
      };
    case "confirmed":
      return o.transportMode === "own"
        ? {
            who: "buyer",
            text: "Venda confirmada. O comprador organiza a recolha com transporte próprio.",
          }
        : { who: "buyer", text: "Venda confirmada. A aguardar transporte." };
    case "awaiting_transport":
      if (!t) return { who: "buyer", text: "A aguardar transporte." };
      if (t.status === "open")
        return t.offers.some((x) => x.status === "pending" || x.status === "agreed")
          ? { who: "buyer", text: "Há propostas de transporte para avaliar." }
          : { who: "transporter", text: "A aguardar propostas de transportadores." };
      if (t.status === "awaiting_transporter")
        return {
          who: "transporter",
          text: "Transportador selecionado. Aguarda a confirmação dele.",
        };
      return {
        who: "transporter",
        text: "Transporte confirmado. Aguarda início da deslocação à origem.",
      };
    case "pickup":
      return t?.status === "at_origin"
        ? {
            who: "farmer",
            text: "Transportador na origem. Confirme a entrega dos produtos ao transportador.",
          }
        : { who: "transporter", text: "Transportador a caminho da origem." };
    case "in_transit":
      if (o.transportMode === "own")
        return {
          who: "buyer",
          text: "Produtos recolhidos pelo comprador. Falta confirmar a receção com fotografia.",
        };
      return t?.status === "arrived"
        ? {
            who: "transporter",
            text: "Transportador no destino. Falta registar a entrega com fotografia.",
          }
        : { who: "transporter", text: "Produtos em transporte." };
    case "delivered":
      return {
        who: "buyer",
        text: "Entrega registada com fotografia. O comprador deve confirmar a receção com fotografia.",
      };
    default:
      return { who: "none", text: ORDER_STATUS[o.status].hint };
  }
}

// Contact visibility according to privacy rules.
export function contactFor(
  db: DB,
  viewer: User,
  target: User,
): { phone?: string; reason: string; viaAgent?: User } {
  if (viewer.id === target.id || viewer.role === "admin")
    return { phone: target.phone, reason: "Acesso autorizado" };
  if (viewer.role === "agent" && target.farmer?.agentId === viewer.id)
    return { phone: target.phone, reason: "Agricultor representado" };
  const agent = target.farmer?.agentId ? findUser(db, target.farmer.agentId) : undefined;
  const confirmedLink = db.orders.some(
    (o) =>
      ((o.buyerId === viewer.id && o.farmerId === target.id) ||
        (o.farmerId === viewer.id && o.buyerId === target.id)) &&
      [
        ...RESERVING_STATUSES,
        "accepted",
        "negotiating",
        "awaiting_confirmation",
        "completed",
      ].includes(o.status),
  );
  const transportLink = db.transports.some((t) => {
    if (!t.transporterId || !["confirmed", ...ACTIVE_TRIP, "completed"].includes(t.status))
      return false;
    const o = findOrder(db, t.orderId);
    if (!o) return false;
    const ids = [o.buyerId, o.farmerId, t.transporterId];
    return ids.includes(viewer.id) && ids.includes(target.id);
  });
  const consent = target.farmer
    ? target.farmer.representation.allowPhoneShare || target.sharePhone
    : target.sharePhone;
  if ((confirmedLink || transportLink) && consent)
    return { phone: target.phone, reason: "Partilhado após pedido aceite" };
  if (agent)
    return {
      reason: "O agricultor é representado por um agente. Contacte o agente responsável.",
      viaAgent: agent,
    };
  if (!consent) return { reason: "O utilizador não autorizou a partilha do telefone. Use o chat." };
  return { reason: "Telefone disponível após aceitação do pedido." };
}

export function farmerRating(db: DB, farmerId: string) {
  const r = db.orders
    .filter((o) => o.farmerId === farmerId && o.rating?.farmer)
    .map((o) => o.rating!.farmer!);
  return r.length ? { avg: r.reduce((a, b) => a + b, 0) / r.length, count: r.length } : null;
}

export function transporterRating(db: DB, trId: string) {
  const r = db.orders
    .filter(
      (o) => o.rating?.transporter && findTransport(db, o.transportId)?.transporterId === trId,
    )
    .map((o) => o.rating!.transporter!);
  return r.length ? { avg: r.reduce((a, b) => a + b, 0) / r.length, count: r.length } : null;
}

export function agentStats(db: DB, agentId: string) {
  const farmers = representedFarmers(db, agentId);
  const published = db.products.filter((p) => p.publishedBy === agentId);
  const orders = db.orders.filter((o) => o.agentId === agentId);
  const completed = orders.filter((o) => o.status === "completed");
  let commission = 0;
  let pendingCommission = 0;
  let confirmedCommission = 0;
  let expected = 0;
  let volume = 0;
  for (const o of completed) {
    const f = orderFinance(db, o);
    commission += f.agentCommission;
    volume += f.productValue;
    if (o.payment === "paid" || o.payment === "manual_confirmed")
      confirmedCommission += f.agentCommission;
    else pendingCommission += f.agentCommission;
  }
  for (const o of orders.filter((x) => RESERVING_STATUSES.includes(x.status)))
    expected += orderFinance(db, o).agentCommission;
  return {
    farmers,
    published,
    orders,
    completed,
    commission,
    pendingCommission,
    confirmedCommission,
    expected,
    volume,
    active: orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status)),
  };
}

export function farmersServedByUnit(db: DB, unitId: string) {
  const agents = db.users
    .filter((u) => u.role === "agent" && u.agent?.unitId === unitId)
    .map((a) => a.id);
  return db.users.filter(
    (u) => u.role === "farmer" && u.farmer?.agentId && agents.includes(u.farmer.agentId),
  );
}

export function isTransportOverdue(t: Transport) {
  return (
    !!t.etaAt && ["started", "in_transit"].includes(t.status) && Date.now() > t.etaAt + 60 * 60_000
  );
}

// ---------------- Wallet, payments and withdrawals ----------------
export const WITHDRAWAL_STATUS: Record<WithdrawalStatus, { label: string; tone: Tone }> = {
  generated: { label: "Código gerado", tone: "info" },
  awaiting: { label: "A aguardar levantamento", tone: "warning" },
  validated: { label: "Validado pela unidade", tone: "brand" },
  requested: { label: "Solicitação criada", tone: "info" },
  processing: { label: "Em processamento", tone: "warning" },
  completed: { label: "Concluído", tone: "success" },
  expired: { label: "Expirado", tone: "muted" },
  rejected: { label: "Rejeitada", tone: "danger" },
  cancelled: { label: "Cancelado", tone: "muted" },
};

export const WALLET_TX_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Pendente", tone: "warning" },
  available: { label: "Disponível", tone: "success" },
  cancelled: { label: "Anulado", tone: "muted" },
};

export const ACTIVE_WITHDRAWAL: WithdrawalStatus[] = [
  "generated",
  "awaiting",
  "validated",
  "requested",
  "processing",
];

// QR codes are valid until the end of the day they were generated.
export function effectiveWithdrawalStatus(w: Withdrawal, now = Date.now()): WithdrawalStatus {
  if (
    w.method === "qr" &&
    ["generated", "awaiting"].includes(w.status) &&
    w.expiresAt &&
    now > w.expiresAt
  )
    return "expired";
  return w.status;
}

export function withdrawalLabel(w: Withdrawal) {
  const st = effectiveWithdrawalStatus(w);
  if (st === "completed")
    return w.method === "qr" ? "Levantamento concluído" : "Transferência concluída";
  return WITHDRAWAL_STATUS[st].label;
}

export function walletOf(db: DB, userId: string) {
  const credits = db.walletTx.filter((t) => t.userId === userId);
  const withdrawals = db.withdrawals.filter((w) => w.userId === userId);
  const sum = (list: { amount: number }[]) => list.reduce((s, x) => s + x.amount, 0);
  const pending = sum(credits.filter((t) => t.status === "pending"));
  const released = sum(credits.filter((t) => t.status === "available"));
  const received = sum(credits.filter((t) => t.status === "available" && t.type !== "adjustment"));
  const reserved = sum(
    withdrawals.filter((w) => ACTIVE_WITHDRAWAL.includes(effectiveWithdrawalStatus(w))),
  );
  const withdrawn = sum(withdrawals.filter((w) => w.status === "completed"));
  return {
    pending,
    available: Math.max(0, released - reserved - withdrawn),
    reserved,
    withdrawn,
    received,
    credits: [...credits].sort((a, b) => b.createdAt - a.createdAt),
    withdrawals: [...withdrawals].sort((a, b) => b.createdAt - a.createdAt),
  };
}

export const hasWallet = (u?: User) => !!u && (u.role === "farmer" || u.role === "transporter");

export function sameDay(a: number, b: number) {
  const x = new Date(a);
  const y = new Date(b);
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  );
}

// Accepts "ABCD-2345", "abcd2345" or the QR payload "AGROUPP:WDR-000001:ABCD-2345".
export function findWithdrawalByCode(db: DB, raw: string) {
  const last = raw.trim().toUpperCase().split(":").at(-1) ?? "";
  const norm = last.replace(/[^A-Z0-9]/g, "");
  if (norm.length < 8) return undefined;
  return db.withdrawals.find((w) => w.method === "qr" && w.code?.replace(/-/g, "") === norm);
}

export function qrToday(db: DB, userId: string, now = Date.now()) {
  return db.withdrawals.find(
    (w) => w.userId === userId && w.method === "qr" && sameDay(w.createdAt, now),
  );
}

export const isPaymentConfirmed = (o: Order) =>
  o.payment === "paid" ||
  o.payment === "manual_confirmed" ||
  (o.payment === "disputed" && !!o.paymentRef?.paidAt);

// Amount can only be referenced once it is final: own transport, or AgroUpp transport confirmed by the transporter.
export function paymentReady(db: DB, o: Order) {
  if (
    ![
      "confirmed",
      "awaiting_transport",
      "pickup",
      "in_transit",
      "delivered",
      "completed",
      "disputed",
    ].includes(o.status)
  )
    return false;
  if (o.transportMode === "own") return true;
  const t = findTransport(db, o.transportId);
  return (
    !!t &&
    t.finalAmount != null &&
    !["open", "awaiting_transporter", "pending_order", "cancelled"].includes(t.status)
  );
}

export function isValidIban(iban: string) {
  return /^AO06\d{21}$/.test(iban.replace(/\s/g, "").toUpperCase());
}

export function maskIban(iban?: string) {
  if (!iban) return "—";
  const c = iban.replace(/\s/g, "");
  return `${c.slice(0, 4)} •••• •••• •••• ${c.slice(-5, -1)} ${c.slice(-1)}`;
}

export function platformWalletTotals(db: DB) {
  const holders = db.users.filter(hasWallet);
  let pending = 0;
  let available = 0;
  for (const u of holders) {
    const w = walletOf(db, u.id);
    pending += w.pending;
    available += w.available;
  }
  const active = db.withdrawals.filter((w) =>
    ACTIVE_WITHDRAWAL.includes(effectiveWithdrawalStatus(w)),
  );
  return {
    pending,
    available,
    requested: active.reduce((s, w) => s + w.amount, 0),
    completed: db.withdrawals
      .filter((w) => w.status === "completed")
      .reduce((s, w) => s + w.amount, 0),
    completedCount: db.withdrawals.filter((w) => w.status === "completed").length,
    qrCount: db.withdrawals.filter((w) => w.method === "qr").length,
    processing: db.withdrawals.filter(
      (w) => w.method === "transfer" && ["requested", "processing"].includes(w.status),
    ).length,
    problems:
      db.withdrawals.filter(
        (w) => ["rejected"].includes(w.status) || effectiveWithdrawalStatus(w) === "expired",
      ).length +
      db.orders.filter((o) => o.payment === "to_confirm" || o.payment === "disputed").length,
  };
}
