/** Player do YouTube embutido (lives e vídeos do YouTube). `embedUrl` vem pronto do backend. */
export function YouTubePlayer({ embedUrl, title, autoplay = false }: { embedUrl: string; title: string; autoplay?: boolean }) {
  // Autoplay só funciona mudo no celular; a pessoa liga o som no player
  // Junta com o que o link já tiver ("?si=..."): concatenar outro "?" quebrava o endereço
  const url = new URL(embedUrl);
  // Modo de privacidade: sem cookie do YouTube antes de o vídeo tocar (prometido em /privacidade)
  if (url.hostname === "www.youtube.com") url.hostname = "www.youtube-nocookie.com";
  const extras: Record<string, string> = { rel: "0", playsinline: "1", ...(autoplay ? { autoplay: "1", mute: "1" } : {}) };
  for (const [k, v] of Object.entries(extras)) url.searchParams.set(k, v);
  return (
    <div className="aspect-video w-full bg-black">
      <iframe
        src={url.toString()}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="size-full border-0"
      />
    </div>
  );
}
