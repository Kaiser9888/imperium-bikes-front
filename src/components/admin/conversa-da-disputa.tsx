"use client"

import { useState } from "react"
import { MessagesSquare } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Loader } from "@/components/ui/loader"
import api from "@/lib/api"
import { fotoDoChat } from "@/lib/foto-chat"
import { mensagemDaApi } from "@/services/tournamentService"

type Fala = {
    doComprador: boolean
    texto: string | null
    textoEditado: string | null
    anexos: string[]
    criadaEm: string
    apagadaEm: string | null
}

/** Conversa de comprador e vendedor, inclusive o que foi apagado ou editado. O servidor só libera com a disputa aberta. */
export function ConversaDaDisputa({ orderId, comprador, vendedor }: { orderId: string; comprador: string; vendedor: string }) {
    const [aberto, setAberto] = useState(false)
    const [falas, setFalas] = useState<Fala[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)

    async function abrir() {
        setAberto(true)
        setFalas(null)
        setErro(null)
        try {
            setFalas((await api.get<Fala[]>(`/api/admin/pendencias/disputas/${orderId}/conversa`)).data)
        } catch (cause) {
            setErro(mensagemDaApi(cause, "Não foi possível carregar a conversa."))
        }
    }

    return (
        <>
            <Button size="sm" variant="outline" onClick={abrir}>
                <MessagesSquare aria-hidden="true" />
                Ler conversa
            </Button>
            <Dialog open={aberto} onOpenChange={setAberto}>
                <DialogContent className="max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Conversa dos dois</DialogTitle>
                        <DialogDescription>Conversa particular: use só para decidir esta disputa.</DialogDescription>
                    </DialogHeader>
                    {erro ? (
                        <p role="alert" className="text-sm text-destructive">{erro}</p>
                    ) : falas === null ? (
                        <Loader />
                    ) : falas.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Os dois não conversaram pelo chat.</p>
                    ) : (
                        <ul className="space-y-3">
                            {falas.map((f, i) => (
                                <li key={i} className="rounded-lg bg-surface-muted px-3 py-2 text-sm">
                                    <p className="text-xs text-muted-foreground">
                                        <strong className="text-foreground">{f.doComprador ? `${comprador} (comprador)` : `${vendedor} (vendedor)`}</strong> ·{" "}
                                        {new Date(f.criadaEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                                        {f.apagadaEm && " · apagada depois"}
                                    </p>
                                    {f.texto && <p className="mt-1 whitespace-pre-line break-words">{f.texto}</p>}
                                    {f.textoEditado && <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">Editada para: {f.textoEditado}</p>}
                                    {f.anexos.map((url, n) => (
                                        <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mr-3 mt-1 inline-block underline">
                                            {fotoDoChat(url) ? (
                                                // eslint-disable-next-line @next/next/no-img-element -- foto do nosso upload
                                                <img src={fotoDoChat(url)!} alt={`Foto ${n + 1}: abrir em tamanho real`} className="max-h-48 rounded-lg" />
                                            ) : (
                                                `Anexo ${n + 1}`
                                            )}
                                        </a>
                                    ))}
                                </li>
                            ))}
                        </ul>
                    )}
                </DialogContent>
            </Dialog>
        </>
    )
}
