import { useState } from "react";
import { Link } from "react-router-dom";
import "../../styles/acquisition-map-interactions.css";
import AcquisitionCaptureForm, { formatCaptureRange } from "./AcquisitionCaptureForm";
import AcquisitionDefaultPosters from "./AcquisitionDefaultPosters";
import {
  useAcquisitionEventCandidatesQuery,
  useAcquisitionLeadsQuery,
  useCreateAcquisitionEventSourceMutation,
  useUpdateAcquisitionEventSourceMutation,
  useDeleteAcquisitionEventSourceMutation,
  useVerifyAcquisitionVenueIdentityMutation,
  useReviewAcquisitionEventCandidateMutation,
  useCurateAcquisitionEventCandidateMutation
} from "../../hooks/useEventsQuery";

const eventSourceTypes = [
  { value: "official_agenda", label: "Agenda oficial" },
  { value: "official_site", label: "Site oficial" },
  { value: "public_event_page", label: "Página pública de evento" },
  { value: "ticket_page", label: "Página pública de ingressos" },
  { value: "aggregator", label: "Agenda de terceiros" },
  { value: "other", label: "Outra fonte" }
];
const sourceEligibilityLabels = {
  pending_review: "A verificar",
  eligible: "Elegível",
  ineligible: "Não elegível",
  temporarily_unavailable: "Indisponível"
};

const candidateReadinessLabels = {
  editorial_unconfirmed: "classificação editorial pendente",
  start_time_missing: "horário de início ausente",
  event_start_passed: "o horário de início já passou",
  end_date_ambiguous: "término anterior ao início; confirmar a data do fim",
  dedupe_unconfirmed: "comparação de duplicidade ainda não confirmou ausência de conflito",
  source_evidence_missing: "evidência da fonte ausente",
  source_ineligible: "fonte bloqueada ou não elegível",
  venue_identity_incomplete: "nome ou endereço da casa incompleto",
  venue_identity_conflict: "outra oportunidade usa o mesmo endereço ou domínio oficial",
  venue_official_domain_unverified: "domínio oficial da casa não confirmado pela evidência",
  venue_identity_unverified: "nome e endereço da casa ainda não verificados em fonte oficial elegível",
  venue_identity_mismatch: "perfil vinculado não confere com nome, cidade e endereço da oportunidade",
  venue_profile_missing: "perfil público da casa ainda não vinculado",
  venue_claimed: "casa já reivindicada; usar fluxo oficial",
  venue_id_mismatch: "perfil informado não corresponde à oportunidade"
};

const curationMessages = {
  publication_disabled: "Publicação de teste desligada neste ambiente.",
  reimport_blocked: "A reimportação deste evento está bloqueada.",
  new_observation_required: "Garimpe a fonte novamente antes de republicar.",
  venue_visibility_restricted: "O estado de visibilidade da casa impede a publicação."
};

const editorialDecisionLabels = { eligible: "Dentro do recorte", not_eligible: "Fora do recorte", uncertain: "Pendente" };
const editorialReasonLabels = {
  insufficient_context: "faltam informações sobre o estilo do evento",
  semantic_confirmation_missing: "falta confirmação editorial",
  conflicting_genres: "há estilos conflitantes",
  out_of_scope_genre: "estilo fora do recorte",
  admin_eligible: "confirmado pela equipe",
  admin_not_eligible: "descartado pela equipe"
};

const curationViews = [
  ["all", "Todos"],
  ["new", "Novos"],
  ["automated", "Automáticos"],
  ["exceptions", "Exceções"]
];

const runStatusLabels = { succeeded: "Concluída", failed: "Falhou", started: "Em andamento" };

function SourceCaptureRun({ run }) {
  if (!run) return null;
  return <>
    <small>Última coleta: {runStatusLabels[run.status] || run.status} · {formatDateTime(run.finishedAt || run.startedAt)}</small>
    {run.status === "succeeded" ? <small>
      {run.itemsFound} anúncios na página · {run.candidatesExtracted != null ? `${run.candidatesExtracted} extraídos no período · ` : ""}
      {run.itemsSaved} candidatos salvos{run.reimportsBlocked != null ? ` · ${run.reimportsBlocked} reimportações bloqueadas` : ""}
    </small> : null}
    {run.status === "failed" && run.error ? <small>{run.error}</small> : null}
  </>;
}

function CandidateEditorialReview({ candidate, onReview, onCurate, saving }) {
  const prior = candidate.editorialResult?.manualReview;
  const [decision, setDecision] = useState(prior?.decision || "uncertain");
  const [reason, setReason] = useState(prior?.reason || "");
  const [evidenceId, setEvidenceId] = useState(prior?.evidenceId || candidate.evidences?.[0]?.id || "");
  const [curationReason, setCurationReason] = useState("");
  const result = candidate.editorialResult;
  const event = candidate.publishedEvent;
  const published = event?.status === "confirmed";
  const blocked = Boolean(candidate.reimportBlockedAt);
  const needsRecollection = candidate.withdrawnAt && new Date(candidate.lastObservedAt) <= new Date(candidate.withdrawnAt);
  const canPublish = candidate.publicationEnabled && candidate.readiness?.readyForPublication && !published && !blocked && !needsRecollection;
  return <div className="acquisition-candidate-review">
    <strong>{candidate.title}</strong>
    <small>{candidate.venueName}</small>
    <small>{candidate.eventDate.split("-").reverse().join("/")} · {candidate.startTime || "início não informado"} · {candidate.endTime || "término não informado"}</small>
    <small>Editorial: {editorialDecisionLabels[result?.decision] || "Pendente"} · {editorialReasonLabels[result?.reason] || "análise em andamento"}{prior ? ` · Revisado em ${formatDateTime(prior.reviewedAt)}` : ""}</small>
    {prior?.reason ? <small>Justificativa da revisão: {prior.reason}</small> : null}
    <small>{blocked ? "Retirado · reimportação bloqueada" : published ? "Publicado na timeline" : candidate.withdrawnAt ? "Retirado da timeline" :
      candidate.readiness?.readyForPublication ? "Validações do candidato concluídas." :
        `Pendente: ${candidate.readiness?.reasons?.map((item) => candidateReadinessLabels[item] || item).join("; ") || "validação indisponível"}.`}</small>
    {candidate.latestCuration?.reason ? <small>Motivo registrado em {formatDateTime(candidate.latestCuration.at)}: {candidate.latestCuration.reason}</small> : null}
    {needsRecollection && !blocked ? <small>Garimpe a fonte novamente antes de republicar.</small> : null}
    {candidate.evidences?.map((evidence) => <div className="acquisition-candidate-evidence" key={evidence.id}>
      <small>{evidence.excerpt || "Sem trecho extraído."}</small>
      <a href={evidence.sourceUrl} target="_blank" rel="noopener noreferrer">Fonte observada em {formatDateTime(evidence.observedAt)}</a>
    </div>)}
    {!published && !blocked ? <form className="acquisition-candidate-review-form" onSubmit={async (event) => { event.preventDefault(); await onReview(candidate.id, { decision, reason: reason.trim(), evidenceId: decision === "uncertain" ? null : evidenceId || null }); }}>
      <label>Decisão editorial<select aria-label={`Decisão editorial de ${candidate.title}`} value={decision} onChange={(event) => setDecision(event.target.value)}><option value="uncertain">Manter pendente</option><option value="eligible">Dentro do recorte</option><option value="not_eligible">Fora do recorte</option></select></label>
      {decision !== "uncertain" ? <label>Evidência consultada<select aria-label={`Evidência de ${candidate.title}`} value={evidenceId} onChange={(event) => setEvidenceId(event.target.value)} required><option value="">Selecione</option>{candidate.evidences?.map((evidence) => <option key={evidence.id} value={evidence.id}>{new URL(evidence.sourceUrl).hostname} · {formatDateTime(evidence.observedAt)}</option>)}</select></label> : null}
      <label>Justificativa<input aria-label={`Justificativa editorial de ${candidate.title}`} value={reason} onChange={(event) => setReason(event.target.value)} minLength={15} maxLength={500} placeholder="Explique a decisão com base na programação observada" required /></label>
      <button type="submit" className="chip" disabled={saving || reason.trim().length < 15 || (decision !== "uncertain" && !evidenceId)}>Salvar revisão</button>
    </form> : null}
    {canPublish ? <button type="button" className="chip" disabled={saving} onClick={() => onCurate(candidate.id, "publish")}>Publicar no teste local</button> : null}
    {published ? <Link to={`/events/${event.id}`}>Ver evento na timeline</Link> : null}
    {event && !blocked ? <div className="acquisition-candidate-review-form">
      <label>Motivo da retirada ou do bloqueio<input value={curationReason} onChange={(e) => setCurationReason(e.target.value)} minLength={10} maxLength={500} /></label>
      {published ? <button type="button" className="chip" disabled={saving || curationReason.trim().length < 10} onClick={() => onCurate(candidate.id, "withdraw", curationReason.trim())}>Retirar da timeline</button> : null}
      <button type="button" className="chip" disabled={saving || curationReason.trim().length < 10} onClick={() => {
        if (window.confirm("Bloquear a reimportação deste evento?")) onCurate(candidate.id, "block", curationReason.trim());
      }}>{published ? "Retirar e bloquear reimportação" : "Bloquear reimportação"}</button>
    </div> : null}
  </div>;
}

function formatDateTime(value) {
  if (!value) return "Sem data";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data inválida";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function VenueSources({ lead, onToast }) {
  const [sourceDraft, setSourceDraft] = useState({ type: "official_agenda", url: "" });
  const [sourceReviewDrafts, setSourceReviewDrafts] = useState({});
  const createSource = useCreateAcquisitionEventSourceMutation();
  const updateSource = useUpdateAcquisitionEventSourceMutation();
  const deleteSource = useDeleteAcquisitionEventSourceMutation();
  const verifyVenueIdentity = useVerifyAcquisitionVenueIdentityMutation();

  async function handleSourceSubmit(event, leadId) {
    event.preventDefault();
    try {
      await createSource.mutateAsync({ leadId, payload: sourceDraft });
      setSourceDraft({ type: "official_agenda", url: "" });
      onToast?.("Fonte adicionada. Verifique sua elegibilidade antes de qualquer coleta.");
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível adicionar a fonte.", "error");
    }
  }

  async function handleSourceUpdate(leadId, sourceId, payload) {
    try {
      await updateSource.mutateAsync({ leadId, sourceId, payload });
      onToast?.("Estado da fonte atualizado.");
      return true;
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível atualizar a fonte.", "error");
      return false;
    }
  }

  async function handleSourceDelete(leadId, sourceId) {
    if (!window.confirm("Remover esta fonte da oportunidade?")) return;
    try {
      await deleteSource.mutateAsync({ leadId, sourceId });
      onToast?.("Fonte removida.");
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível remover a fonte.", "error");
    }
  }

  async function handleIdentityVerification(leadId, sourceId) {
    try {
      const result = await verifyVenueIdentity.mutateAsync({ leadId, sourceId });
      onToast?.(result.reused ? "Identidade da casa já verificada nesta fonte." : "Nome e endereço da casa verificados na fonte oficial. Nenhum perfil ou evento foi publicado.");
    } catch (error) {
      const reasons = error?.response?.data?.reasons || [];
      const message = reasons.includes("official_source_unavailable") ? "A página oficial não pôde ser consultada agora. Tente novamente mais tarde."
        : reasons.includes("official_source_not_eligible") ? "A fonte precisa ser oficial e estar elegível antes da verificação."
          : reasons.some((reason) => reason.startsWith("official_")) ? "Nome ou endereço não conferem com a página oficial. Revise os dados da oportunidade."
            : "Não foi possível verificar a identidade desta casa.";
      onToast?.(message, "error");
    }
  }

  return (
  <section className="acquisition-timeline">
    <div className="acquisition-timeline-heading">
      <h4>Fontes públicas da casa</h4>
      <span>{lead.eventSources?.length || 0} fontes · {lead.monitoringStatus === "sources_ready" ? "elegíveis para avaliação" : "descoberta ou verificação pendente"}</span>
    </div>
    <p className="meta-line">Identidade da casa: {lead.identityVerification?.current ? `verificada em ${formatDateTime(lead.identityVerification.verifiedAt)}` : lead.identityVerification ? "verificação vencida ou invalidada; confira novamente" : "nome e endereço ainda não verificados em fonte oficial"}.</p>
    {lead.identityVerification?.current ? <small className="meta-line">Evidência: <a href={lead.identityVerification.sourceUrl} target="_blank" rel="noopener noreferrer">abrir página oficial</a> · {lead.identityVerification.evidenceExcerpt}</small> : null}
    {lead.eventSources?.length ? <ul className="acquisition-source-list">
      {lead.eventSources.map((source) => <li key={source.id}>
        <div>
          <strong>{eventSourceTypes.find((item) => item.value === source.type)?.label || source.type}</strong>
          <a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}</a>
          <small>{sourceEligibilityLabels[source.eligibilityStatus] || source.eligibilityStatus}{source.blockedByAdmin ? " · Bloqueada" : ""}{source.lastCheckedAt ? ` · Última consulta: ${formatDateTime(source.lastCheckedAt)}` : ""}</small>
          {source.eligibilityNote ? <small>Revisão: {source.eligibilityNote}</small> : null}
          <SourceCaptureRun run={source.captureRuns?.[0]} />
        </div>
        <div className="acquisition-source-actions">
          <select aria-label={`Elegibilidade de ${source.url}`} value={sourceReviewDrafts[source.id]?.status ?? source.eligibilityStatus} onChange={(event) => setSourceReviewDrafts((current) => ({ ...current, [source.id]: { status: event.target.value, note: current[source.id]?.note ?? source.eligibilityNote ?? "" } }))} disabled={updateSource.isPending}>
            {Object.entries(sourceEligibilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input aria-label={`Motivo da revisão de ${source.url}`} value={sourceReviewDrafts[source.id]?.note ?? source.eligibilityNote ?? ""} onChange={(event) => setSourceReviewDrafts((current) => ({ ...current, [source.id]: { status: current[source.id]?.status ?? source.eligibilityStatus, note: event.target.value } }))} placeholder="Motivo da elegibilidade" maxLength={500} />
          <button type="button" className="chip" onClick={async () => {
            const draft = sourceReviewDrafts[source.id] || { status: source.eligibilityStatus, note: source.eligibilityNote || "" };
            if (draft.status === "eligible" && draft.note.trim().length < 8) { onToast?.("Registre o critério que permite consultar esta fonte.", "error"); return; }
            const saved = await handleSourceUpdate(lead.id, source.id, { eligibilityStatus: draft.status, ...(draft.note.trim().length >= 8 ? { eligibilityNote: draft.note.trim() } : {}) });
            if (saved) setSourceReviewDrafts((current) => { const next = { ...current }; delete next[source.id]; return next; });
          }} disabled={updateSource.isPending}>Salvar análise</button>
          <button type="button" className="chip" onClick={() => handleSourceUpdate(lead.id, source.id, { blockedByAdmin: !source.blockedByAdmin })} disabled={updateSource.isPending}>{source.blockedByAdmin ? "Desbloquear" : "Bloquear"}</button>
          {["official_site", "official_agenda"].includes(source.type) && source.eligibilityStatus === "eligible" && !source.blockedByAdmin ? <button type="button" className="chip" onClick={() => handleIdentityVerification(lead.id, source.id)} disabled={verifyVenueIdentity.isPending}>Verificar nome e endereço</button> : null}
          {!source.isWebsite ? <button type="button" className="chip chip-danger" onClick={() => handleSourceDelete(lead.id, source.id)} disabled={deleteSource.isPending}>Remover</button> : null}
        </div>
      </li>)}
    </ul> : <p className="meta-line">Nenhuma fonte registrada. Adicione uma agenda pública ou preencha o site oficial no formulário.</p>}
    <form className="acquisition-source-form" onSubmit={(event) => handleSourceSubmit(event, lead.id)}>
      <select aria-label="Tipo da nova fonte" value={sourceDraft.type} onChange={(event) => setSourceDraft((current) => ({ ...current, type: event.target.value }))}>
        {eventSourceTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <input aria-label="URL da nova fonte" type="url" value={sourceDraft.url} onChange={(event) => setSourceDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://..." required />
      <button type="submit" className="chip" disabled={createSource.isPending}>Adicionar fonte</button>
    </form>
  </section>
  );
}

export default function GarimpeiroAdminPanel({ onToast }) {
  const [sourceLeadId, setSourceLeadId] = useState("");
  const [filters, setFilters] = useState({ leadId: "", view: "all", offset: 0 });
  const { data: portfolio, isError: leadsError } = useAcquisitionLeadsQuery();
  const leads = portfolio?.items ?? [];
  const sourceLead = leads.find(({ id }) => id === sourceLeadId);
  const queue = useAcquisitionEventCandidatesQuery(filters.leadId, { ...filters, global: true });
  const reviewCandidate = useReviewAcquisitionEventCandidateMutation();
  const curateCandidate = useCurateAcquisitionEventCandidateMutation();

  async function handleCandidateReview(id, payload) {
    try {
      await reviewCandidate.mutateAsync({ id, payload });
      onToast?.("Revisão editorial registrada. Nenhum evento foi publicado.");
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível salvar a revisão editorial.", "error");
    }
  }

  async function handleCandidateCuration(id, action, reason) {
    try {
      await curateCandidate.mutateAsync({ id, action, reason });
      const messages = { publish: "Evento publicado na timeline local.", withdraw: "Evento retirado da timeline.", block: "Evento retirado e reimportação bloqueada." };
      onToast?.(messages[action]);
    } catch (error) {
      const data = error?.response?.data;
      const details = data?.reasons?.map((code) => curationMessages[code] || candidateReadinessLabels[code]).filter(Boolean).join(" ");
      onToast?.(data?.message || details || "Não foi possível concluir a curadoria.", "error");
    }
  }

  function filterQueue(change) {
    setFilters((current) => ({ ...current, offset: 0, ...change }));
  }

  const venueOptions = leads.map(({ id, venueName, neighborhood }) => (
    <option key={id} value={id}>{venueName}{neighborhood ? ` · ${neighborhood}` : ""}</option>
  ));

  return <section className="acquisition-panel garimpeiro-panel" aria-labelledby="garimpeiro-title">
    <section className="clean-card garimpeiro-card">
      <h2 id="garimpeiro-title">Garimpeiro</h2>
      <p className="meta-line">Consulte as agendas públicas elegíveis e revise os eventos encontrados antes da publicação.</p>
      <AcquisitionCaptureForm onCheckedRange={(range) => filterQueue({ ...range, leadId: "", weekendOnly: false, view: "all" })} />
    </section>

    <section className="clean-card garimpeiro-card">
      <h3>Eventos encontrados</h3>
      <div className="acquisition-capture-controls">
        <label>Casa<select value={filters.leadId} onChange={(event) => filterQueue({ leadId: event.target.value })}>
          <option value="">Todas as casas</option>{venueOptions}
        </select></label>
        <label>Situação<select value={filters.view} onChange={(event) => filterQueue({ view: event.target.value })}>
          {curationViews.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className={`chip${filters.weekendOnly ? " active" : ""}`} type="button" aria-pressed={Boolean(filters.weekendOnly)}
          onClick={() => filterQueue({ weekendOnly: !filters.weekendOnly })}>Fim de semana</button>
        {filters.fromDate ? <button className="chip" type="button" onClick={() => filterQueue({ fromDate: undefined, toDate: undefined })}>Limpar período</button> : null}
      </div>
      {filters.fromDate ? <p className="meta-line">Período dos resultados · {formatCaptureRange(filters)}</p> : null}
      {queue.isLoading ? <p className="meta-line">Carregando candidatos…</p> : null}
      {queue.isError ? <p role="alert">Não foi possível carregar os candidatos. <button className="chip" type="button" onClick={() => queue.refetch()}>Tentar novamente</button></p> : null}
      {queue.isSuccess && !queue.data.items.length ? <p className="meta-line">Nenhum candidato neste filtro.</p> : null}
      {queue.data?.items.length ? <ul className="acquisition-source-list">
        {queue.data.items.map((candidate) => <li key={`${candidate.id}-${candidate.updatedAt}`}>
          <CandidateEditorialReview candidate={candidate} onReview={handleCandidateReview} onCurate={handleCandidateCuration}
            saving={reviewCandidate.isPending || curateCandidate.isPending} />
        </li>)}
      </ul> : null}
      <div className="acquisition-source-actions">
        {filters.offset > 0 ? <button className="chip" type="button" onClick={() => filterQueue({ offset: Math.max(0, filters.offset - 10) })}>Anterior</button> : null}
        {queue.data?.nextOffset != null ? <button className="chip" type="button" onClick={() => filterQueue({ offset: queue.data.nextOffset })}>Próxima</button> : null}
      </div>
    </section>

    <section className="clean-card garimpeiro-card">
      <h3>Fontes por casa</h3>
      <label className="garimpeiro-source-select">Casa para configurar
        <select value={sourceLeadId} onChange={(event) => setSourceLeadId(event.target.value)}>
          <option value="">Selecione uma casa de Aquisição</option>{venueOptions}
        </select>
      </label>
      {leadsError ? <p role="alert">Não foi possível carregar as casas de Aquisição.</p> : null}
      {sourceLead ? <VenueSources key={sourceLead.id} lead={sourceLead} onToast={onToast} /> : null}
    </section>
    <AcquisitionDefaultPosters />
  </section>;
}
