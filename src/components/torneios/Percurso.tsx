"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Download, MapPin, Mountain, Route } from "lucide-react"

import { distanciasAcumuladas, formatarDistancia, gerarGpx } from "@/lib/gpx"
import type { Rota } from "@/services/tournamentService"

/**
 * MapLibre vem do CDN só quando alguém abre o percurso: não pesa no resto do site.
 * Mapa do OpenFreeMap: grátis, sem chave e sem limite de acessos (o servidor do OpenStreetMap proíbe uso pesado comercial).
 */
const MAPLIBRE_VERSAO = "5.24.2"
const MAPLIBRE_JS = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSAO}/dist/maplibre-gl.js`
const MAPLIBRE_CSS = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSAO}/dist/maplibre-gl.css`
const ESTILO_MAPA = "https://tiles.openfreemap.org/styles/liberty"

type LngLat = [number, number]
type Marcador = { setLngLat(p: LngLat): Marcador; addTo(mapa: Mapa): Marcador; getElement(): HTMLElement }
type Mapa = {
    remove(): void
    on(evento: "load", fn: () => void): void
    addControl(c: object, posicao?: string): void
    addSource(id: string, o: object): void
    addLayer(o: object): void
}
type MapLibre = {
    Map: new (o: object) => Mapa
    Marker: new (o: { element: HTMLElement }) => Marcador
    NavigationControl: new (o: object) => object
}

let carregando: Promise<MapLibre> | null = null
function carregarMapLibre(): Promise<MapLibre> {
    const global = window as unknown as { maplibregl?: MapLibre }
    if (global.maplibregl) return Promise.resolve(global.maplibregl)
    carregando ??= new Promise<MapLibre>((resolve, reject) => {
        const css = document.createElement("link")
        css.rel = "stylesheet"
        css.href = MAPLIBRE_CSS
        document.head.appendChild(css)
        const script = document.createElement("script")
        script.src = MAPLIBRE_JS
        script.async = true
        script.onload = () => (global.maplibregl ? resolve(global.maplibregl) : reject(new Error("MapLibre não carregou")))
        script.onerror = () => {
            carregando = null
            reject(new Error("MapLibre não carregou"))
        }
        document.head.appendChild(script)
    })
    return carregando
}

/** Bolinha com borda branca (largada, chegada e o ponto que segue o gráfico). */
function bolinha(cor: string, tamanho: number, titulo?: string): HTMLElement {
    const el = document.createElement("div")
    el.style.cssText = `width:${tamanho}px;height:${tamanho}px;border-radius:50%;background:${cor};border:2px solid #fff;box-shadow:0 1px 3px rgb(0 0 0 / .4)`
    if (titulo) {
        el.title = titulo
        el.setAttribute("aria-label", titulo)
    }
    return el
}

const ALTURA_GRAFICO = 140
const LARGURA_GRAFICO = 600

/** Mapa do percurso, altimetria e GPX para baixar. */
export function Percurso({ rota, nome }: { rota: Rota; nome: string }) {
    const mapaEl = useRef<HTMLDivElement>(null)
    const marcador = useRef<Marcador | null>(null)
    const [semMapa, setSemMapa] = useState(false)
    const [foco, setFoco] = useState<number | null>(null)

    const distancias = useMemo(() => distanciasAcumuladas(rota.pontos), [rota.pontos])
    const altitudes = rota.pontos.map((p) => p[2]).filter((a): a is number => a != null)
    const temAltitude = altitudes.length >= 2
    const minAlt = temAltitude ? Math.min(...altitudes) : 0
    const maxAlt = temAltitude ? Math.max(...altitudes) : 0

    useEffect(() => {
        let mapa: Mapa | null = null
        let ativo = true
        carregarMapLibre()
            .then((ml) => {
                if (!ativo || !mapaEl.current) return
                // MapLibre usa [longitude, latitude]; a rota guarda [lat, lng, alt]
                const linha = rota.pontos.map((p) => [p[1], p[0]] as LngLat)
                const lngs = linha.map((p) => p[0])
                const lats = linha.map((p) => p[1])
                const m = new ml.Map({
                    container: mapaEl.current,
                    style: ESTILO_MAPA,
                    bounds: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
                    // Percurso curtinho (ou pontos repetidos) não abre colado no chão
                    fitBoundsOptions: { padding: 20, maxZoom: 15 },
                    maxZoom: 18,
                    scrollZoom: false,
                    attributionControl: { compact: true },
                })
                mapa = m
                m.addControl(new ml.NavigationControl({ showCompass: false }), "top-left")
                m.on("load", () => {
                    // O crédito do mapa abre expandido e cobre o percurso no celular: fica só o "i"
                    mapaEl.current?.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show")
                    m.addSource("percurso", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: linha } } })
                    m.addLayer({ id: "percurso", type: "line", source: "percurso", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#e5484d", "line-width": 4 } })
                })
                new ml.Marker({ element: bolinha("#30a46c", 14, "Largada") }).setLngLat(linha[0]).addTo(m)
                new ml.Marker({ element: bolinha("#111", 14, "Chegada") }).setLngLat(linha[linha.length - 1]).addTo(m)
                const seguidor = new ml.Marker({ element: bolinha("#e5484d", 12) }).setLngLat(linha[0]).addTo(m)
                seguidor.getElement().style.visibility = "hidden"
                marcador.current = seguidor
            })
            .catch(() => ativo && setSemMapa(true))
        return () => {
            ativo = false
            marcador.current = null
            mapa?.remove()
        }
    }, [rota.pontos])

    // Passar o dedo no gráfico mostra o ponto no mapa
    useEffect(() => {
        if (!marcador.current) return
        const el = marcador.current.getElement()
        // visibility, não display: o MapLibre posiciona o marcador por transform no próprio elemento
        el.style.visibility = foco === null ? "hidden" : "visible"
        if (foco !== null) marcador.current.setLngLat([rota.pontos[foco][1], rota.pontos[foco][0]])
    }, [foco, rota.pontos])

    const total = distancias[distancias.length - 1] || 1
    const x = (i: number) => (distancias[i] / total) * LARGURA_GRAFICO
    const y = (alt: number) => ALTURA_GRAFICO - 8 - ((alt - minAlt) / Math.max(1, maxAlt - minAlt)) * (ALTURA_GRAFICO - 16)
    const linhaAlt = temAltitude
        ? rota.pontos.map((p, i) => (p[2] == null ? null : `${x(i).toFixed(1)},${y(p[2]).toFixed(1)}`)).filter(Boolean).join(" L")
        : ""

    function apontar(event: React.PointerEvent<SVGSVGElement>) {
        const caixa = event.currentTarget.getBoundingClientRect()
        const alvo = ((event.clientX - caixa.left) / caixa.width) * total
        let melhor = 0
        for (let i = 1; i < distancias.length; i++) if (Math.abs(distancias[i] - alvo) < Math.abs(distancias[melhor] - alvo)) melhor = i
        setFoco(melhor)
    }

    function baixar() {
        const url = URL.createObjectURL(new Blob([gerarGpx(nome, rota.pontos)], { type: "application/gpx+xml" }))
        const a = document.createElement("a")
        a.href = url
        a.download = `${nome.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "percurso"}.gpx`
        a.click()
        URL.revokeObjectURL(url)
    }

    const inicio = rota.pontos[0]
    const pontoFoco = foco === null ? null : rota.pontos[foco]

    return (
        <section aria-labelledby="percurso-titulo" className="space-y-5">
            <h2 id="percurso-titulo" className="type-h2">Percurso</h2>

            <dl className="grid grid-cols-3 border-y border-foreground">
                <div className="py-3">
                    <dt className="type-caption flex items-center gap-1.5 uppercase tracking-[0.12em] text-muted-foreground"><Route className="size-3.5" aria-hidden="true" />Distância</dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums">{formatarDistancia(rota.distanciaM)}</dd>
                </div>
                <div className="border-l border-border py-3 pl-4">
                    <dt className="type-caption flex items-center gap-1.5 uppercase tracking-[0.12em] text-muted-foreground"><Mountain className="size-3.5" aria-hidden="true" />Subida</dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums">{rota.subidaM != null ? `${rota.subidaM.toLocaleString("pt-BR")} m` : "—"}</dd>
                </div>
                <div className="border-l border-border py-3 pl-4">
                    <dt className="type-caption uppercase tracking-[0.12em] text-muted-foreground">Altitude</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">{temAltitude ? `${Math.round(minAlt)}–${Math.round(maxAlt)} m` : "—"}</dd>
                </div>
            </dl>

            {semMapa ? (
                <p className="type-body-small rounded-lg bg-surface-muted px-3 py-3 text-muted-foreground">O mapa não carregou agora. Baixe o GPX para ver o trajeto no seu app.</p>
            ) : (
                <div ref={mapaEl} role="img" aria-label={`Mapa do percurso de ${nome}`} className="relative z-0 aspect-[4/3] w-full overflow-hidden rounded-lg border border-foreground bg-surface-muted sm:aspect-[16/9]" />
            )}

            {temAltitude && (
                <figure>
                    <figcaption className="type-caption flex items-center justify-between text-muted-foreground">
                        <span>Altimetria</span>
                        {pontoFoco ? (
                            <span className="tabular-nums text-foreground">
                                {formatarDistancia(distancias[foco!])} · {pontoFoco[2] != null ? `${Math.round(pontoFoco[2])} m` : "—"}
                            </span>
                        ) : (
                            <span>Toque no gráfico para ver no mapa</span>
                        )}
                    </figcaption>
                    <svg
                        viewBox={`0 0 ${LARGURA_GRAFICO} ${ALTURA_GRAFICO}`}
                        preserveAspectRatio="none"
                        className="mt-2 h-36 w-full touch-none rounded-lg border border-border bg-surface"
                        onPointerMove={apontar}
                        onPointerDown={apontar}
                        onPointerLeave={() => setFoco(null)}
                        role="img"
                        aria-label={`Altimetria: de ${Math.round(minAlt)} a ${Math.round(maxAlt)} metros ao longo de ${formatarDistancia(rota.distanciaM)}`}
                    >
                        <path d={`M${linhaAlt} L${LARGURA_GRAFICO},${ALTURA_GRAFICO} L0,${ALTURA_GRAFICO} Z`} className="fill-primary/15" />
                        <path d={`M${linhaAlt}`} fill="none" className="stroke-primary" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                        {pontoFoco && <line x1={x(foco!)} x2={x(foco!)} y1={0} y2={ALTURA_GRAFICO} className="stroke-foreground/50" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
                    </svg>
                    <div className="type-caption mt-1 flex justify-between tabular-nums text-muted-foreground">
                        <span>0 km</span>
                        <span>{formatarDistancia(rota.distanciaM)}</span>
                    </div>
                </figure>
            )}

            <div className="flex flex-wrap gap-3">
                <button type="button" onClick={baixar} className="line-btn line-btn--sm">
                    <Download aria-hidden="true" />
                    Baixar GPX
                </button>
                <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${inicio[0]},${inicio[1]}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="line-btn line-btn--sm"
                >
                    <MapPin aria-hidden="true" />
                    Ir até a largada
                </a>
            </div>
            <p className="type-caption text-muted-foreground">Abra o GPX no Strava, Garmin, Komoot ou Wikiloc para seguir o trajeto no relógio ou no celular.</p>
        </section>
    )
}
