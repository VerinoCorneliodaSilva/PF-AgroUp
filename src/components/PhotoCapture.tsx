import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  ImagePlus,
  Images,
  RotateCcw,
  SwitchCamera,
  Trash2,
  UserRound,
  Video,
  X,
} from "lucide-react";
import { Button, Modal, cn } from "./ui";
import { compressImage, cropSquare, fileToDataURL } from "../lib/format";
import { toast } from "../store/db";

export function PhotoCapture({
  photos,
  onChange,
  video,
  onVideo,
  max = 6,
}: {
  photos: string[];
  onChange: (p: string[]) => void;
  video?: string;
  onVideo?: (v?: string) => void;
  max?: number;
}) {
  const [camOpen, setCamOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    for (const f of Array.from(files)) {
      if (next.length >= max) break;
      if (!f.type.startsWith("image/")) continue;
      next.push(await compressImage(f));
    }
    onChange(next);
  };

  const addVideo = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f || !onVideo) return;
    if (f.size > 1.2 * 1024 * 1024) {
      toast(
        "Vídeo demasiado grande para o protótipo (máx. 1,2 MB). Grave 5 a 10 segundos.",
        "error",
      );
      return;
    }
    onVideo(await fileToDataURL(f));
    toast("Vídeo adicionado.");
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {photos.map((p, i) => (
          <div
            key={i}
            className="group relative aspect-square overflow-hidden rounded-lg border border-stone-200 bg-stone-100"
          >
            <img src={p} alt={`Fotografia ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 && (
              <span className="absolute top-1 left-1 rounded bg-forest-800/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                Capa
              </span>
            )}
            <button
              type="button"
              aria-label="Remover fotografia"
              onClick={() => onChange(photos.filter((_, j) => j !== i))}
              className="absolute top-1 right-1 rounded-md bg-white/90 p-1 text-red-600 shadow hover:bg-white"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
        {photos.length < max && (
          <button
            type="button"
            onClick={() => setCamOpen(true)}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-forest-300 bg-forest-50/60 text-forest-700 transition hover:bg-forest-50"
          >
            <Camera className="size-5" />
            <span className="text-[11px] font-bold">Capturar</span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          icon={<Camera className="size-4" />}
          onClick={() => setCamOpen(true)}
          disabled={photos.length >= max}
        >
          Abrir câmara
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={<ImagePlus className="size-4" />}
          onClick={() => fileRef.current?.click()}
          disabled={photos.length >= max}
        >
          Carregar fotografia
        </Button>
        {onVideo && (
          <Button
            size="sm"
            variant="outline"
            icon={<Video className="size-4" />}
            onClick={() => videoRef.current?.click()}
          >
            {video ? "Substituir vídeo" : "Adicionar vídeo"}
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          hidden
          onChange={(e) => addFiles(e.target.files).then(() => (e.target.value = ""))}
        />
        <input
          ref={videoRef}
          type="file"
          accept="video/*"
          capture="environment"
          hidden
          onChange={(e) => addVideo(e.target.files).then(() => (e.target.value = ""))}
        />
      </div>
      {video && onVideo && (
        <div className="relative w-full max-w-xs overflow-hidden rounded-lg border border-stone-200">
          <video src={video} controls className="w-full" />
          <button
            type="button"
            aria-label="Remover vídeo"
            onClick={() => onVideo(undefined)}
            className="absolute top-1 right-1 rounded-md bg-white/90 p-1 text-red-600 shadow"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      <p className="text-xs text-stone-500">
        Fotografe o produto real no local (sacos, caixas, lavra). Não use imagens da internet.{" "}
        {photos.length}/{max} fotografias.
      </p>
      <CameraModal
        open={camOpen}
        onClose={() => setCamOpen(false)}
        onConfirm={(img) => onChange([...photos, img].slice(0, max))}
        remaining={max - photos.length}
        onFallback={() => {
          setCamOpen(false);
          fileRef.current?.click();
        }}
      />
    </div>
  );
}

export function CameraModal({
  open,
  onClose,
  onConfirm,
  remaining,
  onFallback,
  title = "Capturar fotografia do produto",
  hint = "Enquadre o produto com boa luz natural",
  initialFacing = "environment",
  guide,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (img: string) => void;
  remaining: number;
  onFallback: () => void;
  title?: string;
  hint?: string;
  initialFacing?: "environment" | "user";
  guide?: "circle";
}) {
  const videoEl = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">(initialFacing);
  useEffect(() => {
    if (open) setFacing(initialFacing);
  }, [open, initialFacing]);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setShot(null);
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoEl.current) {
          videoEl.current.srcObject = stream;
          await videoEl.current.play().catch(() => undefined);
        }
      } catch {
        setError(
          "Não foi possível aceder à câmara neste dispositivo ou navegador. Pode carregar uma fotografia tirada com a câmara do telemóvel.",
        );
      }
    };
    start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  useEffect(() => {
    if (!open) setCount(0);
  }, [open]);

  const capture = () => {
    const v = videoEl.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const ctx = c.getContext("2d")!;
    if (facing === "user") {
      // Front camera preview is mirrored; keep the captured photo consistent with it.
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, c.width, c.height);
    setShot(c.toDataURL("image/jpeg", 0.75));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={count ? `${count} fotografia(s) adicionada(s) nesta sessão` : hint}
      size="lg"
      footer={
        error ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
            <Button icon={<ImagePlus className="size-4" />} onClick={onFallback}>
              Escolher da galeria
            </Button>
          </>
        ) : shot ? (
          <>
            <Button
              variant="outline"
              icon={<RotateCcw className="size-4" />}
              onClick={() => setShot(null)}
            >
              Repetir
            </Button>
            <Button
              icon={<Check className="size-4" />}
              onClick={() => {
                onConfirm(shot);
                setCount((c) => c + 1);
                setShot(null);
                if (remaining <= 1) onClose();
              }}
            >
              Confirmar fotografia
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Concluir
            </Button>
            <Button icon={<Camera className="size-4" />} onClick={capture}>
              Capturar
            </Button>
          </>
        )
      }
    >
      {error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {error}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl bg-stone-950">
          <video
            ref={videoEl}
            playsInline
            muted
            className={cn(
              "aspect-[4/3] w-full object-cover",
              facing === "user" && "-scale-x-100",
              shot && "hidden",
            )}
          />
          {guide === "circle" && !shot && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="aspect-square h-[78%] rounded-full border-2 border-dashed border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          )}
          {shot && (
            <img src={shot} alt="Pré-visualização" className="aspect-[4/3] w-full object-cover" />
          )}
          {!shot && (
            <button
              type="button"
              onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
              className="absolute top-3 right-3 rounded-full bg-black/50 p-2 text-white"
              aria-label="Trocar câmara"
            >
              <SwitchCamera className="size-4" />
            </button>
          )}
          {shot && (
            <span className="absolute top-3 left-3 rounded-md bg-black/60 px-2 py-1 text-xs font-semibold text-white">
              Pré-visualização
            </span>
          )}
        </div>
      )}
    </Modal>
  );
}

/**
 * One mandatory photo: take it with the camera or choose it from the gallery/files,
 * preview, then confirm. Once set it can be replaced or retaken.
 */
export function SinglePhotoField({
  value,
  onChange,
  shape = "rect",
  facing = "environment",
  label = "Fotografia",
  cameraTitle,
  hint,
  required,
}: {
  value?: string;
  onChange: (img: string | undefined) => void;
  shape?: "circle" | "rect";
  facing?: "environment" | "user";
  label?: string;
  cameraTitle?: string;
  hint?: string;
  required?: boolean;
}) {
  const [cam, setCam] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const circle = shape === "circle";
  const process = (src: File | string) =>
    circle
      ? cropSquare(src, 512)
      : typeof src === "string"
        ? Promise.resolve(src)
        : compressImage(src, 1280, 0.75);

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/"))
      return toast("Escolha um ficheiro de imagem (JPG ou PNG).", "error");
    try {
      setPending(await process(f));
    } catch {
      toast("Não foi possível ler esta imagem. Escolha outra.", "error");
    }
  };

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "flex gap-4",
          circle ? "flex-col items-center text-center sm:flex-row sm:text-left" : "flex-col",
        )}
      >
        <div
          className={cn(
            "relative shrink-0 overflow-hidden border-2 bg-stone-50",
            value ? "border-forest-500" : "border-dashed border-stone-300",
            circle ? "size-32 rounded-full" : "aspect-[4/3] w-full max-w-sm rounded-xl",
          )}
        >
          {value ? (
            <img src={value} alt={label} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-stone-400">
              {circle ? <UserRound className="size-10" /> : <Camera className="size-8" />}
              <span className="text-[11px] font-semibold">
                {required ? "Obrigatória" : "Sem fotografia"}
              </span>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {value ? (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-forest-700 max-sm:justify-center">
              <CheckCircle2 className="size-4" /> {label} confirmada
            </p>
          ) : (
            hint && <p className="text-sm text-stone-600">{hint}</p>
          )}
          <div className={cn("flex flex-wrap gap-2", circle && "max-sm:justify-center")}>
            <Button
              size="sm"
              variant={value ? "outline" : "primary"}
              icon={value ? <RotateCcw className="size-4" /> : <Camera className="size-4" />}
              onClick={() => setCam(true)}
            >
              {value ? "Tirar novamente" : "Tirar fotografia"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              icon={<Images className="size-4" />}
              onClick={() => fileRef.current?.click()}
            >
              {value ? "Escolher outra" : "Escolher da galeria"}
            </Button>
            {value && !required && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 className="size-4" />}
                onClick={() => onChange(undefined)}
              >
                Remover
              </Button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <CameraModal
        open={cam}
        onClose={() => setCam(false)}
        remaining={1}
        title={cameraTitle ?? `Tirar ${label.toLowerCase()}`}
        hint={
          circle ? "Centre o rosto no círculo, com boa luz" : "Enquadre bem os produtos com boa luz"
        }
        initialFacing={facing}
        guide={circle ? "circle" : undefined}
        onConfirm={async (img) => onChange(await process(img))}
        onFallback={() => {
          setCam(false);
          fileRef.current?.click();
        }}
      />
      <Modal
        open={!!pending}
        onClose={() => setPending(null)}
        title="Pré-visualização"
        subtitle="Confirme que a fotografia está nítida antes de continuar."
        footer={
          <>
            <Button
              variant="outline"
              icon={<Images className="size-4" />}
              onClick={() => {
                setPending(null);
                fileRef.current?.click();
              }}
            >
              Escolher outra
            </Button>
            <Button
              icon={<Check className="size-4" />}
              onClick={() => {
                onChange(pending!);
                setPending(null);
              }}
            >
              Confirmar fotografia
            </Button>
          </>
        }
      >
        {pending && (
          <div className="flex justify-center rounded-xl bg-stone-100 p-4">
            <img
              src={pending}
              alt="Pré-visualização"
              className={cn(
                "object-cover shadow-sm",
                circle ? "size-56 rounded-full" : "max-h-[55vh] rounded-lg",
              )}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
