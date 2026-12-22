"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioCard } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { editarVideo, mudarVisibilidade } from "@/lib/videos/api";
import type { VideoItem } from "@/lib/videos/types";

const VISIBILIDADES = [
  { valor: "PUBLIC", titulo: "Público", texto: "Aparece no feed, na busca e no seu canal." },
  { valor: "UNLISTED", titulo: "Não listado", texto: "Só quem tem o link assiste." },
  { valor: "PRIVATE", titulo: "Privado", texto: "Só você vê." },
] as const;
type Visibilidade = (typeof VISIBILIDADES)[number]["valor"];

/**
 * Título, descrição e quem vê, depois de publicar. Memento não tem título próprio: a descrição vira o
 * título (como na hora de publicar). As hashtags saem do texto.
 */
export function EditarVideo({
  video,
  onFechar,
  onSalvo,
}: {
  video: VideoItem | null;
  onFechar: () => void;
  onSalvo: (atualizado: VideoItem) => void;
}) {
  return (
    <Dialog open={video !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        {/* key: abrir outro vídeo recomeça o formulário com os dados dele */}
        {video && <Formulario key={video.id} video={video} onFechar={onFechar} onSalvo={onSalvo} />}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ video, onFechar, onSalvo }: { video: VideoItem; onFechar: () => void; onSalvo: (v: VideoItem) => void }) {
  const { getToken } = useAuth();
  const memento = Boolean(video.isShort);
  const [titulo, setTitulo] = useState(video.title ?? "");
  const [descricao, setDescricao] = useState(video.description ?? "");
  const [salvando, setSalvando] = useState(false);
  // Vídeo antigo com senha aparece como privado (o site não tem onde digitar a senha)
  const inicial: Visibilidade = video.visibility === "UNLISTED" || video.visibility === "PRIVATE" ? video.visibility : video.visibility === "PASSWORD_PROTECTED" ? "PRIVATE" : "PUBLIC";
  const [visibilidade, setVisibilidade] = useState<Visibilidade>(inicial);

  const tituloFinal = memento ? descricao.trim().slice(0, 60) : titulo.trim();
  const ok = tituloFinal.length >= 3;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!ok || salvando) return;
    setSalvando(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Sua sessão expirou. Entre novamente.");
      if (visibilidade !== video.visibility) await mudarVisibilidade(token, video.id, visibilidade);
      onSalvo({ ...(await editarVideo(token, video.id, tituloFinal, descricao.trim())), visibility: visibilidade });
      toast.success("Vídeo atualizado");
      onFechar();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{memento ? "Editar Memento" : "Editar vídeo"}</DialogTitle>
      </DialogHeader>
      {!memento && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="editar-titulo">Título</Label>
          <Input id="editar-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={100} required />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="editar-descricao">Descrição</Label>
        <Textarea
          id="editar-descricao"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={5000}
          rows={5}
          placeholder="#hashtags entram aqui"
        />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Quem pode ver</legend>
        {VISIBILIDADES.map((v) => (
          <RadioCard key={v.valor} name="visibilidade" value={v.valor} checked={visibilidade === v.valor} onChange={() => setVisibilidade(v.valor)}>
            <span className="block">{v.titulo}</span>
            <span className="block text-xs font-normal text-muted-foreground">{v.texto}</span>
          </RadioCard>
        ))}
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!ok || salvando}>
          {salvando ? "Salvando..." : "Salvar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
