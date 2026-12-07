"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Handshake, RefreshCw, ShieldCheck, ShoppingCart, Store, Trash2 } from "lucide-react"

import { PageHeading } from "@/components/layout/page-heading"
import { ProductImage } from "@/components/marketplace/ProductImage"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { CART_UPDATED_EVENT, readCart, removeFromCart, type CartItem } from "@/lib/cart"
import { formatarPreco } from "@/lib/format"
import { centavos, protecaoCentavos, resumoDaCompra } from "@/lib/taxas"
import { useMeuId } from "@/lib/use-is-admin"
import { cn } from "@/lib/utils"
import { productService } from "@/services/publish/product.service"
import type { ProductResponse } from "@/types/publish/product"

/**
 * O anúncio de agora, conferido no servidor. "fora": não existe mais (apagado). "erro": não deu para
 * conferir (sem internet ou servidor acordando), o que NÃO quer dizer vendido.
 */
type Conferencia = { tipo: "ok"; produto: ProductResponse } | { tipo: "fora" } | { tipo: "erro" }
type Linha = { item: CartItem; conf: Conferencia | undefined }

const espera = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** O servidor grátis dorme: tenta de novo antes de dizer que não deu. 404/400 é resposta de verdade. */
async function conferir(id: string): Promise<Conferencia> {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return { tipo: "ok", produto: await productService.getById(id, { contarVisita: false }) }
    } catch (cause) {
      const status = (cause as { response?: { status?: number } })?.response?.status
      if (status === 404 || status === 400) return { tipo: "fora" }
      if (tentativa >= 2) return { tipo: "erro" }
      await espera(3000 * (tentativa + 1))
    }
  }
}

const reais = (c: number) => formatarPreco(c / 100)

/** Por que um item não pode ir para o pagamento agora; null quando pode. */
function motivo(conf: Conferencia | undefined, meuId: string | null): string | null {
  if (!conf) return "Conferindo..."
  if (conf.tipo === "erro") return "Não deu para conferir agora"
  if (conf.tipo === "fora") return "Anúncio removido"
  const p = conf.produto
  if (meuId && p.seller?.id === meuId) return "Este anúncio é seu"
  if (p.precoAPartirDe) return "Combinado direto com o prestador"
  if (p.status === "SOLD" || (p.status === "ACTIVE" && p.stock <= 0)) return "Vendido"
  if (p.status !== "ACTIVE") return "Indisponível no momento"
  return null
}

function CarrinhoConteudo() {
  const router = useRouter()
  const params = useSearchParams()
  const meuId = useMeuId()
  const [items, setItems] = useState<CartItem[]>([])
  const [conferencias, setConferencias] = useState<Record<string, Conferencia>>({})
  const [rodada, setRodada] = useState(0)
  // Quem a pessoa desmarcou; o resto (à venda) vai para o pagamento
  const [desmarcados, setDesmarcados] = useState<Set<string>>(new Set())
  const refresh = useCallback(() => setItems(readCart()), [])

  useEffect(() => {
    queueMicrotask(refresh)
    window.addEventListener(CART_UPDATED_EVENT, refresh)
    window.addEventListener("storage", refresh)
    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, refresh)
      window.removeEventListener("storage", refresh)
    }
  }, [refresh])

  // Confere cada anúncio no servidor: vendido, pausado ou com preço novo aparece aqui antes de pagar
  const chave = items.map((i) => i.id).join(",")
  useEffect(() => {
    if (!chave) return
    let ativo = true
    const ids = chave.split(",")
    Promise.all(ids.map(conferir)).then((rs) => {
      if (ativo) setConferencias(Object.fromEntries(ids.map((id, i) => [id, rs[i]])))
    })
    return () => { ativo = false }
  }, [chave, rodada])

  const linhas: Linha[] = items.map((item) => ({ item, conf: conferencias[item.id] }))
  const conferido = linhas.every((l) => l.conf !== undefined)
  const algumErro = linhas.some((l) => l.conf?.tipo === "erro")
  const podeComprar = (l: Linha) => motivo(l.conf, meuId) === null
  const selecionadas = linhas.filter((l) => podeComprar(l) && !desmarcados.has(l.item.id))
  const precoDe = (l: Linha) => (l.conf?.tipo === "ok" ? l.conf.produto.price : l.item.price)
  // Mesma conta do checkout e do backend (sem frete: ele entra no próximo passo)
  const resumo = resumoDaCompra(selecionadas.map((l) => ({ precoCentavos: centavos(precoDe(l)) })))

  // Itens do mesmo vendedor juntos: cada vendedor envia (ou entrega) os dele
  const grupos = (() => {
    const mapa = new Map<string, { id: string; vendedor: string; locais: Set<string>; linhas: Linha[] }>()
    for (const l of linhas) {
      const produto = l.conf?.tipo === "ok" ? l.conf.produto : null
      const vendedor = produto?.seller ?? l.item.seller
      const id = vendedor?.id ?? "?"
      if (!mapa.has(id)) mapa.set(id, { id, vendedor: vendedor?.name || "Vendedor", locais: new Set(), linhas: [] })
      const grupo = mapa.get(id)!
      const local = [produto?.city, produto?.state].filter(Boolean).join(", ")
      if (local) grupo.locais.add(local)
      grupo.linhas.push(l)
    }
    return [...mapa.values()]
  })()

  function alternar(id: string) {
    setDesmarcados((atual) => {
      const novo = new Set(atual)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })
  }

  function conferirDeNovo() {
    setConferencias((atual) => Object.fromEntries(Object.entries(atual).filter(([, c]) => c.tipo !== "erro")))
    setRodada((r) => r + 1)
  }

  function continuar() {
    if (selecionadas.length === 0) return
    router.push(`/checkout?itens=${encodeURIComponent(selecionadas.map((l) => l.item.id).join(","))}`)
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-6 lg:pt-6">
      <PageHeading title="Carrinho" back={{ href: "/", label: "Continuar comprando" }} />

      {params.get("cancelado") === "1" && (
        <p role="status" className="type-body-small rounded-xl bg-surface-muted px-4 py-3 text-muted-foreground">
          Pagamento cancelado. Nada foi cobrado e seus itens continuam aqui.
        </p>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Seu carrinho está vazio"
          description="Junte aqui o que quer comprar e pague tudo de uma vez."
          action={
            <Button asChild>
              <Link href="/produtos">Ver anúncios</Link>
            </Button>
          }
        />
      ) : (
        <>
          {algumErro && conferido && (
            <div role="alert" className="flex flex-col gap-2 rounded-xl bg-warning/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="type-body-small text-foreground">
                Não deu para conferir alguns itens agora. Nosso servidor pode estar ocupado.
              </p>
              <Button size="sm" variant="outline" onClick={conferirDeNovo}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Tentar de novo
              </Button>
            </div>
          )}

          {grupos.map((grupo) => (
            <section key={grupo.id} className="overflow-hidden rounded-2xl border border-border bg-surface">
              <header className="flex items-center gap-2 border-b border-border bg-surface-secondary px-4 py-2.5">
                <Store className="size-4 text-muted-foreground" aria-hidden="true" />
                <p className="type-caption min-w-0 truncate text-muted-foreground">
                  Vendido por <span className="font-semibold text-foreground">{grupo.vendedor}</span>
                  {grupo.locais.size > 0 && ` · ${[...grupo.locais].join(" · ")}`}
                </p>
              </header>
              <ul className="divide-y divide-border">
                {grupo.linhas.map((l) => {
                  const { item, conf } = l
                  const atual = conf?.tipo === "ok" ? conf.produto : null
                  const porque = motivo(conf, meuId)
                  const venda = porque === null
                  const marcado = venda && !desmarcados.has(item.id)
                  const preco = precoDe(l)
                  const comProtecao = centavos(preco) + protecaoCentavos(centavos(preco))
                  const mudouPreco = atual != null && centavos(atual.price) !== centavos(item.price)
                  const imagens = atual?.images ?? item.images
                  const capa = imagens?.find((image) => image.isMain)?.url ?? imagens?.[0]?.url
                  const conferindo = conf === undefined
                  return (
                    <li key={item.id} className={cn("flex items-center gap-3 p-3 sm:gap-4 sm:p-4", !venda && !conferindo && "opacity-60")}>
                      <input
                        type="checkbox"
                        checked={marcado}
                        disabled={!venda}
                        onChange={() => alternar(item.id)}
                        aria-label={`Incluir ${item.title} na compra`}
                        className="size-5 shrink-0 cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed"
                      />
                      <Link href={`/produtos/${item.id}`} className="shrink-0">
                        <ProductImage src={capa} alt={item.title} className="size-16 rounded-xl object-cover sm:size-20" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/produtos/${item.id}`} className="type-label line-clamp-2 text-foreground hover:text-primary">
                          {atual?.title ?? item.title}
                        </Link>
                        <p className="type-body-small mt-0.5 font-semibold tabular-nums text-foreground">{formatarPreco(preco)}</p>
                        {venda && (
                          <p className="type-caption tabular-nums text-muted-foreground">
                            {reais(comProtecao)} com{" "}
                            <Link href="/protecao" className="underline underline-offset-2 hover:text-foreground">Proteção</Link>
                          </p>
                        )}
                        {!venda && !conferindo && (
                          <p className={cn("type-caption font-semibold", conf?.tipo === "erro" ? "text-warning" : "text-destructive")}>
                            {porque}
                          </p>
                        )}
                        {venda && mudouPreco && (
                          <p className="type-caption text-warning">
                            Preço mudou: era <s className="tabular-nums">{formatarPreco(item.price)}</s>
                          </p>
                        )}
                        {venda && (atual?.somenteRetirada || atual?.categorySlug === "servicos") && (
                          <p className="type-caption flex items-center gap-1 text-muted-foreground">
                            <Handshake className="size-3.5" aria-hidden="true" />
                            {atual?.categorySlug === "servicos" ? "Serviço, combinado pelo chat" : "Só retirada em mãos"}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Remover ${item.title} do carrinho`}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          {/* Resumo fixo acima da barra de baixo: o total está sempre à vista */}
          <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 rounded-2xl border border-border bg-surface/95 p-4 shadow-lg backdrop-blur lg:bottom-4">
            <dl className="flex flex-col gap-1 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {selecionadas.length === 1 ? "1 produto" : `${selecionadas.length} produtos`}
                </dt>
                <dd className="tabular-nums">{reais(resumo.produtos)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  <Link href="/protecao" className="underline underline-offset-2 hover:text-foreground">Proteção Imperium</Link>
                </dt>
                <dd className="tabular-nums">{reais(resumo.protecao)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5">
                <dt className="font-semibold text-foreground">Total</dt>
                <dd className="type-h3 tabular-nums text-foreground">{reais(resumo.total)}</dd>
              </div>
            </dl>
            <p className="type-caption mt-0.5 text-right text-muted-foreground">Frete calculado no próximo passo</p>
            <Button size="lg" className="mt-3 w-full" disabled={!conferido || selecionadas.length === 0} onClick={continuar}>
              {!conferido ? "Conferindo itens..." : selecionadas.length === 0 ? "Selecione um item" : "Continuar para o pagamento"}
            </Button>
            <p className="type-caption mt-2 flex items-center justify-center gap-1.5 text-muted-foreground">
              <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
              Um pagamento só. O dinheiro fica retido até cada item chegar.
            </p>
          </div>
        </>
      )}
    </main>
  )
}

export default function CartPage() {
  return (
    <Suspense>
      <CarrinhoConteudo />
    </Suspense>
  )
}
