import { useEffect, useMemo, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Building2,
  Clock,
  Download,
  Eye,
  Hourglass,
  Info,
  Landmark,
  Lock,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Users,
  Wallet as WalletIcon,
} from "lucide-react";
import type { DB, User, WalletTx, Withdrawal } from "../data/types";
import { useDB } from "../store/db";
import {
  ACTIVE_WITHDRAWAL,
  effectiveWithdrawalStatus,
  isValidIban,
  maskIban,
  qrToday,
  userName,
  WALLET_TX_STATUS,
  walletOf,
  WITHDRAWAL_STATUS,
  withdrawalLabel,
} from "../store/selectors";
import {
  cancelWithdrawal,
  generateQrWithdrawal,
  requestTransfer,
  revealIban,
  transferQuote,
  type TransferInput,
} from "../store/actions";
import { formatIban, QR_MAX_AMOUNT } from "../data/seed";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  cn,
  EmptyState,
  Field,
  IdTag,
  Input,
  KV,
  Modal,
  PageHeader,
  Segmented,
  Select,
  Stat,
  Table,
  Textarea,
} from "./ui";
import { dateFull, dateTime, kz } from "../lib/format";
import { Link, navigate, useQuery } from "../lib/router";

// ---------------- Shared pieces ----------------
export function QrImage({
  text,
  size = 200,
  className,
}: {
  text: string;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, {
      margin: 1,
      width: size * 2,
      errorCorrectionLevel: "M",
      color: { dark: "#14351f", light: "#ffffff" },
    })
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setSrc(undefined));
    return () => {
      alive = false;
    };
  }, [text, size]);
  return (
    <div
      className={cn("rounded-xl bg-white p-2 ring-1 ring-stone-200", className)}
      style={{ width: size + 16 }}
    >
      {src ? (
        <img src={src} alt="Código QR de levantamento" style={{ width: size, height: size }} />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="animate-pulse rounded-lg bg-stone-100"
        />
      )}
    </div>
  );
}

export const qrPayload = (w: Withdrawal) => `AGROUPP:${w.id}:${w.code}`;

export function WithdrawalBadge({ w }: { w: Withdrawal }) {
  const st = effectiveWithdrawalStatus(w);
  return <Badge tone={WITHDRAWAL_STATUS[st].tone}>{withdrawalLabel(w)}</Badge>;
}

const TARGET_LABEL = { own: "IBAN registado", other: "Outro IBAN próprio", third: "Terceiro" };

export function methodLabel(w: Withdrawal) {
  return w.method === "qr"
    ? "Presencial (QR)"
    : `Transferência · ${TARGET_LABEL[w.target ?? "own"]}`;
}

function receiptHtml(db: DB, w: Withdrawal) {
  const u = db.users.find((x) => x.id === w.userId);
  const unit = db.units.find((x) => x.id === (w.validatedUnitId ?? w.unitId));
  const rows: [string, string][] = [
    ["Operação", w.id],
    ["Titular da carteira", `${u?.name ?? ""} (${w.userId})`],
    ["Método", methodLabel(w)],
    ["Valor", kz(w.amount)],
    ...(w.fee ? ([["Taxa", kz(w.fee)]] as [string, string][]) : []),
    ["Valor líquido", kz(w.net)],
    ...(w.method === "transfer"
      ? ([
          ["Beneficiário", w.beneficiary ?? ""],
          ["IBAN", formatIban(w.iban ?? "")],
          ["Referência", w.receiptRef ?? ""],
        ] as [string, string][])
      : ([
          ["Código", w.code ?? ""],
          ["Unidade", unit?.name ?? ""],
          ["Agente", w.validatedBy ? userName(db, w.validatedBy) : ""],
        ] as [string, string][])),
    ["Pedido em", dateTime(w.createdAt)],
    ["Concluído em", w.completedAt ? dateTime(w.completedAt) : ""],
  ];
  return `<!doctype html><html lang="pt"><meta charset="utf-8"><title>Comprovativo ${w.id}</title>
<style>body{font-family:system-ui,sans-serif;color:#1c1917;max-width:560px;margin:40px auto;padding:0 20px}h1{font-size:20px;margin:0}
.tag{display:inline-block;background:#e8f3ec;color:#14351f;padding:3px 8px;border-radius:6px;font-size:12px;font-weight:700}
table{width:100%;border-collapse:collapse;margin-top:18px}td{padding:9px 0;border-bottom:1px solid #e7e5e4;font-size:14px}td:first-child{color:#78716c}
td:last-child{text-align:right;font-weight:600}.note{margin-top:22px;font-size:12px;color:#78716c}</style>
<h1>AgroUpp · Comprovativo de ${w.method === "qr" ? "levantamento" : "transferência"}</h1>
<p><span class="tag">${w.method === "qr" ? "Levantamento concluído" : "Transferência concluída"}</span></p>
<table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>
<p class="note">Documento gerado pelo protótipo AgroUpp. Operação simulada, sem valor bancário.</p></html>`;
}

export function downloadReceipt(db: DB, w: Withdrawal) {
  const blob = new Blob([receiptHtml(db, w)], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `comprovativo-${w.id}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function WithdrawalDetail({ w, viewer }: { w: Withdrawal; viewer: User }) {
  const db = useDB();
  const [cancel, setCancel] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const st = effectiveWithdrawalStatus(w);
  const unit = db.units.find((x) => x.id === (w.validatedUnitId ?? w.unitId));
  const isAdmin = viewer.role === "admin";
  const owner = db.users.find((u) => u.id === w.userId);
  const canCancel =
    (w.method === "qr"
      ? ["generated", "awaiting"]
      : isAdmin
        ? ["requested", "processing"]
        : ["requested"]
    ).includes(st) &&
    (isAdmin ||
      viewer.id === w.userId ||
      (viewer.role === "agent" && owner?.farmer?.agentId === viewer.id));
  const ibanText = w.iban ? (isAdmin && !revealed ? maskIban(w.iban) : formatIban(w.iban)) : "—";
  const showQr =
    w.method === "qr" && ["generated", "awaiting", "validated"].includes(st) && !isAdmin;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IdTag id={w.id} copy />
          <WithdrawalBadge w={w} />
        </div>
        <span className="text-[12px] text-stone-500">{dateTime(w.createdAt)}</span>
      </div>
      {showQr && (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-gradient-to-b from-forest-50 to-white p-5 ring-1 ring-forest-100 sm:flex-row sm:items-start">
          <QrImage text={qrPayload(w)} size={168} />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Código de levantamento
            </div>
            <div className="font-mono text-2xl font-extrabold tracking-[0.2em] text-forest-900">
              {w.code}
            </div>
            <div className="mt-1 text-3xl font-extrabold text-stone-900 tabular-nums">
              {kz(w.amount)}
            </div>
            <div className="mt-2 text-[12.5px] text-stone-600">
              {st === "validated"
                ? "Código validado. O agente vai entregar o dinheiro e registar a conclusão."
                : `Dirija-se a ${unit?.name ?? "uma unidade AgroUpp"} com o seu documento de identificação. Válido até ${w.expiresAt ? dateTime(w.expiresAt) : "ao fim do dia"}.`}
            </div>
          </div>
        </div>
      )}
      <KV
        items={[
          ["Titular", `${owner?.name ?? ""} (${w.userId})`],
          ["Método", methodLabel(w)],
          ["Valor", <b className="tabular-nums">{kz(w.amount)}</b>],
          ["Taxa (simulada)", w.fee ? kz(w.fee) : "Sem taxa"],
          ["Valor líquido", <b className="tabular-nums">{kz(w.net)}</b>],
          ["Estado", withdrawalLabel(w)],
          ...(w.method === "qr"
            ? ([
                [
                  "Código",
                  isAdmin && st !== "completed" ? `${w.code?.slice(0, 2)}••-••••` : w.code,
                ],
                ["Unidade", unit ? `${unit.name} (${unit.id})` : "—"],
                ["Validade", w.expiresAt ? `Até ${dateTime(w.expiresAt)}` : "—"],
                [
                  "Validado por",
                  w.validatedBy
                    ? `${userName(db, w.validatedBy)} · ${dateTime(w.validatedAt!)}`
                    : "—",
                ],
              ] as [ReactNode, ReactNode][])
            : ([
                ["Beneficiário", `${w.beneficiary}${w.relationship ? ` · ${w.relationship}` : ""}`],
                [
                  "IBAN de destino",
                  <span className="inline-flex flex-wrap items-center gap-2 font-mono">
                    {ibanText}
                    {isAdmin && !revealed && w.iban && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-sans text-[12px] font-semibold text-forest-700 hover:underline"
                        onClick={() => {
                          revealIban(viewer.id, w.id);
                          setRevealed(true);
                        }}
                      >
                        <Eye className="size-3.5" /> Mostrar (registado)
                      </button>
                    )}
                  </span>,
                ],
                [
                  "Autorização de terceiro",
                  w.target === "third"
                    ? `Confirmada · ${dateTime(w.authorizedAt!)}`
                    : "Não aplicável",
                ],
                ["Prazo", "3 a 4 dias"],
                ["Referência", w.receiptRef ?? "—"],
              ] as [ReactNode, ReactNode][])),
          ["Concluído em", w.completedAt ? dateTime(w.completedAt) : "—"],
          ...(w.rejectReason
            ? ([["Motivo da rejeição", w.rejectReason]] as [ReactNode, ReactNode][])
            : []),
          ...(w.cancelReason
            ? ([["Motivo do cancelamento", w.cancelReason]] as [ReactNode, ReactNode][])
            : []),
        ]}
      />
      {w.method === "transfer" && ["requested", "processing"].includes(st) && (
        <Alert tone="info">
          A transferência ainda não foi concluída. O valor está reservado e não pode ser usado
          noutro levantamento.
        </Alert>
      )}
      <div>
        <div className="mb-2 text-[12px] font-bold tracking-wide text-stone-500 uppercase">
          Histórico da operação
        </div>
        <ol className="space-y-2.5 border-l-2 border-stone-200 pl-4">
          {w.history.map((h, i) => (
            <li key={i} className="relative">
              <span
                className={cn(
                  "absolute top-1 -left-[23px] size-3 rounded-full ring-2 ring-white",
                  WITHDRAWAL_STATUS[h.status].tone === "success"
                    ? "bg-leaf-500"
                    : WITHDRAWAL_STATUS[h.status].tone === "danger"
                      ? "bg-red-500"
                      : "bg-forest-400",
                )}
              />
              <div className="text-[13px] text-stone-800">{h.text}</div>
              <div className="text-[11px] text-stone-400">
                {dateTime(h.at)} · {h.by === "system" ? "Sistema" : userName(db, h.by)}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-wrap gap-2">
        {w.status === "completed" && (
          <Button icon={<Download className="size-4" />} onClick={() => downloadReceipt(db, w)}>
            Descarregar comprovativo
          </Button>
        )}
        {canCancel && (
          <Button
            variant="outline"
            className="text-red-700"
            icon={<Ban className="size-4" />}
            onClick={() => setCancel("")}
          >
            {w.method === "qr" ? "Cancelar código" : "Cancelar transferência"}
          </Button>
        )}
      </div>
      <Modal
        open={cancel != null}
        onClose={() => setCancel(null)}
        title={w.method === "qr" ? "Cancelar código QR" : "Cancelar transferência"}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancel(null)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const r = cancelWithdrawal(viewer.id, w.id, cancel ?? "");
                if (r.ok) setCancel(null);
              }}
            >
              Confirmar cancelamento
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[13px] text-stone-600">
            O valor de {kz(w.amount)} volta ao saldo disponível.
            {w.method === "qr" &&
              " O limite de um código QR por dia mantém-se: só poderá gerar outro amanhã."}
          </p>
          <Field label={isAdmin ? "Motivo (obrigatório)" : "Motivo (opcional)"} required={isAdmin}>
            <Textarea value={cancel ?? ""} onChange={(e) => setCancel(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function CreditDetail({ tx }: { tx: WalletTx }) {
  const db = useDB();
  const owner = db.users.find((u) => u.id === tx.userId);
  const orderLink =
    tx.orderId && owner
      ? owner.role === "transporter" && tx.transportId
        ? `/transporter/trips/${tx.transportId}`
        : `/${owner.role}/orders/${tx.orderId}`
      : undefined;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <IdTag id={tx.id} />
        <Badge tone={WALLET_TX_STATUS[tx.status].tone}>{WALLET_TX_STATUS[tx.status].label}</Badge>
      </div>
      <p className="text-sm text-stone-700">{tx.description}</p>
      {tx.gross != null && (
        <div className="rounded-xl bg-stone-50 p-3 text-[13px]">
          <div className="flex justify-between py-1">
            <span className="text-stone-600">Valor bruto</span>
            <b className="tabular-nums">{kz(tx.gross)}</b>
          </div>
          {tx.deductions?.map((d) => (
            <div key={d.label} className="flex justify-between py-1 text-red-700">
              <span>− {d.label}</span>
              <span className="tabular-nums">{kz(d.amount)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-stone-200 pt-2">
            <span className="font-semibold">Valor creditado</span>
            <b className="tabular-nums text-forest-800">{kz(tx.amount)}</b>
          </div>
        </div>
      )}
      <KV
        items={[
          [
            "Tipo",
            tx.type === "sale"
              ? "Venda de produtos"
              : tx.type === "transport"
                ? "Serviço de transporte"
                : "Ajuste administrativo",
          ],
          [
            "Pedido",
            orderLink ? (
              <Link to={orderLink} className="font-semibold text-forest-700 hover:underline">
                {tx.orderId}
              </Link>
            ) : (
              (tx.orderId ?? "—")
            ),
          ],
          ["Registado em", dateTime(tx.createdAt)],
          [
            "Disponível desde",
            tx.releasedAt
              ? dateTime(tx.releasedAt)
              : tx.status === "pending"
                ? "Após confirmação de receção pelo comprador"
                : "—",
          ],
          ...(tx.reason ? ([["Motivo", tx.reason]] as [ReactNode, ReactNode][]) : []),
          ...(tx.by ? ([["Registado por", userName(db, tx.by)]] as [ReactNode, ReactNode][]) : []),
        ]}
      />
    </div>
  );
}

// ---------------- Withdraw flow ----------------
type Flow = "choose" | "qr" | "transfer" | "summary" | "done";

export function WithdrawModal({
  open,
  onClose,
  owner,
  actor,
}: {
  open: boolean;
  onClose: () => void;
  owner: User;
  actor: User;
}) {
  const db = useDB();
  const wallet = walletOf(db, owner.id);
  const [flow, setFlow] = useState<Flow>("choose");
  const [amount, setAmount] = useState("");
  const units = db.units.filter((u) => ["operational", "moving"].includes(u.status));
  const agentUnit = owner.farmer?.agentId
    ? db.units.find((u) => u.agentId === owner.farmer!.agentId)
    : undefined;
  const [unitId, setUnitId] = useState("");
  const [t, setT] = useState<TransferInput>({ target: owner.iban ? "own" : "other", amount: 0 });
  const [doneId, setDoneId] = useState<string>();
  const today = qrToday(db, owner.id);
  const qrMax = Math.min(QR_MAX_AMOUNT, wallet.available);
  const value = Math.round(Number(amount) || 0);
  const { fee, net } = transferQuote(value, db.settings);
  const min = db.settings.wallet.transferMin;

  useEffect(() => {
    if (!open) return;
    setFlow("choose");
    setAmount("");
    setDoneId(undefined);
    setUnitId((agentUnit && units.includes(agentUnit) ? agentUnit : units[0])?.id ?? "");
    setT({
      target: owner.iban ? "own" : "other",
      amount: 0,
      beneficiary: "",
      iban: "",
      relationship: "",
      authorized: false,
    });
  }, [open]);

  const qrError = !value
    ? ""
    : value > QR_MAX_AMOUNT
      ? `O máximo por código QR é ${kz(QR_MAX_AMOUNT)}.`
      : value > wallet.available
        ? `Excede o saldo disponível (${kz(wallet.available)}).`
        : "";
  const trError = !value
    ? ""
    : value < min
      ? `O mínimo por transferência é ${kz(min)}.`
      : value > wallet.available
        ? `Excede o saldo disponível (${kz(wallet.available)}).`
        : net <= 0
          ? "O valor não cobre a taxa."
          : "";
  const ibanClean = (t.iban ?? "").replace(/\s/g, "").toUpperCase();
  const trTargetError =
    t.target === "own"
      ? owner.iban
        ? ""
        : "Sem IBAN registado."
      : !isValidIban(ibanClean)
        ? "IBAN inválido (AO06 + 21 dígitos)."
        : t.target === "third" &&
            ((t.beneficiary ?? "").trim().length < 3 || !t.relationship || !t.authorized)
          ? "Complete os dados do beneficiário e confirme a autorização."
          : "";
  const done = doneId ? db.withdrawals.find((w) => w.id === doneId) : undefined;
  const beneficiary =
    t.target === "own"
      ? owner.iban?.holder
      : t.target === "other"
        ? t.beneficiary?.trim() || owner.name
        : t.beneficiary;
  const destIban = t.target === "own" ? owner.iban?.iban : ibanClean;

  const MethodCard = ({
    icon,
    title,
    text,
    onClick,
    disabled,
    note,
  }: {
    icon: ReactNode;
    title: string;
    text: string;
    onClick: () => void;
    disabled?: boolean;
    note?: string;
  }) => (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition",
        disabled
          ? "cursor-not-allowed border-stone-200 bg-stone-50 opacity-70"
          : "border-stone-200 hover:border-forest-400 hover:bg-forest-50/50",
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-forest-800">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[14.5px] font-bold text-stone-900">{title}</span>
        <span className="block text-[12.5px] text-stone-600">{text}</span>
        {note && (
          <span className="mt-1 block text-[12px] font-semibold text-amber-700">{note}</span>
        )}
      </span>
    </button>
  );

  const footer =
    flow === "qr" ? (
      <>
        <Button variant="outline" onClick={() => setFlow("choose")}>
          Voltar
        </Button>
        <Button
          icon={<QrCode className="size-4" />}
          disabled={!value || !!qrError || !unitId}
          onClick={() => {
            const r = generateQrWithdrawal(actor.id, owner.id, value, unitId);
            if (r.ok) {
              setDoneId(r.value);
              setFlow("done");
            }
          }}
        >
          Gerar código QR
        </Button>
      </>
    ) : flow === "transfer" ? (
      <>
        <Button variant="outline" onClick={() => setFlow("choose")}>
          Voltar
        </Button>
        <Button
          disabled={!value || !!trError || !!trTargetError}
          onClick={() => setFlow("summary")}
        >
          Continuar
        </Button>
      </>
    ) : flow === "summary" ? (
      <>
        <Button variant="outline" onClick={() => setFlow("transfer")}>
          Alterar
        </Button>
        <Button
          icon={<Landmark className="size-4" />}
          onClick={() => {
            const r = requestTransfer(actor.id, owner.id, { ...t, iban: ibanClean, amount: value });
            if (r.ok) {
              setDoneId(r.value);
              setFlow("done");
            }
          }}
        >
          Confirmar transferência
        </Button>
      </>
    ) : flow === "done" ? (
      <Button onClick={onClose}>Concluir</Button>
    ) : (
      <Button variant="outline" onClick={onClose}>
        Fechar
      </Button>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        flow === "done"
          ? done?.method === "qr"
            ? "Código QR gerado"
            : "Transferência solicitada"
          : flow === "summary"
            ? "Resumo da transferência"
            : "Levantar dinheiro"
      }
      subtitle={
        actor.id !== owner.id
          ? `Em nome de ${owner.name} (${owner.id})`
          : `Saldo disponível: ${kz(wallet.available)}`
      }
      footer={footer}
    >
      {flow === "choose" && (
        <div className="space-y-3">
          {wallet.available <= 0 && (
            <Alert tone="warning" title="Sem saldo disponível">
              {wallet.pending > 0
                ? `Tem ${kz(wallet.pending)} pendentes. Ficam disponíveis quando o comprador confirmar a receção.`
                : "Ainda não há valores disponíveis para levantar."}
            </Alert>
          )}
          <MethodCard
            icon={<QrCode className="size-5" />}
            title="Levantamento presencial com código QR"
            text={`Até ${kz(QR_MAX_AMOUNT)} por dia, em dinheiro, numa unidade AgroUpp. Sem taxa.`}
            disabled={wallet.available <= 0 || !!today}
            note={
              today
                ? `Já gerou um código hoje (${today.id} · ${withdrawalLabel(today)}). Volte amanhã.`
                : undefined
            }
            onClick={() => {
              setAmount(String(qrMax));
              setFlow("qr");
            }}
          />
          <MethodCard
            icon={<Landmark className="size-5" />}
            title="Transferência bancária"
            text={`Para o IBAN registado, outro IBAN ou um terceiro. Prazo de 3 a 4 dias · taxa ${kz(db.settings.wallet.transferFee)}.`}
            disabled={wallet.available <= 0 || wallet.available < min}
            note={wallet.available > 0 && wallet.available < min ? `Mínimo ${kz(min)}.` : undefined}
            onClick={() => {
              setAmount(String(wallet.available));
              setFlow("transfer");
            }}
          />
          <p className="flex items-start gap-1.5 text-[12px] text-stone-500">
            <Info className="mt-0.5 size-3.5 shrink-0" /> Os valores pendentes não podem ser
            levantados. Operações simuladas no protótipo.
          </p>
        </div>
      )}
      {flow === "qr" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-stone-50 p-3 text-[13px]">
            <div>
              <div className="text-stone-500">Saldo disponível</div>
              <b className="tabular-nums">{kz(wallet.available)}</b>
            </div>
            <div>
              <div className="text-stone-500">Máximo permitido hoje</div>
              <b className="tabular-nums text-forest-800">{kz(qrMax)}</b>
            </div>
          </div>
          <Field label="Valor a levantar (Kz)" required error={qrError || undefined}>
            <Input
              type="number"
              min={1}
              max={qrMax}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            {[10000, 25000, qrMax]
              .filter((v, i, a) => v > 0 && v <= qrMax && a.indexOf(v) === i)
              .map((v) => (
                <Button key={v} size="xs" variant="subtle" onClick={() => setAmount(String(v))}>
                  {v === qrMax ? `Máximo · ${kz(v)}` : kz(v)}
                </Button>
              ))}
          </div>
          <Field label="Unidade AgroUpp para levantamento" required>
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.place.locality} {u.status === "moving" ? "(cabine móvel)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Alert tone="brand">
            Um código por dia, válido até às 23:59. O código não pode ser reutilizado e fica
            associado a si, ao valor e à data.
          </Alert>
        </div>
      )}
      {flow === "transfer" && (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                {
                  v: "own",
                  icon: <ShieldCheck className="size-4" />,
                  label: "IBAN registado",
                  text: owner.iban ? maskIban(owner.iban.iban) : "Nenhum registado",
                },
                {
                  v: "other",
                  icon: <Landmark className="size-4" />,
                  label: "Outro IBAN",
                  text: "Conta em seu nome",
                },
                {
                  v: "third",
                  icon: <Users className="size-4" />,
                  label: "Terceiro",
                  text: "Familiar, sócio, etc.",
                },
              ] as const
            ).map((o) => (
              <button
                key={o.v}
                type="button"
                disabled={o.v === "own" && !owner.iban}
                onClick={() => setT({ ...t, target: o.v })}
                className={cn(
                  "rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
                  t.target === o.v
                    ? "border-forest-500 bg-forest-50 ring-2 ring-forest-500/20"
                    : "border-stone-200 hover:bg-stone-50",
                )}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-bold text-stone-900">
                  {o.icon} {o.label}
                </span>
                <span className="mt-0.5 block font-mono text-[11.5px] text-stone-500">
                  {o.text}
                </span>
              </button>
            ))}
          </div>
          {!owner.iban && (
            <p className="text-[12px] text-stone-500">
              Pode registar um IBAN no{" "}
              <Link
                to={actor.id === owner.id ? `/${owner.role}/profile` : `/agent/farmers/${owner.id}`}
                className="font-semibold text-forest-700 hover:underline"
              >
                perfil
              </Link>{" "}
              (opcional).
            </p>
          )}
          {t.target !== "own" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="IBAN de destino"
                required
                className="sm:col-span-2"
                error={
                  t.iban && !isValidIban(ibanClean)
                    ? "Formato: AO06 seguido de 21 dígitos"
                    : undefined
                }
              >
                <Input
                  value={t.iban}
                  onChange={(e) => setT({ ...t, iban: e.target.value.toUpperCase() })}
                  placeholder="AO06 0000 0000 0000 0000 0000 0"
                  className="font-mono"
                />
              </Field>
              <Field
                label={
                  t.target === "third" ? "Nome completo do beneficiário" : "Titular (opcional)"
                }
                required={t.target === "third"}
              >
                <Input
                  value={t.beneficiary}
                  onChange={(e) => setT({ ...t, beneficiary: e.target.value })}
                  placeholder={t.target === "other" ? owner.name : "Nome como consta no banco"}
                />
              </Field>
              {t.target === "third" && (
                <Field label="Relação com o beneficiário" required>
                  <Select
                    value={t.relationship}
                    onChange={(e) => setT({ ...t, relationship: e.target.value })}
                  >
                    <option value="">Selecione…</option>
                    {[
                      "Familiar",
                      "Cônjuge",
                      "Sócio",
                      "Trabalhador",
                      "Fornecedor",
                      "Cooperativa",
                      "Outro",
                    ].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </Select>
                </Field>
              )}
              {t.target === "third" && (
                <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-950 sm:col-span-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-forest-700"
                    checked={!!t.authorized}
                    onChange={(e) => setT({ ...t, authorized: e.target.checked })}
                  />
                  <span>
                    Autorizo a AgroUpp a transferir este valor para o terceiro indicado e confirmo
                    que os dados estão corretos.
                  </span>
                </label>
              )}
            </div>
          )}
          <Field
            label="Valor a transferir (Kz)"
            required
            error={trError || undefined}
            hint={`Disponível ${kz(wallet.available)} · mínimo ${kz(min)}`}
          >
            <Input
              type="number"
              min={min}
              max={wallet.available}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        </div>
      )}
      {flow === "summary" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-stone-200 p-4">
            <KV
              cols={1}
              items={[
                ["Valor", <b className="tabular-nums">{kz(value)}</b>],
                [
                  "Beneficiário",
                  `${beneficiary}${t.target === "third" ? ` · ${t.relationship}` : ""}`,
                ],
                ["IBAN", <span className="font-mono">{formatIban(destIban ?? "")}</span>],
                ["Método", `Transferência bancária · ${TARGET_LABEL[t.target]}`],
                ["Prazo estimado", "3 a 4 dias"],
                ["Taxa (simulada)", kz(fee)],
                [
                  "Valor líquido a receber",
                  <b className="text-forest-800 tabular-nums">{kz(net)}</b>,
                ],
              ]}
            />
          </div>
          <Alert tone="info">
            Depois de confirmar, {kz(value)} ficam reservados. A transferência passa por
            "Solicitação criada" e "Em processamento" antes de ser concluída.
          </Alert>
        </div>
      )}
      {flow === "done" && done && <WithdrawalDetail w={done} viewer={actor} />}
    </Modal>
  );
}

// ---------------- Wallet summary (compact) ----------------
export function WalletSummary({ userId, onOpen }: { userId: string; onOpen?: () => void }) {
  const db = useDB();
  const w = walletOf(db, userId);
  return (
    <div className="grid grid-cols-3 gap-2">
      {[
        ["Disponível", w.available, "text-forest-800"],
        ["Pendente", w.pending, "text-amber-700"],
        ["Em levantamento", w.reserved, "text-stone-700"],
      ].map(([k, v, c]) => (
        <button
          key={k as string}
          type="button"
          onClick={onOpen}
          disabled={!onOpen}
          className="rounded-xl bg-stone-50 p-2.5 text-left enabled:hover:bg-stone-100"
        >
          <div className="text-[11px] font-semibold text-stone-500">{k}</div>
          <div className={cn("text-[15px] font-extrabold tabular-nums", c as string)}>
            {kz(v as number)}
          </div>
        </button>
      ))}
    </div>
  );
}

// ---------------- Wallet page ----------------
type Row =
  | { kind: "credit"; at: number; tx: WalletTx }
  | { kind: "withdrawal"; at: number; w: Withdrawal };

export function WalletPage({ user, owner: ownerProp }: { user: User; owner?: User }) {
  const db = useDB();
  const owner = ownerProp ?? user;
  const q = useQuery();
  const wallet = walletOf(db, owner.id);
  const [tab, setTab] = useState<"tx" | "wd">(q.get("tab") === "wd" ? "wd" : "tx");
  const [withdraw, setWithdraw] = useState(false);
  const [credit, setCredit] = useState<WalletTx | null>(null);
  const [filter, setFilter] = useState<"all" | "active" | "completed" | "closed">("all");
  const wid = q.get("w");
  const selected = wid
    ? db.withdrawals.find((w) => w.id === wid && w.userId === owner.id)
    : undefined;
  const base = ownerProp ? `/agent/farmer-wallet/${owner.id}` : `/${owner.role}/wallet`;
  const today = qrToday(db, owner.id);
  const activeToday =
    today && ["generated", "awaiting", "validated"].includes(effectiveWithdrawalStatus(today))
      ? today
      : undefined;

  const rows: Row[] = useMemo(
    () =>
      [
        ...wallet.credits.map((tx) => ({ kind: "credit" as const, at: tx.createdAt, tx })),
        ...wallet.withdrawals.map((w) => ({ kind: "withdrawal" as const, at: w.createdAt, w })),
      ].sort((a, b) => b.at - a.at),
    [wallet.credits, wallet.withdrawals],
  );
  const wds = wallet.withdrawals.filter((w) => {
    const st = effectiveWithdrawalStatus(w);
    if (filter === "active") return ACTIVE_WITHDRAWAL.includes(st);
    if (filter === "completed") return st === "completed";
    if (filter === "closed") return ["expired", "rejected", "cancelled"].includes(st);
    return true;
  });
  const fees = wallet.credits
    .filter((c) => c.status !== "cancelled")
    .reduce((s, c) => s + (c.deductions ?? []).reduce((x, d) => x + d.amount, 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={ownerProp ? `Carteira de ${owner.name}` : undefined}
        title="Carteira digital"
        subtitle={
          owner.role === "transporter"
            ? "Valores dos transportes realizados. Ficam disponíveis quando o comprador confirma a receção."
            : "Valores das vendas na AgroUpp. Ficam disponíveis quando o comprador confirma a receção."
        }
        actions={
          <Button icon={<ArrowUpRight className="size-4" />} onClick={() => setWithdraw(true)}>
            Levantar dinheiro
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-forest-900 via-forest-800 to-forest-700 p-5 text-white shadow-lg shadow-forest-900/20 sm:p-6">
          <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-leaf-400/15" />
          <div className="pointer-events-none absolute -bottom-20 left-10 size-48 rounded-full bg-white/5" />
          <div className="relative">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-leaf-100">
              <WalletIcon className="size-4" /> Saldo disponível
            </div>
            <div className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums sm:text-[44px]">
              {kz(wallet.available)}
            </div>
            <div className="mt-1 text-[12.5px] text-leaf-100/80">
              Titular: {owner.name} · {owner.id}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                icon={<QrCode className="size-4" />}
                onClick={() => setWithdraw(true)}
              >
                Levantar
              </Button>
              <Button
                variant="ghost"
                className="text-white hover:bg-white/10"
                icon={<Clock className="size-4" />}
                onClick={() => setTab("wd")}
              >
                Histórico de levantamentos
              </Button>
            </div>
            <div className="mt-5 flex items-start gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[11.5px] text-leaf-50">
              <Lock className="mt-0.5 size-3.5 shrink-0" /> A carteira recebe apenas pagamentos de
              pedidos AgroUpp. Não é possível adicionar dinheiro.
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Stat
            label="Saldo pendente"
            value={kz(wallet.pending)}
            hint="A aguardar confirmação de receção"
            icon={<Hourglass className="size-4" />}
            tone="warning"
          />
          <Stat
            label="Em levantamento"
            value={kz(wallet.reserved)}
            hint="Reservado até concluir"
            icon={<Clock className="size-4" />}
            tone="info"
            onClick={() => {
              setTab("wd");
              setFilter("active");
            }}
          />
          <Stat
            label="Total recebido"
            value={kz(wallet.received)}
            hint={`Taxas descontadas: ${kz(fees)}`}
            icon={<ArrowDownLeft className="size-4" />}
            tone="success"
          />
          <Stat
            label="Total levantado"
            value={kz(wallet.withdrawn)}
            hint={`${wallet.withdrawals.filter((w) => w.status === "completed").length} levantamentos`}
            icon={<ArrowUpRight className="size-4" />}
            tone="brand"
          />
        </div>
      </div>

      {activeToday && (
        <Card className="border-forest-200 bg-forest-50/40">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <QrImage text={qrPayload(activeToday)} size={112} />
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="text-sm font-bold text-stone-900">Código de hoje</span>
                <WithdrawalBadge w={activeToday} />
              </div>
              <div className="font-mono text-xl font-extrabold tracking-[0.18em] text-forest-900">
                {activeToday.code}
              </div>
              <div className="text-[12.5px] text-stone-600">
                {kz(activeToday.amount)} · {db.units.find((u) => u.id === activeToday.unitId)?.name}{" "}
                · válido até {dateTime(activeToday.expiresAt!)}
              </div>
            </div>
            <Button variant="outline" onClick={() => navigate(`${base}?w=${activeToday.id}`)}>
              Ver código
            </Button>
          </div>
        </Card>
      )}

      <Card padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 p-4">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "tx", label: "Transações", count: rows.length },
              { value: "wd", label: "Levantamentos", count: wallet.withdrawals.length },
            ]}
          />
          {tab === "wd" && (
            <Segmented
              size="sm"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Todos" },
                { value: "active", label: "Em curso" },
                { value: "completed", label: "Concluídos" },
                { value: "closed", label: "Expirados/rejeitados" },
              ]}
            />
          )}
        </div>
        {tab === "tx" ? (
          rows.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<WalletIcon className="size-5" />}
                title="Sem movimentos"
                text="Os pagamentos dos pedidos aparecem aqui assim que forem confirmados."
              />
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {rows.map((r) =>
                r.kind === "credit" ? (
                  <li key={r.tx.id}>
                    <button
                      type="button"
                      onClick={() => setCredit(r.tx)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50"
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-full",
                          r.tx.amount < 0
                            ? "bg-red-100 text-red-700"
                            : r.tx.status === "pending"
                              ? "bg-amber-100 text-amber-700"
                              : r.tx.status === "cancelled"
                                ? "bg-stone-100 text-stone-400"
                                : "bg-leaf-100 text-leaf-700",
                        )}
                      >
                        <ArrowDownLeft className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-stone-900">
                          {r.tx.description}
                        </span>
                        <span className="block text-[11.5px] text-stone-500">
                          {dateTime(r.tx.createdAt)}
                          {r.tx.deductions?.length
                            ? ` · taxas ${kz(r.tx.deductions.reduce((s, d) => s + d.amount, 0))}`
                            : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span
                          className={cn(
                            "block text-[14px] font-bold tabular-nums",
                            r.tx.status === "cancelled"
                              ? "text-stone-400 line-through"
                              : r.tx.amount < 0
                                ? "text-red-700"
                                : "text-forest-800",
                          )}
                        >
                          {r.tx.amount > 0 ? "+" : ""}
                          {kz(r.tx.amount)}
                        </span>
                        <Badge tone={WALLET_TX_STATUS[r.tx.status].tone}>
                          {WALLET_TX_STATUS[r.tx.status].label}
                        </Badge>
                      </span>
                    </button>
                  </li>
                ) : (
                  <li key={r.w.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`${base}?w=${r.w.id}`)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-700">
                        {r.w.method === "qr" ? (
                          <QrCode className="size-4" />
                        ) : (
                          <Landmark className="size-4" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-stone-900">
                          {r.w.method === "qr"
                            ? "Levantamento presencial"
                            : `Transferência para ${r.w.beneficiary}`}
                        </span>
                        <span className="block text-[11.5px] text-stone-500">
                          {r.w.id} · {dateTime(r.w.createdAt)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span
                          className={cn(
                            "block text-[14px] font-bold tabular-nums",
                            ["cancelled", "expired", "rejected"].includes(
                              effectiveWithdrawalStatus(r.w),
                            )
                              ? "text-stone-400 line-through"
                              : "text-stone-900",
                          )}
                        >
                          −{kz(r.w.amount)}
                        </span>
                        <WithdrawalBadge w={r.w} />
                      </span>
                    </button>
                  </li>
                ),
              )}
            </ul>
          )
        ) : (
          <Table
            rows={wds}
            rowKey={(w) => w.id}
            onRowClick={(w) => navigate(`${base}?w=${w.id}`)}
            empty={
              <div className="p-6 text-center text-[13px] text-stone-500">
                Sem levantamentos neste filtro.
              </div>
            }
            columns={[
              {
                key: "id",
                header: "ID",
                render: (w) => <span className="font-mono text-[12px] font-semibold">{w.id}</span>,
              },
              {
                key: "d",
                header: "Data",
                render: (w) => dateFull(w.createdAt),
                hideOnMobile: true,
              },
              {
                key: "v",
                header: "Valor",
                render: (w) => <b className="tabular-nums">{kz(w.amount)}</b>,
              },
              {
                key: "m",
                header: "Método",
                render: (w) => (w.method === "qr" ? "QR presencial" : "Transferência"),
                hideOnMobile: true,
              },
              {
                key: "b",
                header: "IBAN / beneficiário",
                hideOnMobile: true,
                render: (w) =>
                  w.method === "qr" ? (
                    (db.units.find((u) => u.id === (w.validatedUnitId ?? w.unitId))?.name ?? "—")
                  ) : (
                    <span className="text-[12px]">
                      {w.beneficiary} · <span className="font-mono">{maskIban(w.iban)}</span>
                    </span>
                  ),
              },
              { key: "s", header: "Estado", render: (w) => <WithdrawalBadge w={w} /> },
              {
                key: "c",
                header: "Conclusão",
                render: (w) => (w.completedAt ? dateFull(w.completedAt) : "—"),
                hideOnMobile: true,
              },
              {
                key: "r",
                header: "",
                render: (w) =>
                  w.status === "completed" ? (
                    <Button
                      size="xs"
                      variant="ghost"
                      icon={<ReceiptText className="size-3.5" />}
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadReceipt(db, w);
                      }}
                    >
                      <span className="hidden sm:inline">Comprovativo</span>
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
      </Card>

      <Card>
        <CardHeader title="Como funciona" icon={<Info className="size-4" />} />
        <div className="grid gap-3 text-[13px] text-stone-600 sm:grid-cols-3">
          <div className="flex gap-2.5">
            <Building2 className="mt-0.5 size-4 shrink-0 text-forest-600" />
            <span>
              <b className="text-stone-800">Pagamento retido.</b> O comprador paga à AgroUpp. O
              valor fica pendente até confirmar a receção com fotografia.
            </span>
          </div>
          <div className="flex gap-2.5">
            <QrCode className="mt-0.5 size-4 shrink-0 text-forest-600" />
            <span>
              <b className="text-stone-800">QR presencial.</b> Até {kz(QR_MAX_AMOUNT)} por dia, em
              dinheiro, numa unidade AgroUpp com documento de identificação.
            </span>
          </div>
          <div className="flex gap-2.5">
            <Landmark className="mt-0.5 size-4 shrink-0 text-forest-600" />
            <span>
              <b className="text-stone-800">Transferência.</b> Para o seu IBAN, outro IBAN ou um
              terceiro autorizado. Prazo de 3 a 4 dias.
            </span>
          </div>
        </div>
      </Card>

      <WithdrawModal
        open={withdraw}
        onClose={() => setWithdraw(false)}
        owner={owner}
        actor={user}
      />
      <Modal
        open={!!selected}
        onClose={() => navigate(base, true)}
        title="Detalhe do levantamento"
        size="lg"
      >
        {selected && <WithdrawalDetail w={selected} viewer={user} />}
      </Modal>
      <Modal open={!!credit} onClose={() => setCredit(null)} title="Detalhe do movimento" size="md">
        {credit && <CreditDetail tx={credit} />}
      </Modal>
    </div>
  );
}
