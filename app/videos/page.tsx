"use client";
import { Button } from "@/components/ui/button"

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useVideoFeed } from "@/hooks/useVideoFeed";
import { fetchLiveVideos, fetchVideoPage, PAGE_SIZE } from "@/lib/videos/api";
import type { FeedOrder, VideoItem } from "@/lib/videos/types";
import { timeAgo, visualizacoes } from "@/lib/videos/format";
import { AO_VIVO, CategoryFilter, PADRAO } from "@/components/videos/CategoryFilter";
import { aoMudarGosto, interesses, ordenarPorGosto } from "@/lib/videos/gosto";
import { VideoCard } from "@/components/videos/VideoCard";
import { AoChegarNoFim } from "@/components/videos/AoChegarNoFim";
import { VideoAvatar } from "@/components/videos/VideoAvatar";
import { VideoGridSkeleton } from "@/components/videos/VideoGridSkeleton";
import { SaveButton } from "@/components/videos/SaveButton";
import { ErrorState, EmptyState } from "@/components/videos/FeedStates";
import { ArrowRight, Loader2, Play, Radio } from "lucide-react";

const DEFAULT_CATEGORY = PADRAO;
const MIN_PARA_DESTAQUE = 6;

/** Categoria → consulta no servidor (antes filtrava só os 12 vídeos já carregados). */
function feedFor(category: string): { order: FeedOrder; query: string } {
  if (category === "vistos") return { order: "views", query: "" };
  if (category === DEFAULT_CATEGORY || category === "recentes" || category === AO_VIVO) return { order: "recent", query: "" };
  return { order: "recent", query: category };
}

export default function VideosPage() {
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const { videos, loading, loadingMore, falhouMais, hasMore, error, loadMore, reload } = useVideoFeed(feedFor(category));
  const [featured, setFeatured] = useState<VideoItem | null>(null);
  const [lives, setLives] = useState<VideoItem[]>([]);
  const [mementos, setMementos] = useState<VideoItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchLiveVideos().then((items) => !cancelled && setLives(items));
    fetchVideoPage(0, true)
      .then((page) => !cancelled && setMementos(page.content.slice(0, 12)))
      .catch(() => {});
    // Destaque: o vídeo mais visto de verdade, não o mais visto entre os 12 carregados
    fetchVideoPage(0, false, { order: "views" })
      .then((page) => !cancelled && setFeatured(page.content[0] ?? null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Gosto do aparelho (hashtags assistidas/curtidas): ordena o "Para você" de verdade
  const [gosto, setGosto] = useState<string[]>([]);
  useEffect(() => {
    const atualizar = () => setGosto(interesses());
    atualizar();
    return aoMudarGosto(atualizar);
  }, []);

  // Escolheu "Ao vivo": pergunta de novo, a lista do início pode já ter mudado
  const aoVivo = category === AO_VIVO;
  useEffect(() => {
    if (!aoVivo) return;
    let cancelled = false;
    fetchLiveVideos().then((items) => !cancelled && setLives(items));
    return () => {
      cancelled = true;
    };
  }, [aoVivo]);

  // Destaque e Memento só na vitrine; escolheu categoria, vai direto aos vídeos
  const vitrine = category === DEFAULT_CATEGORY;
  // Com poucos vídeos o destaque deixava a lista vazia: só aparece quando sobra conteúdo embaixo
  const comDestaque = vitrine && featured !== null && !loading && videos.length >= MIN_PARA_DESTAQUE;
  const visible = useMemo(() => {
    const lista = comDestaque ? videos.filter((v) => v.id !== featured!.id) : videos;
    if (!vitrine) return lista;
    // Ordena cada página por si: "Ver mais" só acrescenta embaixo, sem os cards de cima pularem de lugar
    const ordenada: VideoItem[] = [];
    for (let i = 0; i < lista.length; i += PAGE_SIZE) ordenada.push(...ordenarPorGosto(lista.slice(i, i + PAGE_SIZE), gosto));
    return ordenada;
  }, [videos, comDestaque, featured, vitrine, gosto]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-5 lg:px-8">
      {/* Categorias no topo: filtrar é a primeira coisa que se faz aqui */}
      <div className="mb-4 sm:mb-6">
        <CategoryFilter value={category} onChange={setCategory} aoVivo={lives.length} />
      </div>

      {aoVivo ? (
        lives.length === 0 ? (
          <div className="py-12 text-center">
            <p className="font-semibold text-foreground">Nenhuma live agora</p>
            <p className="mt-1 text-sm text-muted-foreground">Quando alguém entrar ao vivo, aparece aqui.</p>
            <Link href="/videos/live" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground underline underline-offset-2">
              <Radio className="size-3.5" aria-hidden="true" />
              Fazer uma live
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 sm:gap-y-8 lg:grid-cols-3 xl:grid-cols-4">
            {lives.map((live) => (
              <li key={live.id}>
                <LiveCard live={live} />
              </li>
            ))}
          </ul>
        )
      ) : (
      <>
      {comDestaque && <FeaturedHero video={featured!} />}

      {lives.length > 0 && <LiveStrip lives={lives} />}

      {/* Uma fileira com 1 ou 2 itens parecia vazia */}
      {vitrine && mementos.length >= 3 && <MementoRail mementos={mementos} />}

      {vitrine && (comDestaque || lives.length > 0 || mementos.length >= 3) && <SectionTitle>Vídeos</SectionTitle>}

      {/* Grade */}
      {loading ? (
        <VideoGridSkeleton />
      ) : error ? (
        <ErrorState onRetry={reload} />
      ) : visible.length === 0 ? (
        <EmptyState title="Nenhum vídeo aqui" description="Tente outra categoria." />
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 sm:gap-y-8 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((video, i) => (
              <li key={video.id}>
                <VideoCard video={video} priority={i < 4} />
              </li>
            ))}
          </ul>

          {/* Chegou perto do fim: carrega sozinho (o botão fica para teclado e leitor de tela) */}
          <AoChegarNoFim onChegar={() => void loadMore()} ativo={hasMore && !loadingMore && !falhouMais} />
          {falhouMais && <p role="alert" className="mt-8 text-center text-sm text-muted-foreground">Não foi possível carregar mais vídeos. Toque em Ver mais para tentar de novo.</p>}
          {hasMore && (
            <div className="mt-10 flex justify-center">
              <Button onClick={loadMore} disabled={loadingMore} variant="outline">
                {loadingMore ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Carregando...</span>
                  </>
                ) : (
                  <>
                    <span>Ver mais</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          )}
        </>
      )}
      </>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-base font-bold text-foreground">
      {children}
    </h2>
  );
}

/**
 * Vídeos antigos (4:3) costumam vir com faixas pretas gravadas dentro do arquivo 16:9.
 * Lê a miniatura num canvas pequeno, mede as colunas pretas das laterais e devolve o zoom
 * que as esconde (1 = sem faixas). A Mux libera CORS nas miniaturas.
 */
function useZoomSemFaixas(src: string | undefined) {
  // Guarda de qual imagem é a medida: trocou o vídeo, volta a 1 sem setState no efeito
  const [medida, setMedida] = useState<{ src: string; zoom: number } | null>(null);
  useEffect(() => {
    if (!src) return;
    let cancelado = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const L = 64, A = 36;
        const canvas = document.createElement("canvas");
        canvas.width = L;
        canvas.height = A;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, L, A);
        const { data } = ctx.getImageData(0, 0, L, A);
        const escura = (x: number) => {
          let max = 0;
          for (let y = 0; y < A; y++) {
            const i = (y * L + x) * 4;
            max = Math.max(max, data[i], data[i + 1], data[i + 2]);
          }
          return max < 28;
        };
        let esq = 0;
        while (esq < L / 3 && escura(esq)) esq++;
        let dir = 0;
        while (dir < L / 3 && escura(L - 1 - dir)) dir++;
        const faixa = Math.min(esq, dir); // só faixas dos dois lados (imagem escura de um lado não conta)
        if (!cancelado) setMedida({ src, zoom: faixa >= 2 ? Math.min(1.5, L / (L - 2 * (faixa + 1))) : 1 }); // +1: borda borrada da faixa
      } catch {
        // imagem sem CORS: fica sem zoom
      }
    };
    img.src = src;
    return () => {
      cancelado = true;
    };
  }, [src]);
  return medida && medida.src === src ? medida.zoom : 1;
}

function FeaturedHero({ video }: { video: VideoItem }) {
  const zoom = useZoomSemFaixas(video.thumbnailUrl);
  return (
    <section aria-label="Vídeo em destaque" className="relative mb-6 overflow-hidden rounded-2xl bg-black sm:mb-8">
      {/* Celular: 16:9 (o quadrado tomava meia tela); computador: faixa baixa */}
      <div className="relative aspect-video w-full sm:aspect-[3/1]">
        {video.thumbnailUrl ? (
          // Zoom esconde as faixas pretas de vídeo antigo (4:3) em todas as telas
          <img
            src={video.thumbnailUrl}
            alt=""
            style={{ "--zoom": zoom } as React.CSSProperties}
            className="absolute inset-0 size-full object-cover opacity-80 [transform:scale(var(--zoom))]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-primary/40 to-black" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent sm:bg-gradient-to-r sm:from-black sm:via-black/60" />

        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-4 sm:inset-y-0 sm:right-auto sm:max-w-xl sm:justify-center sm:gap-4 sm:p-10">
          <span className="hidden w-fit text-sm font-medium text-white/70 sm:inline">
            Em destaque
          </span>
          <h1 className="line-clamp-2 text-lg font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
            {video.title}
          </h1>
          {/* Celular: sem a linha de canal/visualizações, o título e o Assistir bastam */}
          <div className="hidden items-center gap-2 text-sm text-white/75 sm:flex">
            <VideoAvatar name={video.userName} url={video.userAvatarUrl} className="size-7 border-white/30" />
            <span className="truncate font-medium text-white">{video.userName}</span>
            <span aria-hidden="true">·</span>
            <span>{visualizacoes(video.viewCount)}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={video.createdAt}>{timeAgo(video.createdAt)}</time>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/videos/watch/${video.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Play aria-hidden="true" className="size-4 fill-current" />
              Assistir
            </Link>
            <SaveButton videoId={video.id} iconOnly />
          </div>
        </div>
      </div>
    </section>
  );
}

function LiveStrip({ lives }: { lives: VideoItem[] }) {
  return (
    <section aria-labelledby="live-title" className="mb-8">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="live-title" className="flex items-center gap-2 text-base font-bold text-foreground">
          <span className="live-dot" aria-hidden="true" />
          Ao vivo
        </h2>
        <div className="flex items-center gap-4">
          <Link
            href="/videos/live"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <Radio className="size-3.5" aria-hidden="true" />
            Fazer live
          </Link>
        </div>
      </div>

      {/* Só aparece com live no ar; "Fazer live" também fica em Meus vídeos */}
      <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:px-0">
          {lives.map((live) => (
            <li key={live.id} className="w-64 shrink-0 snap-start">
              <LiveCard live={live} />
            </li>
          ))}
      </ul>
    </section>
  );
}

function LiveCard({ live }: { live: VideoItem }) {
  return (
    <Link href={`/videos/watch/${live.id}`} className="group block">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-secondary ring-2 ring-brand">
        {live.thumbnailUrl && (
          <img src={live.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
        )}
        <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded bg-brand px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-widest text-white">
          <span className="size-1.5 rounded-full bg-white" aria-hidden="true" />
          Ao vivo
        </span>
      </div>
      <p className="mt-2 line-clamp-1 text-sm font-semibold group-hover:text-primary">{live.title}</p>
      <p className="truncate text-xs text-muted-foreground">{live.userName}</p>
    </Link>
  );
}

function MementoRail({ mementos }: { mementos: VideoItem[] }) {
  return (
    <section aria-labelledby="memento-title" className="mb-8">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="memento-title" className="text-base font-bold text-foreground">
          Memento
        </h2>
        <Link
          href="/videos/memento"
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Ver todos
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:px-0">
        {mementos.map((m) => (
          <li key={m.id} className="w-28 shrink-0 snap-start sm:w-40">
            <Link
              href={`/videos/memento?video=${m.id}`}
              className="group relative block aspect-[9/16] overflow-hidden rounded-xl bg-black ring-1 ring-border transition hover:ring-foreground/40"
            >
              {m.thumbnailUrl && (
                <img
                  src={m.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-2.5">
                <p className="line-clamp-2 text-xs font-semibold leading-snug text-white">{m.title}</p>
                <p className="mt-1 text-[0.625rem] text-white/70">{visualizacoes(m.viewCount)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
