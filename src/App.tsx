import { useEffect } from "react";
import { getStorageError, useDB, useSession } from "./store/db";
import { logout, simTick } from "./store/actions";
import { navigate, useSegments } from "./lib/router";
import { AuthPage } from "./pages/Auth";
import { AppShell } from "./components/Shell";
import { Alert, Toaster } from "./components/ui";
import { SupportPage } from "./components/Common";
import { AdminPage } from "./pages/admin/AdminPage";
import { AgentPage } from "./pages/Agent";
import { FarmerPage } from "./pages/Farmer";
import { BuyerPage } from "./pages/Buyer";
import { TransporterPage } from "./pages/Transporter";
import { NotificationsPage, ProfilePage } from "./components/Common";
import type { User } from "./data/types";
import { WalletPage } from "./components/Wallet";

const LEADER_KEY = "agroupp.simLeader";

// Advances running GPS simulations. Only one browser tab ticks at a time so that
// several open panels (e.g. buyer and transporter side by side) stay in sync.
function useSimulationTicker() {
  useEffect(() => {
    const me = Math.random().toString(36).slice(2);
    const iv = setInterval(() => {
      try {
        const raw = localStorage.getItem(LEADER_KEY);
        const leader = raw ? (JSON.parse(raw) as { id: string; at: number }) : null;
        if (!leader || leader.id === me || Date.now() - leader.at > 5000) {
          localStorage.setItem(LEADER_KEY, JSON.stringify({ id: me, at: Date.now() }));
          simTick();
        }
      } catch {
        simTick();
      }
    }, 2000);
    return () => clearInterval(iv);
  }, []);
}

function RolePage({ user, page, id }: { user: User; page: string; id?: string }) {
  if (user.role !== "admin") {
    if (page === "support") return <SupportPage user={user} />;
    if (page === "notifications") return <NotificationsPage user={user} />;
    if (page === "profile") return <ProfilePage user={user} />;
    if (page === "wallet" && (user.role === "farmer" || user.role === "transporter"))
      return <WalletPage user={user} />;
  }
  switch (user.role) {
    case "admin":
      return <AdminPage user={user} page={page} id={id} />;
    case "agent":
      return <AgentPage user={user} page={page} id={id} />;
    case "farmer":
      return <FarmerPage user={user} page={page} id={id} />;
    case "buyer":
      return <BuyerPage user={user} page={page} id={id} />;
    case "transporter":
      return <TransporterPage user={user} page={page} id={id} />;
  }
}

export default function App() {
  useSimulationTicker();
  const db = useDB();
  const session = useSession();
  const seg = useSegments();
  const user = session ? db.users.find((u) => u.id === session) : undefined;

  useEffect(() => {
    if (session && (!user || user.status === "suspended")) logout();
  }, [session, user]);

  const wrongArea = !!user && seg[0] !== user.role;
  useEffect(() => {
    if (user && wrongArea) navigate(`/${user.role}/dashboard`, true);
  }, [user, wrongArea]);

  const storageError = getStorageError();

  if (!user || user.status === "suspended") {
    return (
      <>
        <AuthPage />
        <Toaster />
      </>
    );
  }

  const page = wrongArea ? "dashboard" : (seg[1] ?? "dashboard");
  const id = wrongArea ? undefined : seg[2];

  return (
    <>
      <AppShell user={user} page={page}>
        {storageError && (
          <div className="mb-4">
            <Alert tone="warning">{storageError}</Alert>
          </div>
        )}
        <div key={`${page}-${id ?? ""}`} className="agro-in">
          <RolePage user={user} page={page} id={id} />
        </div>
      </AppShell>
      <Toaster />
    </>
  );
}
