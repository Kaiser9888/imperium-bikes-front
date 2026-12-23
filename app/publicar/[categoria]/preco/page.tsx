'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { formatarPreco } from '@/lib/format'
import { PRECO_MINIMO_CENTAVOS } from '@/lib/taxas'
import { lerReais, PRECO_MAXIMO_CENTAVOS } from '@/lib/publicar/dinheiro'
import {
  ArrowRight,
  X,
} from 'lucide-react'
import {
  cancelarRascunho,
  getDraft,
  saveDraft,
} from '@/lib/publicar/storage'
import { nomeDaCategoria } from '@/lib/publicar/categorias'

import { BackButton } from "@/components/ui/back-button"

function money(valueInCents: number): string {
  return formatarPreco(valueInCents / 100)
}

export default function PrecoPage() {
  const { categoria } = useParams<{
    categoria: string
  }>()

  const router = useRouter()

  // Rascunho lido na abertura (a tela só monta no navegador: o GateRecebimentos do layout carrega antes)
  const [draft] = useState(() => (categoria ? getDraft(categoria) : {}))
  const [preco, setPreco] = useState(() => {
    const valorCentavos = draft.preco?.valor_centavos
    return typeof valorCentavos === 'number' && valorCentavos > 0 ? (valorCentavos / 100).toFixed(2).replace('.', ',') : ''
  })
  // Serviço: null até escolher; true = depende de avaliação ("a partir de", combinado direto)
  const [aPartirDe, setAPartirDe] = useState<boolean | null>(() =>
    typeof draft.preco?.a_partir_de === 'boolean' ? draft.preco.a_partir_de : null,
  )
  const servico = categoria === 'servicos'
  // "Eu arco com o frete" (etapa anterior): até quanto o vendedor cobre, em centavos
  const limiteFrete = (draft.frete?.pagador === 'vendedor' && draft.frete.limite_frete_centavos) || 0

  // "15.000" é quinze mil (antes virava R$ 15,00); texto que não dá para entender não passa
  const lido = lerReais(preco)
  const invalido = lido === null
  const valor = lido ?? 0
  const abaixoDoMinimo = valor > 0 && valor < PRECO_MINIMO_CENTAVOS
  // O servidor recusa acima disso: antes o erro só aparecia no fim, depois de enviar as fotos
  const acimaDoMaximo = valor > PRECO_MAXIMO_CENTAVOS
  // Vender não tem taxa: a Proteção Imperium é paga pelo comprador
  const recebe = valor
  // O frete coberto não pode passar do preço, senão a venda dá prejuízo
  const freteMaiorQuePreco = limiteFrete > 0 && valor > 0 && limiteFrete > recebe
  const combinadoDireto = servico && aPartirDe === true
  const bloqueado = invalido || valor <= 0 || abaixoDoMinimo || acimaDoMaximo || freteMaiorQuePreco || (servico && aPartirDe === null)
  // O que falta, no rodapé (os detalhes de mínimo, máximo e frete já aparecem embaixo do campo)
  const falta =
    servico && aPartirDe === null ? 'Falta escolher como é o preço'
    : invalido || valor <= 0 ? 'Falta o preço'
    : bloqueado ? 'Confira o aviso embaixo do preço'
    : ''

  function voltar() {
    router.push(
      `/publicar/${categoria}/frete`,
    )
  }

  function cancelar() {
    if (!cancelarRascunho(categoria)) return
    router.push('/publicar')
  }

  function continuar() {
    if (bloqueado) {
      return
    }

    saveDraft(categoria, {
      preco: {
        valor_centavos: valor,
        a_partir_de: combinadoDireto,
      },
    })

    router.push(
      `/publicar/${categoria}/destacar`,
    )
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
          Etapa 5 de 6
        </p>

        <h1>
          Preço do anúncio
        </h1>

        <p className="publish-lead">
          {servico ? 'Defina quanto custa o serviço.' : 'Defina um valor claro para o comprador.'}
        </p>

        <div className="publish-progress">
          <span
            style={{
              width: '83%',
            }}
          />
        </div>

        <section className="publish-card publish-form">
          {servico && (
            <fieldset>
              <legend>O valor é fixo ou depende de avaliação?</legend>

              <div className="publish-options">
                {[
                  { id: false, label: 'Valor fixo', description: 'O cliente paga pelo site, com pagamento protegido.' },
                  { id: true, label: 'Depende de avaliação', description: 'Aparece "a partir de". Valor e pagamento combinados direto com o cliente.' },
                ].map(item => (
                  <button
                    type="button"
                    key={String(item.id)}
                    className={aPartirDe === item.id ? 'is-selected' : ''}
                    aria-pressed={aPartirDe === item.id}
                    onClick={() => setAPartirDe(item.id)}
                  >
                    <span>
                      <b>{item.label}</b>
                      <small>{item.description}</small>
                    </span>
                  </button>
                ))}
              </div>

              {aPartirDe === null && (
                <small>Escolha uma das opções para continuar.</small>
              )}
            </fieldset>
          )}

          <label>
            {combinadoDireto ? 'Valor a partir de' : servico ? 'Preço do serviço' : 'Preço de venda'}

            <div className="money-input">
              <span>
                R$
              </span>

              <input
                inputMode="decimal"
                value={preco}
                onChange={(event) =>
                  setPreco(
                    event.target.value,
                  )
                }
                placeholder="0,00"
              />
            </div>
          </label>

          {invalido && (
            <small role="alert">
              Valor inválido. Escreva só o número, como 2.500 ou 2.500,00.
            </small>
          )}

          {abaixoDoMinimo && (
            <small role="alert">
              O preço mínimo é {money(PRECO_MINIMO_CENTAVOS)}.
            </small>
          )}

          {acimaDoMaximo && (
            <small role="alert">
              O preço máximo é {money(PRECO_MAXIMO_CENTAVOS)}.
            </small>
          )}

          {valor > 0 && !abaixoDoMinimo && !acimaDoMaximo && combinadoDireto && (
            <small>
              Sem taxa: o cliente fala com você pelo chat e vocês combinam o valor final e o pagamento.
            </small>
          )}

          {valor > 0 && !abaixoDoMinimo && !acimaDoMaximo && !combinadoDireto && (
            <>
              {/* Um número só em destaque; o cálculo fica a um toque para quem quiser conferir */}
              <div className="price-summary">
                <span>
                  Você recebe
                </span>

                <b>
                  {money(recebe)}
                </b>
              </div>

              <small>
                {servico
                  ? 'Anunciar no Imperium não tem taxa. O cliente paga a Proteção Imperium, que segura o dinheiro até o serviço ser feito.'
                  : 'Vender no Imperium não tem taxa. O comprador paga a Proteção Imperium, que segura o dinheiro até a entrega.'}
              </small>
            </>
          )}

          {valor > 0 && !abaixoDoMinimo && !acimaDoMaximo && limiteFrete > 0 && (
            <small role={freteMaiorQuePreco ? 'alert' : undefined}>
              {freteMaiorQuePreco
                ? `Você cobre até ${money(limiteFrete)} de frete, mais do que recebe pela venda. Aumente o preço ou volte e diminua o limite do frete.`
                : `Você cobre até ${money(limiteFrete)} de frete: no pior caso recebe ${money(recebe - limiteFrete)}.`}
            </small>
          )}
        </section>
      </div>

      <footer className="publish-footer">
        {falta ? <p className="publish-falta" role="status">{falta}</p> : null}
        <button
          type="button"
          disabled={bloqueado}
          onClick={continuar}
        >
          Continuar
          <ArrowRight />
        </button>
      </footer>
    </main>
  )
}
