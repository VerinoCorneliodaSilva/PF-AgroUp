import { useRef, useState } from "react";
import {
  BadgeCheck,
  CreditCard,
  Eye,
  FileUp,
  Landmark,
  ReceiptText,
  ShieldAlert,
  Wallet,
  XCircle,
} from "lucide-react";
import type { Order, User } from "../data/types";
import { toast, useDB } from "../store/db";
import {
  isPaymentConfirmed,
  orderFinance,
  PAYMENT_STATUS,
  paymentReady,
  userName,
  WALLET_TX_STATUS,
} from "../store/selectors";
import {
  adminConfirmPayment,
  adminRejectPaymentProof,
  generatePaymentReference,
  setPaymentStatus,
  simulateReferencePayment,
  uploadPaymentProof,
} from "../store/actions";
import {
  Alert,
  Button,
  Card,
  CardHeader,
  cn,
  Field,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from "./ui";
import {
  compressImage,
  dateTime,
  fileToDataURL,
  formatBytes,
  kz,
  openDataUrl,
} from "../lib/format";

function RefBox({ order }: { order: Order }) {
  const ref = order.paymentRef!;
  const rows: [string, string][] = [
    ["Entidade", ref.entity],
    ["Referência", ref.reference],
    ["Montante", kz(ref.amount)],
  ];
  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
      <div className="grid grid-cols-3 gap-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <div className="text-[10.5px] font-semibold tracking-wide text-stone-500 uppercase">
              {k}
            </div>
            <div className="font-mono text-[14px] font-bold text-stone-900 tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 text-[11.5px] text-stone-500">
        {ref.paidAt ? `Pago em ${dateTime(ref.paidAt)}` : `Válida até ${dateTime(ref.expiresAt)}`} ·
        Multicaixa (simulado)
      </div>
    </div>
  );
}

export function ProofView({ proof }: { proof: NonNullable<Order["paymentRef"]>["proof"] }) {
  const [open, setOpen] = useState(false);
  if (!proof) return null;
  const image = proof.mime.startsWith("image/");
  return (
    <>
      <button
        type="button"
        onClick={() => (image ? setOpen(true) : openDataUrl(proof.data))}
        className="flex w-full items-center gap-3 rounded-xl border border-stone-200 bg-white p-2.5 text-left hover:bg-stone-50"
      >
        {image ? (
          <img src={proof.data} alt="" className="size-11 rounded-lg object-cover" />
        ) : (
          <span className="flex size-11 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <ReceiptText className="size-5" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-stone-800">
            {proof.name}
          </span>
          <span className="block text-[11.5px] text-stone-500">Enviado {dateTime(proof.at)}</span>
        </span>
        <Eye className="size-4 text-stone-400" />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Comprovativo de pagamento"
        subtitle={proof.name}
        size="lg"
      >
        <img src={proof.data} alt={proof.name} className="mx-auto max-h-[70vh] rounded-lg" />
      </Modal>
    </>
  );
}

export function PaymentCard({ order: o, user }: { order: Order; user: User }) {
  const db = useDB();
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{
    kind: "confirm" | "reject" | "status";
    text: string;
    status: Order["payment"];
  } | null>(null);
  const isBuyer = user.id === o.buyerId;
  const isAdmin = user.role === "admin";
  const farmer = db.users.find((u) => u.id === o.farmerId);
  const farmerSide =
    user.id === o.farmerId || (user.role === "agent" && farmer?.farmer?.agentId === user.id);
  const t = o.transportId ? db.transports.find((x) => x.id === o.transportId) : undefined;
  const isTransporter = !!t && t.transporterId === user.id;
  const ref = o.paymentRef;
  const ready = paymentReady(db, o);
  const paid = isPaymentConfirmed(o);
  const f = orderFinance(db, o);
  const credits = db.walletTx.filter(
    (x) =>
      x.orderId === o.id &&
      (isAdmin || x.userId === user.id || (farmerSide && x.userId === o.farmerId)),
  );
  const stale = !!ref && !paid && ref.amount !== f.buyerTotal;

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 1024 * 1024 && !file.type.startsWith("image/"))
      return toast(`O ficheiro tem ${formatBytes(file.size)}. O limite é 1 MB.`, "error");
    const data = file.type.startsWith("image/")
      ? await compressImage(file, 1280, 0.75)
      : await fileToDataURL(file);
    uploadPaymentProof(user.id, o.id, {
      name: file.name,
      mime: file.type.startsWith("image/") ? "image/jpeg" : file.type,
      data,
    });
  };

  if (!isBuyer && !isAdmin && !farmerSide && !isTransporter) return null;

  return (
    <Card>
      <CardHeader
        title="Pagamento"
        subtitle="Pagamento por referência · simulado"
        icon={<CreditCard className="size-4" />}
        action={<StatusBadge map={PAYMENT_STATUS} value={o.payment} />}
      />
      <div className="space-y-3">
        {!ref && o.status === "cancelled" ? (
          <p className="text-[13px] text-stone-500">Pedido cancelado sem pagamento.</p>
        ) : !ref && !ready ? (
          <Alert tone="info">
            {o.transportMode === "agroupp"
              ? "A referência de pagamento fica disponível quando o transportador confirmar o transporte e o valor final estiver definido."
              : "A referência de pagamento fica disponível depois de o agricultor confirmar a venda."}
          </Alert>
        ) : !ref ? (
          isBuyer || isAdmin ? (
            <>
              <p className="text-[13px] text-stone-600">
                Total a pagar: <b className="text-stone-900">{kz(f.buyerTotal)}</b>. O valor fica
                retido pela AgroUpp até confirmar a receção.
              </p>
              <Button
                block
                icon={<Landmark className="size-4" />}
                onClick={() => generatePaymentReference(user.id, o.id)}
              >
                Gerar referência de pagamento
              </Button>
            </>
          ) : (
            <p className="text-[13px] text-stone-500">
              A aguardar que o comprador gere a referência de pagamento.
            </p>
          )
        ) : (
          <>
            <RefBox order={o} />
            {stale && (isBuyer || isAdmin) && (
              <Alert
                tone="warning"
                action={
                  <Button size="sm" onClick={() => generatePaymentReference(user.id, o.id)}>
                    Atualizar
                  </Button>
                }
              >
                O total do pedido mudou para {kz(f.buyerTotal)}. Gere uma nova referência.
              </Alert>
            )}
            {paid ? (
              <div className="flex items-start gap-2 rounded-xl bg-forest-50 p-3 text-[13px] text-forest-900 ring-1 ring-forest-100">
                <BadgeCheck className="mt-0.5 size-4 shrink-0" />
                <span>
                  Pagamento confirmado (
                  {ref.method === "proof" ? "comprovativo validado" : "referência"}
                  {ref.confirmedBy && ref.confirmedBy !== "system"
                    ? ` por ${userName(db, ref.confirmedBy)}`
                    : ""}
                  ).{" "}
                  {o.status === "completed"
                    ? "Os fundos já foram libertados."
                    : "Os fundos ficam pendentes até o comprador confirmar a receção com fotografia."}
                </span>
              </div>
            ) : o.payment === "refunded" ? (
              <Alert tone="info">Pagamento devolvido ao comprador.</Alert>
            ) : (
              <>
                {ref.rejectedReason && (
                  <Alert tone="danger" title="Comprovativo rejeitado">
                    {ref.rejectedReason}
                  </Alert>
                )}
                {ref.proof && !ref.rejectedReason && (
                  <Alert tone="warning">
                    Comprovativo enviado. A aguardar validação pela AgroUpp.
                  </Alert>
                )}
                {ref.proof && <ProofView proof={ref.proof} />}
                {isBuyer && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button
                      icon={<CreditCard className="size-4" />}
                      onClick={() => simulateReferencePayment(user.id, o.id)}
                    >
                      Simular pagamento
                    </Button>
                    <Button
                      variant="outline"
                      icon={<FileUp className="size-4" />}
                      onClick={() => fileRef.current?.click()}
                    >
                      {ref.proof ? "Substituir comprovativo" : "Enviar comprovativo"}
                    </Button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*,application/pdf"
                      hidden
                      onChange={(e) => {
                        upload(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </div>
                )}
                {isAdmin && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button
                      icon={<BadgeCheck className="size-4" />}
                      onClick={() => setNote({ kind: "confirm", text: "", status: o.payment })}
                    >
                      {ref.proof ? "Validar pagamento" : "Confirmar manualmente"}
                    </Button>
                    {ref.proof && !ref.rejectedReason && (
                      <Button
                        variant="outline"
                        className="text-red-700"
                        icon={<XCircle className="size-4" />}
                        onClick={() => setNote({ kind: "reject", text: "", status: o.payment })}
                      >
                        Rejeitar comprovativo
                      </Button>
                    )}
                  </div>
                )}
                {!isBuyer && !isAdmin && (
                  <p className="text-[12.5px] text-stone-500">
                    A aguardar o pagamento do comprador.
                  </p>
                )}
              </>
            )}
          </>
        )}
        {credits.length > 0 && (
          <div className="border-t border-stone-100 pt-3">
            <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-stone-700">
              <Wallet className="size-3.5" /> Créditos nas carteiras
            </div>
            <ul className="space-y-1.5">
              {credits.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="min-w-0 truncate text-stone-700">
                    {userName(db, c.userId)} ·{" "}
                    <span className="text-stone-500">
                      {c.type === "sale" ? "venda" : "transporte"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <b className="tabular-nums">{kz(c.amount)}</b>
                    <StatusBadge map={WALLET_TX_STATUS} value={c.status} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {isAdmin && (
          <Button
            variant="ghost"
            size="sm"
            block
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setNote({ kind: "status", text: "", status: o.payment })}
          >
            Alterar estado de pagamento (intervenção)
          </Button>
        )}
      </div>
      <Modal
        open={!!note}
        onClose={() => setNote(null)}
        title={
          note?.kind === "confirm"
            ? "Validar pagamento"
            : note?.kind === "reject"
              ? "Rejeitar comprovativo"
              : "Intervenção administrativa"
        }
        subtitle={`${o.id} · ${kz(ref?.amount ?? f.buyerTotal)}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setNote(null)}>
              Cancelar
            </Button>
            <Button
              variant={note?.kind === "reject" ? "danger" : "primary"}
              onClick={() => {
                if (!note) return;
                const r =
                  note.kind === "confirm"
                    ? adminConfirmPayment(user.id, o.id, note.text)
                    : note.kind === "reject"
                      ? adminRejectPaymentProof(user.id, o.id, note.text)
                      : setPaymentStatus(user.id, o.id, note.status, note.text);
                if (r.ok) setNote(null);
              }}
            >
              Registar
            </Button>
          </>
        }
      >
        {note && (
          <div className="space-y-3">
            {note.kind === "status" && (
              <Field label="Novo estado">
                <Select
                  value={note.status}
                  onChange={(e) => setNote({ ...note, status: e.target.value as Order["payment"] })}
                >
                  {Object.entries(PAYMENT_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={note.kind === "confirm" ? "Nota de validação" : "Motivo"} required>
              <Textarea
                value={note.text}
                onChange={(e) => setNote({ ...note, text: e.target.value })}
                placeholder={
                  note.kind === "confirm"
                    ? "Ex.: valor confirmado no extrato de 12/05."
                    : "Descreva o motivo"
                }
              />
            </Field>
            <p
              className={cn(
                "text-[12px]",
                note.kind === "status" ? "text-amber-700" : "text-stone-500",
              )}
            >
              {note.kind === "status"
                ? "A alteração fica registada na auditoria financeira com o motivo. Confirmar o pagamento credita as carteiras; anular ou reembolsar cancela os créditos pendentes."
                : "Fica registado no histórico de auditoria."}
            </p>
          </div>
        )}
      </Modal>
    </Card>
  );
}
