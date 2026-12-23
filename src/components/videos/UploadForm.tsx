"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Film,
  Hash,
  Loader2,
  RotateCcw,
  UploadCloud,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { fetchPopularHashtags } from "@/lib/videos/api";
import { formatBytes, formatDuration } from "@/lib/videos/format";
import { EnvioCancelado, uploadVideo } from "@/lib/videos/upload";
import { cn } from "@/lib/utils";
import { tournamentService } from "@/services/tournamentService";
import { EventoPicker, type EventoEscolhido } from "./EventoPicker";
import type { UploadMode } from "./UploadSelector";

const MAX_SIZE_MB = 500;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;
const MAX_MEMENTO_SECONDS = 180;
const MAX_TAGS = 8;

/** Sugestões de um toque enquanto as hashtags reais não chegam (ou se o servidor falhar). */
const SUGESTOES_PADRAO = ["MTB", "Downhill", "Speed", "BMX", "Trilha", "Gravel", "Manutenção", "Review", "Dicas", "Campeonato", "Treino", "Corrida"];

type Status = "idle" | "uploading" | "processing" | "done";

const limparTag = (tag: string) => tag.trim().replace(/^#+/, "").replace(/[^\p{L}0-9_]/gu, "").slice(0, 30);

const buscarEventos = (texto: string) => tournamentService.buscarPorNome(texto);

/** `torneioId`: vindo da página do evento, o vídeo já sai marcado com ele. */
export function UploadForm({ mode, torneioId }: { mode: UploadMode; torneioId?: string | null }) {
  const router = useRouter();
  const { getToken } = useAuth();
  const isMemento = mode === "memento";
  const [evento, setEvento] = useState<EventoEscolhido | null>(null);
  // Sugestões = hashtags que já existem nos vídeos (as mesmas das categorias)
  const [sugestoes, setSugestoes] = useState<string[]>(SUGESTOES_PADRAO);
  useEffect(() => {
    let ativo = true;
    fetchPopularHashtags(12).then((lista) => ativo && lista.length >= 3 && setSugestoes(lista.map((h) => h.tag)));
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!torneioId) return;
    let ativo = true;
    tournamentService
      .buscarPorId(torneioId)
      .then((t) => ativo && setEvento({ id: t.id, nome: t.nome }))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [torneioId]);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [error, setError] = useState("");
  const [meta, setMeta] = useState<{ duration: number; vertical: boolean } | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const envioRef = useRef<AbortController | null>(null);

  // Sair no meio do envio perde o arquivo: o navegador pergunta antes de fechar ou recarregar
  useEffect(() => {
    if (status !== "uploading") return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [status]);

  // Tocar em Voltar, num link ou no outro formato também derruba o envio: pergunta antes
  useEffect(() => {
    if (status !== "uploading") return;
    const confirmar = (e: MouseEvent) => {
      const alvo = (e.target as Element | null)?.closest?.('a[href]:not([target="_blank"]), .back-btn, input[name="upload-mode"]');
      if (!alvo || window.confirm("O vídeo ainda está sendo enviado. Se sair agora, o envio é cancelado. Sair mesmo assim?")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("click", confirmar, true);
    return () => document.removeEventListener("click", confirmar, true);
  }, [status]);

  // Tela do celular apagada no meio do envio interrompe tudo: mantém acesa enquanto envia
  useEffect(() => {
    if (status !== "uploading" || !("wakeLock" in navigator)) return;
    let ativo = true;
    let trava: WakeLockSentinel | null = null;
    const pedir = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((t) => {
        if (ativo) trava = t;
        else void t.release();
      }).catch(() => {}); // bateria fraca: o navegador recusa, o envio segue
    };
    pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      ativo = false;
      document.removeEventListener("visibilitychange", pedir);
      void trava?.release();
    };
  }, [status]);

  // Saiu da tela: interrompe o envio (senão ele segue invisível) e solta a prévia da memória
  useEffect(() => () => envioRef.current?.abort(), []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const handleFileSelect = useCallback(
    (selected: File) => {
      setError("");
      // Alguns celulares mandam o arquivo sem o tipo: aí vale a extensão
      if (!selected.type.startsWith("video/") && !(selected.type === "" && /\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i.test(selected.name))) {
        setError("Esse arquivo não é um vídeo. Use MP4, MOV ou WebM.");
        return;
      }
      if (selected.size > MAX_SIZE_BYTES) {
        setError(`O arquivo tem ${formatBytes(selected.size)}. O máximo é ${MAX_SIZE_MB} MB.`);
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(selected);
      setMeta(null);
      const url = URL.createObjectURL(selected);
      setPreviewUrl(url);
      const video = document.createElement("video");
      video.preload = "metadata";
      video.src = url;
      video.onloadedmetadata = () =>
        setMeta({ duration: Math.round(video.duration), vertical: video.videoHeight > video.videoWidth });
      // Sugere o título pelo nome do arquivo (o criador ajusta)
      if (!isMemento && !title) {
        const base = selected.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        if (base.length >= 3) setTitle(base.slice(0, 100));
      }
    },
    [previewUrl, isMemento, title],
  );

  function adicionarTag(bruta: string) {
    const tag = limparTag(bruta);
    if (!tag || tags.length >= MAX_TAGS) return;
    if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    setTags([...tags, tag]);
  }

  const busy = status === "uploading" || status === "processing" || status === "done";
  const tituloOk = isMemento ? description.trim().length >= 3 : title.trim().length >= 3;
  const canPublish = !!file && tituloOk && !busy;
  const mementoLongo = isMemento && meta != null && meta.duration > MAX_MEMENTO_SECONDS;
  const orientacaoErrada = meta != null && (isMemento ? !meta.vertical : meta.vertical);

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl("");
    setMeta(null);
    setError("");
    setStatus("idle");
    setProgress(0);
  };

  const handleUpload = async () => {
    if (!file) return;
    if (!tituloOk) {
      setError(isMemento ? "Escreva uma descrição: ela também é o título do Memento." : "O título precisa ter pelo menos 3 caracteres.");
      return;
    }
    if (mementoLongo) {
      setError("Memento tem até 3 minutos. Corte o vídeo ou publique como Vídeo.");
      return;
    }
    setError("");
    setStatus("uploading");
    setProgress(0);
    const envio = new AbortController();
    envioRef.current = envio;
    try {
      const token = await getToken();
      if (!token) {
        setError("Sua sessão expirou. Entre novamente para publicar.");
        setStatus("idle");
        return;
      }
      const saved = await uploadVideo(
        {
          file,
          title: isMemento ? description.trim().slice(0, 60) : title.trim(),
          description,
          // Com "#": é assim que o backend reconhece hashtag (antes ia sem e era ignorada)
          hashtags: tags.map((t) => `#${t}`).join(" "),
          isShort: isMemento,
          tournamentId: evento?.id,
          token,
        },
        { onProgress: setProgress, onProcessing: () => setStatus("processing"), signal: envio.signal },
      );
      setStatus("done");
      router.push(`/videos/watch/${saved.id}`);
    } catch (e) {
      if (!(e instanceof EnvioCancelado)) setError(e instanceof Error ? e.message : "Erro no envio. Tente novamente.");
      setStatus("idle");
      setProgress(0);
    } finally {
      envioRef.current = null;
    }
  };

  const field =
    "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60";

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {!file ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Escolher vídeo"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files[0];
            if (dropped) handleFileSelect(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInputRef.current?.click()}
          className={cn(
            "group flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isDragging ? "border-foreground/60 bg-surface-muted" : "border-border bg-surface hover:border-foreground/30 hover:bg-surface-muted/40",
          )}
        >
          <span
            className={cn(
              "grid size-12 place-items-center rounded-full bg-surface-muted text-foreground transition-transform",
              isDragging ? "scale-110" : "group-hover:scale-105",
            )}
          >
            <UploadCloud className="size-6" aria-hidden="true" />
          </span>
          <p className="type-h3 mt-4 text-foreground">{isDragging ? "Solte para enviar" : isMemento ? "Escolha seu Memento" : "Escolha seu vídeo"}</p>
          <p className="type-caption mt-1 text-muted-foreground">
            MP4, MOV ou WebM até {MAX_SIZE_MB} MB
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => {
              if (e.target.files?.[0]) handleFileSelect(e.target.files[0]);
              e.target.value = "";
            }}
            className="hidden"
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-8">
          {/* Prévia */}
          <div className="flex flex-col gap-3">
            <div className={cn("mx-auto w-full overflow-hidden rounded-2xl bg-black", isMemento ? "aspect-[9/16] max-w-[260px]" : "aspect-video")}>
              <video src={previewUrl} controls className="size-full object-contain" />
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3">
              <Film className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="type-label truncate text-foreground">{file.name}</p>
                <p className="type-caption text-muted-foreground">
                  {formatBytes(file.size)}
                  {meta && ` · ${formatDuration(meta.duration)}`}
                </p>
              </div>
              {!busy && (
                <button type="button" onClick={reset} className="type-label inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground">
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Trocar
                </button>
              )}
            </div>

            {mementoLongo && (
              <Aviso>
                O Memento tem até 3 minutos e este vídeo tem {formatDuration(meta!.duration)}. Corte o vídeo ou publique como Vídeo.
              </Aviso>
            )}
            {orientacaoErrada && !mementoLongo && (
              <Aviso>
                {isMemento
                  ? "Este vídeo é horizontal. No feed do Memento ele vai aparecer cortado; o ideal é gravar na vertical."
                  : "Este vídeo é vertical. Ele combina mais com o Memento."}
              </Aviso>
            )}
          </div>

          {/* Detalhes */}
          <div className="flex flex-col gap-5">
            {!isMemento && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="title" className="type-label text-foreground">
                    Título <span className="text-primary">*</span>
                  </label>
                  <span className="type-caption tabular-nums text-muted-foreground">{title.length}/100</span>
                </div>
                <input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={busy}
                  maxLength={100}
                  placeholder="Ex.: Descida técnica na Serra do Rio do Rastro"
                  className={field}
                />
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="description" className="type-label text-foreground">
                  {isMemento ? (
                    <>
                      Legenda <span className="text-primary">*</span>
                    </>
                  ) : (
                    "Descrição"
                  )}
                </label>
                <span className="type-caption tabular-nums text-muted-foreground">{description.length}/500</span>
              </div>
              <textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={busy}
                rows={isMemento ? 4 : 5}
                maxLength={500}
                placeholder={isMemento ? "O que está rolando neste momento? A legenda também vira o título." : "Conte onde foi, a bike, o equipamento e o que achou."}
                className={cn(field, "resize-none")}
              />
            </div>

            <div>
              <label htmlFor="tag-input" className="type-label mb-2 flex items-center gap-1.5 text-foreground">
                <Hash className="size-4 text-muted-foreground" aria-hidden="true" />
                Hashtags
                <span className="type-caption ml-auto font-normal text-muted-foreground">
                  {tags.length}/{MAX_TAGS}
                </span>
              </label>
              <div
                className={cn("flex min-h-12 flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20", busy && "opacity-60")}
              >
                {tags.map((tag) => (
                  <span key={tag} className="type-label inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-primary">
                    #{tag}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setTags(tags.filter((t) => t !== tag))}
                      aria-label={`Remover #${tag}`}
                      className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-primary/20"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <input
                  id="tag-input"
                  value={tagInput}
                  disabled={busy || tags.length >= MAX_TAGS}
                  onChange={(e) => {
                    const valor = e.target.value;
                    // Espaço ou vírgula fecha a hashtag
                    if (/[\s,]$/.test(valor)) {
                      adicionarTag(valor);
                      setTagInput("");
                    } else setTagInput(valor);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      adicionarTag(tagInput);
                      setTagInput("");
                    } else if (e.key === "Backspace" && !tagInput && tags.length) {
                      setTags(tags.slice(0, -1));
                    }
                  }}
                  onBlur={() => {
                    if (tagInput) {
                      adicionarTag(tagInput);
                      setTagInput("");
                    }
                  }}
                  placeholder={tags.length ? "" : "Digite e aperte Enter"}
                  className="min-w-28 flex-1 bg-transparent py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sugestoes.filter((s) => !tags.some((t) => t.toLowerCase() === limparTag(s).toLowerCase())).slice(0, 8).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={busy || tags.length >= MAX_TAGS}
                    onClick={() => adicionarTag(s)}
                    className="type-caption cursor-pointer rounded-full border border-border px-2.5 py-1 text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground disabled:opacity-40"
                  >
                    #{limparTag(s)}
                  </button>
                ))}
              </div>
            </div>

            <EventoPicker
              value={evento}
              onChange={setEvento}
              carregar={buscarEventos}
              disabled={busy}
            />

            {/* Envio */}
            {status === "idle" && !tituloOk && (
              <p id="falta-publicar" className="type-caption -mb-2 text-muted-foreground">
                {isMemento ? "Para publicar, escreva uma legenda com pelo menos 3 letras." : "Para publicar, escreva um título com pelo menos 3 letras."}
              </p>
            )}
            {status === "idle" ? (
              <div className="flex items-center gap-3">
                <Button type="button" onClick={reset} variant="outline" size="lg">
                  Descartar
                </Button>
                <Button type="button" onClick={handleUpload} disabled={!canPublish || mementoLongo} aria-describedby={tituloOk ? undefined : "falta-publicar"} size="lg" className="flex-1 bg-brand text-white hover:bg-brand/90">
                  {isMemento ? "Publicar Memento" : "Publicar vídeo"}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-surface p-4" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-3">
                  <span className="type-label flex items-center gap-2 text-foreground">
                    {status === "done" ? (
                      <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
                    ) : status === "processing" ? (
                      <Clock className="size-5 text-primary" aria-hidden="true" />
                    ) : (
                      <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
                    )}
                    {status === "uploading" ? (progress === 0 ? "Preparando o envio (pode levar até 1 minuto)..." : "Enviando o vídeo...") : status === "processing" ? "Enviado! Preparando para tocar..." : "Publicado! Abrindo o vídeo..."}
                  </span>
                  {status === "uploading" && <span className="type-label tabular-nums text-foreground">{progress}%</span>}
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className={cn("h-full rounded-full bg-primary transition-[width] duration-300", status !== "uploading" && "w-full")}
                    style={status === "uploading" ? { width: `${progress}%` } : undefined}
                  />
                </div>
                {status === "uploading" && (
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <p className="type-caption text-muted-foreground">Deixe esta página aberta até terminar.</p>
                    <button
                      type="button"
                      onClick={() => envioRef.current?.abort()}
                      className="type-label inline-flex h-10 shrink-0 items-center rounded-lg px-4 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      Cancelar envio
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <p className="type-caption flex gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-foreground">
      <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden="true" />
      {children}
    </p>
  );
}
