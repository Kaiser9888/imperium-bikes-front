import type { Metadata } from "next"

import { tituloDaBusca } from "@/lib/busca"
import { previa } from "@/lib/seo"
import BuscarClient from "./buscar-client"

/** Título próprio por categoria e modalidade; busca digitada e filtros ficam fora do Google. */
export async function generateMetadata({ searchParams }: PageProps<"/buscar">): Promise<Metadata> {
  const sp = new URLSearchParams()
  for (const [campo, valor] of Object.entries(await searchParams)) if (typeof valor === "string") sp.set(campo, valor)

  const limpa = new URLSearchParams()
  for (const campo of ["category", "modality"]) if (sp.get(campo)) limpa.set(campo, sp.get(campo)!)
  const titulo = tituloDaBusca(sp)
  return {
    ...previa({
      titulo,
      descricao: `${titulo}: veja os anúncios no Imperium Bikes.`,
      caminho: limpa.size ? `/buscar?${limpa}` : "/buscar",
    }),
    robots: [...sp.keys()].some((campo) => !limpa.has(campo)) ? { index: false } : undefined,
  }
}

export default function BuscarPage() {
  return <BuscarClient />
}
