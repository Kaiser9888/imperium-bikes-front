// Avisos no celular (Web Push). Só isso: sem cache, sem interceptar páginas, para nunca esconder uma
// atualização do site (ver app/manifest.ts).
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("push", (event) => {
    let dados = {}
    try {
        dados = event.data ? event.data.json() : {}
    } catch {
        dados = { body: event.data ? event.data.text() : "" }
    }
    const url = typeof dados.url === "string" && dados.url.startsWith("/") ? dados.url : "/notificacoes"
    const opcoes = {
        body: dados.body || "",
        // Orca no fundo creme ao lado do texto; na barra de cima do Android, só o contorno branco da orca
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        lang: "pt-BR",
        timestamp: Date.now(),
        vibrate: [80, 40, 80],
        data: { url },
    }
    // Mesmo grupo (ex.: mensagens da mesma conversa): o aviso novo substitui o anterior e vibra de novo
    if (typeof dados.tag === "string") Object.assign(opcoes, { tag: dados.tag, renotify: true })
    event.waitUntil(self.registration.showNotification(dados.title || "Imperium Bikes", opcoes))
})

// Toque no aviso: abre (ou traz para frente) o site na página do aviso
self.addEventListener("notificationclick", (event) => {
    event.notification.close()
    const url = new URL(event.notification.data?.url || "/notificacoes", self.location.origin).href
    event.waitUntil(
        self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
            for (const janela of abertas) {
                if (new URL(janela.url).origin === self.location.origin && "focus" in janela) {
                    return janela.navigate(url).then((j) => (j || janela).focus())
                }
            }
            return self.clients.openWindow(url)
        }),
    )
})
