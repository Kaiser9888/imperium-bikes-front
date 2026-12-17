"use client"

// "Também disponível em": outros anúncios do mesmo vendedor, marca e modelo (cor ou
// tamanho diferentes). Cada opção é um anúncio separado, com estoque e pagamento
// próprios; aqui só se troca de página. O servidor agrupa (GET /api/products/{id}/opcoes).

import { useEffect, useState } from "react"
import Link from "next/link"

import api from "@/lib/api"
import { corDaFicha } from "@/lib/publicar/perguntas"
import { montarSeletor, opcaoDaFicha, type ItemFicha, type Opcao, type OpcaoApi } from "@/lib/opcoes-do-anuncio"
import { cn } from "@/lib/utils"

export function OutrasOpcoes({ produtoId, ficha }: { produtoId: string; ficha: ItemFicha[] | null | undefined }) {
  const [outras, setOutras] = useState<Opcao[]>([])

  useEffect(() => {
    let cancelado = false
    api
      .get<OpcaoApi[]>(`/api/products/${produtoId}/opcoes`)
      .then(({ data }) => {
        if (!cancelado && Array.isArray(data)) setOutras(data.map((o) => opcaoDaFicha(String(o.id), o.ficha)))
      })
      // Sem as opções o anúncio funciona igual: nada a mostrar
      .catch(() => {})
    return () => {
      cancelado = true
    }
  }, [produtoId])

  if (outras.length === 0) return null

  const atual = opcaoDaFicha(produtoId, ficha)
  const { cores, tamanhos } = montarSeletor(atual, outras)
  if (cores.length === 0 && tamanhos.length === 0) return null

  return (
    <section className="mt-5 border-t border-border pt-4" aria-labelledby="outras-opcoes-titulo">
      <h2 id="outras-opcoes-titulo" className="type-label text-foreground">
        Também disponível em
      </h2>

      {cores.length > 0 && (
        <div className="mt-3">
          <p className="type-caption text-muted-foreground">
            Cor{atual.corTexto ? <>: <span className="font-medium text-foreground">{atual.corTexto}</span></> : null}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2.5">
            {cores.map(({ cor, destino }) => {
              const dados = corDaFicha(cor)
              const nome = dados?.label ?? destino.corTexto ?? cor
              const esta = destino.id === produtoId
              const bolinha = (
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-full ring-offset-2 ring-offset-surface transition",
                    esta ? "ring-2 ring-foreground" : "ring-1 ring-border hover:ring-foreground/60",
                  )}
                >
                  <span
                    className="block size-7 rounded-full"
                    style={{ background: dados?.cor ?? "#9a9a9a", boxShadow: "0 0 0 1px rgba(128, 128, 128, 0.6)" }}
                  />
                </span>
              )
              return (
                <li key={cor}>
                  {esta ? (
                    <span title={nome} aria-label={`${nome} (este anúncio)`} aria-current="true" className="block">
                      {bolinha}
                    </span>
                  ) : (
                    <Link href={`/produtos/${destino.id}`} title={nome} aria-label={`Ver na cor ${nome}`} className="block rounded-full">
                      {bolinha}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {tamanhos.length > 0 && (
        <div className="mt-3">
          <p className="type-caption text-muted-foreground">Tamanho</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {tamanhos.map(({ tamanho, destino }) => {
              const texto = destino.tamanhoTexto ?? tamanho.toUpperCase()
              const esta = destino.id === produtoId
              const classe = cn(
                "type-label grid h-9 min-w-11 place-items-center rounded-lg border px-3 tabular-nums transition",
                esta ? "border-foreground bg-foreground text-background" : "border-border text-foreground hover:border-foreground/60",
              )
              return (
                <li key={tamanho}>
                  {esta ? (
                    <span aria-current="true" className={classe}>
                      {texto}
                    </span>
                  ) : (
                    <Link href={`/produtos/${destino.id}`} aria-label={`Ver no tamanho ${texto}`} className={classe}>
                      {texto}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
