// Fotos do anúncio em preparo. Antes iam em base64 no sessionStorage junto com o rascunho:
// 5 fotos passam de 4 MB, e o navegador (principalmente no iPhone) recusava gravar. O botão
// "Continuar" parava sem aviso. O IndexedDB guarda dezenas de MB; sem ele (modo privado antigo),
// tenta o sessionStorage e, se não couber, avisa a pessoa.

const BANCO = "imperium-publicar"
const LOJA = "fotos"
const chaveSessao = (categoria: string) => `imperium_publish_fotos:${categoria}`

export const ERRO_SEM_ESPACO = "O navegador não tem espaço para guardar as fotos. Tire uma ou duas fotos e tente de novo."

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("sem IndexedDB"))
    const pedido = indexedDB.open(BANCO, 1)
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA)
    pedido.onsuccess = () => resolve(pedido.result)
    pedido.onerror = () => reject(pedido.error)
  })
}

async function naLoja<T>(modo: IDBTransactionMode, agir: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const banco = await abrir()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = banco.transaction(LOJA, modo)
      const pedido = agir(tx.objectStore(LOJA))
      tx.oncomplete = () => resolve(pedido.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    banco.close()
  }
}

function lerDaSessao(categoria: string): string[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(chaveSessao(categoria)) ?? "[]")
    return Array.isArray(v) ? v.filter((f): f is string => typeof f === "string") : []
  } catch {
    return []
  }
}

/** Fotos guardadas desta categoria (data URLs), na ordem: a primeira é a capa. */
export async function lerFotos(categoria: string, doRascunhoAntigo?: unknown): Promise<string[]> {
  try {
    const salvas = await naLoja<unknown>("readonly", (loja) => loja.get(categoria))
    if (Array.isArray(salvas) && salvas.length) return salvas.filter((f): f is string => typeof f === "string")
  } catch {
    // sem IndexedDB: segue para a sessão
  }
  const daSessao = lerDaSessao(categoria)
  if (daSessao.length) return daSessao
  // Rascunho de antes desta mudança: as fotos ainda estão dentro dele
  return Array.isArray(doRascunhoAntigo) ? doRascunhoAntigo.filter((f): f is string => typeof f === "string") : []
}

/** Guarda as fotos. Lança ERRO_SEM_ESPACO se não houver onde guardar. */
export async function gravarFotos(categoria: string, fotos: string[]): Promise<void> {
  try {
    await naLoja("readwrite", (loja) => loja.put(fotos, categoria))
    try {
      sessionStorage.removeItem(chaveSessao(categoria))
    } catch {}
    return
  } catch {
    // sem IndexedDB: tenta a sessão
  }
  try {
    sessionStorage.setItem(chaveSessao(categoria), JSON.stringify(fotos))
  } catch {
    throw new Error(ERRO_SEM_ESPACO)
  }
}

export async function apagarFotos(categoria: string): Promise<void> {
  try {
    sessionStorage.removeItem(chaveSessao(categoria))
  } catch {}
  try {
    await naLoja("readwrite", (loja) => loja.delete(categoria))
  } catch {
    // nada guardado
  }
}
