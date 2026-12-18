import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  Building2,
  ChevronDown,
  ClipboardList,
  Coins,
  FileClock,
  Handshake,
  Heart,
  History,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Map as MapIcon,
  Menu,
  MessagesSquare,
  MoreHorizontal,
  Package,
  PackagePlus,
  QrCode,
  RefreshCw,
  Route,
  Search,
  Settings,
  ShoppingBag,
  ShoppingBasket,
  Sprout,
  Store,
  Truck,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  WifiOff,
  X,
  CalendarCheck,
  Receipt,
  type LucideIcon,
} from "lucide-react";
import type { DB, Role, User } from "../data/types";
import { resetDemo, useDB } from "../store/db";
import {
  logout,
  markAllNotificationsRead,
  markNotificationRead,
  switchUser,
} from "../store/actions";
import {
  NEGOTIATION_STATUSES,
  openRequestsFor,
  orderNextActor,
  ordersFor,
  ROLE_LABEL,
  unreadCount,
} from "../store/selectors";
import { Logo, LogoMark } from "./Logo";
import { Avatar, Badge, Button, cn, IdTag, Modal } from "./ui";
import { ago } from "../lib/format";
import { navigate } from "../lib/router";

interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  badge?: (db: DB, u: User) => number;
  group?: string;
}

const ordersNeedingMe = (db: DB, u: User) =>
  ordersFor(db, u).filter((o) => {
    const n = orderNextActor(db, o);
    if (u.role === "buyer") return n.who === "buyer";
    return n.who === "farmer";
  }).length;

const NAV: Record<Role, NavItem[]> = {
  admin: [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Visão geral" },
    { key: "map", label: "Mapa operacional", icon: MapIcon, group: "Visão geral" },
    { key: "reports", label: "Relatórios", icon: BarChart3, group: "Visão geral" },
    {
      key: "users",
      label: "Utilizadores",
      icon: Users,
      group: "Pessoas",
      badge: (db) => db.users.filter((x) => x.verification === "pending").length,
    },
    { key: "farmers", label: "Agricultores", icon: Sprout, group: "Pessoas" },
    { key: "agents", label: "Agentes", icon: UserCheck, group: "Pessoas" },
    { key: "buyers", label: "Compradores", icon: ShoppingBag, group: "Pessoas" },
    { key: "transporters", label: "Transportadores", icon: Truck, group: "Pessoas" },
    { key: "products", label: "Produtos", icon: Package, group: "Operações" },
    { key: "orders", label: "Pedidos", icon: ClipboardList, group: "Operações" },
    {
      key: "transports",
      label: "Transportes",
      icon: Route,
      group: "Operações",
      badge: (db) =>
        db.transports.filter((t) =>
          ["to_origin", "at_origin", "picked_up", "started", "in_transit", "arrived"].includes(
            t.status,
          ),
        ).length,
    },
    { key: "units", label: "Unidades", icon: Building2, group: "Operações" },
    { key: "finance", label: "Finanças", icon: Coins, group: "Financeiro" },
    {
      key: "wallets",
      label: "Carteiras e levantamentos",
      icon: Wallet,
      group: "Financeiro",
      badge: (db) =>
        db.withdrawals.filter(
          (w) => w.method === "transfer" && ["requested", "processing"].includes(w.status),
        ).length + db.orders.filter((o) => o.payment === "to_confirm").length,
    },
    {
      key: "support",
      label: "Apoio ao cliente",
      icon: LifeBuoy,
      group: "Empresa",
      badge: (db) => db.tickets.filter((t) => t.status === "open").length,
    },
    {
      key: "notifications",
      label: "Notificações",
      icon: Bell,
      group: "Empresa",
      badge: (db, u) => db.notifications.filter((n) => n.userId === u.id && !n.read).length,
    },
    { key: "settings", label: "Configurações", icon: Settings, group: "Empresa" },
  ],
  agent: [
    { key: "dashboard", label: "Início", icon: LayoutDashboard },
    { key: "farmers", label: "Agricultores", icon: Sprout },
    { key: "register-farmer", label: "Registar agricultor", icon: UserPlus },
    { key: "publish", label: "Publicar produto", icon: PackagePlus },
    { key: "products", label: "Produtos", icon: Package },
    { key: "orders", label: "Pedidos", icon: ClipboardList, badge: ordersNeedingMe },
    {
      key: "negotiations",
      label: "Negociações",
      icon: Handshake,
      badge: (db, u) =>
        ordersFor(db, u).filter((o) => NEGOTIATION_STATUSES.includes(o.status)).length,
    },
    { key: "communication", label: "Comunicação", icon: MessagesSquare, badge: unreadCount },
    { key: "transports", label: "Transportes", icon: Truck },
    {
      key: "withdrawals",
      label: "Levantamentos (QR)",
      icon: QrCode,
      badge: (db, u) => {
        const unit = db.units.find((x) => x.agentId === u.id);
        return unit
          ? db.withdrawals.filter(
              (w) =>
                w.method === "qr" &&
                w.unitId === unit.id &&
                w.status === "awaiting" &&
                (!w.expiresAt || w.expiresAt > Date.now()),
            ).length
          : 0;
      },
    },
    { key: "commissions", label: "Comissões", icon: Coins },
    {
      key: "sync",
      label: "Sincronização",
      icon: RefreshCw,
      badge: (db, u) => (db.devices[u.id]?.queue ?? []).filter((q) => q.status !== "synced").length,
    },
    { key: "profile", label: "Perfil", icon: UserRound },
  ],
  farmer: [
    { key: "dashboard", label: "Início", icon: LayoutDashboard },
    { key: "products", label: "Produtos", icon: Package },
    { key: "publish", label: "Publicar produto", icon: PackagePlus },
    { key: "orders", label: "Pedidos", icon: ClipboardList, badge: ordersNeedingMe },
    { key: "negotiations", label: "Negociações", icon: Handshake },
    { key: "chat", label: "Chat", icon: MessagesSquare, badge: unreadCount },
    { key: "transports", label: "Transportes", icon: Truck },
    { key: "wallet", label: "Carteira", icon: Wallet },
    { key: "sales", label: "Vendas", icon: Receipt },
    { key: "history", label: "Histórico", icon: History },
    { key: "agent", label: "O meu agente", icon: UserCheck },
    {
      key: "notifications",
      label: "Notificações",
      icon: Bell,
      badge: (db, u) => db.notifications.filter((n) => n.userId === u.id && !n.read).length,
    },
    { key: "profile", label: "Perfil", icon: UserRound },
  ],
  buyer: [
    { key: "dashboard", label: "Início", icon: LayoutDashboard },
    { key: "marketplace", label: "Marketplace", icon: Store },
    { key: "search", label: "Pesquisa avançada", icon: Search },
    { key: "favorites", label: "Favoritos", icon: Heart },
    { key: "orders", label: "Pedidos", icon: ClipboardList, badge: ordersNeedingMe },
    { key: "negotiations", label: "Negociações", icon: Handshake },
    { key: "chat", label: "Chat", icon: MessagesSquare, badge: unreadCount },
    { key: "transports", label: "Transportes", icon: Truck },
    { key: "purchases", label: "Compras", icon: ShoppingBasket },
    { key: "history", label: "Histórico", icon: History },
    { key: "profile", label: "Perfil", icon: UserRound },
  ],
  transporter: [
    { key: "dashboard", label: "Início", icon: LayoutDashboard },
    {
      key: "requests",
      label: "Solicitações",
      icon: ClipboardList,
      badge: (db, u) =>
        openRequestsFor(db, u.id).filter(
          (t) => t.status === "open" && !t.offers.some((o) => o.transporterId === u.id),
        ).length,
    },
    {
      key: "proposals",
      label: "Propostas",
      icon: Handshake,
      badge: (db, u) =>
        db.transports.reduce(
          (n, t) =>
            n +
            t.offers.filter(
              (o) =>
                o.transporterId === u.id &&
                ((o.status === "pending" && o.lastBy === "requester") ||
                  (o.status === "selected" && t.status === "awaiting_transporter")),
            ).length,
          0,
        ),
    },
    { key: "transports", label: "Transportes", icon: Truck },
    { key: "map", label: "Mapa", icon: MapIcon },
    { key: "trips", label: "Viagens", icon: Route },
    { key: "chat", label: "Mensagens", icon: MessagesSquare, badge: unreadCount },
    { key: "history", label: "Histórico", icon: FileClock },
    { key: "wallet", label: "Carteira", icon: Wallet },
    { key: "revenue", label: "Receita", icon: Coins },
    { key: "availability", label: "Disponibilidade", icon: CalendarCheck },
    { key: "profile", label: "Perfil", icon: UserRound },
  ],
};

const BOTTOM: Record<Role, string[]> = {
  admin: [],
  agent: ["dashboard", "farmers", "publish", "orders"],
  farmer: ["dashboard", "products", "publish", "orders"],
  buyer: ["dashboard", "marketplace", "orders", "chat"],
  transporter: ["dashboard", "requests", "trips", "map"],
};

export const PANEL_LABEL: Record<Role, string> = {
  admin: "Administração",
  agent: "Painel do Agente",
  farmer: "Painel do Agricultor",
  buyer: "Painel do Comprador",
  transporter: "Painel do Transportador",
};

export function AppShell({
  user,
  page,
  children,
}: {
  user: User;
  page: string;
  children: ReactNode;
}) {
  const db = useDB();
  const [drawer, setDrawer] = useState(false);
  const [more, setMore] = useState(false);
  const items = NAV[user.role];
  const isAdmin = user.role === "admin";
  const go = (key: string) => {
    setDrawer(false);
    setMore(false);
    navigate(`/${user.role}/${key}`);
  };
  const device = user.role === "agent" ? db.devices[user.id] : undefined;
  const pendingSync = device?.queue.filter((q) => q.status !== "synced").length ?? 0;

  const sidebar = (
    <div
      className={cn(
        "flex h-full flex-col",
        isAdmin ? "bg-forest-950 text-forest-100" : "border-r border-stone-200 bg-white",
      )}
    >
      <div className="flex h-16 items-center justify-between px-5">
        <button type="button" onClick={() => go("dashboard")}>
          <Logo light={isAdmin} />
        </button>
        <button
          type="button"
          className="rounded-lg p-1.5 lg:hidden"
          onClick={() => setDrawer(false)}
          aria-label="Fechar menu"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="px-5 pb-3">
        <span
          className={cn(
            "inline-flex rounded-md px-2 py-1 text-[11px] font-bold tracking-wide uppercase",
            isAdmin ? "bg-forest-800 text-leaf-300" : "bg-leaf-100 text-forest-800",
          )}
        >
          {PANEL_LABEL[user.role]}
        </span>
      </div>
      <nav className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {items.map((it, i) => {
          const showGroup = it.group && it.group !== items[i - 1]?.group;
          const badge = it.badge?.(db, user) ?? 0;
          const active = page === it.key;
          return (
            <div key={it.key}>
              {showGroup && (
                <div
                  className={cn(
                    "px-3 pt-4 pb-1.5 text-[10.5px] font-bold tracking-wider uppercase",
                    isAdmin ? "text-forest-400" : "text-stone-400",
                  )}
                >
                  {it.group}
                </div>
              )}
              <button
                type="button"
                onClick={() => go(it.key)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-semibold transition",
                  isAdmin
                    ? active
                      ? "bg-forest-800 text-white"
                      : "text-forest-200 hover:bg-forest-900 hover:text-white"
                    : active
                      ? "bg-forest-50 text-forest-900"
                      : "text-stone-600 hover:bg-stone-50 hover:text-stone-900",
                )}
              >
                <it.icon
                  className={cn(
                    "size-4.5 shrink-0",
                    active ? (isAdmin ? "text-leaf-300" : "text-forest-700") : "",
                  )}
                />
                <span className="flex-1 text-left">{it.label}</span>
                {badge > 0 && (
                  <span
                    className={cn(
                      "min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold",
                      isAdmin ? "bg-leaf-400 text-forest-950" : "bg-forest-700 text-white",
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </nav>
      <div className={cn("border-t p-3", isAdmin ? "border-forest-900" : "border-stone-100")}>
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar userId={user.id} name={user.name} photo={user.photo} size={34} />
          <div className="min-w-0 flex-1">
            <div
              className={cn(
                "truncate text-[13px] font-bold",
                isAdmin ? "text-white" : "text-stone-900",
              )}
            >
              {user.name}
            </div>
            <div
              className={cn(
                "font-mono text-[11px]",
                isAdmin ? "text-forest-300" : "text-stone-500",
              )}
            >
              {user.id}
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className={cn(
              "rounded-lg p-2",
              isAdmin
                ? "text-forest-300 hover:bg-forest-900 hover:text-white"
                : "text-stone-500 hover:bg-stone-100",
            )}
            aria-label="Terminar sessão"
            title="Terminar sessão"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const bottomKeys = BOTTOM[user.role];
  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-[1500] lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <div className="agro-in absolute inset-y-0 left-0 w-72 shadow-2xl">{sidebar}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[900] flex h-14 shrink-0 items-center gap-2 border-b border-stone-200 bg-white/95 px-3 backdrop-blur sm:h-16 sm:px-6">
          <button
            type="button"
            className={cn(
              "rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden",
              !isAdmin && "hidden",
            )}
            onClick={() => setDrawer(true)}
            aria-label="Abrir menu"
          >
            <Menu className="size-5" />
          </button>
          <button type="button" onClick={() => go("dashboard")} className="lg:hidden">
            <span className="sm:hidden">
              <LogoMark size={28} />
            </span>
            <span className="hidden sm:inline">
              <Logo size={26} />
            </span>
          </button>
          {isAdmin && <GlobalSearch />}
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {device && (
              <button
                type="button"
                onClick={() => go("sync")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold",
                  device.online
                    ? "bg-leaf-50 text-leaf-700 ring-1 ring-leaf-200"
                    : "bg-amber-100 text-amber-800 ring-1 ring-amber-300",
                )}
              >
                {device.online ? (
                  <span className="size-1.5 rounded-full bg-leaf-500" />
                ) : (
                  <WifiOff className="size-3.5" />
                )}
                <span className="hidden sm:inline">{device.online ? "Online" : "Offline"}</span>
                {pendingSync > 0 && (
                  <span className="rounded-full bg-amber-500 px-1.5 text-[10px] text-white">
                    {pendingSync}
                  </span>
                )}
              </button>
            )}
            <DemoSwitcher user={user} />
            <NotificationBell user={user} />
            <UserMenu user={user} />
          </div>
        </header>
        {user.verification === "pending" && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-[12.5px] text-amber-900 sm:px-6">
            Conta em verificação pela equipa AgroUpp.
            {user.role === "agent"
              ? " As funções de representação ficam disponíveis após aprovação."
              : " Pode utilizar a plataforma; o selo “Verificado” aparece após aprovação."}
          </div>
        )}
        {device && !device.online && (
          <div className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-[12.5px] font-semibold text-amber-900">
            Modo offline — operações guardadas no dispositivo ({pendingSync} por sincronizar).
          </div>
        )}
        <main id="main-scroll" className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1320px] px-4 pt-5 pb-28 sm:px-6 sm:pt-6 lg:pb-10">
            {children}
          </div>
        </main>
        {!isAdmin && (
          <nav className="fixed inset-x-0 bottom-0 z-[900] border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
            <div className="grid grid-cols-5">
              {bottomKeys.map((k) => {
                const it = items.find((x) => x.key === k)!;
                const badge = it.badge?.(db, user) ?? 0;
                const active = page === k;
                const center = k === "publish";
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => go(k)}
                    className="relative flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold"
                  >
                    {center ? (
                      <span className="-mt-5 inline-flex size-11 items-center justify-center rounded-full bg-forest-800 text-white shadow-lg ring-4 ring-white">
                        <it.icon className="size-5" />
                      </span>
                    ) : (
                      <it.icon
                        className={cn("size-5", active ? "text-forest-700" : "text-stone-500")}
                      />
                    )}
                    <span className={active ? "text-forest-800" : "text-stone-500"}>
                      {it.label.split(" ")[0]}
                    </span>
                    {badge > 0 && (
                      <span className="absolute top-1 right-[22%] min-w-4 rounded-full bg-red-500 px-1 text-[9.5px] font-bold text-white">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMore(true)}
                className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold text-stone-500"
              >
                <MoreHorizontal className="size-5" />
                Mais
              </button>
            </div>
          </nav>
        )}
        {more && (
          <div className="fixed inset-0 z-[1500] lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMore(false)} />
            <div className="agro-in absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-8">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold">{PANEL_LABEL[user.role]}</span>
                <button
                  type="button"
                  onClick={() => setMore(false)}
                  className="rounded-lg p-1.5 hover:bg-stone-100"
                  aria-label="Fechar"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ...items,
                  { key: "support", label: "Apoio AgroUpp", icon: LifeBuoy } as NavItem,
                ].map((it) => {
                  const badge = it.badge?.(db, user) ?? 0;
                  return (
                    <button
                      key={it.key}
                      type="button"
                      onClick={() => go(it.key)}
                      className={cn(
                        "relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-[11.5px] font-semibold",
                        page === it.key
                          ? "border-forest-300 bg-forest-50 text-forest-900"
                          : "border-stone-200 text-stone-700",
                      )}
                    >
                      <it.icon className="size-5" />
                      {it.label}
                      {badge > 0 && (
                        <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-red-500 px-1 text-[9.5px] font-bold text-white">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open, close]);
  return ref;
}

function NotificationBell({ user }: { user: User }) {
  const db = useDB();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  const mine = db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.at - a.at);
  const unread = mine.filter((n) => !n.read).length;
  const toneDot = {
    info: "bg-slate-400",
    success: "bg-leaf-500",
    warning: "bg-amber-500",
    danger: "bg-red-500",
  };
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-lg p-2 text-stone-600 hover:bg-stone-100"
        aria-label="Notificações"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="agro-in fixed inset-x-3 top-16 z-[1600] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <span className="text-sm font-bold">Notificações</span>
            {unread > 0 && (
              <button
                type="button"
                className="text-xs font-semibold text-forest-700 hover:underline"
                onClick={() => markAllNotificationsRead(user.id)}
              >
                Marcar todas como lidas
              </button>
            )}
          </div>
          <div className="max-h-[60vh] divide-y divide-stone-100 overflow-y-auto">
            {mine.slice(0, 8).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  setOpen(false);
                  if (n.link) navigate(n.link);
                }}
                className={cn(
                  "flex w-full gap-3 px-4 py-3 text-left hover:bg-stone-50",
                  !n.read && "bg-forest-50/40",
                )}
              >
                {n.actorId ? (
                  <span className="relative mt-0.5 shrink-0">
                    <Avatar userId={n.actorId} size={30} />
                    {!n.read && (
                      <span
                        className={cn(
                          "absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-white",
                          toneDot[n.tone ?? "info"],
                        )}
                      />
                    )}
                  </span>
                ) : (
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      n.read ? "bg-stone-200" : toneDot[n.tone ?? "info"],
                    )}
                  />
                )}
                <span className="min-w-0">
                  <span
                    className={cn(
                      "block text-[13px]",
                      n.read ? "font-semibold text-stone-700" : "font-bold text-stone-900",
                    )}
                  >
                    {n.title}
                  </span>
                  <span className="block text-xs text-stone-500">{n.body}</span>
                  <span className="mt-0.5 block text-[11px] text-stone-400">{ago(n.at)}</span>
                </span>
              </button>
            ))}
            {mine.length === 0 && (
              <div className="p-6 text-center text-sm text-stone-500">Sem notificações.</div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate(`/${user.role}/notifications`);
            }}
            className="block w-full border-t border-stone-100 py-2.5 text-center text-[13px] font-semibold text-forest-700 hover:bg-stone-50"
          >
            Ver todas
          </button>
        </div>
      )}
    </div>
  );
}

function DemoSwitcher({ user }: { user: User }) {
  const db = useDB();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  const roles: Role[] = ["admin", "agent", "farmer", "buyer", "transporter"];
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-2 py-1.5 text-[11.5px] font-bold text-amber-900 hover:bg-amber-100 sm:px-2.5"
      >
        <Users className="size-3.5" />
        <span className="hidden md:inline">Trocar perfil (demo)</span>
        <ChevronDown className="size-3" />
      </button>
      {open && (
        <div className="agro-in fixed inset-x-3 top-16 z-[1600] max-h-[75vh] overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 shadow-2xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-80">
          <p className="px-2 pt-1 pb-2 text-[11.5px] text-stone-500">
            Alterne entre contas de demonstração para acompanhar o mesmo fluxo em todos os painéis.
            Os dados são partilhados.
          </p>
          {roles.map((r) => (
            <div key={r} className="mb-1">
              <div className="px-2 pt-2 pb-1 text-[10.5px] font-bold tracking-wider text-stone-400 uppercase">
                {ROLE_LABEL[r]}
              </div>
              {db.users
                .filter((u) => u.role === r && u.status !== "suspended")
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      switchUser(u.id);
                      navigate(`/${u.role}/dashboard`);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-stone-50",
                      u.id === user.id && "bg-forest-50",
                    )}
                  >
                    <Avatar userId={u.id} name={u.name} size={26} />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-stone-800">
                      {u.name}
                    </span>
                    <span className="font-mono text-[10.5px] text-stone-400">{u.id}</span>
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [reset, setReset] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full"
        aria-label="Menu do utilizador"
      >
        <Avatar userId={user.id} name={user.name} photo={user.photo} size={34} />
      </button>
      {open && (
        <div className="agro-in absolute top-11 right-0 z-[1600] w-64 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
          <div className="border-b border-stone-100 px-4 py-3">
            <div className="text-sm font-bold text-stone-900">{user.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500">
              <IdTag id={user.id} /> {ROLE_LABEL[user.role]}
            </div>
          </div>
          <div className="p-1.5">
            {user.role !== "admin" && (
              <MenuItem
                icon={UserRound}
                label="O meu perfil"
                onClick={() => (setOpen(false), navigate(`/${user.role}/profile`))}
              />
            )}
            {user.role !== "admin" && (
              <MenuItem
                icon={LifeBuoy}
                label="Apoio AgroUpp"
                onClick={() => (setOpen(false), navigate(`/${user.role}/support`))}
              />
            )}
            {user.role === "admin" && (
              <MenuItem
                icon={Settings}
                label="Configurações"
                onClick={() => (setOpen(false), navigate("/admin/settings"))}
              />
            )}
            <MenuItem
              icon={RefreshCw}
              label="Repor dados de demonstração"
              onClick={() => (setOpen(false), setReset(true))}
            />
            <MenuItem icon={LogOut} label="Terminar sessão" onClick={() => logout()} />
          </div>
        </div>
      )}
      <Modal
        open={reset}
        onClose={() => setReset(false)}
        title="Repor dados de demonstração?"
        footer={
          <>
            <Button variant="outline" onClick={() => setReset(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                resetDemo();
                setReset(false);
                navigate(`/${user.role}/dashboard`);
              }}
            >
              Repor dados
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-700">
          Todas as alterações feitas no protótipo (pedidos, publicações, mensagens, registos) serão
          apagadas e os dados do piloto de Lucapa voltam ao estado inicial.
        </p>
      </Modal>
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-semibold text-stone-700 hover:bg-stone-50"
    >
      <Icon className="size-4 text-stone-500" />
      {label}
    </button>
  );
}

function GlobalSearch() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  const s = q.trim().toLowerCase();
  const results =
    s.length < 2
      ? []
      : [
          ...db.users
            .filter((u) => `${u.id} ${u.name} ${u.phone}`.toLowerCase().includes(s))
            .slice(0, 5)
            .map((u) => ({
              id: u.id,
              label: u.name,
              sub: ROLE_LABEL[u.role],
              to: `/admin/users/${u.id}`,
            })),
          ...db.products
            .filter((p) => `${p.id} ${p.name}`.toLowerCase().includes(s))
            .slice(0, 4)
            .map((p) => ({
              id: p.id,
              label: p.name,
              sub: "Produto",
              to: `/admin/products/${p.id}`,
            })),
          ...db.orders
            .filter((o) => o.id.toLowerCase().includes(s))
            .slice(0, 4)
            .map((o) => ({
              id: o.id,
              label: `Pedido ${o.id}`,
              sub: "Pedido",
              to: `/admin/orders/${o.id}`,
            })),
          ...db.transports
            .filter((t) => t.id.toLowerCase().includes(s))
            .slice(0, 3)
            .map((t) => ({
              id: t.id,
              label: `${t.origin.label} → ${t.destination.label}`,
              sub: "Transporte",
              to: `/admin/transports/${t.id}`,
            })),
          ...db.tickets
            .filter((t) => `${t.id} ${t.subject}`.toLowerCase().includes(s))
            .slice(0, 3)
            .map((t) => ({
              id: t.id,
              label: t.subject,
              sub: "Ticket",
              to: `/admin/support/${t.id}`,
            })),
          ...db.units
            .filter((u) => `${u.id} ${u.name}`.toLowerCase().includes(s))
            .slice(0, 3)
            .map((u) => ({
              id: u.id,
              label: u.name,
              sub: "Unidade",
              to: `/admin/units?u=${u.id}`,
            })),
        ];
  return (
    <div className="relative hidden w-full max-w-md md:block" ref={ref}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Pesquisar IDs, nomes, pedidos (ex.: AGR-000145, ORD-000045)"
        className="h-10 w-full rounded-lg border border-stone-200 bg-stone-50 pr-3 pl-9 text-sm focus:border-forest-500 focus:bg-white focus:ring-2 focus:ring-forest-500/20 focus:outline-none"
      />
      {open && results.length > 0 && (
        <div className="absolute top-12 right-0 left-0 z-[1600] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
          {results.map((r) => (
            <button
              key={r.id + r.sub}
              type="button"
              onClick={() => {
                setOpen(false);
                setQ("");
                navigate(r.to);
              }}
              className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-stone-50"
            >
              <IdTag id={r.id} />
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-stone-800">
                {r.label}
              </span>
              <Badge tone="muted">{r.sub}</Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
