import type { Draft } from "immer";
import type {
  Attachment,
  ContactAttempt,
  DB,
  Notification,
  Order,
  OrderStatus,
  Place,
  Product,
  Settings,
  Stop,
  Ticket,
  TicketCategory,
  Transport,
  TransportStatus,
  Unit,
  UnitStatus,
  User,
  Withdrawal,
} from "../data/types";
import { buildRoute, nearestLabel, pointAlong, routeLengthKm } from "../data/geo";
import {
  emptyDevice,
  formatIban,
  PAY_ENTITY,
  paymentReferenceFor,
  QR_MAX_AMOUNT,
} from "../data/seed";
import { getDB, nextId, setSession, toast, update } from "./db";
import {
  ACTIVE_ORDER_STATUSES,
  ACTIVE_WITHDRAWAL,
  currentFees,
  effectiveWithdrawalStatus,
  hasWallet,
  isPaymentConfirmed,
  isValidIban,
  maskIban,
  orderFinance,
  paymentReady,
  qrToday,
  walletOf,
  PENDING_STATUSES,
  RESERVING_STATUSES,
  ROLE_LABEL,
  stockOf,
} from "./selectors";

type D = Draft<DB>;
const now = () => Date.now();
const fmtKz = (n: number) => `${Math.round(n).toLocaleString("pt-PT")} Kz`;

class ActionError extends Error {}
function fail(message: string): never {
  throw new ActionError(message);
}

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

function act<T>(fn: (d: D) => T, success?: string): Result<T> {
  let out: T | undefined;
  try {
    update((d) => {
      out = fn(d);
    });
  } catch (e) {
    if (e instanceof ActionError) {
      toast(e.message, "error");
      return { ok: false, error: e.message };
    }
    throw e;
  }
  if (success) toast(success);
  return { ok: true, value: out as T };
}

// ---------------- helpers ----------------
const U = (d: D, id?: string) => (id ? d.users.find((u) => u.id === id) : undefined);
const mustUser = (d: D, id: string) => U(d, id) ?? fail("Utilizador não encontrado.");
const mustOrder = (d: D, id: string) =>
  d.orders.find((o) => o.id === id) ?? fail("Pedido não encontrado.");
const mustProduct = (d: D, id: string) =>
  d.products.find((p) => p.id === id) ?? fail("Produto não encontrado.");
const mustTransport = (d: D, id: string) =>
  d.transports.find((t) => t.id === id) ?? fail("Transporte não encontrado.");
const asDB = (d: D) => d as unknown as DB;

export function linkFor(
  d: DB | D,
  userId: string,
  kind: "order" | "transport" | "product" | "chat" | "ticket" | "wallet",
  id: string,
): string {
  const u = d.users.find((x) => x.id === userId);
  const role = u?.role ?? "admin";
  if (kind === "wallet") {
    if (role === "admin") return `/admin/wallets${id ? `?w=${id}` : ""}`;
    if (role === "agent") return "/agent/withdrawals";
    return `/${role}/wallet${id ? `?w=${id}` : ""}`;
  }
  if (kind === "order") {
    if (role === "transporter") {
      const o = d.orders.find((x) => x.id === id);
      return o?.transportId ? `/transporter/trips/${o.transportId}` : "/transporter/dashboard";
    }
    return `/${role}/orders/${id}`;
  }
  if (kind === "transport")
    return role === "transporter" ? `/transporter/trips/${id}` : `/${role}/transports/${id}`;
  if (kind === "product")
    return role === "buyer" ? `/buyer/product/${id}` : `/${role}/products/${id}`;
  if (kind === "ticket") return role === "admin" ? `/admin/support/${id}` : `/${role}/support`;
  if (role === "agent") return `/agent/communication/${id}`;
  if (role === "admin") return "/admin/support";
  return `/${role}/chat/${id}`;
}

function notify(
  d: D,
  userId: string | undefined,
  n: Omit<Notification, "id" | "userId" | "at" | "read">,
) {
  if (!userId) return;
  if (n.key) {
    const existing = d.notifications.find((x) => x.userId === userId && x.key === n.key && !x.read);
    if (existing) {
      Object.assign(existing, n, { at: now() });
      return;
    }
  }
  d.notifications.push({ id: nextId(d, "NTF"), userId, at: now(), read: false, ...n });
}

function notifyAdmins(d: D, n: Omit<Notification, "id" | "userId" | "at" | "read">) {
  d.users.filter((u) => u.role === "admin").forEach((a) => notify(d, a.id, n));
}

function log(
  d: D,
  actorId: string,
  action: string,
  description: string,
  refs: DB["logs"][number]["refs"] = {},
) {
  d.logs.push({ id: nextId(d, "LOG"), at: now(), actorId, action, description, refs });
}

function addMessage(
  d: D,
  convId: string | undefined,
  senderId: string,
  text: string,
  relayFor?: string,
  attachment?: Attachment,
) {
  if (!convId) return;
  const conv = d.conversations.find((c) => c.id === convId);
  if (!conv) return;
  d.messages.push({
    id: nextId(d, "MSG"),
    conversationId: convId,
    senderId,
    text,
    at: now(),
    readBy: [senderId],
    relayFor,
    ...(attachment ? { attachment } : {}),
  });
  conv.updatedAt = now();
}

function ensureConv(
  d: D,
  participants: string[],
  context?: DB["conversations"][number]["context"],
  title?: string,
) {
  const set = [...new Set(participants.filter(Boolean))].sort();
  const existing = d.conversations.find(
    (c) =>
      (c.context?.type ?? "") === (context?.type ?? "") &&
      (c.context?.id ?? "") === (context?.id ?? "") &&
      [...c.participants].sort().join() === set.join() &&
      (c.title ?? "") === (title ?? ""),
  );
  if (existing) return existing.id;
  const id = nextId(d, "CNV");
  d.conversations.push({
    id,
    participants: set,
    context,
    title,
    createdAt: now(),
    updatedAt: now(),
  });
  return id;
}

function orderConv(d: D, o: Draft<Order>) {
  if (!o.conversationId || !d.conversations.find((c) => c.id === o.conversationId)) {
    o.conversationId = ensureConv(d, [o.buyerId, o.farmerId, ...(o.agentId ? [o.agentId] : [])], {
      type: "order",
      id: o.id,
    });
  }
  return o.conversationId;
}

function viaText(d: D, via?: string, channel?: string) {
  if (!via) return "";
  return ` (comunicado ao agente ${via}${channel ? ` por ${CHANNEL_LABEL[channel] ?? channel}` : ""})`;
}

export const CHANNEL_LABEL: Record<string, string> = {
  call: "chamada telefónica",
  sms: "SMS",
  visit: "visita presencial",
  notification: "notificação",
};

function orderEvent(
  d: D,
  o: Draft<Order>,
  by: string,
  text: string,
  status?: OrderStatus,
  via?: string,
  sys = true,
) {
  o.events.push({ at: now(), by, text, status, via });
  o.updatedAt = now();
  if (status) o.status = status;
  log(d, via ?? by, "Pedido", `${o.id}: ${text}`, {
    orderId: o.id,
    productId: o.productId,
    userId: o.farmerId,
  });
  if (sys && o.conversationId) addMessage(d, o.conversationId, "system", text);
}

function notifyOrderParties(
  d: D,
  o: Draft<Order>,
  exclude: string[],
  n: { type?: Notification["type"]; title: string; body: string; tone?: Notification["tone"] },
  includeTransporter = false,
) {
  const actorId = exclude[0] && d.users.some((u) => u.id === exclude[0]) ? exclude[0] : undefined;
  const ids = [o.buyerId, o.farmerId, o.agentId];
  if (includeTransporter && o.transportId)
    ids.push(d.transports.find((t) => t.id === o.transportId)?.transporterId);
  for (const id of ids) {
    if (!id || exclude.includes(id)) continue;
    notify(d, id, {
      type: n.type ?? "order",
      title: n.title,
      body: n.body,
      tone: n.tone ?? "info",
      link: linkFor(d, id, "order", o.id),
      actorId,
    });
  }
}

function transportEvent(
  d: D,
  t: Draft<Transport>,
  by: string,
  text: string,
  status?: TransportStatus,
) {
  t.events.push({ at: now(), by, text, status });
  t.updatedAt = now();
  if (status) t.status = status;
  log(d, by, "Transporte", `${t.id}: ${text}`, { transportId: t.id, orderId: t.orderId });
}

function unitActivity(d: D, agentId: string | undefined, text: string) {
  const unitId = U(d, agentId)?.agent?.unitId;
  const unit = d.units.find((x) => x.id === unitId);
  if (unit) {
    unit.activity.unshift({ at: now(), text });
    unit.activity = unit.activity.slice(0, 12);
    unit.lastActivityAt = now();
  }
}

function decisionActor(d: D, actorId: string, o: Draft<Order>, channel?: string) {
  const actor = mustUser(d, actorId);
  const farmer = mustUser(d, o.farmerId);
  if (actor.role === "farmer") {
    if (actor.id !== o.farmerId) fail("Só o agricultor titular pode decidir sobre este pedido.");
    return { actor, farmer, via: undefined as string | undefined };
  }
  if (actor.role === "agent") {
    if (farmer.farmer?.agentId !== actor.id) fail("Este agricultor não é representado por si.");
    if (!farmer.farmer?.representation.allowNegotiationRelay)
      fail("O agricultor não autorizou a comunicação de decisões através do agente.");
    if (!channel) fail("Indique como o agricultor comunicou a decisão.");
    return { actor, farmer, via: actor.id };
  }
  fail("Sem permissão para decidir em nome do agricultor.");
}

function recordAgentContact(d: D, o: Draft<Order>, agentId: string, channel: string, note: string) {
  o.contactAttempts.push({
    id: nextId(d, "CTA"),
    agentId,
    at: now(),
    channel: channel as ContactAttempt["channel"],
    result: "reached",
    target: "farmer",
    note,
  });
}

function availableTransportersFor(d: D, t: Draft<Transport>) {
  return d.users.filter(
    (u) =>
      u.role === "transporter" &&
      u.status === "active" &&
      u.transporter?.available &&
      (u.transporter.zones.includes(t.origin.province) ||
        u.transporter.zones.includes(t.destination.province)) &&
      u.transporter.capacityKg >= t.weightKg,
  );
}

function openTransportRequest(d: D, o: Draft<Order>, by: string) {
  const t = d.transports.find((x) => x.id === o.transportId);
  if (!t) return;
  t.weightKg = o.agreedQuantity * (d.products.find((p) => p.id === o.productId)?.unitWeightKg ?? 1);
  const p = d.products.find((x) => x.id === o.productId);
  if (p) t.quantityLabel = `${o.agreedQuantity} × ${p.unit}`;
  transportEvent(d, t, by, "Solicitação publicada aos transportadores disponíveis", "open");
  for (const tr of availableTransportersFor(d, t)) {
    notify(d, tr.id, {
      type: "transport",
      title: "Nova solicitação de transporte",
      body: `${t.origin.label} → ${t.destination.label} · ${t.quantityLabel} (${t.weightKg} kg)`,
      tone: "info",
      link: "/transporter/requests",
    });
  }
}

function cancelTransport(d: D, o: Draft<Order>, by: string, reason: string) {
  const t = d.transports.find((x) => x.id === o.transportId);
  if (!t || t.status === "cancelled" || t.status === "completed") return;
  transportEvent(d, t, by, `Transporte cancelado: ${reason}`, "cancelled");
  t.simRunning = false;
  const notified = new Set<string>();
  if (t.transporterId) notified.add(t.transporterId);
  t.offers
    .filter((x) => x.status === "pending" || x.status === "agreed")
    .forEach((x) => notified.add(x.transporterId));
  notified.forEach((id) =>
    notify(d, id, {
      type: "transport",
      title: "Transporte cancelado",
      body: `${t.id} (${o.id}) foi cancelado: ${reason}`,
      tone: "danger",
      link: "/transporter/proposals",
    }),
  );
}

// ---------------- Auth ----------------
export function login(identifier: string, password: string, adminOnly = false): Result<User> {
  const db = getDB();
  const id = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, "");
  const u = db.users.find(
    (x) =>
      x.id.toLowerCase() === id ||
      (x.email && x.email.toLowerCase() === id) ||
      (digits.length >= 9 && x.phone.replace(/\D/g, "").endsWith(digits.slice(-9))),
  );
  if (!u || u.password !== password)
    return { ok: false, error: "Telefone/ID ou palavra-passe incorretos." };
  if (adminOnly && u.role !== "admin")
    return { ok: false, error: "Acesso reservado à equipa AgroUpp." };
  if (!adminOnly && u.role === "admin")
    return { ok: false, error: "Contas administrativas usam o acesso da equipa AgroUpp." };
  if (u.status === "suspended")
    return { ok: false, error: "Conta suspensa. Contacte o apoio AgroUpp." };
  update((d) => {
    const x = U(d, u.id);
    if (x) x.lastActiveAt = now();
  });
  setSession(u.id);
  return { ok: true, value: u };
}

export function switchUser(id: string) {
  update((d) => {
    const x = U(d, id);
    if (x) x.lastActiveAt = now();
  });
  setSession(id);
}

export function logout() {
  setSession(null);
}

export interface RegisterInput {
  role: "farmer" | "buyer" | "transporter" | "agent";
  name: string;
  phone: string;
  email?: string;
  password: string;
  place: Place;
  photo?: string;
  idDocument?: string;
  farmer?: User["farmer"];
  buyer?: User["buyer"];
  transporter?: User["transporter"];
  agent?: User["agent"];
}

const PREFIX: Record<string, string> = {
  farmer: "AGR",
  buyer: "BUY",
  transporter: "TR",
  agent: "AG",
};

export function phoneTaken(phone: string) {
  const digits = phone.replace(/\D/g, "").slice(-9);
  return getDB().users.some((u) => u.phone.replace(/\D/g, "").endsWith(digits));
}

export function register(input: RegisterInput): Result<string> {
  const r = act((d) => {
    if (phoneTaken(input.phone)) fail("Já existe uma conta com este número de telefone.");
    if (!input.photo) fail("A fotografia de perfil é obrigatória para concluir o registo.");
    const id = nextId(d, PREFIX[input.role]);
    const user: User = {
      id,
      role: input.role,
      name: input.name.trim(),
      phone: input.phone,
      email: input.email || undefined,
      password: input.password,
      place: input.place,
      status: input.role === "agent" ? "pending" : "active",
      verification: "pending",
      idDocument: input.idDocument,
      photo: input.photo,
      createdAt: now(),
      lastActiveAt: now(),
      sharePhone: input.role !== "farmer",
      farmer: input.farmer,
      buyer: input.buyer,
      transporter: input.transporter,
      agent: input.agent,
    };
    d.users.push(user);
    if (input.role === "agent") d.devices[id] = emptyDevice(now());
    log(
      d,
      id,
      "Conta criada",
      `${user.name} (${id}) criou conta de ${ROLE_LABEL[input.role].toLowerCase()}`,
      { userId: id },
    );
    notifyAdmins(d, {
      type: "user",
      title: input.role === "agent" ? "Novo agente pendente" : "Novo utilizador",
      body: `${user.name} (${id}) — ${ROLE_LABEL[input.role]}, ${input.place.municipality}. Verificação pendente.`,
      link: `/admin/users/${id}`,
      tone: "info",
    });
    notify(d, id, {
      type: "system",
      title: "Bem-vindo ao AgroUpp",
      body: `A sua conta ${id} foi criada. A verificação de identidade será feita pela equipa AgroUpp.`,
      tone: "success",
    });
    return id;
  });
  if (r.ok) setSession(r.value);
  return r;
}

export function resetPassword(phone: string, password: string): Result {
  return act((d) => {
    const digits = phone.replace(/\D/g, "").slice(-9);
    const u = d.users.find((x) => x.phone.replace(/\D/g, "").endsWith(digits));
    if (!u) fail("Não existe conta com este número.");
    u.password = password;
    log(d, u.id, "Palavra-passe redefinida", `${u.name} redefiniu a palavra-passe`, {
      userId: u.id,
    });
  }, "Palavra-passe atualizada. Já pode iniciar sessão.");
}

export function updateProfile(userId: string, patch: Partial<User>, msg = "Perfil atualizado.") {
  return act((d) => {
    const u = mustUser(d, userId);
    Object.assign(u, patch);
    log(d, userId, "Perfil atualizado", `${u.name} atualizou o perfil`, { userId });
  }, msg);
}

export function updateRepresentation(
  farmerId: string,
  patch: Partial<NonNullable<User["farmer"]>["representation"]> | "revoke",
) {
  return act((d) => {
    const f = mustUser(d, farmerId);
    if (!f.farmer) fail("Perfil de agricultor inválido.");
    const agentId = f.farmer.agentId;
    if (patch === "revoke") {
      f.farmer.accessType = "autonomous";
      f.farmer.agentId = undefined;
      f.farmer.representation = {
        allowPublish: false,
        allowNegotiationRelay: false,
        allowPhoneShare: f.farmer.representation.allowPhoneShare,
      };
      notify(d, agentId, {
        type: "agent",
        title: "Representação terminada",
        body: `${f.name} (${f.id}) passou a utilizar a plataforma de forma autónoma.`,
        tone: "warning",
      });
      log(
        d,
        farmerId,
        "Representação revogada",
        `${f.name} revogou a representação do agente ${agentId}`,
        { userId: farmerId },
      );
    } else {
      Object.assign(f.farmer.representation, patch);
      notify(d, agentId, {
        type: "agent",
        title: "Permissões de representação alteradas",
        body: `${f.name} (${f.id}) atualizou as permissões concedidas.`,
        tone: "info",
        link: `/agent/farmers/${f.id}`,
      });
      log(
        d,
        farmerId,
        "Permissões de representação",
        `${f.name} atualizou as permissões de representação`,
        { userId: farmerId },
      );
    }
  }, "Permissões atualizadas.");
}

// ---------------- Products ----------------
export type ProductInput = Omit<
  Product,
  "id" | "farmerId" | "agentId" | "publishedBy" | "status" | "createdAt" | "updatedAt" | "demoPhoto"
>;

function _publishProduct(
  d: D,
  actorId: string,
  farmerId: string,
  input: ProductInput,
  requestId?: string,
) {
  const actor = mustUser(d, actorId);
  const farmer = mustUser(d, farmerId);
  if (farmer.role !== "farmer") fail("O produto tem de pertencer a um agricultor.");
  if (farmer.status === "suspended") fail("A conta do agricultor está suspensa.");
  if (actor.role === "agent") {
    if (actor.verification !== "verified")
      fail("A sua conta de agente ainda não foi aprovada pela administração.");
    if (farmer.farmer?.agentId !== actor.id)
      fail(`O agricultor ${farmer.id} não é representado por si.`);
    if (!farmer.farmer.representation.allowPublish)
      fail("O agricultor não autorizou publicações em sua representação.");
  } else if (actor.id !== farmerId) fail("Só pode publicar produtos da sua conta.");
  if (!input.photos.length) fail("Adicione pelo menos uma fotografia real do produto.");
  if (input.quantityTotal <= 0 || input.price <= 0)
    fail("Quantidade e preço devem ser superiores a zero.");
  const id = nextId(d, "PRD");
  const product: Product = {
    ...input,
    id,
    farmerId,
    agentId: actor.role === "agent" ? actor.id : undefined,
    publishedBy: actor.id,
    status: "active",
    createdAt: now(),
    updatedAt: now(),
  };
  d.products.push(product);
  if (actor.role === "agent") {
    log(
      d,
      actor.id,
      "Produto criado por agente",
      `${product.name} (${id}) publicado pelo agente ${actor.id} em representação de ${farmer.name} (${farmerId})`,
      { productId: id, userId: farmerId },
    );
    notify(d, farmerId, {
      type: "product",
      title: "Produto publicado em sua representação",
      body: `${product.name} (${id}) foi publicado pelo agente ${actor.name} (${actor.id}).`,
      tone: "success",
      link: `/farmer/products/${id}`,
    });
    unitActivity(d, actor.id, `Publicação de ${product.name} (${id}) para ${farmer.name}`);
  } else {
    log(
      d,
      actor.id,
      "Produto criado",
      `${product.name} (${id}) publicado pelo agricultor ${farmerId}`,
      { productId: id, userId: farmerId },
    );
    if (farmer.farmer?.agentId)
      notify(d, farmer.farmer.agentId, {
        type: "product",
        title: "Novo produto de agricultor representado",
        body: `${farmer.name} publicou ${product.name} (${id}).`,
        tone: "info",
        link: `/agent/products/${id}`,
      });
  }
  if (requestId) {
    const req = d.requests.find((r) => r.id === requestId);
    if (req) {
      req.status = "done";
      req.productId = id;
    }
  }
  return id;
}

export function publishProduct(
  actorId: string,
  farmerId: string,
  input: ProductInput,
  requestId?: string,
) {
  return act(
    (d) => _publishProduct(d, actorId, farmerId, input, requestId),
    "Produto publicado no marketplace.",
  );
}

function canManageProduct(d: D, actorId: string, p: Draft<Product>) {
  const actor = mustUser(d, actorId);
  if (actor.role === "admin") return actor;
  if (actor.role === "farmer" && actor.id === p.farmerId) return actor;
  const farmer = U(d, p.farmerId);
  if (
    actor.role === "agent" &&
    farmer?.farmer?.agentId === actor.id &&
    farmer.farmer.representation.allowPublish
  )
    return actor;
  fail("Sem autorização para alterar este produto.");
}

function _updateProduct(
  d: D,
  actorId: string,
  productId: string,
  patch: Partial<Product>,
  summary: string,
) {
  const p = mustProduct(d, productId);
  const actor = canManageProduct(d, actorId, p);
  const s = stockOf(asDB(d), p as Product);
  if (patch.quantityTotal != null && patch.quantityTotal < s.sold + s.reserved)
    fail(
      `A quantidade total não pode ser inferior a ${s.sold + s.reserved} (vendido + reservado).`,
    );
  Object.assign(p, patch, { updatedAt: now() });
  const who =
    actor.role === "agent" ? "agente" : actor.role === "admin" ? "administrador" : "agricultor";
  log(d, actorId, `Produto atualizado pelo ${who}`, `${p.name} (${p.id}): ${summary}`, {
    productId: p.id,
    userId: p.farmerId,
  });
  if (actor.role === "agent")
    notify(d, p.farmerId, {
      type: "product",
      title: "Produto atualizado pelo agente",
      body: `${p.name} (${p.id}): ${summary}`,
      tone: "info",
      link: `/farmer/products/${p.id}`,
    });
  const agentId = U(d, p.farmerId)?.farmer?.agentId;
  if (actor.role === "farmer" && agentId)
    notify(d, agentId, {
      type: "product",
      title: "Produto atualizado",
      body: `${U(d, p.farmerId)?.name}: ${p.name} (${p.id}) — ${summary}`,
      tone: "info",
      link: `/agent/products/${p.id}`,
    });
  if (actor.role === "admin")
    notify(d, p.farmerId, {
      type: "product",
      title: "Publicação alterada pela administração",
      body: `${p.name} (${p.id}): ${summary}`,
      tone: "warning",
      link: `/farmer/products/${p.id}`,
    });
}

export function updateProduct(
  actorId: string,
  productId: string,
  patch: Partial<Product>,
  summary: string,
) {
  return act((d) => _updateProduct(d, actorId, productId, patch, summary), "Produto atualizado.");
}

export function setProductStatus(
  actorId: string,
  productId: string,
  status: Product["status"],
  reason = "",
) {
  return act(
    (d) => {
      const p = mustProduct(d, productId);
      canManageProduct(d, actorId, p);
      const active = d.orders.filter(
        (o) =>
          o.productId === productId &&
          [...PENDING_STATUSES, ...RESERVING_STATUSES].includes(o.status),
      );
      if (status === "removed" && active.length)
        fail(
          `Existem ${active.length} pedido(s) ativos para este produto. Conclua ou cancele-os antes de remover.`,
        );
      _updateProduct(
        d,
        actorId,
        productId,
        { status },
        status === "removed"
          ? `publicação removida${reason ? ` (${reason})` : ""}`
          : status === "sold_out"
            ? "marcado como esgotado"
            : "publicação reativada",
      );
    },
    status === "removed"
      ? "Publicação removida."
      : status === "sold_out"
        ? "Produto marcado como esgotado."
        : "Publicação reativada.",
  );
}

export function markSoldOffPlatform(actorId: string, productId: string) {
  return act((d) => {
    const p = mustProduct(d, productId);
    const s = stockOf(asDB(d), p as Product);
    _updateProduct(
      d,
      actorId,
      productId,
      { quantityTotal: s.sold + s.reserved, status: "sold_out" },
      `restantes ${s.available} unidades marcadas como vendidas fora da plataforma`,
    );
  }, "Stock restante marcado como vendido.");
}

// ---------------- Orders ----------------
export interface CreateOrderInput {
  productId: string;
  quantity: number;
  unitPrice: number;
  conditions: string;
  desiredDate: string;
  notes: string;
  transportMode: "own" | "agroupp";
  destination: Stop;
  transport?: {
    pickupDate: string;
    cargoType: string;
    budget?: number;
    payer: "buyer" | "farmer" | "shared";
    conditions: string;
  };
  draft?: boolean;
}

function validateOrder(d: D, buyer: User, p: Draft<Product>, qty: number, unitPrice: number) {
  if (buyer.role !== "buyer") fail("Apenas compradores podem criar pedidos.");
  if (buyer.status !== "active") fail("A sua conta não está ativa.");
  if (p.status !== "active") fail("Este produto não está disponível.");
  const s = stockOf(asDB(d), p as Product);
  if (qty <= 0) fail("Indique uma quantidade válida.");
  if (qty > s.available)
    fail(`Quantidade indisponível: apenas ${s.available} ${p.unit} disponíveis.`);
  if (qty * unitPrice < d.settings.minOrderValue)
    fail(`Valor mínimo por pedido: ${fmtKz(d.settings.minOrderValue)}.`);
  if (!d.settings.negotiation.allowConcurrentOrders && s.pendingOrders > 0)
    fail("Este produto já tem um pedido pendente.");
}

function sendOrderNotifications(d: D, o: Draft<Order>, p: Draft<Product>) {
  const buyer = U(d, o.buyerId)!;
  const farmer = U(d, o.farmerId)!;
  notify(d, o.farmerId, {
    type: "order",
    title: "Novo pedido recebido",
    body: `${buyer.name} pede ${o.quantity} × ${p.unit} de ${p.name} a ${fmtKz(o.unitPrice)} (${o.id}).`,
    tone: "info",
    link: linkFor(d, o.farmerId, "order", o.id),
  });
  if (o.agentId)
    notify(d, o.agentId, {
      type: "order",
      title: "Pedido para agricultor representado",
      body: `${o.id}: ${buyer.name} → ${farmer.name} (${farmer.id}). ${farmer.farmer?.hasSmartphone ? "" : "O agricultor não tem acesso digital — contacte-o."}`,
      tone: "warning",
      link: linkFor(d, o.agentId, "order", o.id),
    });
  notify(d, o.buyerId, {
    type: "order",
    title: "Pedido enviado",
    body: `${o.id} enviado a ${farmer.name}. Será notificado quando o agricultor responder.`,
    tone: "success",
    link: linkFor(d, o.buyerId, "order", o.id),
  });
}

export function createOrder(buyerId: string, input: CreateOrderInput) {
  return act(
    (d) => {
      const buyer = mustUser(d, buyerId);
      const p = mustProduct(d, input.productId);
      validateOrder(d, buyer, p, input.quantity, input.unitPrice);
      const farmer = mustUser(d, p.farmerId);
      const id = nextId(d, "ORD");
      const agentId = farmer.farmer?.agentId;
      const o: Order = {
        id,
        productId: p.id,
        farmerId: p.farmerId,
        buyerId,
        agentId,
        quantity: input.quantity,
        unitPrice: input.unitPrice,
        listPrice: p.price,
        agreedQuantity: input.quantity,
        agreedUnitPrice: input.unitPrice,
        conditions: input.conditions,
        desiredDate: input.desiredDate,
        notes: input.notes,
        transportMode: input.transportMode,
        destination: input.destination,
        proposals: [],
        status: input.draft ? "draft" : "awaiting_farmer",
        chatOpen: false,
        events: [],
        contactAttempts: [],
        payment: "to_confirm",
        createdAt: now(),
        updatedAt: now(),
      };
      d.orders.push(o);
      const od = d.orders[d.orders.length - 1];
      if (input.transportMode === "agroupp" && input.transport) {
        const tid = nextId(d, "TRP");
        const origin: Stop = {
          label: `${p.place.locality}, ${p.place.municipality}`,
          province: p.place.province,
          municipality: p.place.municipality,
          lat: p.place.lat,
          lng: p.place.lng,
        };
        const route = buildRoute(origin, input.destination);
        d.transports.push({
          id: tid,
          orderId: id,
          requestedBy: buyerId,
          origin,
          destination: input.destination,
          route,
          distanceKm: routeLengthKm(route),
          pickupDate: input.transport.pickupDate,
          cargoType: input.transport.cargoType,
          quantityLabel: `${input.quantity} × ${p.unit}`,
          weightKg: input.quantity * p.unitWeightKg,
          budget: input.transport.budget,
          payer: input.transport.payer,
          conditions: input.transport.conditions,
          offers: [],
          declinedBy: [],
          status: "pending_order",
          progress: 0,
          simRunning: false,
          pings: [],
          events: [
            {
              at: now(),
              by: buyerId,
              status: "pending_order",
              text: "Solicitação criada — publicada após confirmação do agricultor",
            },
          ],
          createdAt: now(),
          updatedAt: now(),
        });
        od.transportId = tid;
      }
      if (!input.draft) {
        orderConv(d, od);
        addMessage(
          d,
          od.conversationId,
          "system",
          `Pedido ${id} criado: ${input.quantity} × ${p.unit} de ${p.name} (${p.id}) a ${fmtKz(input.unitPrice)}. ${input.transportMode === "own" ? "Transporte próprio do comprador." : "Transporte solicitado através do AgroUpp."}`,
        );
        orderEvent(
          d,
          od,
          buyerId,
          `Pedido enviado: ${input.quantity} × ${p.unit} a ${fmtKz(input.unitPrice)}`,
          "awaiting_farmer",
          undefined,
          false,
        );
        sendOrderNotifications(d, od, p);
      } else {
        orderEvent(d, od, buyerId, "Rascunho guardado", "draft", undefined, false);
      }
      return id;
    },
    input.draft ? "Rascunho guardado." : "Pedido enviado ao agricultor.",
  );
}

export function submitDraft(buyerId: string, orderId: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId || o.status !== "draft") fail("Rascunho inválido.");
    const p = mustProduct(d, o.productId);
    validateOrder(d, mustUser(d, buyerId), p, o.quantity, o.unitPrice);
    orderConv(d, o);
    addMessage(
      d,
      o.conversationId,
      "system",
      `Pedido ${o.id} criado: ${o.quantity} × ${p.unit} de ${p.name} a ${fmtKz(o.unitPrice)}.`,
    );
    o.createdAt = now();
    orderEvent(
      d,
      o,
      buyerId,
      `Pedido enviado: ${o.quantity} × ${p.unit} a ${fmtKz(o.unitPrice)}`,
      "awaiting_farmer",
      undefined,
      false,
    );
    sendOrderNotifications(d, o, p);
  }, "Pedido enviado ao agricultor.");
}

export function deleteDraft(buyerId: string, orderId: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId || o.status !== "draft") fail("Rascunho inválido.");
    d.orders = d.orders.filter((x) => x.id !== orderId);
    d.transports = d.transports.filter((t) => t.orderId !== orderId);
  }, "Rascunho eliminado.");
}

function _confirmSale(d: D, o: Draft<Order>, actorId: string, via?: string, channel?: string) {
  const p = mustProduct(d, o.productId);
  const pendingFarmer = o.proposals.find((x) => x.status === "pending" && x.role === "farmer");
  if (pendingFarmer) fail("Existe uma contraproposta do agricultor por responder pelo comprador.");
  const pendingBuyer = o.proposals.find((x) => x.status === "pending" && x.role === "buyer");
  if (pendingBuyer) {
    pendingBuyer.status = "accepted";
    o.agreedQuantity = pendingBuyer.quantity;
    o.agreedUnitPrice = pendingBuyer.unitPrice;
  }
  const s = stockOf(asDB(d), p as Product);
  if (o.agreedQuantity > s.available)
    fail(
      `Stock insuficiente para confirmar: apenas ${s.available} ${p.unit} disponíveis. Proponha uma nova quantidade.`,
    );
  o.fees = currentFees(d.settings as Settings);
  o.confirmedAt = now();
  o.chatOpen = true;
  o.payment = "pending";
  if (via && channel)
    recordAgentContact(
      d,
      o,
      via,
      channel,
      `Decisão do agricultor: confirmar a venda de ${o.agreedQuantity} × ${p.unit} a ${fmtKz(o.agreedUnitPrice)}.`,
    );
  orderEvent(
    d,
    o,
    o.farmerId,
    `Venda confirmada pelo agricultor: ${o.agreedQuantity} × ${p.unit} a ${fmtKz(o.agreedUnitPrice)}${viaText(d, via, channel)}. Quantidade reservada.`,
    "confirmed",
    via,
  );
  if (o.transportMode === "agroupp") {
    openTransportRequest(d, o, actorId);
    orderEvent(
      d,
      o,
      "system",
      "Solicitação de transporte publicada aos transportadores.",
      "awaiting_transport",
    );
  }
  notifyOrderParties(d, o, [actorId], {
    title: "Pedido confirmado",
    body: `${o.id}: venda confirmada (${o.agreedQuantity} × ${p.unit} a ${fmtKz(o.agreedUnitPrice)}). ${o.transportMode === "own" ? "Recolha organizada pelo comprador." : "A aguardar propostas de transporte."}`,
    tone: "success",
  });
}

export type FarmerDecision = "confirm" | "accept" | "propose" | "clarify" | "reject";

export function farmerDecision(
  actorId: string,
  orderId: string,
  decision: FarmerDecision,
  payload: {
    quantity?: number;
    unitPrice?: number;
    note?: string;
    message?: string;
    reason?: string;
    channel?: string;
  } = {},
) {
  const msgs: Record<FarmerDecision, string> = {
    confirm: "Venda confirmada. Quantidade reservada.",
    accept: "Pedido aceite para negociação. Chat ativado.",
    propose: "Contraproposta enviada ao comprador.",
    clarify: "Pedido de esclarecimento enviado.",
    reject: "Pedido rejeitado.",
  };
  return act((d) => {
    const o = mustOrder(d, orderId);
    const { actor, farmer, via } = decisionActor(d, actorId, o, payload.channel);
    const p = mustProduct(d, o.productId);
    const open: OrderStatus[] = [
      "awaiting_farmer",
      "sent",
      "accepted",
      "negotiating",
      "awaiting_confirmation",
    ];
    if (!open.includes(o.status)) fail("Este pedido já não aceita esta ação.");
    orderConv(d, o);
    const vt = viaText(d, via, payload.channel);
    switch (decision) {
      case "confirm":
        _confirmSale(d, o, actor.id, via, payload.channel);
        break;
      case "accept":
        o.chatOpen = true;
        if (via && payload.channel)
          recordAgentContact(
            d,
            o,
            via,
            payload.channel,
            "Decisão do agricultor: aceitar o pedido para negociação.",
          );
        orderEvent(d, o, farmer.id, `Pedido aceite para negociação${vt}`, "accepted", via);
        notifyOrderParties(d, o, [actor.id], {
          title: "Agricultor aceitou negociar",
          body: `${o.id}: o chat está ativo para combinar os detalhes.`,
          tone: "info",
        });
        break;
      case "propose": {
        const q = payload.quantity ?? o.agreedQuantity;
        const price = payload.unitPrice ?? o.agreedUnitPrice;
        const s = stockOf(asDB(d), p as Product);
        if (q <= 0 || price <= 0) fail("Indique quantidade e preço válidos.");
        if (q > s.available) fail(`Apenas ${s.available} ${p.unit} disponíveis.`);
        if (o.proposals.length >= d.settings.negotiation.maxRounds)
          fail(`Limite de ${d.settings.negotiation.maxRounds} rondas de negociação atingido.`);
        o.proposals.forEach((x) => x.status === "pending" && (x.status = "superseded"));
        o.proposals.push({
          id: nextId(d, "PRP"),
          by: farmer.id,
          role: "farmer",
          quantity: q,
          unitPrice: price,
          note: payload.note,
          at: now(),
          via,
          status: "pending",
        });
        o.chatOpen = true;
        if (via && payload.channel)
          recordAgentContact(
            d,
            o,
            via,
            payload.channel,
            `Decisão do agricultor: contraproposta de ${q} × ${p.unit} a ${fmtKz(price)}.`,
          );
        orderEvent(
          d,
          o,
          farmer.id,
          `Contraproposta do agricultor: ${q} × ${p.unit} a ${fmtKz(price)}${vt}`,
          "negotiating",
          via,
        );
        notify(d, o.buyerId, {
          type: "order",
          title: "Contraproposta recebida",
          body: `${o.id}: ${q} × ${p.unit} a ${fmtKz(price)}.`,
          tone: "warning",
          link: linkFor(d, o.buyerId, "order", o.id),
        });
        if (!via && o.agentId)
          notify(d, o.agentId, {
            type: "order",
            title: "Contraproposta do agricultor",
            body: `${o.id}: ${q} × ${p.unit} a ${fmtKz(price)}.`,
            link: linkFor(d, o.agentId, "order", o.id),
          });
        break;
      }
      case "clarify":
        if (!payload.message?.trim()) fail("Escreva a pergunta para o comprador.");
        o.chatOpen = true;
        addMessage(
          d,
          o.conversationId,
          actor.id,
          payload.message.trim(),
          via ? farmer.id : undefined,
        );
        orderEvent(
          d,
          o,
          farmer.id,
          `Pedido de esclarecimento enviado ao comprador${vt}`,
          undefined,
          via,
          false,
        );
        notify(d, o.buyerId, {
          type: "chat",
          title: "Pedido de esclarecimento",
          body: `${o.id}: "${payload.message.trim().slice(0, 90)}"`,
          tone: "info",
          link: linkFor(d, o.buyerId, "chat", o.conversationId!),
        });
        break;
      case "reject":
        if (via && payload.channel)
          recordAgentContact(
            d,
            o,
            via,
            payload.channel,
            `Decisão do agricultor: rejeitar o pedido. ${payload.reason ?? ""}`,
          );
        o.cancelReason = payload.reason || "Rejeitado pelo agricultor";
        orderEvent(
          d,
          o,
          farmer.id,
          `Pedido rejeitado pelo agricultor${vt}: ${o.cancelReason}`,
          "cancelled",
          via,
        );
        cancelTransport(d, o, actor.id, "pedido rejeitado");
        notifyOrderParties(d, o, [actor.id], {
          title: "Pedido rejeitado",
          body: `${o.id}: ${o.cancelReason}`,
          tone: "danger",
        });
        notifyAdmins(d, {
          type: "order",
          title: "Pedido cancelado",
          body: `${o.id} rejeitado pelo agricultor ${farmer.id}.`,
          tone: "warning",
          link: `/admin/orders/${o.id}`,
        });
        break;
    }
  }, msgs[decision]);
}

export function buyerPropose(
  buyerId: string,
  orderId: string,
  quantity: number,
  unitPrice: number,
  note: string,
) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId) fail("Sem permissão.");
    if (!["accepted", "negotiating", "awaiting_confirmation", "awaiting_farmer"].includes(o.status))
      fail("Não é possível propor alterações nesta fase.");
    const p = mustProduct(d, o.productId);
    const s = stockOf(asDB(d), p as Product);
    if (quantity > s.available) fail(`Apenas ${s.available} ${p.unit} disponíveis.`);
    if (o.proposals.length >= d.settings.negotiation.maxRounds)
      fail(`Limite de ${d.settings.negotiation.maxRounds} rondas de negociação atingido.`);
    o.proposals.forEach((x) => x.status === "pending" && (x.status = "superseded"));
    o.proposals.push({
      id: nextId(d, "PRP"),
      by: buyerId,
      role: "buyer",
      quantity,
      unitPrice,
      note,
      at: now(),
      status: "pending",
    });
    orderConv(d, o);
    orderEvent(
      d,
      o,
      buyerId,
      `Proposta do comprador: ${quantity} × ${p.unit} a ${fmtKz(unitPrice)}`,
      o.status === "awaiting_farmer" ? "awaiting_farmer" : "negotiating",
    );
    notifyOrderParties(d, o, [buyerId], {
      title: "Nova proposta do comprador",
      body: `${o.id}: ${quantity} × ${p.unit} a ${fmtKz(unitPrice)}.`,
      tone: "warning",
    });
  }, "Proposta enviada.");
}

export function acceptFarmerProposal(buyerId: string, orderId: string, proposalId: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId) fail("Sem permissão.");
    const pr =
      o.proposals.find(
        (x) => x.id === proposalId && x.status === "pending" && x.role === "farmer",
      ) ?? fail("Proposta já não está pendente.");
    pr.status = "accepted";
    o.agreedQuantity = pr.quantity;
    o.agreedUnitPrice = pr.unitPrice;
    const p = mustProduct(d, o.productId);
    if (d.settings.negotiation.farmerFinalConfirmation) {
      orderEvent(
        d,
        o,
        buyerId,
        `Comprador aceitou a contraproposta (${pr.quantity} × ${p.unit} a ${fmtKz(pr.unitPrice)}). Aguarda confirmação final do agricultor.`,
        "awaiting_confirmation",
      );
      notifyOrderParties(d, o, [buyerId], {
        title: "Comprador aceitou a proposta",
        body: `${o.id}: confirme a venda para reservar a quantidade.`,
        tone: "warning",
      });
    } else {
      orderEvent(d, o, buyerId, "Comprador aceitou a contraproposta.", undefined);
      _confirmSale(d, o, buyerId);
    }
  }, "Proposta aceite.");
}

export function rejectProposal(
  actorId: string,
  orderId: string,
  proposalId: string,
  channel?: string,
) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    const pr =
      o.proposals.find((x) => x.id === proposalId && x.status === "pending") ??
      fail("Proposta já não está pendente.");
    let via: string | undefined;
    if (pr.role === "farmer") {
      if (o.buyerId !== actorId) fail("Sem permissão.");
    } else {
      via = decisionActor(d, actorId, o, channel).via;
    }
    pr.status = "rejected";
    orderEvent(
      d,
      o,
      pr.role === "farmer" ? actorId : o.farmerId,
      `Proposta rejeitada${viaText(d, via, channel)}. A negociação continua no chat.`,
      "accepted",
      via,
    );
    notifyOrderParties(d, o, [actorId], {
      title: "Proposta rejeitada",
      body: `${o.id}: a proposta foi rejeitada. Pode enviar novas condições.`,
      tone: "warning",
    });
  }, "Proposta rejeitada.");
}

export function cancelOrder(actorId: string, orderId: string, reason: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    const actor = mustUser(d, actorId);
    const beforePickup: OrderStatus[] = [
      ...PENDING_STATUSES,
      "confirmed",
      "awaiting_transport",
      "draft",
    ];
    if (actor.role === "buyer" && (o.buyerId !== actorId || !beforePickup.includes(o.status)))
      fail("O pedido já não pode ser cancelado pelo comprador. Abra uma disputa.");
    if (actor.role === "farmer" && (o.farmerId !== actorId || !beforePickup.includes(o.status)))
      fail("O pedido já não pode ser cancelado.");
    if (actor.role === "admin" && ["completed", "cancelled"].includes(o.status))
      fail("Pedido já encerrado.");
    if (!["buyer", "farmer", "admin"].includes(actor.role)) fail("Sem permissão para cancelar.");
    o.cancelReason = reason || "Sem motivo indicado";
    orderEvent(
      d,
      o,
      actorId,
      `Pedido cancelado por ${actor.name} (${ROLE_LABEL[actor.role].toLowerCase()}): ${o.cancelReason}. Reserva libertada.`,
      "cancelled",
    );
    cancelTransport(d, o, actorId, "pedido cancelado");
    if (o.paymentRef?.paidAt && o.payment !== "refunded") {
      cancelWallets(d, o, `pedido ${o.id} cancelado`);
      o.payment = "refunded";
      orderEvent(
        d,
        o,
        "system",
        "Pagamento devolvido ao comprador (simulado). Créditos pendentes anulados.",
      );
      log(d, actorId, "Financeiro: reembolso", `${o.id}: pagamento devolvido após cancelamento`, {
        orderId: o.id,
      });
    }
    notifyOrderParties(d, o, [actorId], {
      title: "Pedido cancelado",
      body: `${o.id}: ${o.cancelReason}`,
      tone: "danger",
    });
    if (actor.role !== "admin")
      notifyAdmins(d, {
        type: "order",
        title: "Pedido cancelado",
        body: `${o.id} cancelado por ${actor.name}: ${o.cancelReason}`,
        tone: "warning",
        link: `/admin/orders/${o.id}`,
      });
  }, "Pedido cancelado. A quantidade reservada foi libertada.");
}

function _pickup(d: D, o: Draft<Order>, actorId: string, via?: string, channel?: string) {
  const p = mustProduct(d, o.productId);
  if (o.transportMode === "own") {
    if (o.status !== "confirmed") fail("O pedido não está pronto para recolha.");
    orderEvent(
      d,
      o,
      actorId,
      `Produtos recolhidos pelo transporte próprio do comprador (${o.agreedQuantity} × ${p.unit})${viaText(d, via, channel)}`,
      "in_transit",
      via,
    );
    notifyOrderParties(d, o, [actorId], {
      title: "Produtos recolhidos",
      body: `${o.id}: ${o.agreedQuantity} × ${p.unit} entregues ao comprador. Falta confirmar a receção.`,
      tone: "info",
    });
    return;
  }
  const t = mustTransport(d, o.transportId!);
  if (t.status !== "at_origin") fail("O transportador ainda não registou a chegada à origem.");
  t.pickupAt = now();
  transportEvent(
    d,
    t,
    actorId,
    `Recolha confirmada: ${t.quantityLabel} entregues ao transportador${viaText(d, via, channel)}`,
    "picked_up",
  );
  orderEvent(
    d,
    o,
    actorId,
    `Produtos recolhidos (${o.agreedQuantity} × ${p.unit})${viaText(d, via, channel)}`,
    "in_transit",
    via,
  );
  notifyOrderParties(
    d,
    o,
    [actorId],
    {
      type: "transport",
      title: "Produtos recolhidos",
      body: `${o.id}: recolha confirmada em ${t.origin.label}.`,
      tone: "info",
    },
    true,
  );
}

export function confirmPickup(actorId: string, orderId: string, channel?: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    const actor = mustUser(d, actorId);
    let via: string | undefined;
    if (actor.role === "agent") via = decisionActor(d, actorId, o, channel).via;
    else if (actor.role === "farmer" && actor.id !== o.farmerId) fail("Sem permissão.");
    else if (actor.role === "buyer" && (o.buyerId !== actorId || o.transportMode !== "own"))
      fail("Sem permissão.");
    else if (
      actor.role === "transporter" &&
      d.transports.find((t) => t.id === o.transportId)?.transporterId !== actorId
    )
      fail("Sem permissão.");
    if (via && channel)
      recordAgentContact(d, o, via, channel, "Agricultor confirmou a entrega dos produtos.");
    _pickup(d, o, actorId, via, channel);
  }, "Recolha confirmada: produtos recolhidos.");
}

export interface ReceiptInput {
  quantity: number;
  condition: string;
  date: string;
  notes: string;
  proof: string;
  asAgreed: boolean;
  ratingFarmer?: number;
  ratingTransporter?: number;
  comment?: string;
}

function createTicketInternal(
  d: D,
  input: {
    userId: string;
    subject: string;
    category: TicketCategory;
    priority: Ticket["priority"];
    orderId?: string;
    productId?: string;
    reportedUserId?: string;
    message: string;
    by: string;
  },
) {
  const id = nextId(d, "TCK");
  const convId = ensureConv(
    d,
    [input.userId, "SUPPORT"],
    { type: "support", id },
    `Apoio AgroUpp · ${id}`,
  );
  addMessage(d, convId, input.by === input.userId ? input.userId : "SUPPORT", input.message);
  const assignee =
    input.category === "payment"
      ? "STF-03"
      : input.category === "transport"
        ? "STF-04"
        : input.category === "agent" || input.category === "order"
          ? "STF-05"
          : "STF-02";
  d.tickets.push({
    id,
    userId: input.userId,
    subject: input.subject,
    category: input.category,
    priority: input.priority,
    status: "open",
    assignee,
    orderId: input.orderId,
    productId: input.productId,
    reportedUserId: input.reportedUserId,
    conversationId: convId,
    notes: [],
    history: [{ at: now(), by: input.by, text: "Ticket aberto" }],
    createdAt: now(),
    updatedAt: now(),
  });
  log(d, input.by, "Ticket aberto", `${id}: ${input.subject}`, {
    ticketId: id,
    orderId: input.orderId,
    userId: input.userId,
  });
  notifyAdmins(d, {
    type: "support",
    title: input.category === "report" ? "Denúncia recebida" : "Novo ticket de apoio",
    body: `${id}: ${input.subject}`,
    tone: input.priority === "urgent" || input.priority === "high" ? "danger" : "info",
    link: `/admin/support/${id}`,
  });
  return id;
}

export function confirmReceipt(buyerId: string, orderId: string, r: ReceiptInput) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId) fail("Sem permissão.");
    const t = o.transportId ? d.transports.find((x) => x.id === o.transportId) : undefined;
    const ready =
      o.transportMode === "own"
        ? ["confirmed", "in_transit"].includes(o.status)
        : o.status === "delivered" && t?.status === "delivered";
    if (!ready)
      fail(
        o.transportMode === "own"
          ? "A receção só pode ser confirmada depois da confirmação da venda."
          : "Aguarde que o transportador confirme a entrega com fotografia no destino.",
      );
    if (!r.proof) fail("A fotografia da receção é obrigatória.");
    if (r.quantity < 0 || r.quantity > o.agreedQuantity)
      fail(`A quantidade recebida deve estar entre 0 e ${o.agreedQuantity}.`);
    const p = mustProduct(d, o.productId);
    if (o.transportMode === "own" && o.status === "confirmed")
      orderEvent(d, o, buyerId, "Produtos recolhidos pelo comprador na origem", "in_transit");
    o.delivery = {
      quantity: r.quantity,
      condition: r.condition,
      date: r.date,
      notes: r.notes,
      proof: r.proof,
      by: buyerId,
      at: now(),
    };
    o.rating = { farmer: r.ratingFarmer, transporter: r.ratingTransporter, comment: r.comment };
    if (t) {
      t.progress = 100;
      t.simRunning = false;
      transportEvent(
        d,
        t,
        buyerId,
        "Receção confirmada pelo comprador com fotografia — viagem concluída",
        "completed",
      );
    }
    const divergent = !r.asAgreed || r.quantity < o.agreedQuantity || r.condition === "Danificado";
    if (divergent) {
      const reason = `Divergência na receção: ${r.quantity} de ${o.agreedQuantity} × ${p.unit}, estado "${r.condition}"${r.asAgreed ? "" : ", mercadoria não conforme o acordado"}. ${r.notes}`;
      const ticketId = createTicketInternal(d, {
        userId: buyerId,
        subject: `Divergência na entrega ${o.id}`,
        category: "order",
        priority: "high",
        orderId: o.id,
        message: reason,
        by: buyerId,
      });
      o.dispute = { by: buyerId, reason, at: now(), ticketId };
      o.payment = "disputed";
      orderEvent(d, o, buyerId, `${reason} Pedido em disputa (${ticketId}).`, "disputed");
      notifyOrderParties(
        d,
        o,
        [buyerId],
        {
          title: "Entrega em disputa",
          body: `${o.id}: divergência registada pelo comprador. O apoio AgroUpp vai analisar. Os fundos continuam pendentes.`,
          tone: "danger",
        },
        true,
      );
      notifyAdmins(d, {
        type: "order",
        title: "Receção com divergência",
        body: `${o.id}: o comprador registou divergência com fotografia. Fundos retidos.`,
        tone: "danger",
        link: `/admin/orders/${o.id}`,
        actorId: buyerId,
      });
    } else {
      o.completedAt = now();
      orderEvent(
        d,
        o,
        buyerId,
        `Receção confirmada com fotografia: ${r.quantity} × ${p.unit} em estado "${r.condition}", conforme o acordado. Venda concluída.`,
        "completed",
      );
      notifyOrderParties(
        d,
        o,
        [buyerId],
        {
          title: "Receção confirmada com fotografia",
          body: `${o.id}: o comprador confirmou a receção de ${r.quantity} × ${p.unit}. Entrega concluída.`,
          tone: "success",
        },
        true,
      );
      notifyAdmins(d, {
        type: "order",
        title: "Entrega concluída",
        body: `${o.id}: receção confirmada pelo comprador com fotografia.`,
        tone: "success",
        link: `/admin/orders/${o.id}`,
        actorId: buyerId,
      });
      if (o.paymentRef?.paidAt) releaseWallets(d, o, buyerId);
      else
        orderEvent(
          d,
          o,
          "system",
          "Pagamento ainda não confirmado: os valores serão creditados nas carteiras após a confirmação do pagamento.",
        );
    }
  }, "Receção registada.");
}

export function openDispute(actorId: string, orderId: string, reason: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (![o.buyerId, o.farmerId].includes(actorId)) fail("Sem permissão.");
    if (["cancelled", "disputed", "draft"].includes(o.status))
      fail("Não é possível abrir disputa neste estado.");
    const ticketId = createTicketInternal(d, {
      userId: actorId,
      subject: `Disputa no pedido ${o.id}`,
      category: "order",
      priority: "high",
      orderId: o.id,
      message: reason,
      by: actorId,
    });
    o.dispute = { by: actorId, reason, at: now(), ticketId };
    o.payment = "disputed";
    orderEvent(d, o, actorId, `Disputa aberta: ${reason} (${ticketId})`, "disputed");
    notifyOrderParties(
      d,
      o,
      [actorId],
      { title: "Disputa aberta", body: `${o.id}: ${reason}`, tone: "danger" },
      true,
    );
  }, "Disputa aberta. O apoio AgroUpp foi notificado.");
}

export function resolveDispute(
  adminId: string,
  orderId: string,
  resolution: "complete" | "refund",
  note: string,
) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.status !== "disputed") fail("O pedido não está em disputa.");
    o.dispute = { ...(o.dispute ?? { by: adminId, reason: "", at: now() }), resolution: note };
    o.completedAt = now();
    const wasPaid = !!o.paymentRef?.paidAt;
    if (resolution === "refund") {
      cancelWallets(d, o, `disputa ${o.id} resolvida com reembolso`);
      o.payment = "refunded";
    } else
      o.payment = wasPaid
        ? o.paymentRef?.method === "proof"
          ? "manual_confirmed"
          : "paid"
        : "pending";
    const t = o.transportId ? d.transports.find((x) => x.id === o.transportId) : undefined;
    if (t && t.status !== "completed" && t.status !== "cancelled")
      transportEvent(d, t, adminId, "Viagem encerrada pela administração", "completed");
    orderEvent(
      d,
      o,
      adminId,
      `Disputa resolvida pela administração (${resolution === "refund" ? "reembolso ao comprador" : "entrega aceite"}): ${note}`,
      "completed",
    );
    if (resolution === "complete" && wasPaid) releaseWallets(d, o, adminId);
    log(
      d,
      adminId,
      "Financeiro: intervenção administrativa",
      `${o.id}: disputa resolvida (${resolution === "refund" ? "reembolso, créditos anulados" : "fundos libertados"}). Motivo: ${note}`,
      { orderId: o.id },
    );
    const ticket = d.tickets.find((x) => x.id === o.dispute?.ticketId);
    if (ticket) {
      ticket.status = "resolved";
      ticket.history.push({ at: now(), by: adminId, text: `Resolvido: ${note}` });
      ticket.updatedAt = now();
    }
    notifyOrderParties(
      d,
      o,
      [adminId],
      { title: "Disputa resolvida", body: `${o.id}: ${note}`, tone: "success" },
      true,
    );
  }, "Disputa resolvida.");
}

export function setPaymentStatus(
  adminId: string,
  orderId: string,
  status: Order["payment"],
  reason: string,
) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (!reason || reason.trim().length < 5)
      fail("Indique o motivo da alteração (mínimo 5 caracteres).");
    if (o.payment === status) fail("O pagamento já está neste estado.");
    const before = o.payment;
    if (status === "paid" || status === "manual_confirmed") {
      if (!o.paymentRef) {
        const f = orderFinance(asDB(d), o as Order);
        o.paymentRef = {
          entity: PAY_ENTITY,
          reference: paymentReferenceFor(o.id),
          amount: f.buyerTotal,
          createdAt: now(),
          expiresAt: now() + 3 * 86400_000,
        };
      }
      o.paymentRef.paidAt = o.paymentRef.paidAt ?? now();
      o.paymentRef.method = o.paymentRef.method ?? (status === "paid" ? "reference" : "proof");
      o.paymentRef.confirmedBy = adminId;
      o.payment = status;
      creditWallets(d, o);
    } else if (status === "refunded" || status === "pending" || status === "to_confirm") {
      cancelWallets(d, o, `pagamento ${PAYMENT_LABEL[status].toLowerCase()} pela administração`);
      if (o.paymentRef && status !== "to_confirm") o.paymentRef.paidAt = undefined;
      o.payment = status;
    } else o.payment = status;
    o.updatedAt = now();
    orderEvent(
      d,
      o,
      adminId,
      `Pagamento: ${PAYMENT_LABEL[before]} → ${PAYMENT_LABEL[status]} (administração: ${reason.trim()})`,
    );
    log(
      d,
      adminId,
      "Financeiro: intervenção administrativa",
      `${o.id}: estado de pagamento ${PAYMENT_LABEL[before]} → ${PAYMENT_LABEL[status]}. Motivo: ${reason.trim()}`,
      { orderId },
    );
    for (const id of [o.buyerId, o.farmerId, o.agentId])
      if (id)
        notify(d, id, {
          type: "payment",
          title: "Estado de pagamento atualizado",
          body: `${o.id}: ${PAYMENT_LABEL[status]}`,
          tone: "info",
          link: linkFor(d, id, "order", o.id),
          actorId: adminId,
        });
  }, "Estado de pagamento atualizado.");
}
const PAYMENT_LABEL: Record<string, string> = {
  to_confirm: "Por confirmar",
  pending: "Pendente",
  manual_confirmed: "Confirmado manualmente",
  paid: "Pago",
  disputed: "Em disputa",
  refunded: "Reembolsado",
};

export function rateOrder(
  buyerId: string,
  orderId: string,
  farmer?: number,
  transporter?: number,
  comment?: string,
) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId) fail("Sem permissão.");
    o.rating = { farmer, transporter, comment };
    log(d, buyerId, "Avaliação", `${o.id} avaliado pelo comprador`, { orderId });
  }, "Avaliação registada. Obrigado!");
}

// ---------------- Transport ----------------
function requesterCheck(d: D, actorId: string, t: Draft<Transport>) {
  const o = mustOrder(d, t.orderId);
  const actor = mustUser(d, actorId);
  if (actor.id === o.buyerId || actor.id === o.farmerId) return { o, actor };
  if (actor.role === "agent" && U(d, o.farmerId)?.farmer?.agentId === actor.id) return { o, actor };
  fail("Apenas o comprador, o agricultor ou o agente responsável podem gerir as propostas.");
}

function notifyRequesters(
  d: D,
  t: Draft<Transport>,
  exclude: string,
  title: string,
  body: string,
  tone: Notification["tone"] = "info",
) {
  const o = d.orders.find((x) => x.id === t.orderId);
  if (!o) return;
  for (const id of [o.buyerId, o.farmerId, o.agentId])
    if (id && id !== exclude)
      notify(d, id, { type: "transport", title, body, tone, link: linkFor(d, id, "order", o.id) });
}

export function submitOffer(
  trId: string,
  transportId: string,
  input: { amount: number; vehicle: string; pickupDate: string; note: string },
) {
  return act((d) => {
    const tr = mustUser(d, trId);
    const t = mustTransport(d, transportId);
    if (tr.role !== "transporter" || tr.status !== "active")
      fail("Conta de transportador inativa.");
    if (!tr.transporter?.available) fail("Ative a sua disponibilidade antes de enviar propostas.");
    if (t.status !== "open") fail("Esta solicitação já não aceita propostas.");
    if (t.offers.some((x) => x.transporterId === trId && ["pending", "agreed"].includes(x.status)))
      fail("Já enviou uma proposta. Continue a negociação na página de propostas.");
    if (tr.transporter.capacityKg < t.weightKg)
      fail(
        `A capacidade do seu veículo (${tr.transporter.capacityKg} kg) é inferior à carga (${t.weightKg} kg).`,
      );
    if (input.amount <= 0) fail("Indique um valor válido.");
    t.offers.push({
      id: nextId(d, "OFR"),
      transporterId: trId,
      amount: input.amount,
      vehicle: input.vehicle,
      pickupDate: input.pickupDate,
      note: input.note,
      lastBy: "transporter",
      status: "pending",
      history: [
        { by: trId, side: "transporter", amount: input.amount, note: input.note, at: now() },
      ],
      createdAt: now(),
    });
    t.updatedAt = now();
    const o = mustOrder(d, t.orderId);
    const conv = ensureConv(d, [o.buyerId, trId], { type: "transport", id: t.id });
    addMessage(
      d,
      conv,
      trId,
      `Proposta de transporte: ${fmtKz(input.amount)}. Recolha a ${input.pickupDate}. ${input.note}`.trim(),
    );
    log(d, trId, "Proposta de transporte", `${t.id}: ${tr.name} propôs ${fmtKz(input.amount)}`, {
      transportId: t.id,
      orderId: t.orderId,
    });
    addMessage(
      d,
      o.conversationId,
      "system",
      `Nova proposta de transporte: ${tr.name} (${trId}) — ${fmtKz(input.amount)}.`,
    );
    notifyRequesters(
      d,
      t,
      trId,
      "Nova proposta de transporte",
      `${o.id}: ${tr.name} propõe ${fmtKz(input.amount)} (${t.origin.label} → ${t.destination.label}).`,
    );
  }, "Proposta enviada.");
}

export function counterOffer(
  actorId: string,
  transportId: string,
  offerId: string,
  amount: number,
  note: string,
) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    const offer = t.offers.find((x) => x.id === offerId) ?? fail("Proposta não encontrada.");
    if (offer.status !== "pending" || t.status !== "open")
      fail("Esta proposta já não está em negociação.");
    const side: "transporter" | "requester" =
      actorId === offer.transporterId ? "transporter" : "requester";
    if (side === "requester") requesterCheck(d, actorId, t);
    if (offer.lastBy === side) fail("Aguarde a resposta da outra parte.");
    if (offer.history.length >= d.settings.negotiation.maxRounds * 2)
      fail("Limite de rondas de negociação atingido. Aceite ou rejeite a proposta.");
    if (amount <= 0) fail("Indique um valor válido.");
    offer.history.push({ by: actorId, side, amount, note, at: now() });
    offer.amount = amount;
    offer.lastBy = side;
    t.updatedAt = now();
    const actor = mustUser(d, actorId);
    log(
      d,
      actorId,
      "Contraproposta de transporte",
      `${t.id}: ${actor.name} propôs ${fmtKz(amount)}`,
      { transportId: t.id, orderId: t.orderId },
    );
    if (side === "requester")
      notify(d, offer.transporterId, {
        type: "transport",
        title: "Contraproposta recebida",
        body: `${t.id}: ${actor.name} propõe ${fmtKz(amount)}. ${note}`,
        tone: "warning",
        link: "/transporter/proposals",
      });
    else
      notifyRequesters(
        d,
        t,
        actorId,
        "Contraproposta do transportador",
        `${t.id}: ${actor.name} propõe ${fmtKz(amount)}. ${note}`,
        "warning",
      );
  }, "Contraproposta enviada.");
}

export function transporterAcceptCounter(trId: string, transportId: string, offerId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    const offer =
      t.offers.find((x) => x.id === offerId && x.transporterId === trId) ??
      fail("Proposta não encontrada.");
    if (offer.status !== "pending" || offer.lastBy !== "requester")
      fail("Não há contraproposta para aceitar.");
    offer.status = "agreed";
    offer.history.push({
      by: trId,
      side: "transporter",
      amount: offer.amount,
      note: "Valor aceite",
      at: now(),
    });
    log(d, trId, "Valor de transporte acordado", `${t.id}: ${fmtKz(offer.amount)} acordado`, {
      transportId: t.id,
    });
    notifyRequesters(
      d,
      t,
      trId,
      "Valor de transporte acordado",
      `${t.id}: ${U(d, trId)?.name} aceitou ${fmtKz(offer.amount)}. Selecione o transportador para avançar.`,
      "success",
    );
  }, "Valor aceite. Aguarde a seleção pelo comprador.");
}

export function selectOffer(actorId: string, transportId: string, offerId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    const { o, actor } = requesterCheck(d, actorId, t);
    if (t.status !== "open") fail("Esta solicitação já tem um transportador selecionado.");
    const offer = t.offers.find((x) => x.id === offerId) ?? fail("Proposta não encontrada.");
    if (
      !(offer.status === "agreed" || (offer.status === "pending" && offer.lastBy === "transporter"))
    )
      fail("Aguarde a resposta do transportador à sua contraproposta.");
    offer.status = "selected";
    for (const other of t.offers) {
      if (other.id !== offerId && ["pending", "agreed"].includes(other.status)) {
        other.status = "rejected";
        notify(d, other.transporterId, {
          type: "transport",
          title: "Proposta não selecionada",
          body: `${t.id}: foi selecionado outro transportador.`,
          tone: "warning",
          link: "/transporter/proposals",
        });
      }
    }
    t.transporterId = offer.transporterId;
    t.finalAmount = offer.amount;
    const tr = U(d, offer.transporterId)!;
    transportEvent(
      d,
      t,
      actorId,
      `${actor.name} selecionou ${tr.name} (${fmtKz(offer.amount)}). Aguarda confirmação do transportador.`,
      "awaiting_transporter",
    );
    orderEvent(
      d,
      o,
      actorId,
      `Transportador selecionado: ${tr.name} (${tr.id}) — ${fmtKz(offer.amount)}. Aguarda confirmação do transportador.`,
    );
    notify(d, offer.transporterId, {
      type: "transport",
      title: "Proposta aceite — confirme o transporte",
      body: `${t.id}: ${t.origin.label} → ${t.destination.label} por ${fmtKz(offer.amount)}.`,
      tone: "success",
      link: "/transporter/proposals",
    });
    notifyRequesters(
      d,
      t,
      actorId,
      "Transportador selecionado",
      `${o.id}: ${tr.name} (${fmtKz(offer.amount)}), aguarda confirmação.`,
    );
  }, "Transportador selecionado. Aguarda a confirmação dele.");
}

export function rejectOffer(actorId: string, transportId: string, offerId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    requesterCheck(d, actorId, t);
    const offer = t.offers.find((x) => x.id === offerId) ?? fail("Proposta não encontrada.");
    if (!["pending", "agreed"].includes(offer.status)) fail("Proposta já encerrada.");
    offer.status = "rejected";
    t.updatedAt = now();
    log(
      d,
      actorId,
      "Proposta de transporte rejeitada",
      `${t.id}: proposta de ${U(d, offer.transporterId)?.name} rejeitada`,
      { transportId: t.id },
    );
    notify(d, offer.transporterId, {
      type: "transport",
      title: "Proposta rejeitada",
      body: `${t.id}: a sua proposta de ${fmtKz(offer.amount)} foi rejeitada.`,
      tone: "warning",
      link: "/transporter/proposals",
    });
  }, "Proposta rejeitada.");
}

export function declineRequest(trId: string, transportId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (!t.declinedBy.includes(trId)) t.declinedBy.push(trId);
    log(d, trId, "Solicitação recusada", `${t.id} recusado pelo transportador ${trId}`, {
      transportId: t.id,
    });
  }, "Solicitação removida da sua lista.");
}

export function withdrawOffer(trId: string, transportId: string, offerId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    const offer =
      t.offers.find((x) => x.id === offerId && x.transporterId === trId) ??
      fail("Proposta não encontrada.");
    if (!["pending", "agreed", "selected"].includes(offer.status)) fail("Proposta já encerrada.");
    if (offer.status === "selected") {
      if (t.status !== "awaiting_transporter")
        fail("O transporte já foi confirmado. Contacte o apoio para cancelar.");
      t.transporterId = undefined;
      t.finalAmount = undefined;
      transportEvent(
        d,
        t,
        trId,
        `${U(d, trId)?.name} recusou a seleção. Solicitação reaberta.`,
        "open",
      );
      const o = mustOrder(d, t.orderId);
      orderEvent(
        d,
        o,
        trId,
        `O transportador ${U(d, trId)?.name} recusou o transporte. Solicitação reaberta a propostas.`,
      );
      notifyRequesters(
        d,
        t,
        trId,
        "Transportador recusou",
        `${t.id}: a solicitação voltou a estar aberta a propostas.`,
        "warning",
      );
    }
    offer.status = "withdrawn";
    log(d, trId, "Proposta retirada", `${t.id}: proposta retirada`, { transportId: t.id });
  }, "Proposta retirada.");
}

export function transporterConfirm(trId: string, transportId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (t.transporterId !== trId || t.status !== "awaiting_transporter")
      fail("Este transporte não aguarda a sua confirmação.");
    const o = mustOrder(d, t.orderId);
    const tr = U(d, trId)!;
    transportEvent(d, t, trId, "Transporte confirmado pelo transportador", "confirmed");
    orderEvent(
      d,
      o,
      trId,
      `Transporte confirmado: ${tr.name} — ${fmtKz(t.finalAmount ?? 0)} incluído no resumo do pedido.`,
    );
    // Shared trip conversation: buyer, farmer, agent and transporter
    const existing = d.conversations.find(
      (c) => c.context?.type === "transport" && c.context.id === t.id,
    );
    const participants = [o.buyerId, o.farmerId, ...(o.agentId ? [o.agentId] : []), trId];
    if (existing) existing.participants = [...new Set([...existing.participants, ...participants])];
    else ensureConv(d, participants, { type: "transport", id: t.id });
    const conv = d.conversations.find(
      (c) => c.context?.type === "transport" && c.context.id === t.id,
    );
    addMessage(
      d,
      conv?.id,
      "system",
      `Transporte ${t.id} confirmado. ${tr.name} · ${tr.transporter?.vehicleType} (${tr.transporter?.plate}). Recolha prevista: ${t.pickupDate}.`,
    );
    notifyRequesters(
      d,
      t,
      trId,
      "Transporte confirmado",
      `${o.id}: ${tr.name} confirmou o transporte (${fmtKz(t.finalAmount ?? 0)}). Recolha prevista a ${t.pickupDate}.`,
      "success",
    );
  }, "Transporte confirmado. Já pode iniciar a deslocação.");
}

const NEXT_STEP: Partial<Record<TransportStatus, TransportStatus>> = {
  confirmed: "to_origin",
  to_origin: "at_origin",
  picked_up: "started",
  started: "in_transit",
  in_transit: "arrived",
};

function addPing(t: Draft<Transport>) {
  const pos = pointAlong(t.route as [number, number][], t.progress);
  t.pings.push({
    at: now(),
    progress: Math.round(t.progress),
    lat: pos[0],
    lng: pos[1],
    label: nearestLabel(pos),
  });
  if (t.pings.length > 40) t.pings.splice(0, t.pings.length - 40);
}

function updateEta(t: Draft<Transport>) {
  const remaining = t.distanceKm * (1 - t.progress / 100);
  t.etaAt = now() + (remaining / 42) * 3600_000;
}

function _arrive(d: D, t: Draft<Transport>, by: string) {
  t.progress = 100;
  t.simRunning = false;
  addPing(t);
  t.etaAt = now();
  transportEvent(d, t, by, `Chegada ao destino: ${t.destination.label}`, "arrived");
  const o = mustOrder(d, t.orderId);
  addMessage(
    d,
    o.conversationId,
    "system",
    `O transportador chegou ao destino (${t.destination.label}).`,
  );
  notify(d, o.buyerId, {
    type: "transport",
    title: "Transportador chegou ao destino",
    body: `${o.id}: o transportador vai registar a entrega com fotografia. Depois confirme a receção.`,
    tone: "success",
    link: linkFor(d, o.buyerId, "order", o.id),
  });
  if (t.transporterId && by !== t.transporterId)
    notify(d, t.transporterId, {
      type: "transport",
      title: "Chegou ao destino",
      body: `${t.id}: confirme a entrega com a fotografia dos produtos entregues.`,
      tone: "warning",
      link: linkFor(d, t.transporterId, "transport", t.id),
    });
  for (const id of [o.farmerId, o.agentId])
    if (id)
      notify(d, id, {
        type: "transport",
        title: "Chegada ao destino",
        body: `${o.id}: o transportador chegou a ${t.destination.label}.`,
        tone: "info",
        link: linkFor(d, id, "transport", t.id),
      });
}

export function advanceTrip(actorId: string, transportId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (t.transporterId !== actorId)
      fail("Apenas o transportador atribuído pode atualizar a viagem.");
    const o = mustOrder(d, t.orderId);
    if (t.status === "at_origin") {
      _pickup(d, o, actorId);
      return;
    }
    if (t.status === "awaiting_transporter")
      fail("Confirme primeiro o transporte na página de propostas.");
    if (t.status === "arrived")
      fail("Para concluir, confirme a entrega com a fotografia dos produtos entregues.");
    const next = NEXT_STEP[t.status];
    if (!next) fail("Não há próxima etapa disponível.");
    switch (next) {
      case "to_origin":
        transportEvent(d, t, actorId, `A caminho da origem (${t.origin.label})`, "to_origin");
        orderEvent(d, o, actorId, "Transportador a caminho da origem", "pickup");
        notifyOrderParties(d, o, [actorId], {
          type: "transport",
          title: "Transportador a caminho",
          body: `${o.id}: a caminho de ${t.origin.label} para a recolha.`,
        });
        break;
      case "at_origin":
        transportEvent(d, t, actorId, `Chegou à origem (${t.origin.label})`, "at_origin");
        addMessage(
          d,
          o.conversationId,
          "system",
          `O transportador chegou a ${t.origin.label}. O agricultor deve confirmar a entrega dos produtos.`,
        );
        notifyOrderParties(d, o, [actorId], {
          type: "transport",
          title: "Transportador na origem",
          body: `${o.id}: confirme a entrega de ${t.quantityLabel} ao transportador.`,
          tone: "warning",
        });
        break;
      case "started":
        t.startedAt = now();
        t.progress = 0;
        addPing(t);
        updateEta(t);
        transportEvent(d, t, actorId, "Viagem iniciada", "started");
        addMessage(d, o.conversationId, "system", `Viagem iniciada para ${t.destination.label}.`);
        notifyOrderParties(d, o, [actorId], {
          type: "transport",
          title: "Viagem iniciada",
          body: `${o.id}: a caminho de ${t.destination.label}. Acompanhe no mapa.`,
        });
        break;
      case "in_transit":
        t.progress = Math.max(t.progress, 5);
        addPing(t);
        updateEta(t);
        transportEvent(d, t, actorId, "Em trânsito", "in_transit");
        break;
      case "arrived":
        _arrive(d, t, actorId);
        break;
    }
  });
}

export function stepProgress(actorId: string, transportId: string, delta: number) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (t.transporterId !== actorId)
      fail("Apenas o transportador atribuído pode atualizar a posição.");
    if (!["started", "in_transit"].includes(t.status))
      fail("Inicie a viagem para atualizar a posição.");
    t.progress = Math.min(100, t.progress + delta);
    if (t.status === "started") transportEvent(d, t, actorId, "Em trânsito", "in_transit");
    if (t.progress >= 100) _arrive(d, t, actorId);
    else {
      addPing(t);
      updateEta(t);
      t.updatedAt = now();
    }
  });
}

export function setSimulation(actorId: string, transportId: string, running: boolean) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (t.transporterId !== actorId)
      fail("Apenas o transportador atribuído pode controlar a simulação.");
    if (!["started", "in_transit"].includes(t.status))
      fail("Inicie a viagem para usar a simulação.");
    t.simRunning = running;
    if (running && t.status === "started")
      transportEvent(d, t, actorId, "Em trânsito", "in_transit");
    log(
      d,
      actorId,
      "Simulação GPS",
      `${t.id}: simulação ${running ? "iniciada/retomada" : "pausada"}`,
      { transportId: t.id },
    );
  });
}

export function simulateArrival(actorId: string, transportId: string) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (t.transporterId !== actorId) fail("Sem permissão.");
    if (!["started", "in_transit"].includes(t.status)) fail("A viagem não está em curso.");
    _arrive(d, t, actorId);
  });
}

export function simTick() {
  expireWithdrawals();
  const running = getDB().transports.filter(
    (t) => t.simRunning && ["started", "in_transit"].includes(t.status),
  );
  if (!running.length) return;
  update((d) => {
    for (const t of d.transports) {
      if (!t.simRunning || !["started", "in_transit"].includes(t.status)) continue;
      const before = t.progress;
      t.progress = Math.min(100, Math.round((t.progress + 1.5) * 10) / 10);
      if (t.status === "started") t.status = "in_transit";
      if (t.progress >= 100) _arrive(d, t, t.transporterId ?? "system");
      else {
        if (Math.floor(before / 10) !== Math.floor(t.progress / 10)) addPing(t);
        updateEta(t);
        t.updatedAt = now();
      }
    }
  });
}

// ---------------- Chat ----------------
export function openConversation(
  participants: string[],
  context?: DB["conversations"][number]["context"],
  title?: string,
): string {
  let id = "";
  update((d) => {
    id = ensureConv(d, participants, context, title);
  });
  return id;
}

export function openOrderConversation(orderId: string): string {
  let id = "";
  update((d) => {
    const o = d.orders.find((x) => x.id === orderId);
    if (o) id = orderConv(d, o);
  });
  return id;
}

export function attachmentLabel(a: Attachment) {
  if (a.kind === "image") return "Fotografia";
  if (a.kind === "audio")
    return `Mensagem de voz${a.duration ? ` (${Math.floor(a.duration / 60)}:${String(Math.round(a.duration % 60)).padStart(2, "0")})` : ""}`;
  return `Documento: ${a.name}`;
}

export function sendMessage(
  senderId: string,
  convId: string,
  text: string,
  relayFor?: string,
  attachment?: Attachment,
) {
  return act((d) => {
    const conv = d.conversations.find((c) => c.id === convId) ?? fail("Conversa não encontrada.");
    if (!conv.participants.includes(senderId)) fail("Não participa nesta conversa.");
    if (!text.trim() && !attachment) fail("Escreva uma mensagem.");
    if (attachment && attachment.data.length > 2_200_000)
      fail("O anexo é demasiado grande (máximo 1,5 MB).");
    const order =
      conv.context?.type === "order" ? d.orders.find((o) => o.id === conv.context!.id) : undefined;
    if (order && order.conversationId === convId && !order.chatOpen && senderId === order.buyerId)
      fail("O chat fica disponível quando o agricultor aceitar o pedido ou pedir esclarecimentos.");
    addMessage(d, convId, senderId, text.trim(), relayFor, attachment);
    const sender = senderId === "SUPPORT" ? "Apoio AgroUpp" : (U(d, senderId)?.name ?? senderId);
    const preview = attachment
      ? `${attachmentLabel(attachment)}${text.trim() ? ` · ${text.trim()}` : ""}`
      : text.trim();
    const title = attachment
      ? `${sender} enviou ${attachment.kind === "image" ? "uma fotografia" : attachment.kind === "audio" ? "uma mensagem de voz" : "um documento"}`
      : `Mensagem de ${sender}`;
    for (const pid of conv.participants) {
      if (pid === senderId) continue;
      if (pid === "SUPPORT") {
        notifyAdmins(d, {
          type: "support",
          title: attachment ? "Novo anexo no apoio" : "Nova mensagem de apoio",
          actorId: senderId,
          body: `${sender}: "${preview.slice(0, 80)}"`,
          link: conv.context ? `/admin/support/${conv.context.id}` : "/admin/support",
          key: `chat:${convId}`,
          tone: "info",
        });
        continue;
      }
      notify(d, pid, {
        type: "chat",
        title,
        body: preview.slice(0, 110),
        actorId: senderId === "SUPPORT" ? undefined : senderId,
        link: linkFor(d, pid, "chat", convId),
        key: `chat:${convId}`,
        tone: "info",
      });
    }
    if (conv.context?.type === "support") {
      const t = d.tickets.find((x) => x.id === conv.context!.id);
      if (t) {
        t.updatedAt = now();
        if (senderId !== "SUPPORT" && ["resolved", "closed"].includes(t.status)) {
          t.status = "open";
          t.history.push({ at: now(), by: senderId, text: "Reaberto pelo utilizador" });
        }
        if (senderId === "SUPPORT" && t.status === "open") {
          t.status = "in_progress";
          t.history.push({ at: now(), by: "SUPPORT", text: "Resposta enviada ao utilizador" });
        }
      }
    }
  });
}

export function deleteMessage(participantId: string, messageId: string) {
  return act((d) => {
    const m = d.messages.find((x) => x.id === messageId) ?? fail("Mensagem não encontrada.");
    if (m.senderId === "system") fail("As mensagens do sistema não podem ser apagadas.");
    if (m.senderId !== participantId) fail("Só pode apagar as mensagens que enviou.");
    if (m.deletedAt) return;
    const last = d.messages.filter((x) => x.conversationId === m.conversationId).at(-1);
    m.text = "";
    m.attachment = undefined;
    m.deletedAt = now();
    if (last?.id === m.id)
      for (const n of d.notifications)
        if (n.key === `chat:${m.conversationId}` && !n.read) n.body = "Esta mensagem foi apagada.";
  }, "Mensagem apagada.");
}

export function markConversationRead(readerId: string, convId: string) {
  const db = getDB();
  if (!db.messages.some((m) => m.conversationId === convId && !m.readBy.includes(readerId))) return;
  update((d) => {
    for (const m of d.messages)
      if (m.conversationId === convId && !m.readBy.includes(readerId)) m.readBy.push(readerId);
    for (const n of d.notifications)
      if (n.key === `chat:${convId}` && (n.userId === readerId || readerId === "SUPPORT"))
        n.read = true;
  });
}

// ---------------- Notifications ----------------
export function markNotificationRead(id: string) {
  update((d) => {
    const n = d.notifications.find((x) => x.id === id);
    if (n) n.read = true;
  });
}

export function markAllNotificationsRead(userId: string) {
  update((d) => {
    for (const n of d.notifications) if (n.userId === userId) n.read = true;
  });
}

export function toggleFavorite(buyerId: string, productId: string) {
  update((d) => {
    const list = d.favorites[buyerId] ?? (d.favorites[buyerId] = []);
    const i = list.indexOf(productId);
    if (i >= 0) list.splice(i, 1);
    else list.push(productId);
  });
}

// ---------------- Agent ----------------
export interface FarmerRegistration {
  name: string;
  phone: string;
  place: Place;
  idDocument?: string;
  photo?: string;
  farmLocation: string;
  farmArea: string;
  crops: string[];
  hasSmartphone: boolean;
  allowPublish: boolean;
  allowNegotiationRelay: boolean;
  allowPhoneShare: boolean;
  consentMethod: string;
}

function _registerFarmer(d: D, agentId: string, input: FarmerRegistration) {
  const agent = mustUser(d, agentId);
  if (agent.role !== "agent") fail("Apenas agentes podem registar agricultores.");
  if (agent.verification !== "verified") fail("A sua conta de agente ainda não foi aprovada.");
  const digits = input.phone.replace(/\D/g, "").slice(-9);
  if (digits.length >= 9 && d.users.some((u) => u.phone.replace(/\D/g, "").endsWith(digits)))
    fail(`Já existe uma conta com o telefone ${input.phone}.`);
  if (!input.consentMethod) fail("Registe a autorização do agricultor.");
  if (!input.photo) fail("A fotografia de perfil do agricultor é obrigatória.");
  const id = nextId(d, "AGR");
  d.users.push({
    id,
    role: "farmer",
    name: input.name.trim(),
    phone: input.phone,
    password: "demo1234",
    place: input.place,
    status: "active",
    verification: "pending",
    idDocument: input.idDocument,
    photo: input.photo,
    createdAt: now(),
    lastActiveAt: now(),
    sharePhone: input.allowPhoneShare,
    registeredBy: agentId,
    farmer: {
      accessType: "assisted",
      agentId,
      farmLocation: input.farmLocation,
      farmArea: input.farmArea,
      crops: input.crops,
      hasSmartphone: input.hasSmartphone,
      representation: {
        allowPublish: input.allowPublish,
        allowNegotiationRelay: input.allowNegotiationRelay,
        allowPhoneShare: input.allowPhoneShare,
        consentMethod: input.consentMethod,
        consentAt: now(),
      },
    },
  });
  log(
    d,
    agentId,
    "Agricultor registado por agente",
    `${input.name} (${id}) registado pelo agente ${agentId} — consentimento: ${input.consentMethod}`,
    { userId: id },
  );
  notifyAdmins(d, {
    type: "user",
    title: "Novo agricultor (assistido)",
    body: `${input.name} (${id}) registado por ${agent.name} (${agentId}). Verificação pendente.`,
    link: `/admin/users/${id}`,
    tone: "info",
  });
  unitActivity(d, agentId, `Registo do agricultor ${input.name} (${id})`);
  return id;
}

export function registerFarmer(agentId: string, input: FarmerRegistration) {
  return act((d) => _registerFarmer(d, agentId, input), "Agricultor registado.");
}

export function updateFarmerInfo(
  agentId: string,
  farmerId: string,
  patch: {
    phone?: string;
    place?: Place;
    farmLocation?: string;
    farmArea?: string;
    crops?: string[];
    hasSmartphone?: boolean;
  },
) {
  return act((d) => {
    const f = mustUser(d, farmerId);
    if (f.farmer?.agentId !== agentId) fail("Este agricultor não é representado por si.");
    if (patch.phone) f.phone = patch.phone;
    if (patch.place) f.place = patch.place;
    if (patch.farmLocation != null) f.farmer.farmLocation = patch.farmLocation;
    if (patch.farmArea != null) f.farmer.farmArea = patch.farmArea;
    if (patch.crops) f.farmer.crops = patch.crops;
    if (patch.hasSmartphone != null) f.farmer.hasSmartphone = patch.hasSmartphone;
    log(
      d,
      agentId,
      "Dados do agricultor atualizados",
      `${f.name} (${f.id}) atualizado pelo agente ${agentId}`,
      { userId: f.id },
    );
    notify(d, f.id, {
      type: "agent",
      title: "Dados atualizados pelo agente",
      body: "O seu agente atualizou informações do seu perfil.",
      tone: "info",
      link: "/farmer/profile",
    });
  }, "Dados do agricultor atualizados.");
}

export function recordContact(
  agentId: string,
  input: {
    orderId?: string;
    farmerId: string;
    channel: ContactAttempt["channel"];
    result: ContactAttempt["result"];
    note: string;
    target: "farmer" | "buyer";
  },
) {
  return act((d) => {
    const f = mustUser(d, input.farmerId);
    if (f.farmer?.agentId !== agentId) fail("Este agricultor não é representado por si.");
    const RESULT: Record<string, string> = {
      reached: "contactado",
      no_answer: "sem resposta",
      callback: "pediu para ligar mais tarde",
      unavailable: "indisponível",
      sent: "mensagem enviada",
    };
    if (input.orderId) {
      const o = mustOrder(d, input.orderId);
      o.contactAttempts.push({
        id: nextId(d, "CTA"),
        agentId,
        at: now(),
        channel: input.channel,
        result: input.result,
        target: input.target,
        note: input.note,
      });
      o.events.push({
        at: now(),
        by: agentId,
        text: `Tentativa de contacto (${CHANNEL_LABEL[input.channel]}): ${input.target === "farmer" ? "agricultor" : "comprador"} ${RESULT[input.result]}. ${input.note}`,
      });
      o.updatedAt = now();
    }
    log(
      d,
      agentId,
      "Contacto registado",
      `${CHANNEL_LABEL[input.channel]} com ${input.target === "farmer" ? f.name : "comprador"}: ${RESULT[input.result]}. ${input.note}`,
      { userId: f.id, orderId: input.orderId },
    );
  }, "Contacto registado.");
}

export function remindFarmer(agentId: string, orderId: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    const f = mustUser(d, o.farmerId);
    if (f.farmer?.agentId !== agentId) fail("Sem permissão.");
    notify(d, f.id, {
      type: "order",
      title: "Lembrete: pedido por responder",
      body: `${o.id} aguarda a sua resposta. Enviado por SMS e na aplicação pelo agente ${agentId}.`,
      tone: "warning",
      link: `/farmer/orders/${o.id}`,
    });
    o.contactAttempts.push({
      id: nextId(d, "CTA"),
      agentId,
      at: now(),
      channel: "sms",
      result: "sent",
      target: "farmer",
      note: "Lembrete enviado por SMS (simulado) e notificação na aplicação.",
    });
    o.updatedAt = now();
    log(d, agentId, "Lembrete enviado", `${o.id}: lembrete enviado ao agricultor ${f.id}`, {
      orderId,
      userId: f.id,
    });
  }, "Lembrete enviado ao agricultor (SMS simulado).");
}

export function informBuyer(agentId: string, orderId: string, text: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    const f = mustUser(d, o.farmerId);
    if (f.farmer?.agentId !== agentId) fail("Sem permissão.");
    if (!text.trim()) fail("Escreva a informação para o comprador.");
    const conv = ensureConv(
      d,
      [o.buyerId, agentId],
      { type: "order", id: o.id },
      "Contacto com agente",
    );
    addMessage(d, conv, agentId, text.trim(), f.id);
    o.contactAttempts.push({
      id: nextId(d, "CTA"),
      agentId,
      at: now(),
      channel: "notification",
      result: "sent",
      target: "buyer",
      note: text.trim(),
    });
    o.updatedAt = now();
    notify(d, o.buyerId, {
      type: "agent",
      title: `Atualização do agente ${agentId}`,
      body: `${o.id}: ${text.trim().slice(0, 100)}`,
      tone: "info",
      link: linkFor(d, o.buyerId, "chat", conv),
    });
    log(d, agentId, "Comprador informado", `${o.id}: agente informou o comprador`, { orderId });
  }, "Comprador informado.");
}

export function createRequest(
  farmerId: string,
  kind: "publish" | "visit" | "update",
  text: string,
) {
  return act((d) => {
    const f = mustUser(d, farmerId);
    const agentId = f.farmer?.agentId ?? fail("Não tem agente responsável atribuído.");
    const id = nextId(d, "REQ");
    d.requests.push({ id, farmerId, agentId, kind, text, at: now(), status: "open" });
    notify(d, agentId, {
      type: "agent",
      title:
        kind === "publish"
          ? "Pedido de publicação"
          : kind === "visit"
            ? "Pedido de visita"
            : "Pedido de atualização",
      body: `${f.name} (${f.id}): ${text}`,
      tone: "info",
      link: "/agent/dashboard",
    });
    log(d, farmerId, "Solicitação ao agente", `${f.name} → ${agentId}: ${text}`, {
      userId: farmerId,
    });
  }, "Pedido enviado ao seu agente.");
}

export function requestFarmerConfirmation(agentId: string, farmerId: string, text: string) {
  return act((d) => {
    const f = mustUser(d, farmerId);
    if (f.farmer?.agentId !== agentId) fail("Este agricultor não é representado por si.");
    if (!text.trim()) fail("Indique o que o agricultor deve confirmar.");
    notify(d, farmerId, {
      type: "agent",
      title: `Pedido de confirmação do agente ${agentId}`,
      body: `${text.trim()} (enviado também por SMS)`,
      tone: "warning",
      link: "/farmer/agent",
    });
    log(
      d,
      agentId,
      "Pedido de confirmação ao agricultor",
      `${f.name} (${f.id}): ${text.trim()} — SMS simulado para ${f.phone}`,
      { userId: farmerId },
    );
  }, "Pedido de confirmação enviado (SMS simulado e notificação).");
}

export function resolveRequest(agentId: string, requestId: string, status: "done" | "cancelled") {
  return act((d) => {
    const r =
      d.requests.find((x) => x.id === requestId && x.agentId === agentId) ??
      fail("Pedido não encontrado.");
    r.status = status;
    notify(d, r.farmerId, {
      type: "agent",
      title: status === "done" ? "Pedido tratado pelo agente" : "Pedido encerrado",
      body: r.text.slice(0, 100),
      tone: "info",
    });
    log(d, agentId, "Solicitação tratada", `${r.id}: ${status}`, { userId: r.farmerId });
  }, "Pedido atualizado.");
}

// ---------------- Offline device ----------------
function device(d: D, agentId: string) {
  return d.devices[agentId] ?? (d.devices[agentId] = emptyDevice(now()));
}

export function setDeviceOnline(agentId: string, online: boolean) {
  update((d) => {
    device(d, agentId).online = online;
  });
  toast(
    online
      ? "Ligação restabelecida. Sincronize os dados pendentes."
      : "Modo offline ativo. As operações ficam guardadas no dispositivo.",
    online ? "success" : "warning",
  );
}

export function setFailNextSync(agentId: string, v: boolean) {
  update((d) => {
    device(d, agentId).failNextSync = v;
  });
}

export function queueOffline(
  agentId: string,
  kind: "register_farmer" | "publish_product" | "update_product",
  label: string,
  payload: unknown,
) {
  let id = "";
  update((d) => {
    id = nextId(d, "OFF");
    device(d, agentId).queue.push({
      id,
      kind,
      label,
      payload,
      createdAt: now(),
      status: "pending",
      attempts: 0,
    });
  });
  toast("Guardado no dispositivo. Será enviado na próxima sincronização.", "warning");
  return id;
}

export function saveDraft(agentId: string, label: string, data: unknown, draftId?: string) {
  let id = draftId ?? "";
  update((d) => {
    const dev = device(d, agentId);
    if (draftId) {
      const x = dev.drafts.find((y) => y.id === draftId);
      if (x) {
        x.label = label;
        x.data = data;
        x.savedAt = now();
        return;
      }
    }
    id = `DRF-${now().toString(36).toUpperCase()}`;
    dev.drafts.push({ id, label, data, savedAt: now() });
  });
  toast("Rascunho guardado no dispositivo.");
  return id;
}

export function deleteDraftLocal(agentId: string, draftId: string) {
  update((d) => {
    const dev = device(d, agentId);
    dev.drafts = dev.drafts.filter((x) => x.id !== draftId);
  });
}

export function discardOffline(agentId: string, itemId: string) {
  update((d) => {
    const dev = device(d, agentId);
    dev.queue = dev.queue.filter((x) => x.id !== itemId);
  });
  toast("Item local descartado.", "info");
}

export function syncDevice(
  agentId: string,
  onlyItemId?: string,
): Result<{ synced: number; failed: number }> {
  const dev0 = getDB().devices[agentId];
  if (!dev0?.online) {
    toast("Sem ligação. Desative o modo offline para sincronizar.", "error");
    return { ok: false, error: "offline" };
  }
  let synced = 0;
  let failed = 0;
  update((d) => {
    const dev = device(d, agentId);
    const items = dev.queue.filter(
      (x) => x.status !== "synced" && (!onlyItemId || x.id === onlyItemId),
    );
    const idMap: Record<string, string> = {};
    for (const s of dev.queue)
      if (s.status === "synced" && s.payload?.tempId && s.resultId)
        idMap[s.payload.tempId] = s.resultId;
    if (dev.failNextSync) {
      for (const it of items) {
        it.status = "error";
        it.error = "Falha de rede: tempo de ligação esgotado";
        it.attempts++;
        failed++;
      }
      dev.failNextSync = false;
      dev.syncLog.unshift({
        at: now(),
        ok: false,
        text: `Falha de rede — ${failed} item(ns) por sincronizar`,
      });
      return;
    }
    for (const it of items) {
      it.attempts++;
      try {
        const snapshot = JSON.stringify({
          users: d.users.length,
          products: d.products.length,
          counters: d.counters,
        });
        void snapshot;
        if (it.kind === "register_farmer") {
          const id = _registerFarmer(d, agentId, it.payload.data);
          if (it.payload.tempId) idMap[it.payload.tempId] = id;
          it.resultId = id;
        } else if (it.kind === "publish_product") {
          let farmerId: string = it.payload.farmerId;
          if (farmerId.startsWith("TMP-")) {
            if (!idMap[farmerId])
              throw new ActionError("Depende do registo do agricultor, ainda por sincronizar.");
            farmerId = idMap[farmerId];
          }
          it.resultId = _publishProduct(
            d,
            agentId,
            farmerId,
            it.payload.data,
            it.payload.requestId,
          );
        } else if (it.kind === "update_product") {
          _updateProduct(d, agentId, it.payload.productId, it.payload.patch, it.label);
          it.resultId = it.payload.productId;
        }
        it.status = "synced";
        it.syncedAt = now();
        it.error = undefined;
        synced++;
      } catch (e) {
        if (!(e instanceof ActionError)) throw e;
        it.status = "error";
        it.error = e.message;
        failed++;
      }
    }
    dev.lastSyncAt = now();
    dev.syncLog.unshift({
      at: now(),
      ok: failed === 0,
      text: failed
        ? `${synced} sincronizado(s), ${failed} com erro`
        : synced
          ? `${synced} item(ns) sincronizado(s)`
          : "Sem dados pendentes",
    });
    dev.syncLog = dev.syncLog.slice(0, 20);
    log(
      d,
      agentId,
      "Sincronização",
      `Dispositivo do agente ${agentId}: ${synced} sincronizado(s), ${failed} erro(s)`,
      { userId: agentId },
    );
  });
  if (failed) toast(`${failed} item(ns) com erro. Reveja e tente novamente.`, "error");
  else toast(synced ? `${synced} item(ns) sincronizado(s).` : "Tudo sincronizado.");
  return { ok: true, value: { synced, failed } };
}

// ---------------- Admin ----------------
export function setUserStatus(
  adminId: string,
  userId: string,
  status: User["status"],
  reason = "",
) {
  return act(
    (d) => {
      const u = mustUser(d, userId);
      if (u.role === "admin") fail("Não é possível alterar contas administrativas aqui.");
      u.status = status;
      log(
        d,
        adminId,
        status === "suspended" ? "Conta suspensa" : "Conta reativada",
        `${u.name} (${u.id})${reason ? `: ${reason}` : ""}`,
        { userId },
      );
      notify(d, userId, {
        type: "system",
        title: status === "suspended" ? "Conta suspensa" : "Conta ativa",
        body:
          status === "suspended"
            ? `A sua conta foi suspensa. ${reason}`
            : "A sua conta está ativa.",
        tone: status === "suspended" ? "danger" : "success",
      });
    },
    status === "suspended" ? "Conta suspensa." : "Conta reativada.",
  );
}

export function setVerification(adminId: string, userId: string, v: "verified" | "rejected") {
  return act(
    (d) => {
      const u = mustUser(d, userId);
      u.verification = v;
      if (v === "verified" && u.status === "pending") u.status = "active";
      log(
        d,
        adminId,
        v === "verified" ? "Verificação aprovada" : "Verificação rejeitada",
        `${u.name} (${u.id})`,
        { userId },
      );
      notify(d, userId, {
        type: "system",
        title: v === "verified" ? "Conta verificada" : "Verificação rejeitada",
        body:
          v === "verified"
            ? "A sua identidade foi verificada pela equipa AgroUpp."
            : "Não foi possível verificar os seus documentos. Contacte o apoio.",
        tone: v === "verified" ? "success" : "danger",
      });
      if (u.registeredBy)
        notify(d, u.registeredBy, {
          type: "user",
          title: v === "verified" ? "Agricultor verificado" : "Verificação rejeitada",
          body: `${u.name} (${u.id})`,
          tone: v === "verified" ? "success" : "warning",
          link: `/agent/farmers/${u.id}`,
        });
    },
    v === "verified" ? "Verificação aprovada." : "Verificação rejeitada.",
  );
}

export function updateUserAdmin(adminId: string, userId: string, patch: Partial<User>) {
  return act((d) => {
    const u = mustUser(d, userId);
    Object.assign(u, patch);
    log(d, adminId, "Dados administrativos editados", `${u.name} (${u.id})`, { userId });
  }, "Informações atualizadas.");
}

export function createAgent(
  adminId: string,
  input: {
    name: string;
    phone: string;
    email?: string;
    place: Place;
    zone: string;
    unitId?: string;
    idDocument?: string;
    photo?: string;
  },
) {
  return act((d) => {
    if (phoneTaken(input.phone)) fail("Já existe uma conta com este telefone.");
    if (!input.photo) fail("A fotografia de perfil do agente é obrigatória.");
    const id = nextId(d, "AG");
    d.users.push({
      id,
      role: "agent",
      name: input.name,
      phone: input.phone,
      email: input.email,
      password: "demo1234",
      place: input.place,
      status: "active",
      verification: "verified",
      idDocument: input.idDocument,
      photo: input.photo,
      createdAt: now(),
      lastActiveAt: now(),
      sharePhone: true,
      agent: { zone: input.zone, unitId: input.unitId },
    });
    d.devices[id] = emptyDevice(now());
    if (input.unitId) {
      const unit = d.units.find((x) => x.id === input.unitId);
      if (unit) unit.agentId = id;
    }
    log(d, adminId, "Agente criado", `${input.name} (${id}) — ${input.zone}`, {
      userId: id,
      unitId: input.unitId,
    });
    return id;
  }, "Agente criado. Palavra-passe inicial: demo1234");
}

export function assignAgent(adminId: string, agentId: string, zone: string, unitId?: string) {
  return act((d) => {
    const a = mustUser(d, agentId);
    if (!a.agent) fail("Utilizador não é agente.");
    const previous = a.agent.unitId;
    a.agent.zone = zone;
    a.agent.unitId = unitId;
    for (const unit of d.units) {
      if (unit.agentId === agentId && unit.id !== unitId) unit.agentId = undefined;
      if (unit.id === unitId) unit.agentId = agentId;
    }
    log(
      d,
      adminId,
      "Agente atribuído",
      `${a.name} (${a.id}) → zona "${zone}"${unitId ? `, unidade ${unitId}` : ""}${previous && previous !== unitId ? ` (antes ${previous})` : ""}`,
      { userId: agentId, unitId },
    );
    notify(d, agentId, {
      type: "system",
      title: "Zona de atuação atualizada",
      body: `Zona: ${zone}${unitId ? ` · Unidade ${unitId}` : ""}`,
      tone: "info",
    });
  }, "Atribuição guardada.");
}

export function reassignFarmer(adminId: string, farmerId: string, agentId: string | null) {
  return act((d) => {
    const f = mustUser(d, farmerId);
    if (!f.farmer) fail("Utilizador não é agricultor.");
    const prev = f.farmer.agentId;
    if (agentId) {
      f.farmer.accessType = "assisted";
      f.farmer.agentId = agentId;
      notify(d, agentId, {
        type: "agent",
        title: "Novo agricultor atribuído",
        body: `${f.name} (${f.id}) foi atribuído a si.`,
        tone: "info",
        link: `/agent/farmers/${f.id}`,
      });
    } else {
      f.farmer.accessType = "autonomous";
      f.farmer.agentId = undefined;
    }
    if (prev && prev !== agentId)
      notify(d, prev, {
        type: "agent",
        title: "Agricultor reatribuído",
        body: `${f.name} (${f.id}) deixou de estar atribuído a si.`,
        tone: "warning",
      });
    log(
      d,
      adminId,
      "Agente responsável alterado",
      `${f.name} (${f.id}): ${prev ?? "sem agente"} → ${agentId ?? "autónomo"}`,
      { userId: farmerId },
    );
  }, "Agente responsável atualizado.");
}

export function saveUnit(
  adminId: string,
  input: Omit<Unit, "id" | "activity" | "lastActivityAt"> & { id?: string },
) {
  return act((d) => {
    if (input.id) {
      const unit = d.units.find((x) => x.id === input.id) ?? fail("Unidade não encontrada.");
      Object.assign(unit, input);
      unit.activity.unshift({ at: now(), text: "Dados da unidade atualizados pela administração" });
      log(d, adminId, "Unidade atualizada", `${unit.name} (${unit.id})`, { unitId: unit.id });
      return unit.id;
    }
    const id = nextId(d, "UNI", 4);
    d.units.push({
      ...input,
      id,
      activity: [{ at: now(), text: "Unidade registada" }],
      lastActivityAt: now(),
    });
    if (input.agentId) {
      const a = U(d, input.agentId);
      if (a?.agent) a.agent.unitId = id;
    }
    log(d, adminId, "Unidade criada", `${input.name} (${id})`, { unitId: id });
    return id;
  }, "Unidade guardada.");
}

export function setUnitStatus(adminId: string, unitId: string, status: UnitStatus, note: string) {
  return act((d) => {
    const unit = d.units.find((x) => x.id === unitId) ?? fail("Unidade não encontrada.");
    unit.status = status;
    unit.activity.unshift({
      at: now(),
      text: `Estado alterado: ${status}${note ? ` — ${note}` : ""}`,
    });
    unit.lastActivityAt = now();
    log(d, adminId, "Estado de unidade", `${unit.name}: ${status}`, { unitId });
    if (unit.agentId)
      notify(d, unit.agentId, {
        type: "system",
        title: "Estado da unidade alterado",
        body: `${unit.name}: ${status}`,
        tone: "info",
      });
  }, "Estado da unidade atualizado.");
}

export function createTicket(
  actorId: string,
  input: {
    userId: string;
    subject: string;
    category: TicketCategory;
    priority: Ticket["priority"];
    orderId?: string;
    productId?: string;
    message: string;
  },
) {
  return act((d) => {
    const id = createTicketInternal(d, { ...input, by: actorId });
    if (actorId !== input.userId)
      notify(d, input.userId, {
        type: "support",
        title: "Ticket de apoio aberto",
        body: `${id}: ${input.subject}`,
        tone: "info",
        link: linkFor(d, input.userId, "ticket", id),
      });
    return id;
  }, "Ticket de apoio criado.");
}

export function updateTicket(
  adminId: string,
  ticketId: string,
  patch: Partial<Pick<Ticket, "status" | "priority" | "category" | "assignee">>,
  note?: string,
) {
  const STATUS: Record<string, string> = {
    open: "Aberto",
    in_progress: "Em tratamento",
    forwarded: "Encaminhado",
    resolved: "Resolvido",
    closed: "Encerrado",
  };
  return act((d) => {
    const t = d.tickets.find((x) => x.id === ticketId) ?? fail("Ticket não encontrado.");
    const parts: string[] = [];
    if (patch.status && patch.status !== t.status) parts.push(`estado → ${STATUS[patch.status]}`);
    if (patch.priority && patch.priority !== t.priority)
      parts.push(`prioridade → ${patch.priority}`);
    if (patch.category && patch.category !== t.category)
      parts.push(`categoria → ${patch.category}`);
    if (patch.assignee && patch.assignee !== t.assignee)
      parts.push(
        `encaminhado para ${d.settings.staff.find((s) => s.id === patch.assignee)?.name ?? patch.assignee}`,
      );
    Object.assign(t, patch);
    t.updatedAt = now();
    const text = `${parts.join(", ")}${note ? ` — ${note}` : ""}`;
    if (text) t.history.push({ at: now(), by: adminId, text });
    log(d, adminId, "Ticket atualizado", `${t.id}: ${text}`, { ticketId: t.id });
    if (patch.status === "resolved" || patch.status === "closed") {
      addMessage(
        d,
        t.conversationId,
        "system",
        `Ticket ${STATUS[patch.status].toLowerCase()} pela equipa AgroUpp.${note ? ` ${note}` : ""}`,
      );
      notify(d, t.userId, {
        type: "support",
        title: `Ticket ${STATUS[patch.status].toLowerCase()}`,
        body: `${t.id}: ${t.subject}`,
        tone: "success",
        link: linkFor(d, t.userId, "ticket", t.id),
      });
    }
  }, "Ticket atualizado.");
}

export function addTicketNote(adminId: string, ticketId: string, text: string) {
  return act((d) => {
    const t = d.tickets.find((x) => x.id === ticketId) ?? fail("Ticket não encontrado.");
    t.notes.push({ by: adminId, text, at: now() });
    t.updatedAt = now();
  }, "Nota interna adicionada.");
}

export function updateSettings(adminId: string, patch: Partial<Settings>, summary: string) {
  return act((d) => {
    Object.assign(d.settings, patch);
    log(d, adminId, "Configurações alteradas", summary);
  }, "Configurações guardadas.");
}

export function addExpense(
  adminId: string,
  e: { category: string; description: string; amount: number; unitId?: string },
) {
  return act((d) => {
    if (e.amount <= 0) fail("Indique um valor válido.");
    const id = nextId(d, "EXP", 4);
    d.expenses.push({ id, at: now(), ...e });
    log(d, adminId, "Despesa registada", `${id}: ${e.description} — ${fmtKz(e.amount)}`, {
      unitId: e.unitId,
    });
  }, "Despesa registada.");
}

export function setTransporterAvailability(
  trId: string,
  patch: Partial<NonNullable<User["transporter"]>>,
) {
  return act((d) => {
    const u = mustUser(d, trId);
    if (!u.transporter) fail("Perfil inválido.");
    Object.assign(u.transporter, patch);
    log(
      d,
      trId,
      "Disponibilidade atualizada",
      `${u.name}: ${u.transporter.available ? "disponível" : "indisponível"}`,
      { userId: trId },
    );
  }, "Disponibilidade atualizada.");
}

export const isActiveOrder = (o: Order) => ACTIVE_ORDER_STATUSES.includes(o.status);

// ---------------- Wallet ledger (simulated) ----------------
const DAY = 86400_000;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function walletLink(d: D, userId: string, withdrawalId = "") {
  return linkFor(d, userId, "wallet", withdrawalId);
}

// Credits the farmer (net of fees) and the transporter for a paid order. Idempotent.
function creditWallets(d: D, o: Draft<Order>) {
  if (
    d.walletTx.some(
      (x) => x.orderId === o.id && x.type !== "adjustment" && x.status !== "cancelled",
    )
  )
    return;
  const f = orderFinance(asDB(d), o as Order);
  const t = o.transportId ? d.transports.find((x) => x.id === o.transportId) : undefined;
  const p = mustProduct(d, o.productId);
  const released = o.status === "completed";
  const at = now();
  const entries: {
    userId: string;
    type: "sale" | "transport";
    amount: number;
    gross: number;
    deductions: { label: string; amount: number }[];
    description: string;
    transportId?: string;
  }[] = [
    {
      userId: o.farmerId,
      type: "sale",
      amount: f.farmerNet,
      gross: f.productValue,
      deductions: [
        ...(f.farmerService
          ? [
              {
                label: `Taxa de serviço AgroUpp (${f.fees.saleCommissionPct}%)`,
                amount: f.farmerService,
              },
            ]
          : []),
        ...(f.farmerTransport
          ? [{ label: "Transporte (parte do agricultor)", amount: f.farmerTransport }]
          : []),
      ],
      description: `Venda ${o.id} — ${o.agreedQuantity} × ${p.unit} de ${p.name}`,
    },
  ];
  if (t?.transporterId && f.transportValue > 0)
    entries.push({
      userId: t.transporterId,
      type: "transport",
      amount: f.transporterNet,
      gross: f.transportValue,
      deductions: [
        {
          label: `Taxa de intermediação AgroUpp (${f.fees.transportFeePct}%)`,
          amount: f.transportFee,
        },
      ],
      description: `Transporte ${t.id} — ${t.origin.label} → ${t.destination.label}`,
      transportId: t.id,
    });
  for (const e of entries) {
    const id = nextId(d, "WTX");
    d.walletTx.push({
      id,
      ...e,
      status: released ? "available" : "pending",
      orderId: o.id,
      createdAt: at,
      releasedAt: released ? at : undefined,
    });
    notify(d, e.userId, {
      type: "payment",
      title: released ? "Saldo disponível" : "Pagamento confirmado · saldo pendente",
      body: released
        ? `${o.id}: ${fmtKz(e.amount)} disponíveis na carteira.`
        : `${o.id}: ${fmtKz(e.amount)} ficam pendentes até o comprador confirmar a receção.`,
      tone: released ? "success" : "info",
      link: walletLink(d, e.userId),
    });
  }
  const farmer = U(d, o.farmerId);
  if (farmer?.farmer?.agentId)
    notify(d, farmer.farmer.agentId, {
      type: "payment",
      title: "Pagamento confirmado",
      body: `${o.id}: ${fmtKz(f.farmerNet)} creditados na carteira de ${farmer.name} (${released ? "disponível" : "pendente"}).`,
      tone: "info",
      link: `/agent/farmers/${farmer.id}`,
    });
}

// Pending credits become available (only after the buyer confirms receipt or a dispute is closed).
function releaseWallets(d: D, o: Draft<Order>, by: string) {
  const list = d.walletTx.filter((x) => x.orderId === o.id && x.status === "pending");
  for (const tx of list) {
    tx.status = "available";
    tx.releasedAt = now();
    notify(d, tx.userId, {
      type: "payment",
      title: "Saldo disponível",
      body: `${o.id}: ${fmtKz(tx.amount)} passaram para o saldo disponível. Já pode levantar.`,
      tone: "success",
      link: walletLink(d, tx.userId),
    });
  }
  if (list.length) {
    orderEvent(
      d,
      o,
      "system",
      `Fundos libertados: ${list.map((x) => `${U(d, x.userId)?.name} ${fmtKz(x.amount)}`).join(" · ")}.`,
    );
    log(
      d,
      by,
      "Financeiro: fundos libertados",
      `${o.id}: ${list.length} crédito(s) passaram a disponível`,
      { orderId: o.id },
    );
  }
}

function cancelWallets(d: D, o: Draft<Order>, reason: string) {
  const list = d.walletTx.filter(
    (x) => x.orderId === o.id && x.type !== "adjustment" && x.status !== "cancelled",
  );
  if (list.some((x) => x.status === "available"))
    fail(
      "Os fundos deste pedido já foram libertados. Use um ajuste de saldo com motivo registado.",
    );
  for (const tx of list) {
    tx.status = "cancelled";
    tx.cancelledAt = now();
    tx.reason = reason;
    notify(d, tx.userId, {
      type: "payment",
      title: "Crédito pendente anulado",
      body: `${o.id}: ${fmtKz(tx.amount)} anulados (${reason}).`,
      tone: "warning",
      link: walletLink(d, tx.userId),
    });
  }
}

// ---------------- Payments by reference (simulated) ----------------
export function generatePaymentReference(actorId: string, orderId: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    const actor = mustUser(d, actorId);
    if (actor.id !== o.buyerId && actor.role !== "admin")
      fail("Apenas o comprador pode gerar a referência.");
    if (o.paymentRef?.paidAt || isPaymentConfirmed(o as Order))
      fail("O pagamento deste pedido já foi confirmado.");
    if (o.status === "cancelled" || o.payment === "refunded") fail("O pedido foi cancelado.");
    if (!paymentReady(asDB(d), o as Order))
      fail(
        o.transportMode === "agroupp"
          ? "A referência fica disponível quando o transportador confirmar o transporte (valor final definido)."
          : "A referência fica disponível depois de o agricultor confirmar a venda.",
      );
    const f = orderFinance(asDB(d), o as Order);
    const valid =
      o.paymentRef && o.paymentRef.amount === f.buyerTotal && o.paymentRef.expiresAt > now();
    if (valid) return;
    o.paymentRef = {
      entity: PAY_ENTITY,
      reference: paymentReferenceFor(o.id),
      amount: f.buyerTotal,
      createdAt: now(),
      expiresAt: now() + 3 * DAY,
    };
    if (o.payment !== "disputed") o.payment = "pending";
    orderEvent(
      d,
      o,
      actorId,
      `Referência de pagamento gerada: entidade ${PAY_ENTITY}, referência ${o.paymentRef.reference}, ${fmtKz(f.buyerTotal)}.`,
      undefined,
      undefined,
      false,
    );
    log(
      d,
      actorId,
      "Financeiro: referência gerada",
      `${o.id}: referência ${o.paymentRef.reference} · ${fmtKz(f.buyerTotal)}`,
      { orderId: o.id },
    );
    notify(d, o.buyerId, {
      type: "payment",
      title: "Referência de pagamento",
      body: `${o.id}: entidade ${PAY_ENTITY} · referência ${o.paymentRef.reference} · ${fmtKz(f.buyerTotal)}.`,
      tone: "info",
      link: linkFor(d, o.buyerId, "order", o.id),
    });
  }, "Referência de pagamento gerada.");
}

function _markPaid(d: D, o: Draft<Order>, by: string, method: "reference" | "proof") {
  o.paymentRef!.paidAt = now();
  o.paymentRef!.method = method;
  o.paymentRef!.confirmedBy = by;
  if (o.payment !== "disputed") o.payment = method === "reference" ? "paid" : "manual_confirmed";
  o.updatedAt = now();
  creditWallets(d, o);
  notifyOrderParties(d, o, [], {
    type: "payment",
    title: "Pagamento confirmado",
    body: `${o.id}: ${fmtKz(o.paymentRef!.amount)} recebidos pela AgroUpp. Os valores ficam pendentes até à confirmação de receção.`,
    tone: "success",
  });
  notifyAdmins(d, {
    type: "payment",
    title: "Pagamento confirmado",
    body: `${o.id}: ${fmtKz(o.paymentRef!.amount)} (${method === "reference" ? "referência" : "comprovativo validado"}).`,
    tone: "success",
    link: `/admin/wallets?tab=payments&order=${o.id}`,
  });
}

export function simulateReferencePayment(buyerId: string, orderId: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId) fail("Sem permissão.");
    if (!o.paymentRef) fail("Gere primeiro a referência de pagamento.");
    if (o.paymentRef.paidAt) fail("Pagamento já confirmado.");
    if (o.paymentRef.expiresAt < now()) fail("A referência expirou. Gere uma nova referência.");
    if (o.status === "cancelled") fail("O pedido foi cancelado.");
    orderEvent(
      d,
      o,
      buyerId,
      `Pagamento por referência recebido (simulado): ${fmtKz(o.paymentRef.amount)}.`,
      undefined,
      undefined,
      false,
    );
    log(
      d,
      buyerId,
      "Financeiro: pagamento recebido",
      `${o.id}: ${fmtKz(o.paymentRef.amount)} por referência ${o.paymentRef.reference}`,
      { orderId: o.id },
    );
    _markPaid(d, o, "system", "reference");
  }, "Pagamento confirmado (simulação).");
}

export function uploadPaymentProof(
  buyerId: string,
  orderId: string,
  proof: { name: string; mime: string; data: string },
) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (o.buyerId !== buyerId) fail("Sem permissão.");
    if (!o.paymentRef) fail("Gere primeiro a referência de pagamento.");
    if (o.paymentRef.paidAt) fail("Pagamento já confirmado.");
    if (!proof.data) fail("Anexe o comprovativo.");
    o.paymentRef.proof = { ...proof, at: now() };
    o.paymentRef.rejectedReason = undefined;
    if (o.payment !== "disputed") o.payment = "to_confirm";
    orderEvent(
      d,
      o,
      buyerId,
      `Comprovativo de pagamento enviado (${proof.name}). Aguarda validação da AgroUpp.`,
      undefined,
      undefined,
      false,
    );
    log(d, buyerId, "Financeiro: comprovativo enviado", `${o.id}: ${proof.name}`, {
      orderId: o.id,
    });
    notifyAdmins(d, {
      type: "payment",
      title: "Comprovativo para validar",
      body: `${o.id}: ${fmtKz(o.paymentRef.amount)} — ${proof.name}`,
      tone: "warning",
      link: `/admin/wallets?tab=payments&order=${o.id}`,
      actorId: buyerId,
    });
  }, "Comprovativo enviado. A AgroUpp vai validar o pagamento.");
}

export function adminConfirmPayment(adminId: string, orderId: string, note: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (!o.paymentRef) fail("O pedido não tem referência de pagamento.");
    if (o.paymentRef.paidAt) fail("Pagamento já confirmado.");
    if (!note.trim()) fail("Indique a nota de validação.");
    orderEvent(
      d,
      o,
      adminId,
      `Pagamento validado pela AgroUpp (${note.trim()}).`,
      undefined,
      undefined,
      false,
    );
    log(
      d,
      adminId,
      "Financeiro: pagamento validado",
      `${o.id}: ${fmtKz(o.paymentRef.amount)}. ${note.trim()}`,
      { orderId: o.id },
    );
    _markPaid(d, o, adminId, o.paymentRef.proof ? "proof" : "reference");
  }, "Pagamento validado. Créditos registados nas carteiras.");
}

export function adminRejectPaymentProof(adminId: string, orderId: string, reason: string) {
  return act((d) => {
    const o = mustOrder(d, orderId);
    if (!o.paymentRef?.proof || o.paymentRef.paidAt) fail("Não há comprovativo por validar.");
    if (reason.trim().length < 5) fail("Indique o motivo da rejeição.");
    o.paymentRef.rejectedReason = reason.trim();
    if (o.payment === "to_confirm") o.payment = "pending";
    orderEvent(
      d,
      o,
      adminId,
      `Comprovativo rejeitado: ${reason.trim()}`,
      undefined,
      undefined,
      false,
    );
    log(d, adminId, "Financeiro: comprovativo rejeitado", `${o.id}: ${reason.trim()}`, {
      orderId: o.id,
    });
    notify(d, o.buyerId, {
      type: "payment",
      title: "Comprovativo rejeitado",
      body: `${o.id}: ${reason.trim()}. Pague pela referência ou envie novo comprovativo.`,
      tone: "danger",
      link: linkFor(d, o.buyerId, "order", o.id),
      actorId: adminId,
    });
  }, "Comprovativo rejeitado.");
}

// ---------------- Delivery evidence ----------------
export function confirmDelivery(
  trId: string,
  transportId: string,
  evidence: { photo: string; note?: string },
) {
  return act((d) => {
    const t = mustTransport(d, transportId);
    if (t.transporterId !== trId)
      fail("Apenas o transportador atribuído pode confirmar a entrega.");
    if (t.status !== "arrived") fail("Registe primeiro a chegada ao destino.");
    if (!evidence.photo) fail("A fotografia da entrega é obrigatória.");
    const o = mustOrder(d, t.orderId);
    t.deliveryEvidence = {
      photo: evidence.photo,
      at: now(),
      by: trId,
      note: evidence.note?.trim() || undefined,
    };
    transportEvent(
      d,
      t,
      trId,
      "Entrega confirmada pelo transportador com evidência fotográfica",
      "delivered",
    );
    orderEvent(
      d,
      o,
      trId,
      `Produtos entregues em ${t.destination.label} — evidência fotográfica anexada pelo transportador. Aguarda confirmação de receção pelo comprador.`,
      "delivered",
    );
    const conv = d.conversations.find(
      (c) => c.context?.type === "transport" && c.context.id === t.id,
    );
    addMessage(
      d,
      conv?.id,
      "system",
      `Entrega registada com fotografia em ${t.destination.label}. O comprador deve confirmar a receção.`,
    );
    log(d, trId, "Evidência de entrega", `${t.id} / ${o.id}: fotografia de entrega registada`, {
      orderId: o.id,
      transportId: t.id,
    });
    notify(d, o.buyerId, {
      type: "transport",
      title: "Evidência de entrega enviada",
      body: `${o.id}: o transportador registou a entrega com fotografia. Confirme a receção com fotografia.`,
      tone: "warning",
      link: linkFor(d, o.buyerId, "order", o.id),
      actorId: trId,
    });
    for (const id of [o.farmerId, o.agentId])
      if (id)
        notify(d, id, {
          type: "transport",
          title: "Evidência de entrega disponível",
          body: `${o.id}: entrega registada em ${t.destination.label}. Aguarda confirmação do comprador.`,
          tone: "info",
          link: linkFor(d, id, "order", o.id),
          actorId: trId,
        });
    notifyAdmins(d, {
      type: "transport",
      title: "Evidência de entrega",
      body: `${t.id} / ${o.id}: entrega registada com fotografia.`,
      tone: "info",
      link: `/admin/transports/${t.id}`,
      actorId: trId,
    });
  }, "Entrega confirmada com evidência. O comprador foi notificado.");
}

// ---------------- Profile photo and IBAN ----------------
export function updateProfilePhoto(actorId: string, userId: string, photo: string) {
  return act((d) => {
    const u = mustUser(d, userId);
    const actor = mustUser(d, actorId);
    const allowed =
      actorId === userId ||
      actor.role === "admin" ||
      (actor.role === "agent" && u.farmer?.agentId === actorId);
    if (!allowed) fail("Sem permissão.");
    if (!photo) fail("Escolha uma fotografia.");
    u.photo = photo;
    log(d, actorId, "Fotografia de perfil atualizada", `${u.name} (${u.id})`, { userId });
    notify(d, userId, {
      type: "user",
      title: "Fotografia de perfil atualizada",
      body:
        actorId === userId
          ? "A nova fotografia já aparece no seu perfil, nas conversas e nos pedidos."
          : `${actor.name} atualizou a sua fotografia de perfil.`,
      tone: "success",
      link: `/${u.role}/profile`,
      actorId: userId,
    });
  }, "Fotografia de perfil atualizada.");
}

export function setIban(actorId: string, userId: string, iban: string, holder: string) {
  return act((d) => {
    const u = mustUser(d, userId);
    if (!hasWallet(u)) fail("Apenas agricultores e transportadores podem registar IBAN.");
    const actor = mustUser(d, actorId);
    if (actorId !== userId && !(actor.role === "agent" && u.farmer?.agentId === actorId))
      fail("Sem permissão.");
    const clean = iban.replace(/\s/g, "").toUpperCase();
    if (!isValidIban(clean)) fail("IBAN inválido. Formato angolano: AO06 seguido de 21 dígitos.");
    if (holder.trim().length < 3) fail("Indique o titular da conta.");
    const replaced = !!u.iban;
    u.iban = { iban: clean, holder: holder.trim(), updatedAt: now() };
    log(
      d,
      actorId,
      replaced ? "Financeiro: IBAN substituído" : "Financeiro: IBAN registado",
      `${u.name}: ${maskIban(clean)}`,
      { userId },
    );
    notify(d, userId, {
      type: "payment",
      title: replaced ? "IBAN atualizado" : "IBAN registado",
      body: `${maskIban(clean)} · ${holder.trim()}`,
      tone: "success",
      link: `/${u.role}/profile`,
    });
  }, "IBAN guardado.");
}

export function removeIban(actorId: string, userId: string) {
  return act((d) => {
    const u = mustUser(d, userId);
    if (actorId !== userId && U(d, actorId)?.role !== "agent") fail("Sem permissão.");
    if (!u.iban) fail("Não há IBAN registado.");
    const inUse = d.withdrawals.find(
      (w) =>
        w.userId === userId &&
        w.method === "transfer" &&
        ["requested", "processing"].includes(w.status) &&
        w.iban === u.iban!.iban,
    );
    if (inUse)
      fail(`O IBAN está associado à transferência ${inUse.id} em curso. Aguarde a conclusão.`);
    log(d, actorId, "Financeiro: IBAN removido", `${u.name}: ${maskIban(u.iban.iban)}`, { userId });
    u.iban = undefined;
  }, "IBAN removido.");
}

// ---------------- Withdrawals ----------------
function endOfDay(t: number) {
  const x = new Date(t);
  x.setHours(23, 59, 59, 999);
  return x.getTime();
}

function newCode(d: D) {
  for (;;) {
    let c = "";
    for (let i = 0; i < 8; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    const code = `${c.slice(0, 4)}-${c.slice(4)}`;
    if (!d.withdrawals.some((w) => w.code === code)) return code;
  }
}

function wHistory(w: Draft<Withdrawal>, by: string, status: Withdrawal["status"], text: string) {
  w.status = status;
  w.updatedAt = now();
  w.history.push({ at: now(), by, status, text });
}

function walletOwner(d: D, actorId: string, userId: string) {
  const u = mustUser(d, userId);
  if (!hasWallet(u)) fail("Este perfil não tem carteira.");
  const actor = mustUser(d, actorId);
  const assisted = actor.role === "agent" && u.farmer?.agentId === actorId;
  if (actorId !== userId && !assisted) fail("Sem permissão.");
  if (u.status === "suspended") fail("Conta suspensa: levantamentos bloqueados.");
  return { u, actor, assisted };
}

function checkAvailable(d: D, userId: string, amount: number) {
  const w = walletOf(asDB(d), userId);
  if (w.available <= 0)
    fail(
      "Não tem saldo disponível para levantar. Os valores pendentes só ficam disponíveis após a confirmação de receção.",
    );
  if (amount > w.available) fail(`O valor excede o saldo disponível (${fmtKz(w.available)}).`);
}

export function generateQrWithdrawal(
  actorId: string,
  userId: string,
  amount: number,
  unitId: string,
) {
  return act((d) => {
    const { u, assisted } = walletOwner(d, actorId, userId);
    const value = Math.round(amount);
    if (!(value > 0)) fail("Indique um valor válido.");
    if (value > QR_MAX_AMOUNT) fail(`O valor máximo por código QR é ${fmtKz(QR_MAX_AMOUNT)}.`);
    const today = qrToday(asDB(d), userId);
    if (today)
      fail(
        `Já foi gerado um código QR hoje (${today.id}). Só é permitido um levantamento presencial por dia.`,
      );
    checkAvailable(d, userId, value);
    const unit =
      d.units.find((x) => x.id === unitId) ?? fail("Escolha a unidade AgroUpp onde vai levantar.");
    if (!["operational", "moving"].includes(unit.status))
      fail("Esta unidade não está disponível para levantamentos.");
    const at = now();
    const id = nextId(d, "WDR");
    d.withdrawals.push({
      id,
      userId,
      method: "qr",
      amount: value,
      fee: 0,
      net: value,
      status: "awaiting",
      createdAt: at,
      updatedAt: at,
      createdBy: actorId,
      code: newCode(d),
      unitId,
      expiresAt: endOfDay(at),
      history: [
        {
          at,
          by: actorId,
          status: "generated",
          text: `Código gerado: ${fmtKz(value)} para ${unit.name}${assisted ? " (com apoio do agente)" : ""}`,
        },
        {
          at,
          by: "system",
          status: "awaiting",
          text: "A aguardar levantamento na unidade (válido até ao fim do dia)",
        },
      ],
    });
    log(d, actorId, "Financeiro: QR gerado", `${id}: ${fmtKz(value)} · ${u.name} · ${unit.name}`, {
      withdrawalId: id,
      userId,
      unitId,
    });
    notify(d, userId, {
      type: "payment",
      title: "Código QR gerado",
      body: `${id}: ${fmtKz(value)}. Apresente o código em ${unit.name} até ao fim do dia.`,
      tone: "success",
      link: walletLink(d, userId, id),
    });
    if (unit.agentId && unit.agentId !== actorId)
      notify(d, unit.agentId, {
        type: "payment",
        title: "Levantamento QR a aguardar",
        body: `${u.name}: ${fmtKz(value)} (${id}). Valide o código quando o titular chegar.`,
        tone: "info",
        link: "/agent/withdrawals",
        actorId: userId,
      });
    notifyAdmins(d, {
      type: "payment",
      title: "Levantamento solicitado (QR)",
      body: `${id}: ${u.name} · ${fmtKz(value)} · ${unit.name}`,
      tone: "info",
      link: `/admin/wallets?w=${id}`,
      actorId: userId,
    });
    return id;
  }, "Código QR gerado.");
}

function agentUnit(d: D, agentId: string) {
  const a = mustUser(d, agentId);
  if (a.role !== "agent") fail("Apenas agentes AgroUpp podem validar códigos.");
  if (a.verification !== "verified" || a.status !== "active")
    fail("A sua conta de agente não está ativa.");
  const unit =
    d.units.find((x) => x.agentId === agentId) ?? d.units.find((x) => x.id === a.agent?.unitId);
  if (!unit) fail("Não está associado a nenhuma unidade AgroUpp.");
  if (!["operational", "moving"].includes(unit.status))
    fail(`A unidade ${unit.name} não está operacional.`);
  return unit;
}

export function validateQrWithdrawal(agentId: string, withdrawalId: string) {
  return act((d) => {
    const unit = agentUnit(d, agentId);
    const w =
      d.withdrawals.find((x) => x.id === withdrawalId && x.method === "qr") ??
      fail("Código inválido.");
    const st = effectiveWithdrawalStatus(w as Withdrawal);
    if (st === "completed") fail("Este código já foi utilizado. Não pode ser reutilizado.");
    if (st === "expired") fail("Código expirado. O titular deve gerar um novo código noutro dia.");
    if (st === "cancelled") fail("Código cancelado pelo titular.");
    if (st === "validated") fail("Código já validado. Confirme a entrega do dinheiro.");
    if (st !== "awaiting" && st !== "generated") fail("Código inválido.");
    const u = mustUser(d, w.userId);
    w.validatedAt = now();
    w.validatedBy = agentId;
    w.validatedUnitId = unit.id;
    wHistory(
      w,
      agentId,
      "validated",
      `Validado em ${unit.name} por ${U(d, agentId)?.name} — identidade do titular verificada`,
    );
    log(
      d,
      agentId,
      "Financeiro: QR validado",
      `${w.id}: ${fmtKz(w.amount)} · ${u.name} · ${unit.name}`,
      { withdrawalId: w.id, userId: u.id, unitId: unit.id },
    );
    notify(d, u.id, {
      type: "payment",
      title: "Código validado pela unidade",
      body: `${w.id}: ${fmtKz(w.amount)} validados em ${unit.name}. Receba o dinheiro do agente.`,
      tone: "info",
      link: walletLink(d, u.id, w.id),
      actorId: agentId,
    });
  }, "Código validado. Entregue o dinheiro e confirme.");
}

export function completeQrWithdrawal(agentId: string, withdrawalId: string) {
  return act((d) => {
    const unit = agentUnit(d, agentId);
    const w =
      d.withdrawals.find((x) => x.id === withdrawalId && x.method === "qr") ??
      fail("Levantamento não encontrado.");
    if (w.status === "completed") fail("Levantamento já concluído.");
    if (w.status !== "validated") fail("Valide primeiro o código.");
    if (w.validatedBy !== agentId)
      fail("Apenas o agente que validou o código pode concluir o levantamento.");
    const u = mustUser(d, w.userId);
    w.completedAt = now();
    wHistory(
      w,
      agentId,
      "completed",
      `Dinheiro entregue ao titular em ${unit.name}: ${fmtKz(w.amount)}`,
    );
    log(
      d,
      agentId,
      "Financeiro: levantamento concluído",
      `${w.id}: ${fmtKz(w.amount)} entregues a ${u.name} em ${unit.name}`,
      { withdrawalId: w.id, userId: u.id, unitId: unit.id },
    );
    notify(d, u.id, {
      type: "payment",
      title: "Levantamento concluído",
      body: `${w.id}: recebeu ${fmtKz(w.amount)} em ${unit.name}.`,
      tone: "success",
      link: walletLink(d, u.id, w.id),
      actorId: agentId,
    });
    notifyAdmins(d, {
      type: "payment",
      title: "Levantamento QR concluído",
      body: `${w.id}: ${u.name} · ${fmtKz(w.amount)} · ${unit.name}`,
      tone: "success",
      link: `/admin/wallets?w=${w.id}`,
      actorId: agentId,
    });
  }, "Levantamento concluído e registado.");
}

export interface TransferInput {
  target: "own" | "other" | "third";
  amount: number;
  iban?: string;
  beneficiary?: string;
  relationship?: string;
  authorized?: boolean;
}

export function transferQuote(amount: number, settings: Settings) {
  const fee = settings.wallet?.transferFee ?? 0;
  return { fee, net: Math.max(0, Math.round(amount) - fee) };
}

export function requestTransfer(actorId: string, userId: string, input: TransferInput) {
  return act((d) => {
    const { u } = walletOwner(d, actorId, userId);
    const value = Math.round(input.amount);
    const { fee, net } = transferQuote(value, d.settings as Settings);
    const min = d.settings.wallet?.transferMin ?? 0;
    if (!(value > 0)) fail("Indique um valor válido.");
    if (value < min) fail(`O valor mínimo por transferência é ${fmtKz(min)}.`);
    if (net <= 0) fail("O valor não cobre a taxa de transferência.");
    checkAvailable(d, userId, value);
    let iban = "";
    let beneficiary = "";
    if (input.target === "own") {
      if (!u.iban) fail("Não tem IBAN registado. Registe-o no perfil ou use outro IBAN.");
      iban = u.iban.iban;
      beneficiary = u.iban.holder;
    } else {
      iban = (input.iban ?? "").replace(/\s/g, "").toUpperCase();
      if (!isValidIban(iban)) fail("IBAN inválido. Formato angolano: AO06 seguido de 21 dígitos.");
      beneficiary = (input.beneficiary ?? "").trim() || (input.target === "other" ? u.name : "");
      if (input.target === "third") {
        if (beneficiary.length < 3) fail("Indique o nome completo do beneficiário.");
        if (!input.relationship?.trim()) fail("Indique a relação com o beneficiário.");
        if (!input.authorized) fail("Confirme que autoriza a transferência para o terceiro.");
      }
    }
    const at = now();
    const id = nextId(d, "WDR");
    d.withdrawals.push({
      id,
      userId,
      method: "transfer",
      amount: value,
      fee,
      net,
      status: "requested",
      createdAt: at,
      updatedAt: at,
      createdBy: actorId,
      target: input.target,
      iban,
      beneficiary,
      relationship: input.target === "third" ? input.relationship?.trim() : undefined,
      authorizedAt: input.target === "third" ? at : undefined,
      history: [
        {
          at,
          by: actorId,
          status: "requested",
          text: `Solicitação criada: ${fmtKz(value)} para ${beneficiary} (${maskIban(iban)}). Prazo estimado 3 a 4 dias.`,
        },
      ],
    });
    log(
      d,
      actorId,
      "Financeiro: transferência solicitada",
      `${id}: ${fmtKz(value)} · ${u.name} → ${beneficiary} (${maskIban(iban)})${input.target === "third" ? ` · terceiro (${input.relationship}), autorização confirmada` : ""}`,
      { withdrawalId: id, userId },
    );
    notify(d, userId, {
      type: "payment",
      title: "Transferência solicitada",
      body: `${id}: ${fmtKz(net)} líquidos para ${beneficiary}. Prazo estimado 3 a 4 dias.`,
      tone: "info",
      link: walletLink(d, userId, id),
    });
    notifyAdmins(d, {
      type: "payment",
      title: "Nova transferência a processar",
      body: `${id}: ${u.name} · ${fmtKz(value)}${input.target === "third" ? " · beneficiário terceiro" : ""}`,
      tone: "warning",
      link: `/admin/wallets?w=${id}`,
      actorId: userId,
    });
    return id;
  }, "Transferência solicitada. Prazo estimado: 3 a 4 dias.");
}

function adminTransfer(d: D, adminId: string, id: string) {
  const a = mustUser(d, adminId);
  if (a.role !== "admin") fail("Sem permissão.");
  const w =
    d.withdrawals.find((x) => x.id === id && x.method === "transfer") ??
    fail("Transferência não encontrada.");
  return { w, u: mustUser(d, w.userId) };
}

export function processTransfer(adminId: string, id: string) {
  return act((d) => {
    const { w, u } = adminTransfer(d, adminId, id);
    if (w.status !== "requested") fail("Apenas solicitações criadas podem passar a processamento.");
    wHistory(w, adminId, "processing", "Transferência em processamento pela AgroUpp");
    log(
      d,
      adminId,
      "Financeiro: estado alterado",
      `${w.id}: Solicitação criada → Em processamento`,
      { withdrawalId: w.id, userId: u.id },
    );
    notify(d, u.id, {
      type: "payment",
      title: "Transferência em processamento",
      body: `${w.id}: ${fmtKz(w.net)} para ${w.beneficiary}. Prazo estimado 3 a 4 dias.`,
      tone: "info",
      link: walletLink(d, u.id, w.id),
    });
  }, "Transferência em processamento.");
}

export function completeTransfer(adminId: string, id: string) {
  return act((d) => {
    const { w, u } = adminTransfer(d, adminId, id);
    if (w.status !== "processing") fail("A transferência tem de estar em processamento.");
    w.completedAt = now();
    w.receiptRef = `TRF-${w.id.replace(/\D/g, "")}-AGP`;
    wHistory(w, adminId, "completed", `Transferência concluída · comprovativo ${w.receiptRef}`);
    log(
      d,
      adminId,
      "Financeiro: transferência concluída",
      `${w.id}: ${fmtKz(w.net)} → ${w.beneficiary} · ${w.receiptRef}`,
      { withdrawalId: w.id, userId: u.id },
    );
    notify(d, u.id, {
      type: "payment",
      title: "Transferência concluída",
      body: `${w.id}: ${fmtKz(w.net)} transferidos para ${w.beneficiary}. Comprovativo disponível.`,
      tone: "success",
      link: walletLink(d, u.id, w.id),
    });
  }, "Transferência concluída.");
}

export function rejectTransfer(adminId: string, id: string, reason: string) {
  return act((d) => {
    const { w, u } = adminTransfer(d, adminId, id);
    if (!["requested", "processing"].includes(w.status))
      fail("Esta transferência já não pode ser rejeitada.");
    if (reason.trim().length < 5) fail("Indique o motivo da rejeição.");
    w.rejectReason = reason.trim();
    wHistory(
      w,
      adminId,
      "rejected",
      `Rejeitada: ${reason.trim()}. Valor devolvido ao saldo disponível.`,
    );
    log(d, adminId, "Financeiro: transferência rejeitada", `${w.id}: ${reason.trim()}`, {
      withdrawalId: w.id,
      userId: u.id,
    });
    notify(d, u.id, {
      type: "payment",
      title: "Transferência rejeitada",
      body: `${w.id}: ${reason.trim()}. ${fmtKz(w.amount)} voltaram ao saldo disponível.`,
      tone: "danger",
      link: walletLink(d, u.id, w.id),
    });
  }, "Transferência rejeitada. O valor voltou ao saldo do utilizador.");
}

export function cancelWithdrawal(actorId: string, id: string, reason: string) {
  return act((d) => {
    const w = d.withdrawals.find((x) => x.id === id) ?? fail("Levantamento não encontrado.");
    const actor = mustUser(d, actorId);
    const u = mustUser(d, w.userId);
    const isAdmin = actor.role === "admin";
    if (!isAdmin) walletOwner(d, actorId, w.userId);
    const st = effectiveWithdrawalStatus(w as Withdrawal);
    const allowed =
      w.method === "qr"
        ? ["generated", "awaiting"]
        : isAdmin
          ? ["requested", "processing"]
          : ["requested"];
    if (!allowed.includes(st))
      fail(
        w.method === "qr"
          ? "Este código já não pode ser cancelado."
          : "A transferência já está em processamento e não pode ser cancelada pelo utilizador.",
      );
    if (isAdmin && reason.trim().length < 5) fail("Indique o motivo do cancelamento.");
    w.cancelReason = reason.trim() || "Cancelado pelo titular";
    wHistory(
      w,
      actorId,
      "cancelled",
      `Cancelado: ${w.cancelReason}. Valor devolvido ao saldo disponível.`,
    );
    log(
      d,
      actorId,
      isAdmin ? "Financeiro: intervenção administrativa" : "Financeiro: levantamento cancelado",
      `${w.id} cancelado (${w.method === "qr" ? "QR" : "transferência"}, ${fmtKz(w.amount)}): ${w.cancelReason}`,
      { withdrawalId: w.id, userId: u.id },
    );
    notify(d, u.id, {
      type: "payment",
      title: "Levantamento cancelado",
      body: `${w.id}: ${fmtKz(w.amount)} voltaram ao saldo disponível.${w.method === "qr" ? " O limite de um código QR por dia mantém-se." : ""}`,
      tone: "warning",
      link: walletLink(d, u.id, w.id),
    });
    if (!isAdmin)
      notifyAdmins(d, {
        type: "payment",
        title: "Levantamento cancelado",
        body: `${w.id}: ${u.name} · ${fmtKz(w.amount)}`,
        tone: "info",
        link: `/admin/wallets?w=${w.id}`,
        actorId: u.id,
      });
  }, "Levantamento cancelado. O valor voltou ao saldo disponível.");
}

export function adminAdjustWallet(adminId: string, userId: string, amount: number, reason: string) {
  return act((d) => {
    if (mustUser(d, adminId).role !== "admin") fail("Sem permissão.");
    const u = mustUser(d, userId);
    if (!hasWallet(u)) fail("Este perfil não tem carteira.");
    const value = Math.round(amount);
    if (!value) fail("Indique o valor do ajuste.");
    if (reason.trim().length < 10) fail("O motivo é obrigatório (mínimo 10 caracteres).");
    const w = walletOf(asDB(d), userId);
    if (value < 0 && -value > w.available)
      fail(`O débito excede o saldo disponível (${fmtKz(w.available)}).`);
    const id = nextId(d, "WTX");
    d.walletTx.push({
      id,
      userId,
      type: "adjustment",
      amount: value,
      status: "available",
      description: `Ajuste administrativo (${value > 0 ? "crédito" : "débito"})`,
      reason: reason.trim(),
      by: adminId,
      createdAt: now(),
      releasedAt: now(),
    });
    log(
      d,
      adminId,
      "Financeiro: intervenção administrativa",
      `${id}: ajuste de ${fmtKz(value)} na carteira de ${u.name}. Motivo: ${reason.trim()}`,
      { userId },
    );
    notify(d, userId, {
      type: "payment",
      title: "Ajuste de saldo",
      body: `${value > 0 ? "Crédito" : "Débito"} de ${fmtKz(Math.abs(value))}: ${reason.trim()}`,
      tone: value > 0 ? "success" : "warning",
      link: walletLink(d, userId),
      actorId: adminId,
    });
  }, "Ajuste registado com motivo no histórico de auditoria.");
}

// Protected access: revealing a full IBAN is always audited.
export function revealIban(adminId: string, withdrawalId: string) {
  update((d) => {
    const w = d.withdrawals.find((x) => x.id === withdrawalId);
    if (!w?.iban) return;
    log(
      d,
      adminId,
      "Financeiro: acesso a IBAN",
      `${w.id}: IBAN completo consultado (${formatIban(w.iban).slice(0, 4)}…)`,
      { withdrawalId: w.id, userId: w.userId },
    );
  });
}

// Codes are valid until the end of the day: expire stale ones and free the reserved amount.
export function expireWithdrawals() {
  const t = now();
  const stale = getDB().withdrawals.some(
    (w) => ACTIVE_WITHDRAWAL.includes(w.status) && effectiveWithdrawalStatus(w, t) === "expired",
  );
  if (!stale) return;
  update((d) => {
    for (const w of d.withdrawals) {
      if (
        !(
          ACTIVE_WITHDRAWAL.includes(w.status) &&
          effectiveWithdrawalStatus(w as Withdrawal, t) === "expired"
        )
      )
        continue;
      wHistory(
        w,
        "system",
        "expired",
        "Código expirado sem levantamento. Valor devolvido ao saldo disponível.",
      );
      log(d, "system", "Financeiro: estado alterado", `${w.id}: código QR expirado`, {
        withdrawalId: w.id,
        userId: w.userId,
      });
      notify(d, w.userId, {
        type: "payment",
        title: "Código QR expirado",
        body: `${w.id}: ${fmtKz(w.amount)} voltaram ao saldo disponível.`,
        tone: "warning",
        link: walletLink(d, w.userId, w.id),
      });
    }
  });
}
