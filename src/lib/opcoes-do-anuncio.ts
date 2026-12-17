// src/lib/opcoes-do-anuncio.ts
//
// Lógica do "Também disponível em" (sem React, para dar para testar):
// lê cor e tamanho da ficha e decide para qual anúncio cada bolinha/tamanho leva.

import { corDaFicha } from "@/lib/publicar/perguntas"

export type ItemFicha = { chave: string; valor: string; texto?: string }
export type OpcaoApi = { id: string; price?: number; ficha?: ItemFicha[] | null }

export type Opcao = { id: string; cor?: string; corTexto?: string; tamanho?: string; tamanhoTexto?: string }

// Bikes guardam o tamanho do quadro em "frameSize"; roupas e capacetes, em "tamanho"
const CHAVES_TAMANHO = ["tamanho", "frameSize"]
const ORDEM_TAMANHO = ["pp", "p", "m", "g", "gg", "unico", "único"]

export function opcaoDaFicha(id: string, ficha: ItemFicha[] | null | undefined): Opcao {
  const cor = ficha?.find((i) => i.chave === "cor")
  const tamanho = ficha?.find((i) => CHAVES_TAMANHO.includes(i.chave))
  return {
    id,
    cor: cor?.valor || undefined,
    corTexto: corDaFicha(cor?.valor)?.label ?? cor?.texto ?? cor?.valor,
    tamanho: tamanho?.valor?.toLowerCase() || undefined,
    tamanhoTexto: tamanho?.texto || tamanho?.valor,
  }
}

const posicaoDoTamanho = (t: string) => {
  const i = ORDEM_TAMANHO.indexOf(t)
  return i === -1 ? ORDEM_TAMANHO.length : i
}

/** Para onde leva cada bolinha e cada tamanho: mantém o outro atributo quando existe. */
export function montarSeletor(atual: Opcao, outras: Opcao[]) {
  const todas = [atual, ...outras.filter((o) => o.id !== atual.id)]

  const cores = [...new Set(todas.map((o) => o.cor).filter(Boolean))] as string[]
  const tamanhos = ([...new Set(todas.map((o) => o.tamanho).filter(Boolean))] as string[]).sort(
    (a, b) => posicaoDoTamanho(a) - posicaoDoTamanho(b) || a.localeCompare(b),
  )

  const destinoDaCor = (cor: string) =>
    todas.find((o) => o.cor === cor && o.tamanho === atual.tamanho) ?? todas.find((o) => o.cor === cor)!
  const destinoDoTamanho = (tamanho: string) =>
    todas.find((o) => o.tamanho === tamanho && o.cor === atual.cor) ?? todas.find((o) => o.tamanho === tamanho)!

  return {
    cores: cores.length > 1 ? cores.map((cor) => ({ cor, destino: destinoDaCor(cor) })) : [],
    tamanhos: tamanhos.length > 1 ? tamanhos.map((tamanho) => ({ tamanho, destino: destinoDoTamanho(tamanho) })) : [],
  }
}
