'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowRight,
  ImagePlus,
  Trash2,
  X,
} from 'lucide-react'
import {
  cancelarRascunho,
  getDraft,
  saveDraft,
} from '@/lib/publicar/storage'
import { nomeDaCategoria } from '@/lib/publicar/categorias'
import { gravarFotos, lerFotos } from '@/lib/publicar/fotos-rascunho'

import { BackButton } from "@/components/ui/back-button"

export default function FotosPage() {
  const { categoria } = useParams<{
    categoria: string
  }>()

  const router = useRouter()

  const input = useRef<HTMLInputElement>(null)

  const [fotos, setFotos] = useState<string[]>([])
  // Antes de ler as fotos guardadas, a lista vazia não pode ser gravada por cima delas
  const lidas = useRef(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!categoria) {
      return
    }

    let ativo = true
    // Fotos ficam no IndexedDB (rascunho antigo ainda pode tê-las dentro do sessionStorage)
    void lerFotos(categoria, getDraft(categoria).photos).then((salvas) => {
      if (!ativo) return
      lidas.current = true
      setFotos(salvas)
    })
    return () => {
      ativo = false
    }
  }, [categoria])

  async function compactarImagem(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Selecione apenas arquivos de imagem.')
    if (file.size > 15 * 1024 * 1024) throw new Error('Cada imagem deve ter no máximo 15 MB.')

    // Sem isto a pessoa via o erro do navegador, em inglês (comum com foto HEIC do iPhone no computador)
    const bitmap = await createImageBitmap(file).catch(() => {
      throw new Error('Este navegador não abre esse tipo de foto. Envie em JPG ou PNG, ou tire um print da foto.')
    })
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Não foi possível preparar esta imagem.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    let quality = 0.82
    let blob: Blob | null = null
    while (quality >= 0.5) {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob && blob.size <= 600 * 1024) break
      quality -= 0.08
    }
    if (!blob || blob.size > 600 * 1024) throw new Error('A imagem não pôde ser compactada para o tamanho permitido.')

    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Falha ao ler a imagem.'))
      reader.onerror = () => reject(new Error('Falha ao ler a imagem.'))
      reader.readAsDataURL(blob)
    })
  }

  async function adicionar(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const files = Array.from(
      event.target.files ?? [],
    )

    if (!files.length) {
      return
    }

    event.target.value = ''
    setErro(null)
    const disponiveis = Math.max(0, 5 - fotos.length)
    if (disponiveis === 0) {
      setErro('O limite é de 5 fotos por anúncio.')
      return
    }
    // Uma foto com problema não derruba as outras
    const resultados = await Promise.allSettled(files.slice(0, disponiveis).map(compactarImagem))
    const escolhidos = resultados.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const falhas = resultados.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []))
    setFotos((atual) => [...atual, ...escolhidos].slice(0, 5))
    if (falhas.length) {
      const motivo = falhas[0] instanceof Error ? falhas[0].message : 'Não foi possível preparar a foto.'
      const quantas = falhas.length === 1 ? '1 foto não entrou' : `${falhas.length} fotos não entraram`
      setErro(escolhidos.length ? `${quantas}: ${motivo}` : motivo)
    } else if (files.length > disponiveis) {
      setErro('O anúncio aceita até 5 fotos. As imagens excedentes não foram adicionadas.')
    }
  }

  function remover(indexRemover: number) {
    setFotos((atual) =>
      atual.filter(
        (_, index) => index !== indexRemover,
      ),
    )
    setErro(null)
  }

  async function voltar() {
    // Voltar para corrigir o título não pode perder as fotos já escolhidas
    if (lidas.current) await gravarFotos(categoria, fotos).catch(() => {})
    router.push(
      `/publicar/${categoria}/informacoes`,
    )
  }

  function cancelar() {
    if (!cancelarRascunho(categoria)) return
    router.push('/publicar')
  }

  function moverParaCapa(index: number) {
    setFotos((atual) => [atual[index], ...atual.filter((_, i) => i !== index)])
  }

  async function continuar() {
    if (!fotos.length || salvando) {
      return
    }

    setSalvando(true)
    setErro(null)
    try {
      await gravarFotos(categoria, fotos)
      // Só a quantidade no rascunho; "photos: undefined" tira as fotos de rascunho antigo da sessão
      saveDraft(categoria, { totalFotos: fotos.length, photos: undefined })
      router.push(`/publicar/${categoria}/frete`)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível guardar as fotos.')
      setSalvando(false)
    }
  }

  const nomeCategoria = nomeDaCategoria(categoria)

  return (
    <main className="publish-page">
      <header className="publish-header">
        <BackButton onClick={voltar} />

        <strong>
          {nomeCategoria}
        </strong>

        <button
          type="button"
          onClick={cancelar}
          className="publish-cancel"
        >
          <X />
          Cancelar
        </button>
      </header>

      <div className="publish-shell">
        <p className="publish-kicker">
          Etapa 3 de 6
        </p>

        <h1>
          Fotos do produto
        </h1>

        <p className="publish-lead">
          Mostre o produto com imagens nítidas e de
          vários ângulos. Use fotos reais do próprio item, tiradas por você:
          fotos de outros sites ou do fabricante sem permissão podem tirar o anúncio do ar.
        </p>

        <div className="publish-progress">
          <span
            style={{
              width: '50%',
            }}
          />
        </div>

        <input
          ref={input}
          hidden
          type="file"
          accept="image/*"
          multiple
          onChange={adicionar}
        />

        {erro && <p role="alert" className="mb-4 text-sm font-semibold text-destructive">{erro}</p>}

        {!fotos.length ? (
          <button
            type="button"
            className="upload-box"
            onClick={() =>
              input.current?.click()
            }
          >
            <ImagePlus />

            <b>
              Selecionar fotos
            </b>

            <span>
              Adicione pelo menos uma foto
            </span>
          </button>
        ) : (
          <div className="photo-grid">
            {fotos.map((foto, index) => (
              <div
                className="photo-item"
                key={`${foto.slice(
                  0,
                  12,
                )}-${index}`}
              >
                <img
                  src={foto}
                  alt={`Foto do produto ${
                    index + 1
                  }`}
                />

                {index === 0 ? (
                  <span className="photo-capa">Capa</span>
                ) : (
                  <button
                    type="button"
                    className="photo-tornar-capa"
                    onClick={() => moverParaCapa(index)}
                    aria-label={`Usar a foto ${index + 1} como capa`}
                  >
                    Usar como capa
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    remover(index)
                  }
                  aria-label={`Remover foto ${
                    index + 1
                  }`}
                >
                  <Trash2 />
                </button>
              </div>
            ))}

            <button
              type="button"
              className="upload-more"
              onClick={() =>
                input.current?.click()
              }
            >
              <ImagePlus />
              Adicionar
            </button>
          </div>
        )}
      </div>

      <footer className="publish-footer">
        {!fotos.length ? <p className="publish-falta" role="status">Falta pelo menos uma foto</p> : null}
        <button
          type="button"
          disabled={!fotos.length || salvando}
          onClick={continuar}
        >
          {salvando ? 'Guardando fotos...' : 'Continuar'}
          <ArrowRight />
        </button>
      </footer>
    </main>
  )
}
