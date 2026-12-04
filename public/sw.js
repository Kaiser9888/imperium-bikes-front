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
    event.waitUntil(
        self.registration.showNotification(dados.title || "Imperium Bikes", {
            body: dados.body || "",
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
            lang: "pt-BR",
            data: { url },
        }),
    )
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
