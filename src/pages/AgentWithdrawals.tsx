import { useEffect, useRef, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  IdCard,
  QrCode,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { User } from "../data/types";
import { useDB } from "../store/db";
import {
  effectiveWithdrawalStatus,
  findWithdrawalByCode,
  sameDay,
  userName,
} from "../store/selectors";
import { completeQrWithdrawal, validateQrWithdrawal } from "../store/actions";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  EmptyState,
  IdTag,
  Input,
  KV,
  Modal,
  PageHeader,
} from "../components/ui";
import { WithdrawalBadge } from "../components/Wallet";
import { dateTime, kz, time } from "../lib/format";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

function ScanModal({
  open,
  onClose,
  onCode,
}: {
  open: boolean;
  onClose: () => void;
  onCode: (c: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let alive = true;
    setError(null);
    (async () => {
      const BD = (
        window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }
      ).BarcodeDetector;
      if (!BD || !navigator.mediaDevices?.getUserMedia) {
        setError(
          "A leitura de QR pela câmara não é suportada neste navegador. Introduza o código manualmente.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (!alive) return stream.getTracks().forEach((t) => t.stop());
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => undefined);
        }
        const detector = new BD({ formats: ["qr_code"] });
        timer = window.setInterval(async () => {
          if (!video.current || video.current.readyState < 2) return;
          try {
            const found = await detector.detect(video.current);
            if (found[0]?.rawValue && alive) {
              alive = false;
              cb.current(found[0].rawValue);
            }
          } catch {
            /* keep scanning */
          }
        }, 400);
      } catch {
        setError("Não foi possível aceder à câmara. Introduza o código manualmente.");
      }
    })();
    return () => {
      alive = false;
      window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ler código QR"
      subtitle="Aponte a câmara para o código no telemóvel do titular"
      size="md"
    >
      {error ? (
        <Alert tone="warning">{error}</Alert>
      ) : (
        <div className="relative overflow-hidden rounded-xl bg-stone-950">
          <video ref={video} playsInline muted className="aspect-square w-full object-cover" />
          <div className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-leaf-300/90" />
        </div>
      )}
    </Modal>
  );
}

export function AgentWithdrawals({ user }: { user: User }) {
  const db = useDB();
  const unit =
    db.units.find((u) => u.agentId === user.id) ??
    db.units.find((u) => u.id === user.agent?.unitId);
  const [code, setCode] = useState("");
  const [lookupId, setLookupId] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [identity, setIdentity] = useState(false);
  const [cash, setCash] = useState(false);
  const [scan, setScan] = useState(false);
  const w = lookupId ? db.withdrawals.find((x) => x.id === lookupId) : undefined;
  const holder = w ? db.users.find((u) => u.id === w.userId) : undefined;
  const st = w ? effectiveWithdrawalStatus(w) : undefined;
  const operational =
    !!unit && ["operational", "moving"].includes(unit.status) && user.verification === "verified";
  const waiting = db.withdrawals
    .filter(
      (x) =>
        x.method === "qr" &&
        x.unitId === unit?.id &&
        ["awaiting", "generated", "validated"].includes(effectiveWithdrawalStatus(x)),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  const mineToday = db.withdrawals
    .filter(
      (x) =>
        x.method === "qr" && x.validatedBy === user.id && sameDay(x.validatedAt ?? 0, Date.now()),
    )
    .sort((a, b) => (b.validatedAt ?? 0) - (a.validatedAt ?? 0));
  const paidToday = mineToday
    .filter((x) => x.status === "completed")
    .reduce((s, x) => s + x.amount, 0);

  const lookup = (raw = code) => {
    const found = findWithdrawalByCode(db, raw);
    setIdentity(false);
    setCash(false);
    if (!found) {
      setLookupId(null);
      setNotFound(true);
      return;
    }
    setNotFound(false);
    setLookupId(found.id);
    setCode(found.code ?? raw);
  };

  const problem =
    st === "completed"
      ? "Código já utilizado. O levantamento foi concluído e o código não pode ser reutilizado."
      : st === "expired"
        ? "Código expirado. Os códigos são válidos apenas no dia em que foram gerados."
        : st === "cancelled"
          ? "Código cancelado pelo titular."
          : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Levantamentos presenciais (QR)"
        subtitle={unit ? `${unit.name} · ${unit.place.locality}` : "Sem unidade associada"}
        actions={
          <Badge tone={operational ? "success" : "danger"}>
            {operational ? "Unidade disponível para levantamentos" : "Levantamentos indisponíveis"}
          </Badge>
        }
      />
      {!operational && (
        <Alert tone="danger" title="Não é possível validar códigos">
          {user.verification !== "verified"
            ? "A sua conta de agente ainda não foi aprovada."
            : "A unidade não está operacional. Contacte a administração."}
        </Alert>
      )}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Consultar código"
              subtitle="Peça ao titular para apresentar o código QR no telemóvel ou em papel"
              icon={<QrCode className="size-4" />}
            />
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                lookup();
              }}
            >
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ex.: K7QH-2M9D"
                className="font-mono tracking-widest sm:flex-1"
                disabled={!operational}
              />
              <Button
                type="submit"
                icon={<Search className="size-4" />}
                disabled={!operational || code.replace(/[^A-Z0-9]/gi, "").length < 8}
              >
                Consultar
              </Button>
              <Button
                type="button"
                variant="outline"
                icon={<ScanLine className="size-4" />}
                disabled={!operational}
                onClick={() => setScan(true)}
              >
                Ler QR
              </Button>
            </form>
            {notFound && (
              <div className="mt-3">
                <Alert tone="danger">Código inválido. Confirme os caracteres com o titular.</Alert>
              </div>
            )}
          </Card>

          {w && holder && (
            <Card
              className={cn(
                problem ? "border-red-200" : st === "validated" ? "border-forest-300" : "",
              )}
            >
              <div className="flex flex-col gap-4 sm:flex-row">
                <Avatar userId={holder.id} size={96} className="rounded-2xl" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-stone-900">{holder.name}</span>
                    <IdTag id={holder.id} />
                  </div>
                  <div className="text-[13px] text-stone-600">
                    Documento:{" "}
                    {holder.idDocument
                      ? `${holder.idDocument.slice(0, 4)}••••${holder.idDocument.slice(-3)}`
                      : "não registado"}{" "}
                    · {holder.phone}
                  </div>
                  <div className="pt-1 text-3xl font-extrabold text-forest-900 tabular-nums">
                    {kz(w.amount)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-stone-500">
                    <WithdrawalBadge w={w} /> {w.id} · gerado {dateTime(w.createdAt)}
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <KV
                  items={[
                    ["Unidade indicada", db.units.find((u) => u.id === w.unitId)?.name ?? "—"],
                    ["Validade", w.expiresAt ? `Até ${dateTime(w.expiresAt)}` : "—"],
                    [
                      "Validado por",
                      w.validatedBy
                        ? `${userName(db, w.validatedBy)} · ${time(w.validatedAt!)}`
                        : "—",
                    ],
                    ["Concluído", w.completedAt ? dateTime(w.completedAt) : "—"],
                  ]}
                />
              </div>
              {w.unitId !== unit?.id && !problem && (
                <div className="mt-3">
                  <Alert tone="info">
                    Este código foi gerado para outra unidade. Pode ser validado aqui se o titular
                    estiver presente.
                  </Alert>
                </div>
              )}
              <div className="mt-4 space-y-3">
                {problem ? (
                  <Alert tone="danger" icon={<ShieldAlert className="size-4" />}>
                    {problem}
                  </Alert>
                ) : st === "validated" ? (
                  w.validatedBy === user.id ? (
                    <>
                      <label className="flex items-start gap-2.5 rounded-xl border border-forest-200 bg-forest-50/60 p-3 text-[13px]">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-forest-700"
                          checked={cash}
                          onChange={(e) => setCash(e.target.checked)}
                        />
                        <span>
                          Entreguei <b>{kz(w.amount)}</b> em dinheiro a {holder.name}.
                        </span>
                      </label>
                      <Button
                        block
                        icon={<Banknote className="size-4" />}
                        disabled={!cash}
                        onClick={() => completeQrWithdrawal(user.id, w.id)}
                      >
                        Confirmar entrega do dinheiro
                      </Button>
                    </>
                  ) : (
                    <Alert tone="warning">
                      Código validado por outro agente ({userName(db, w.validatedBy!)}).
                    </Alert>
                  )
                ) : (
                  <>
                    <label className="flex items-start gap-2.5 rounded-xl border border-stone-200 p-3 text-[13px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-forest-700"
                        checked={identity}
                        onChange={(e) => setIdentity(e.target.checked)}
                      />
                      <span>
                        <IdCard className="mr-1 inline size-4 text-stone-500" />
                        Confirmei a identidade do titular: a fotografia de perfil e o documento
                        correspondem à pessoa presente.
                      </span>
                    </label>
                    <Button
                      block
                      icon={<ShieldCheck className="size-4" />}
                      disabled={!identity || !operational}
                      onClick={() => validateQrWithdrawal(user.id, w.id)}
                    >
                      Validar código
                    </Button>
                  </>
                )}
                {st === "completed" && w.validatedBy === user.id && (
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-forest-700">
                    <CheckCircle2 className="size-4" /> Levantamento concluído e registado.
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="A aguardar nesta unidade"
              subtitle="Códigos gerados para hoje"
              icon={<QrCode className="size-4" />}
            />
            {waiting.length === 0 ? (
              <EmptyState
                title="Sem códigos pendentes"
                text="Os levantamentos gerados para esta unidade aparecem aqui."
              />
            ) : (
              <ul className="divide-y divide-stone-100">
                {waiting.map((x) => (
                  <li key={x.id} className="flex items-center gap-3 py-2.5">
                    <Avatar userId={x.userId} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-stone-900">
                        {userName(db, x.userId)}
                      </div>
                      <div className="font-mono text-[11.5px] text-stone-500">
                        {x.code?.slice(0, 2)}••-•••• · {time(x.createdAt)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[13px] font-bold tabular-nums">{kz(x.amount)}</div>
                      <WithdrawalBadge w={x} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11.5px] text-stone-500">
              Por segurança o código completo só é visível para o titular.
            </p>
          </Card>
          <Card>
            <CardHeader
              title="Os meus levantamentos de hoje"
              subtitle={`Total entregue: ${kz(paidToday)}`}
              icon={<Banknote className="size-4" />}
            />
            {mineToday.length === 0 ? (
              <p className="text-[13px] text-stone-500">Ainda não validou códigos hoje.</p>
            ) : (
              <ul className="space-y-2">
                {mineToday.map((x) => (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setLookupId(x.id);
                        setCode(x.code ?? "");
                        setNotFound(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-stone-50"
                    >
                      <span className="truncate">
                        {userName(db, x.userId)} · {time(x.validatedAt!)}
                      </span>
                      <span className="flex items-center gap-2">
                        <b className="tabular-nums">{kz(x.amount)}</b>
                        <WithdrawalBadge w={x} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <ScanModal
        open={scan}
        onClose={() => setScan(false)}
        onCode={(c) => {
          setScan(false);
          lookup(c);
        }}
      />
    </div>
  );
}
