import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { resolveMediaUrl } from "../../services/api";
import {
  getAcquisitionDefaultPosters,
  updateAcquisitionDefaultPoster,
  uploadAcquisitionDefaultPoster
} from "../../services/events.service";

const queryKey = ["acquisition-default-posters"];
const maxFileSize = 5 * 1024 * 1024;

export default function AcquisitionDefaultPosters() {
  const [files, setFiles] = useState([]);
  const [progress, setProgress] = useState(0);
  const [report, setReport] = useState(null);
  const [paused, setPaused] = useState(false);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const postersQuery = useQuery({ queryKey, queryFn: getAcquisitionDefaultPosters, enabled: open });
  const posters = postersQuery.data ?? [];

  const upload = useMutation({
    mutationFn: async (selected) => {
      const result = { added: 0, duplicates: 0, failed: [] };
      for (const file of selected) {
        try {
          if (file.size > maxFileSize) throw new Error("O arquivo excede 5 MB.");
          const response = await uploadAcquisitionDefaultPoster(file).catch(async (error) => {
            if (error.response?.status !== 429) throw error;
            const retryAfter = Number(error.response.headers?.["retry-after"]) || 60;
            setPaused(true);
            try {
              await new Promise((resume) => setTimeout(resume, Math.max(1, retryAfter) * 1000));
              return await uploadAcquisitionDefaultPoster(file);
            } finally {
              setPaused(false);
            }
          });
          const { duplicate } = response;
          if (duplicate) result.duplicates += 1;
          else result.added += 1;
        } catch (error) {
          result.failed.push({ file, message: error.response?.data?.message || error.message });
        }
        setProgress((current) => current + 1);
      }
      return result;
    },
    onSuccess: (result) => {
      setFiles(result.failed.map(({ file }) => file));
      setReport(result);
      return queryClient.invalidateQueries({ queryKey });
    }
  });

  const toggle = useMutation({
    mutationFn: (poster) => updateAcquisitionDefaultPoster(poster.id, !poster.active),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, (current) => current?.map((poster) => poster.id === updated.id ? updated : poster));
      return queryClient.invalidateQueries({ queryKey });
    }
  });

  function submit(event) {
    event.preventDefault();
    if (!files.length || upload.isPending) return;
    setReport(null);
    setProgress(0);
    upload.mutate(files);
  }

  return (
    <details className="clean-card acquisition-posters" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Artes padrão de eventos públicos</summary>
      <p className="meta-line">As artes ativas entram em rodízio nas novas publicações do Garimpeiro.</p>
      <form className="acquisition-posters-upload" onSubmit={submit}>
        <label>
          Selecionar artes
          <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple disabled={upload.isPending} onChange={(event) => {
            setFiles(Array.from(event.target.files));
            setReport(null);
            event.target.value = "";
          }} />
        </label>
        <p className="meta-line">JPG, PNG ou WebP, até 5 MB por imagem. Formato recomendado de 1080 × 1350 px (4:5).</p>
        <button className="chip" type="submit" disabled={upload.isPending || !files.length}>
          {upload.isPending ? "Enviando…" : files.length ? `Enviar ${files.length} ${files.length === 1 ? "arte" : "artes"}` : "Enviar artes"}
        </button>
        <div role="status" aria-live="polite">
          {upload.isPending && !report ? <p>{progress} de {files.length} processadas{paused ? " · Envio pausa até liberar o limite de uploads." : ""}</p> : null}
          {report ? <p>{report.added} adicionadas · {report.duplicates} já cadastradas · {report.failed.length} com falha</p> : null}
        </div>
        {report?.failed.length ? <ul className="acquisition-poster-errors">
          {report.failed.map(({ file, message }, index) => <li key={`${file.name}-${index}`}>{file.name} — {message}</li>)}
        </ul> : null}
      </form>
      {postersQuery.isLoading ? <p className="meta-line" role="status">Carregando artes…</p> : null}
      {postersQuery.isError ? <p role="alert">Não foi possível carregar as artes. <button className="chip" type="button" onClick={() => postersQuery.refetch()}>Tentar novamente</button></p> : null}
      {toggle.isError ? <p role="alert">{toggle.error?.response?.data?.message || "Não foi possível alterar o status da arte."}</p> : null}
      {postersQuery.isSuccess && !posters.length ? <p className="meta-line">Nenhuma arte cadastrada.</p> : null}
      {posters.length ? <ul className="acquisition-posters-grid">
        {posters.map((poster) => (
          <li key={poster.id}>
            <img src={resolveMediaUrl(poster.imageUrl)} alt="" loading="lazy" />
            <strong>{poster.name}</strong>
            <small className="meta-line">{poster.active ? "Ativa" : "Desativada"}</small>
            <button className="chip" type="button" aria-label={`${poster.active ? "Desativar" : "Ativar"} ${poster.name}`} disabled={toggle.isPending} onClick={() => toggle.mutate(poster)}>
              {poster.active ? "Desativar" : "Ativar"}
            </button>
          </li>
        ))}
      </ul> : null}
    </details>
  );
}
