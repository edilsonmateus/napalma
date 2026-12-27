import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../services/api";

const key = ["garimpeiro-global-sources"];
const labels = {
  review: "Conector disponível para revisão",
  access_pending: "Acesso automatizado pendente",
  reference: "Referência para conferência",
  restricted: "Fora da coleta por restrição da fonte",
  out_of_scope: "Fora do piloto"
};

export default function GarimpeiroGlobalSources() {
  const [notes, setNotes] = useState({});
  const queryClient = useQueryClient();
  const sources = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get("/acquisition/global-sources")).data.items
  });
  const update = useMutation({
    mutationFn: ({ id, ...data }) => api.patch(`/acquisition/global-sources/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key })
  });
  return <section className="clean-card garimpeiro-card">
    <h3>Fontes gerais</h3>
    <p className="meta-line">As fontes gerais ativas entram em todas as rodadas de Garimpar eventos.</p>
    {sources.isLoading ? <p>Carregando fontes…</p> : null}
    {sources.isError ? <p role="alert">Não foi possível carregar as fontes.</p> : null}
    {update.isError ? <p role="alert">{update.error.response?.data?.message || "Não foi possível atualizar a fonte."}</p> : null}
    {sources.data ? <ul className="acquisition-source-list">{sources.data.map((source) => {
      const note = notes[source.key] ?? source.approvalNote;
      return <li key={source.key}>
        <div>
          <strong>{source.name}</strong>
          <small>{source.enabled ? "Ativa no garimpo" : labels[source.state]}</small>
          {source.note ? <small>{source.note}</small> : null}
          {source.url ? <a href={source.url} target="_blank" rel="noreferrer">Consultar fonte</a> : null}
          {source.contactUrl ? <a href={source.contactUrl} target="_blank" rel="noreferrer">Contato da fonte</a> : null}
        </div>
        {source.state === "review" ? <form className="acquisition-source-actions" onSubmit={(event) => {
          event.preventDefault();
          update.mutate({ id: source.key, enabled: !source.enabled, approvalNote: note.trim() });
        }}>
          <input aria-label={`Justificativa de acesso para ${source.name}`} placeholder="Registre a permissão e o escopo" value={note}
            minLength={15} maxLength={500} required onChange={(event) => setNotes({ ...notes, [source.key]: event.target.value })} />
          <button className="chip" disabled={update.isPending || note.trim().length < 15}>{source.enabled ? "Desativar" : "Aprovar e ativar"}</button>
        </form> : null}
      </li>;
    })}</ul> : null}
  </section>;
}
