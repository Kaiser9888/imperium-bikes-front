"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { editarVideo } from "@/lib/videos/api";
import type { VideoItem } from "@/lib/videos/types";

/**
 * Título e descrição depois de publicar. Memento não tem título próprio: a descrição vira o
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

  const tituloFinal = memento ? descricao.trim().slice(0, 60) : titulo.trim();
  const ok = tituloFinal.length >= 3;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!ok || salvando) return;
    setSalvando(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Sua sessão expirou. Entre novamente.");
      onSalvo(await editarVideo(token, video.id, tituloFinal, descricao.trim()));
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
