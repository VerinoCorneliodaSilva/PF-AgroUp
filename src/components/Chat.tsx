import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lock,
  MessagesSquare,
  Mic,
  Music,
  Paperclip,
  Phone,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from "lucide-react";
import type { Attachment, Conversation, DB, Message, User } from "../data/types";
import { toast, useDB } from "../store/db";
import {
  contactFor,
  conversationsFor,
  findOrder,
  findUser,
  ROLE_LABEL,
  userName,
} from "../store/selectors";
import {
  attachmentLabel,
  deleteMessage,
  markConversationRead,
  sendMessage,
} from "../store/actions";
import { Avatar, Badge, Button, cn, EmptyState, IdTag, Modal, SearchInput, Segmented } from "./ui";
import { CameraModal } from "./PhotoCapture";
import {
  compressImage,
  dateFull,
  downloadDataUrl,
  duration,
  fileToDataURL,
  formatBytes,
  openDataUrl,
  time,
} from "../lib/format";
import { Link, navigate } from "../lib/router";

export function participantId(user: User) {
  return user.role === "admin" ? "SUPPORT" : user.id;
}

export function convTitle(db: DB, c: Conversation, viewerPid: string) {
  if (c.title && c.context?.type === "support") return c.title;
  const others = c.participants.filter((p) => p !== viewerPid);
  const names = others.map((p) => (p === "SUPPORT" ? "Apoio AgroUpp" : userName(db, p)));
  return c.title ? `${c.title} · ${names.join(", ")}` : names.join(", ");
}

export function contextLink(db: DB, user: User, c: Conversation) {
  if (!c.context) return undefined;
  const r = user.role;
  if (c.context.type === "order")
    return r === "transporter" ? undefined : `/${r}/orders/${c.context.id}`;
  if (c.context.type === "transport")
    return r === "transporter"
      ? `/transporter/trips/${c.context.id}`
      : `/${r}/transports/${c.context.id}`;
  if (c.context.type === "support")
    return r === "admin" ? `/admin/support/${c.context.id}` : `/${r}/support`;
  if (c.context.type === "product")
    return r === "buyer" ? `/buyer/product/${c.context.id}` : `/${r}/products/${c.context.id}`;
  return undefined;
}

const CTX_LABEL: Record<string, string> = {
  order: "Pedido",
  transport: "Transporte",
  support: "Apoio",
  product: "Produto",
};

const MAX_FILE = 1024 * 1024;
const MAX_AUDIO_SECS = 120;

export function messagePreview(m: Message) {
  if (m.deletedAt) return "Esta mensagem foi apagada.";
  if (m.attachment) return `${attachmentLabel(m.attachment)}${m.text ? ` · ${m.text}` : ""}`;
  return m.text;
}

export function ConvAvatar({
  conv,
  pid,
  size = 36,
}: {
  conv: Conversation;
  pid: string;
  size?: number;
}) {
  const others = conv.participants.filter((p) => p !== pid);
  if (others.length <= 1) return <Avatar userId={others[0]} size={size} />;
  const s = Math.round(size * 0.72);
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Avatar userId={others[0]} size={s} className="absolute top-0 left-0 ring-2 ring-white" />
      <Avatar userId={others[1]} size={s} className="absolute right-0 bottom-0 ring-2 ring-white" />
    </span>
  );
}

function useRecorder(onDone: (a: Attachment) => void) {
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const started = useRef(0);
  const cancelled = useRef(false);

  const stop = () => {
    if (rec.current?.state === "recording") rec.current.stop();
  };
  const cancel = () => {
    cancelled.current = true;
    stop();
  };
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast(
        "A gravação de áudio não está disponível neste navegador. Anexe um ficheiro de áudio.",
        "error",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      chunks.current = [];
      cancelled.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        window.clearInterval(timer.current);
        setRecording(false);
        if (cancelled.current) return;
        const length = (Date.now() - started.current) / 1000;
        const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        if (length < 1) return toast("Gravação demasiado curta.", "error");
        if (blob.size > MAX_FILE) return toast("Gravação demasiado longa para enviar.", "error");
        const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
        onDone({
          kind: "audio",
          name: `mensagem-de-voz-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${ext}`,
          mime: blob.type,
          size: blob.size,
          data: await fileToDataURL(blob),
          duration: Math.round(length),
        });
      };
      r.start();
      rec.current = r;
      started.current = Date.now();
      setSecs(0);
      setRecording(true);
      timer.current = window.setInterval(() => {
        const s = (Date.now() - started.current) / 1000;
        setSecs(s);
        if (s >= MAX_AUDIO_SECS) stop();
      }, 250);
    } catch {
      toast(
        "Não foi possível aceder ao microfone. Verifique as permissões ou anexe um ficheiro de áudio.",
        "error",
      );
    }
  };
  useEffect(
    () => () => {
      cancelled.current = true;
      window.clearInterval(timer.current);
      if (rec.current?.state === "recording") rec.current.stop();
    },
    [],
  );
  return { recording, secs, start, stop, cancel };
}

function AttachmentView({
  a,
  mine,
  onOpenImage,
}: {
  a: Attachment;
  mine: boolean;
  onOpenImage: () => void;
}) {
  if (a.kind === "image")
    return (
      <button
        type="button"
        onClick={onOpenImage}
        className="block overflow-hidden rounded-xl"
        aria-label="Ver fotografia"
      >
        <img src={a.data} alt={a.name} className="max-h-72 w-full min-w-40 object-cover" />
      </button>
    );
  if (a.kind === "audio")
    return (
      <div
        className={cn(
          "flex min-w-56 flex-col gap-1 rounded-xl p-2",
          mine ? "bg-white/10" : "bg-stone-50",
        )}
      >
        <div
          className={cn(
            "flex items-center gap-1.5 text-[11.5px] font-semibold",
            mine ? "text-leaf-100" : "text-stone-600",
          )}
        >
          <Mic className="size-3.5" /> Mensagem de voz
          {a.duration ? ` · ${duration(a.duration)}` : ""}
        </div>
        <audio controls src={a.data} className="h-9 w-full max-w-64" preload="metadata" />
      </div>
    );
  return (
    <div
      className={cn(
        "flex min-w-56 items-center gap-3 rounded-xl p-2.5",
        mine ? "bg-white/10" : "bg-stone-50 ring-1 ring-stone-200",
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg",
          mine ? "bg-white/15 text-white" : "bg-forest-100 text-forest-800",
        )}
      >
        <FileText className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold">{a.name}</div>
        <div className={cn("text-[11px]", mine ? "text-leaf-100/80" : "text-stone-500")}>
          {(a.name.split(".").pop() ?? "").toUpperCase()} · {formatBytes(a.size)}
        </div>
      </div>
      <button
        type="button"
        title="Abrir"
        aria-label="Abrir ficheiro"
        onClick={() => openDataUrl(a.data)}
        className={cn("rounded-lg p-1.5", mine ? "hover:bg-white/15" : "hover:bg-stone-200")}
      >
        <ExternalLink className="size-4" />
      </button>
      <button
        type="button"
        title="Descarregar"
        aria-label="Descarregar ficheiro"
        onClick={() => downloadDataUrl(a.data, a.name)}
        className={cn("rounded-lg p-1.5", mine ? "hover:bg-white/15" : "hover:bg-stone-200")}
      >
        <Download className="size-4" />
      </button>
    </div>
  );
}

function MessageMenu({
  m,
  mine,
  onClose,
  onDelete,
}: {
  m: Message;
  mine: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  const item = "flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] hover:bg-stone-50";
  return (
    <>
      <button
        type="button"
        aria-label="Fechar menu"
        className="fixed inset-0 z-30 cursor-default"
        onClick={onClose}
      />
      <div
        className={cn(
          "absolute top-6 z-40 w-48 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 text-stone-800 shadow-lg",
          mine ? "right-0" : "left-0",
        )}
      >
        {m.text && (
          <button
            type="button"
            className={item}
            onClick={() => {
              navigator.clipboard?.writeText(m.text).then(
                () => toast("Texto copiado."),
                () => toast("Não foi possível copiar.", "error"),
              );
              onClose();
            }}
          >
            <Copy className="size-4 text-stone-500" /> Copiar texto
          </button>
        )}
        {m.attachment && (
          <button
            type="button"
            className={item}
            onClick={() => {
              downloadDataUrl(m.attachment!.data, m.attachment!.name);
              onClose();
            }}
          >
            <Download className="size-4 text-stone-500" /> Descarregar anexo
          </button>
        )}
        {mine && (
          <button
            type="button"
            className={cn(item, "text-red-600")}
            onClick={() => {
              onClose();
              onDelete();
            }}
          >
            <Trash2 className="size-4" /> Apagar mensagem
          </button>
        )}
        {!m.text && !m.attachment && !mine && (
          <div className="px-3 py-2 text-[12px] text-stone-500">Sem ações disponíveis</div>
        )}
      </div>
    </>
  );
}

export function ChatThread({
  convId,
  user,
  className,
  height = "h-[60vh]",
  hideHeader,
  onBack,
}: {
  convId: string;
  user: User;
  className?: string;
  height?: string;
  hideHeader?: boolean;
  onBack?: () => void;
}) {
  const db = useDB();
  const pid = participantId(user);
  const conv = db.conversations.find((c) => c.id === convId);
  const msgs = useMemo(
    () => db.messages.filter((m) => m.conversationId === convId).sort((a, b) => a.at - b.at),
    [db.messages, convId],
  );
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Attachment | null>(null);
  const [attachMenu, setAttachMenu] = useState(false);
  const [cam, setCam] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Message | null>(null);
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const [busy, setBusy] = useState(false);
  const imageRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const press = useRef<number | undefined>(undefined);
  const recorder = useRecorder((a) => setDraft(a));

  useEffect(() => {
    markConversationRead(pid, convId);
    endRef.current?.scrollIntoView({ block: "end" });
  }, [convId, msgs.length, pid]);

  useEffect(() => {
    setDraft(null);
    setText("");
  }, [convId]);

  if (!conv) return <EmptyState title="Conversa não encontrada" />;
  const order = conv.context?.type === "order" ? findOrder(db, conv.context.id) : undefined;
  const locked =
    !!order && order.conversationId === conv.id && !order.chatOpen && pid === order.buyerId;
  const isParticipant = conv.participants.includes(pid);
  const others = conv.participants
    .filter((p) => p !== pid && p !== "SUPPORT")
    .map((p) => findUser(db, p))
    .filter(Boolean) as User[];
  const phoneTarget = others.length === 1 ? others[0] : undefined;
  const contact = phoneTarget ? contactFor(db, user, phoneTarget) : undefined;
  const link = contextLink(db, user, conv);
  const relayFarmer = user.role === "agent" && order ? order.farmerId : undefined;
  const readers = conv.participants.filter((p) => p !== pid);

  const send = () => {
    if (!text.trim() && !draft) return;
    const r = sendMessage(
      pid,
      convId,
      text,
      relayFarmer && conv.participants.includes(relayFarmer) ? relayFarmer : undefined,
      draft ?? undefined,
    );
    if (r.ok) {
      setText("");
      setDraft(null);
    }
  };

  const pickFile = async (f: File | undefined, kind: Attachment["kind"]) => {
    if (!f) return;
    setBusy(true);
    try {
      if (
        kind === "image" ||
        (kind === "file" && f.type.startsWith("image/") && !f.type.includes("svg"))
      ) {
        if (!f.type.startsWith("image/")) return toast("Escolha um ficheiro de imagem.", "error");
        const data = await compressImage(f, 1280, 0.75);
        return setDraft({
          kind: "image",
          name: f.name.replace(/\.\w+$/, "") + ".jpg",
          mime: "image/jpeg",
          size: Math.round(data.length * 0.75),
          data,
        });
      }
      if (kind === "audio" && !f.type.startsWith("audio/"))
        return toast("Escolha um ficheiro de áudio.", "error");
      if (f.size > MAX_FILE)
        return toast(
          `O ficheiro tem ${formatBytes(f.size)}. O limite neste protótipo é 1 MB.`,
          "error",
        );
      const data = await fileToDataURL(f);
      let secs: number | undefined;
      if (kind === "audio")
        secs = await new Promise<number | undefined>((resolve) => {
          const el = new Audio();
          el.preload = "metadata";
          el.onloadedmetadata = () =>
            resolve(Number.isFinite(el.duration) ? Math.round(el.duration) : undefined);
          el.onerror = () => resolve(undefined);
          el.src = data;
          setTimeout(() => resolve(undefined), 1500);
        });
      setDraft({
        kind,
        name: f.name,
        mime: f.type || "application/octet-stream",
        size: f.size,
        data,
        duration: secs,
      });
    } catch {
      toast("Não foi possível ler o ficheiro.", "error");
    } finally {
      setBusy(false);
    }
  };

  const attachOptions = [
    {
      icon: <ImageIcon className="size-4" />,
      label: "Fotografia da galeria",
      tone: "bg-sky-100 text-sky-700",
      run: () => imageRef.current?.click(),
    },
    {
      icon: <Camera className="size-4" />,
      label: "Tirar fotografia",
      tone: "bg-forest-100 text-forest-800",
      run: () => setCam(true),
    },
    {
      icon: <FileText className="size-4" />,
      label: "Documento ou ficheiro",
      tone: "bg-amber-100 text-amber-800",
      run: () => docRef.current?.click(),
    },
    {
      icon: <Music className="size-4" />,
      label: "Ficheiro de áudio",
      tone: "bg-violet-100 text-violet-700",
      run: () => audioRef.current?.click(),
    },
  ];

  let lastDay = "";
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white",
        height,
        className,
      )}
    >
      {!hideHeader && (
        <div className="flex items-center gap-3 border-b border-stone-100 px-4 py-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="-ml-1 rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 lg:hidden"
              aria-label="Voltar"
            >
              <ArrowLeft className="size-4" />
            </button>
          )}
          <ConvAvatar conv={conv} pid={pid} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-stone-900">
              {convTitle(db, conv, pid)}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-stone-500">
              {conv.context && <span>{CTX_LABEL[conv.context.type]}</span>}
              {conv.context &&
                (link ? (
                  <Link
                    to={link}
                    className="font-mono font-semibold text-forest-700 hover:underline"
                  >
                    {conv.context.id}
                  </Link>
                ) : (
                  <span className="font-mono">{conv.context.id}</span>
                ))}
              <span>· {conv.participants.length} participantes</span>
            </div>
          </div>
          {contact?.phone && (
            <a
              href={`tel:${contact.phone.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              title={contact.reason}
            >
              <Phone className="size-3.5" />
              <span className="hidden sm:inline">{contact.phone}</span>
            </a>
          )}
        </div>
      )}
      <div className="scrollbar-thin flex-1 space-y-2.5 overflow-y-auto bg-[#f7f8f5] px-3 py-4 sm:px-4">
        {msgs.length === 0 && (
          <div className="py-8 text-center text-[13px] text-stone-500">
            Sem mensagens. Inicie a conversa.
          </div>
        )}
        {msgs.map((m) => {
          const day = dateFull(m.at);
          const sep = day !== lastDay;
          lastDay = day;
          const mine = m.senderId === pid;
          const sender = findUser(db, m.senderId);
          const read = readers.length > 0 && readers.every((r) => m.readBy.includes(r));
          const deleted = !!m.deletedAt;
          const image = m.attachment?.kind === "image";
          return (
            <div key={m.id}>
              {sep && (
                <div className="my-3 flex items-center gap-3 text-[11px] font-semibold text-stone-400">
                  <span className="h-px flex-1 bg-stone-200" />
                  {day}
                  <span className="h-px flex-1 bg-stone-200" />
                </div>
              )}
              {m.senderId === "system" ? (
                <div className="mx-auto flex max-w-[92%] items-start justify-center gap-1.5 rounded-lg bg-forest-50 px-3 py-1.5 text-center text-[12px] text-forest-800 ring-1 ring-forest-100">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    {m.text} <span className="text-forest-600/70">· {time(m.at)}</span>
                  </span>
                </div>
              ) : (
                <div className={cn("flex gap-2", mine ? "justify-end" : "justify-start")}>
                  {!mine && (
                    <Avatar
                      userId={m.senderId}
                      name={userName(db, m.senderId)}
                      size={28}
                      className="mt-4"
                    />
                  )}
                  <div className={cn("max-w-[82%] sm:max-w-[70%]")}>
                    {!mine && (
                      <div className="mb-0.5 flex flex-wrap items-center gap-1.5 px-1 text-[11px]">
                        <span className="font-bold text-stone-700">{userName(db, m.senderId)}</span>
                        <span className="text-stone-400">
                          {m.senderId === "SUPPORT"
                            ? "Equipa AgroUpp"
                            : sender
                              ? ROLE_LABEL[sender.role]
                              : ""}
                        </span>
                      </div>
                    )}
                    <div
                      className="group relative"
                      onContextMenu={(e) => {
                        if (deleted) return;
                        e.preventDefault();
                        setMenuFor(m.id);
                      }}
                      onTouchStart={() => {
                        if (deleted) return;
                        press.current = window.setTimeout(() => setMenuFor(m.id), 550);
                      }}
                      onTouchEnd={() => window.clearTimeout(press.current)}
                      onTouchMove={() => window.clearTimeout(press.current)}
                    >
                      <div
                        className={cn(
                          "rounded-2xl text-[13.5px] leading-relaxed whitespace-pre-wrap",
                          image && !deleted ? "p-1" : "px-3.5 py-2",
                          deleted
                            ? "border border-dashed border-stone-300 bg-white/70 text-stone-500 italic"
                            : mine
                              ? "rounded-br-md bg-forest-800 text-white"
                              : "rounded-bl-md bg-white text-stone-800 shadow-sm ring-1 ring-stone-200/70",
                        )}
                      >
                        {m.relayFor && !deleted && (
                          <div
                            className={cn(
                              "mb-1 text-[10.5px] font-semibold",
                              image && "px-2.5 pt-1.5",
                              mine ? "text-leaf-200" : "text-forest-700",
                            )}
                          >
                            Intermediário AgroUpp · em representação de {userName(db, m.relayFor)} (
                            {m.relayFor})
                          </div>
                        )}
                        {deleted ? (
                          <span className="flex items-center gap-1.5">
                            <Ban className="size-3.5" /> Esta mensagem foi apagada.
                          </span>
                        ) : (
                          <>
                            {m.attachment && (
                              <AttachmentView
                                a={m.attachment}
                                mine={mine}
                                onOpenImage={() => setLightbox(m.attachment!)}
                              />
                            )}
                            {m.text && (
                              <div
                                className={cn(
                                  m.attachment && (image ? "px-2.5 pt-1.5 pb-1" : "mt-1.5"),
                                )}
                              >
                                {m.text}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                      {!deleted && (
                        <button
                          type="button"
                          aria-label="Opções da mensagem"
                          onClick={() => setMenuFor(m.id)}
                          className={cn(
                            "absolute top-1 rounded-full p-0.5 opacity-0 shadow-sm transition group-hover:opacity-100 focus:opacity-100",
                            mine
                              ? "right-1 bg-forest-700 text-white"
                              : "right-1 bg-white text-stone-600",
                          )}
                        >
                          <ChevronDown className="size-4" />
                        </button>
                      )}
                      {menuFor === m.id && (
                        <MessageMenu
                          m={m}
                          mine={mine}
                          onClose={() => setMenuFor(null)}
                          onDelete={() => setConfirmDelete(m)}
                        />
                      )}
                    </div>
                    <div
                      className={cn(
                        "mt-0.5 flex items-center gap-1 px-1 text-[10.5px] text-stone-400",
                        mine && "justify-end",
                      )}
                    >
                      {deleted ? `Apagada · enviada às ${time(m.at)}` : time(m.at)}
                      {mine &&
                        !deleted &&
                        (read ? (
                          <CheckCheck className="size-3.5 text-sky-500" aria-label="Lida" />
                        ) : (
                          <Check className="size-3.5" aria-label="Enviada" />
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {locked ? (
        <div className="flex items-center gap-2 border-t border-stone-100 bg-stone-50 px-4 py-3 text-[12.5px] text-stone-600">
          <Lock className="size-4 shrink-0 text-stone-400" />O chat fica disponível quando o
          agricultor aceitar o pedido ou pedir esclarecimentos.
          {contact?.viaAgent && (
            <span className="font-semibold"> Pode contactar o agente {contact.viaAgent.name}.</span>
          )}
        </div>
      ) : !isParticipant ? (
        <div className="border-t border-stone-100 bg-stone-50 px-4 py-3 text-[12.5px] text-stone-500">
          Modo de consulta: não participa nesta conversa.
        </div>
      ) : (
        <div className="border-t border-stone-100">
          {draft && (
            <div className="flex items-center gap-3 border-b border-stone-100 bg-stone-50 px-3 py-2.5">
              {draft.kind === "image" ? (
                <img
                  src={draft.data}
                  alt=""
                  className="size-14 rounded-lg object-cover ring-1 ring-stone-200"
                />
              ) : (
                <span className="flex size-12 items-center justify-center rounded-lg bg-forest-100 text-forest-800">
                  {draft.kind === "audio" ? (
                    <Mic className="size-5" />
                  ) : (
                    <FileText className="size-5" />
                  )}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-stone-800">
                  {draft.kind === "image"
                    ? "Fotografia"
                    : draft.kind === "audio"
                      ? "Mensagem de voz"
                      : draft.name}
                </div>
                <div className="text-[11.5px] text-stone-500">
                  {formatBytes(draft.size)}
                  {draft.duration ? ` · ${duration(draft.duration)}` : ""} · adicione uma legenda
                  (opcional) e envie
                </div>
                {draft.kind === "audio" && (
                  <audio controls src={draft.data} className="mt-1 h-8 w-full max-w-72" />
                )}
              </div>
              <button
                type="button"
                aria-label="Remover anexo"
                onClick={() => setDraft(null)}
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200"
              >
                <X className="size-4" />
              </button>
            </div>
          )}
          {recorder.recording ? (
            <div className="flex items-center gap-3 p-2.5">
              <button
                type="button"
                onClick={recorder.cancel}
                className="rounded-xl p-2.5 text-red-600 hover:bg-red-50"
                aria-label="Cancelar gravação"
              >
                <Trash2 className="size-5" />
              </button>
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700">
                <span className="size-2.5 animate-pulse rounded-full bg-red-600" />A gravar{" "}
                {duration(recorder.secs)}
                <span className="ml-auto text-[11px] font-medium text-red-600/70">
                  máx. {duration(MAX_AUDIO_SECS)}
                </span>
              </div>
              <Button onClick={recorder.stop} icon={<Square className="size-4" />}>
                Parar
              </Button>
            </div>
          ) : (
            <div className="relative flex items-end gap-2 p-2.5">
              <button
                type="button"
                aria-label="Anexar"
                title="Anexar fotografia, documento ou áudio"
                onClick={() => setAttachMenu((v) => !v)}
                disabled={busy}
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100",
                  attachMenu && "bg-stone-100 text-forest-800",
                )}
              >
                <Paperclip className="size-5" />
              </button>
              {attachMenu && (
                <>
                  <button
                    type="button"
                    aria-label="Fechar"
                    className="fixed inset-0 z-30 cursor-default"
                    onClick={() => setAttachMenu(false)}
                  />
                  <div className="absolute bottom-full left-2.5 z-40 mb-1 w-60 overflow-hidden rounded-xl border border-stone-200 bg-white py-1.5 shadow-lg">
                    {attachOptions.map((o) => (
                      <button
                        key={o.label}
                        type="button"
                        onClick={() => {
                          setAttachMenu(false);
                          o.run();
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-[13px] font-medium text-stone-800 hover:bg-stone-50"
                      >
                        <span
                          className={cn(
                            "flex size-8 items-center justify-center rounded-full",
                            o.tone,
                          )}
                        >
                          {o.icon}
                        </span>
                        {o.label}
                      </button>
                    ))}
                    <div className="border-t border-stone-100 px-3 pt-1.5 text-[11px] text-stone-500">
                      Documentos e áudio até 1 MB.
                    </div>
                  </div>
                </>
              )}
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder={
                  draft
                    ? "Legenda (opcional)…"
                    : relayFarmer
                      ? "Mensagem como agente intermediário…"
                      : "Escreva uma mensagem…"
                }
                className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20 focus:outline-none"
              />
              {!text.trim() && !draft ? (
                <Button
                  onClick={recorder.start}
                  variant="secondary"
                  icon={<Mic className="size-4" />}
                  aria-label="Gravar mensagem de voz"
                  title="Gravar mensagem de voz"
                >
                  <span className="hidden sm:inline">Áudio</span>
                </Button>
              ) : (
                <Button
                  onClick={send}
                  disabled={busy}
                  icon={<Send className="size-4" />}
                  aria-label="Enviar"
                >
                  <span className="hidden sm:inline">Enviar</span>
                </Button>
              )}
            </div>
          )}
          <input
            ref={imageRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              pickFile(e.target.files?.[0], "image");
              e.target.value = "";
            }}
          />
          <input
            ref={docRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.odt,.ods,.ppt,.pptx,.zip,image/*,application/pdf"
            hidden
            onChange={(e) => {
              pickFile(e.target.files?.[0], "file");
              e.target.value = "";
            }}
          />
          <input
            ref={audioRef}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              pickFile(e.target.files?.[0], "audio");
              e.target.value = "";
            }}
          />
        </div>
      )}
      <CameraModal
        open={cam}
        onClose={() => setCam(false)}
        remaining={1}
        title="Tirar fotografia"
        hint="A fotografia é enviada nesta conversa"
        onConfirm={(img) =>
          setDraft({
            kind: "image",
            name: `fotografia-${Date.now()}.jpg`,
            mime: "image/jpeg",
            size: Math.round(img.length * 0.75),
            data: img,
          })
        }
        onFallback={() => {
          setCam(false);
          imageRef.current?.click();
        }}
      />
      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Apagar mensagem?"
        subtitle="A mensagem será apagada para todos os participantes."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 className="size-4" />}
              onClick={() => {
                if (confirmDelete) deleteMessage(pid, confirmDelete.id);
                setConfirmDelete(null);
              }}
            >
              Apagar para todos
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-600">
          No lugar da mensagem ficará a indicação <b>"Esta mensagem foi apagada."</b>, com a data e
          hora de envio.
        </p>
      </Modal>
      <Modal
        open={!!lightbox}
        onClose={() => setLightbox(null)}
        title="Fotografia"
        subtitle={lightbox?.name}
        size="xl"
        footer={
          <>
            <Button
              variant="outline"
              icon={<ExternalLink className="size-4" />}
              onClick={() => lightbox && openDataUrl(lightbox.data)}
            >
              Abrir
            </Button>
            <Button
              icon={<Download className="size-4" />}
              onClick={() => lightbox && downloadDataUrl(lightbox.data, lightbox.name)}
            >
              Descarregar
            </Button>
          </>
        }
      >
        {lightbox && (
          <img
            src={lightbox.data}
            alt={lightbox.name}
            className="mx-auto max-h-[70vh] rounded-lg object-contain"
          />
        )}
      </Modal>
    </div>
  );
}

export function ChatView({
  user,
  convId,
  basePath,
}: {
  user: User;
  convId?: string;
  basePath: string;
}) {
  const db = useDB();
  const pid = participantId(user);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "order" | "transport" | "support">("all");
  const convs = conversationsFor(db, user);
  const filtered = convs.filter((c) => {
    if (filter !== "all" && c.context?.type !== filter) return false;
    if (!q) return true;
    const s = `${convTitle(db, c, pid)} ${c.context?.id ?? ""}`.toLowerCase();
    return s.includes(q.toLowerCase());
  });
  const active =
    convId ??
    (typeof window !== "undefined" && window.innerWidth >= 1024 ? filtered[0]?.id : undefined);
  const unreadOf = (c: Conversation) =>
    db.messages.filter(
      (m) => m.conversationId === c.id && m.senderId !== pid && !m.readBy.includes(pid),
    ).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <div
        className={cn(
          "flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white lg:h-[calc(100vh-180px)]",
          convId && "hidden lg:flex",
        )}
      >
        <div className="space-y-2.5 border-b border-stone-100 p-3">
          <SearchInput value={q} onChange={setQ} placeholder="Pesquisar conversa ou ID" />
          <Segmented
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Todas" },
              { value: "order", label: "Pedidos" },
              { value: "transport", label: "Transportes" },
              { value: "support", label: "Apoio" },
            ]}
          />
        </div>
        <div className="scrollbar-thin flex-1 divide-y divide-stone-100 overflow-y-auto">
          {filtered.length === 0 && (
            <div className="p-6 text-center text-[13px] text-stone-500">Sem conversas.</div>
          )}
          {filtered.map((c) => {
            const last = db.messages
              .filter((m) => m.conversationId === c.id)
              .sort((a, b) => b.at - a.at)[0];
            const unread = unreadOf(c);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate(`${basePath}/${c.id}`)}
                className={cn(
                  "flex w-full items-start gap-3 px-3 py-3 text-left transition hover:bg-stone-50",
                  active === c.id && "bg-forest-50/70",
                )}
              >
                <ConvAvatar conv={c} pid={pid} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "truncate text-[13.5px]",
                        unread ? "font-extrabold text-stone-900" : "font-semibold text-stone-800",
                      )}
                    >
                      {convTitle(db, c, pid)}
                    </span>
                    <span className="shrink-0 text-[11px] text-stone-400">
                      {last ? time(last.at) : ""}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    {c.context && <IdTag id={c.context.id} className="!py-0 !text-[10.5px]" />}
                    <span
                      className={cn(
                        "truncate text-xs",
                        unread ? "font-semibold text-stone-700" : "text-stone-500",
                      )}
                    >
                      {last
                        ? `${last.senderId === pid ? "Você: " : ""}${messagePreview(last)}`
                        : "Sem mensagens"}
                    </span>
                  </div>
                </div>
                {unread > 0 && (
                  <span className="mt-1 inline-flex min-w-5 items-center justify-center rounded-full bg-forest-700 px-1.5 text-[11px] font-bold text-white">
                    {unread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className={cn(!convId && "hidden lg:block")}>
        {active ? (
          <ChatThread
            convId={active}
            user={user}
            height="h-[calc(100vh-180px)] min-h-[420px]"
            onBack={() => navigate(basePath)}
          />
        ) : (
          <EmptyState
            icon={<MessagesSquare className="size-5" />}
            title="Selecione uma conversa"
            text="As conversas estão associadas a pedidos, transportes ou apoio AgroUpp."
          />
        )}
      </div>
    </div>
  );
}

export function ContextBadge({ c }: { c: Conversation }) {
  return c.context ? <Badge tone="brand">{CTX_LABEL[c.context.type]}</Badge> : null;
}
