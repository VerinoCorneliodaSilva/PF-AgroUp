import type { User } from "../../data/types";
import { AdminDashboard, AdminReports } from "./AdminDashboard";
import {
  AdminAgents,
  AdminBuyers,
  AdminFarmers,
  AdminTransporters,
  AdminUserDetail,
  AdminUsers,
} from "./AdminPeople";
import { AdminMap, AdminProducts, AdminTransports, AdminUnits } from "./AdminOps";
import { AdminFinance, AdminSettings, AdminSupport } from "./AdminCompany";
import { NotificationsPage, OrdersList } from "../../components/Common";
import { OrderDetail } from "../../components/OrderDetail";
import { ProductManage } from "../../components/Products";
import { TrackerRoute } from "../Agent";
import { AdminWallets } from "./AdminWallets";

export function AdminPage({ user, page, id }: { user: User; page: string; id?: string }) {
  switch (page) {
    case "dashboard":
      return <AdminDashboard user={user} />;
    case "map":
      return <AdminMap />;
    case "reports":
      return <AdminReports />;
    case "users":
      return id ? <AdminUserDetail userId={id} admin={user} /> : <AdminUsers />;
    case "farmers":
      return <AdminFarmers />;
    case "agents":
      return <AdminAgents admin={user} />;
    case "buyers":
      return <AdminBuyers />;
    case "transporters":
      return <AdminTransporters />;
    case "products":
      return id ? (
        <ProductManage productId={id} user={user} backTo="/admin/products" />
      ) : (
        <AdminProducts />
      );
    case "orders":
      return id ? (
        <OrderDetail orderId={id} user={user} backTo="/admin/orders" />
      ) : (
        <OrdersList
          user={user}
          title="Pedidos"
          subtitle="Todos os pedidos da plataforma, com o respetivo estado e próximo passo"
          base="/admin/orders"
        />
      );
    case "transports":
      return id ? <TrackerRoute user={user} id={id} /> : <AdminTransports />;
    case "units":
      return <AdminUnits admin={user} />;
    case "support":
      return <AdminSupport admin={user} ticketId={id} />;
    case "finance":
      return <AdminFinance admin={user} />;
    case "wallets":
      return <AdminWallets admin={user} />;
    case "notifications":
      return <NotificationsPage user={user} />;
    case "settings":
      return <AdminSettings admin={user} />;
    default:
      return null;
  }
}
