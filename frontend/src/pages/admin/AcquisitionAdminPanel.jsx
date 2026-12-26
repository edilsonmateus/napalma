import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import "../../styles/acquisition-map-interactions.css";
import { Link } from "react-router-dom";
import AcquisitionConversionDialog from "../../components/common/AcquisitionConversionDialog";
import AcquisitionDefaultPosters from "./AcquisitionDefaultPosters";
import { missingAcquisitionVenueFields } from "../../utils/acquisitionConversion";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  useAcquisitionAnalyticsQuery,
  useAcquisitionLeadTimelineQuery,
  useAcquisitionLeadsQuery,
  useAcquisitionEventCandidatesQuery,
  useCreateAcquisitionInteractionMutation,
  useCreateAcquisitionLeadMutation,
  useCreateAcquisitionEventSourceMutation,
  useUpdateAcquisitionEventSourceMutation,
  useDeleteAcquisitionEventSourceMutation,
  useRunAcquisitionSourceManualMutation,
  useVerifyAcquisitionVenueIdentityMutation,
  useReviewAcquisitionEventCandidateMutation,
  useCurateAcquisitionEventCandidateMutation,
  useDeleteAcquisitionLeadMutation,
  useUpdateAcquisitionLeadMutation
} from "../../hooks/useEventsQuery";

const territoryTileLayer = {
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
  url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
};

const statusOptions = [
  { value: "mapped", label: "Mapeada" },
  { value: "contact_started", label: "Contato iniciado" },
  { value: "in_conversation", label: "Conversa em andamento" },
  { value: "presentation_scheduled", label: "Apresentação marcada" },
  { value: "proposal_sent", label: "Proposta enviada" },
  { value: "negotiating", label: "Em negociação" },
  { value: "closed", label: "Fechada" },
  { value: "lost", label: "Perdida" },
  { value: "follow_up_later", label: "Retomar depois" }
];

const temperatureOptions = [
  { value: "cold", label: "Fria" },
  { value: "warm", label: "Morna" },
  { value: "hot", label: "Quente" }
];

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

const interactionTypes = [
  { value: "note", label: "Nota" },
  { value: "call", label: "Ligação" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "meeting", label: "Reunião" },
  { value: "proposal", label: "Proposta" },
  { value: "email", label: "E-mail" }
];

const initialLeadForm = {
  venueName: "",
  city: "São Paulo",
  region: "",
  neighborhood: "",
  address: "",
  addressNumber: "",
  addressComplement: "",
  zipCode: "",
  coordinates: "",
  latitude: "",
  longitude: "",
  instagramUrl: "",
  websiteUrl: "",
  phone: "",
  contactName: "",
  contactRole: "",
  email: "",
  status: "mapped",
  temperature: "warm",
  nextFollowUpAt: "",
  presentationAt: "",
  presentationFormat: "",
  source: "",
  potential: "",
  objections: "",
  notes: ""
};

const initialInteractionForm = {
  type: "note",
  summary: "",
  nextAction: "",
  nextFollowUpAt: ""
};

const statusLabelMap = Object.fromEntries(statusOptions.map((item) => [item.value, item.label]));
const temperatureLabelMap = Object.fromEntries(temperatureOptions.map((item) => [item.value, item.label]));

const DEFAULT_MAP_CENTER = [-23.55052, -46.633308];

const analyticsRanges = [
  { value: 1, label: "Hoje" },
  { value: 7, label: "7 dias" },
  { value: 30, label: "30 dias" },
  { value: 90, label: "90 dias" },
  { value: 120, label: "120 dias" }
];

const movementLines = [
  { key: "newLeads", label: "Novos leads", color: "#2f6fed" },
  { key: "contacts", label: "Contatos", color: "#13a87b" },
  { key: "meetings", label: "Reuniões", color: "#8b5cf6" },
  { key: "proposals", label: "Propostas", color: "#f59e0b" },
  { key: "statusChanges", label: "Mudanças de etapa", color: "#64748b" }
];

const REGION_COORDINATES = {
  centro: [-23.5452, -46.6339],
  "zona norte": [-23.5027, -46.6247],
  "zona sul": [-23.6415, -46.6994],
  "zona leste": [-23.5489, -46.5201],
  "zona oeste": [-23.5614, -46.6908],
  "grande sao paulo": [-23.5329, -46.7918],
  "sao paulo": DEFAULT_MAP_CENTER
};

function normalizeMapText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isUsableCoordinatePair(latitude, longitude) {
  if (latitude === undefined || latitude === null || latitude === "") return false;
  if (longitude === undefined || longitude === null || longitude === "") return false;

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;

  // Valores 0,0 quase sempre significam ausencia de coordenada real no cadastro.
  return !(Math.abs(lat) < 0.000001 && Math.abs(lng) < 0.000001);
}

function getLeadCoordinates(lead, index) {
  if (isUsableCoordinatePair(lead.latitude, lead.longitude)) {
    return [Number(lead.latitude), Number(lead.longitude)];
  }

  const regionKey = normalizeMapText(lead.region);
  const cityKey = normalizeMapText(lead.city);
  const base = REGION_COORDINATES[regionKey] || REGION_COORDINATES[cityKey] || DEFAULT_MAP_CENTER;
  const row = Math.floor(index / 7) % 7;
  const col = index % 7;
  return [
    base[0] + (row - 3) * 0.004,
    base[1] + (col - 3) * 0.004
  ];
}

function getLeadPinKind(lead) {
  if (lead.status === "closed") return "closed";
  if (lead.status === "lost") return "lost";
  if (lead.temperature === "hot") return "hot";
  if (lead.temperature === "cold") return "cold";
  return "warm";
}

const LEAD_PIN_COLORS = {
  hot: "#ff4242",
  warm: "#ffad38",
  cold: "#33bfff",
  closed: "#22e28a",
  lost: "#6d7780"
};

function getLeadMarkerStyle(lead) {
  const kind = getLeadPinKind(lead);
  const color = LEAD_PIN_COLORS[kind] || LEAD_PIN_COLORS.warm;
  return {
    color: "rgba(247, 251, 255, 0.96)",
    fillColor: color,
    fillOpacity: 0.95,
    opacity: 0.95,
    weight: 3,
    dashArray: ""
  };
}

function toDateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

function toIsoOrNull(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toFloatOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseCoordinatePair(value) {
  if (!value) return null;
  const parts = String(value)
    .trim()
    .split(",")
    .map((part) => part.trim());

  if (parts.length !== 2) return null;

  const latitude = Number(parts[0]);
  const longitude = Number(parts[1]);
  if (!isUsableCoordinatePair(latitude, longitude)) return null;

  return { latitude, longitude };
}

function formatCoordinatePair(latitude, longitude) {
  if (!isUsableCoordinatePair(latitude, longitude)) return "";
  return `${latitude}, ${longitude}`;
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

function formatChartDate(value) {
  const [year, month, day] = String(value || "").split("-");
  return year && month && day ? `${day}/${month}` : value;
}

function formatHours(value) {
  if (value === null || value === undefined) return "Sem base";
  if (value < 24) return `${Math.round(value)}h`;
  return `${(value / 24).toFixed(1).replace(".", ",")} dias`;
}

function actorName(actor) {
  if (!actor) return "Sistema";
  return [actor.firstName, actor.lastName].filter(Boolean).join(" ") || "Equipe 77Gira";
}

function timelineTitle(item) {
  if (item.kind === "status_changed") {
    return `${statusLabelMap[item.fromStatus] || item.fromStatus || "Início"} → ${statusLabelMap[item.toStatus] || item.toStatus}`;
  }
  if (item.kind === "interaction") {
    const type = interactionTypes.find((option) => option.value === item.interactionType)?.label;
    return type ? `${type}: ${item.title}` : item.title;
  }
  return item.title;
}

function AcquisitionIntelligence({ filters, onFilterChange }) {
  const { data, isLoading, isError } = useAcquisitionAnalyticsQuery(filters);
  const totals = data?.totals || {};
  const statusDistribution = data?.statusDistribution || [];
  const maxStatusCount = Math.max(1, ...statusDistribution.map((item) => item.count));

  return (
    <section className="clean-card acquisition-intelligence">
      <div className="acquisition-intelligence-header">
        <div>
          <span className="acquisition-eyebrow">INTELIGÊNCIA DE AQUISIÇÃO</span>
          <h3>Pulso comercial</h3>
          <p>Volume, cadência e intervalos que exigem ação.</p>
        </div>
        <div className="acquisition-analytics-filters">
          <label>
            <span>Período</span>
            <select name="days" value={filters.days} onChange={onFilterChange}>
              {analyticsRanges.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>
            <span>Etapa</span>
            <select name="status" value={filters.status} onChange={onFilterChange}>
              <option value="all">Todas as etapas</option>
              {statusOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {isLoading ? <p className="empty">Calculando o pulso comercial...</p> : null}
      {isError ? <p className="empty acquisition-analytics-error">Não foi possível carregar as métricas. Tente novamente.</p> : null}
      {data ? (
        <>
          <div className="acquisition-analytics-kpis">
            <article><span>Movimentos</span><strong>{totals.movements ?? 0}</strong><small>ações no período</small></article>
            <article><span>Novos leads</span><strong>{totals.newLeads ?? 0}</strong><small>entradas na carteira</small></article>
            <article><span>Contatos</span><strong>{totals.contacts ?? 0}</strong><small>ligações, mensagens e e-mails</small></article>
            <article><span>Reuniões</span><strong>{totals.meetings ?? 0}</strong><small>movimentos registrados</small></article>
            <article><span>Propostas</span><strong>{totals.proposals ?? 0}</strong><small>envios registrados</small></article>
            <article className={totals.overdue ? "attention" : ""}><span>Follow-ups vencidos</span><strong>{totals.overdue ?? 0}</strong><small>pedem ação agora</small></article>
          </div>

          <div className="acquisition-intelligence-grid">
            <article className="acquisition-chart-card">
              <div className="acquisition-subheading">
                <div><h4>Movimentos na linha do tempo</h4><p>Cada ponto representa ações registradas no dia.</p></div>
                <span>{data.rangeDays === 1 ? "Hoje" : `${data.rangeDays} dias`}</span>
              </div>
              <div className="acquisition-chart-shell" aria-label="Gráfico de movimentos de aquisição por dia">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.series} margin={{ top: 12, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid stroke="#e6ebf2" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={formatChartDate} tick={{ fill: "#667085", fontSize: 11 }} minTickGap={22} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "#667085", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip labelFormatter={(value) => `Dia ${formatChartDate(value)}`} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 11, paddingTop: 12 }} />
                    {movementLines.map((item) => (
                      <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={item.color} strokeWidth={2} dot={data.rangeDays <= 7} activeDot={{ r: 4 }} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>

            <aside className="acquisition-cadence-card">
              <div className="acquisition-subheading"><div><h4>Cadência</h4><p>Onde o esforço perdeu ritmo.</p></div></div>
              <div className="acquisition-cadence-metrics">
                <p><span>Primeiro contato</span><strong>{formatHours(totals.averageFirstContactHours)}</strong></p>
                <p><span>Oportunidades paradas</span><strong>{totals.stalled ?? 0}</strong></p>
                <p><span>Avanços de etapa</span><strong>{totals.statusChanges ?? 0}</strong></p>
                <p><span>Fechadas no período</span><strong>{totals.closed ?? 0}</strong></p>
              </div>
              <div className="acquisition-alert-list">
                {(data.alerts || []).length ? data.alerts.slice(0, 4).map((item) => (
                  <button key={item.id} type="button" onClick={() => document.getElementById(`acquisition-lead-${item.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                    <span><strong>{item.venueName}</strong><small>{statusLabelMap[item.status] || item.status}</small></span>
                    <b>{item.idleDays} dias</b>
                  </button>
                )) : <p className="acquisition-no-alerts">Nenhuma oportunidade está parada há 7 dias ou mais.</p>}
              </div>
            </aside>
          </div>

          <div className="acquisition-funnel-strip">
            <div><h4>Carteira por etapa</h4><p>Distribuição atual, independente do período selecionado.</p></div>
            <div className="acquisition-funnel-bars">
              {statusDistribution.map((item) => (
                <span key={item.status} title={`${statusLabelMap[item.status] || item.status}: ${item.count}`}>
                  <i style={{ width: `${Math.max(8, (item.count / maxStatusCount) * 100)}%` }} />
                  <small>{statusLabelMap[item.status] || item.status}</small>
                  <b>{item.count}</b>
                </span>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function formatFollowUpShort(value) {
  if (!value) return "Sem data";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data inválida";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).replace(",", " ·");
}

function getFollowUpTone(value, status) {
  if (!value || ["closed", "lost"].includes(status)) return "none";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "none";

  const diff = date.getTime() - Date.now();
  if (diff < 0) return "overdue";
  if (diff <= 24 * 60 * 60 * 1000) return "today";
  if (diff <= 48 * 60 * 60 * 1000) return "soon";
  return "later";
}

function isOverdue(value, status) {
  if (!value || ["closed", "lost"].includes(status)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
}

function buildPayload(form) {
  const coordinatePair = parseCoordinatePair(form.coordinates);
  const { coordinates: _coordinates, ...payloadForm } = form;

  return {
    ...payloadForm,
    latitude: coordinatePair ? coordinatePair.latitude : toFloatOrNull(form.latitude),
    longitude: coordinatePair ? coordinatePair.longitude : toFloatOrNull(form.longitude),
    nextFollowUpAt: toIsoOrNull(form.nextFollowUpAt),
    presentationAt: toIsoOrNull(form.presentationAt)
  };
}

function getLeadAddressLine(lead) {
  const street = [lead.address, lead.addressNumber].filter(Boolean).join(", ");
  return [
    street,
    lead.addressComplement,
    lead.neighborhood
  ].filter(Boolean).join(" - ");
}

function canPreviewVilaSource(source) {
  if (source.type !== "official_agenda") return false;
  try { return new URL(source.url).hostname.replace(/^www\./, "") === "viladosamba.com.br"; }
  catch { return false; }
}

function hasPreciseCoordinates(lead) {
  return isUsableCoordinatePair(lead.latitude, lead.longitude);
}

function TerritoryMapBounds({ points }) {
  const map = useMap();

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (!points.length) return;
    const bounds = points.map(({ coords }) => coords);
    map.invalidateSize();
    map.fitBounds(bounds, {
      padding: [34, 34],
      maxZoom: 13
    });
  }, [map, points]);

  return null;
}

function TerritoryMarker({ lead, coords, pathOptions, onEdit, pinned }) {
  const marker = useRef(null);
  const timer = useRef(null);
  const address = getLeadAddressLine(lead);
  const location = [lead.region, lead.city].filter(Boolean).join(" · ");
  const cancel = () => clearTimeout(timer.current);
  const leave = () => {
    cancel();
    timer.current = setTimeout(() => {
      if (pinned.current !== lead.id) marker.current?.closePopup();
    }, 300);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return <CircleMarker ref={marker} center={coords} radius={7} pathOptions={pathOptions}
    className="territory-circle-marker" eventHandlers={{
      mouseover: () => { cancel(); if (!pinned.current) marker.current?.openPopup(); },
      mouseout: leave,
      click: () => {
        cancel(); pinned.current = lead.id;
        // Leaflet also toggles a bound popup on click; reopen after that handler.
        queueMicrotask(() => { if (marker.current) { pinned.current = lead.id; marker.current.openPopup(); } });
      },
      popupclose: () => { if (pinned.current === lead.id) pinned.current = null; }
    }}>
    <Popup className="territory-popup" autoPan={false} minWidth={180} maxWidth={240}>
      <div className="territory-popup-card" onMouseEnter={cancel} onMouseLeave={leave} onFocus={cancel}>
        <div className="territory-popup-head">
          <button type="button" className="territory-edit-name" onClick={() => { if (onEdit(lead) !== false) marker.current?.closePopup(); }}>{lead.venueName}</button>
          <span className={`acquisition-temp temp-${lead.temperature}`}>{temperatureLabelMap[lead.temperature] || lead.temperature}</span>
        </div>
        <div className="territory-popup-location">
          {address && <p>{address}</p>}
          {location && <p>{location}</p>}
          {!address && !location && <p>Local a completar</p>}
        </div>
        <small>{statusLabelMap[lead.status] || lead.status} {hasPreciseCoordinates(lead) ? "- ponto preciso" : "- ponto aproximado"}</small>
        <p className="territory-popup-hint">Toque no nome para editar.</p>
      </div>
    </Popup>
  </CircleMarker>;
}

export function TerritoryMap({ leads, onEdit }) {
  const pinned = useRef(null);
  const points = useMemo(
    () => leads.map((lead, index) => ({
      lead,
      coords: getLeadCoordinates(lead, index),
      pathOptions: getLeadMarkerStyle(lead)
    })),
    [leads]
  );

  return (
    <article className="clean-card acquisition-territory-card">
      <div className="acquisition-territory-header">
        <div>
          <h3>Território</h3>
          <p className="meta-line">
            Mapa de batalha comercial: veja onde estão as casas mapeadas e priorize o próximo contato.
          </p>
        </div>
        <div className="territory-legend">
          <span><i className="legend-dot legend-hot" /> quente</span>
          <span><i className="legend-dot legend-warm" /> morna</span>
          <span><i className="legend-dot legend-cold" /> fria</span>
          <span><i className="legend-dot legend-closed" /> fechada</span>
        </div>
      </div>

      <p className="meta-line">Passe o mouse para visualizar e clique no ponto para fixar. Use a roda do mouse sobre o mapa para dar zoom.</p>
      <div className="territory-map-shell">
        {points.length ? (
          <MapContainer
            key={`territory-${points.length}-${points.map(({ lead }) => lead.id).join("-")}`}
            center={DEFAULT_MAP_CENTER}
            zoom={11}
            scrollWheelZoom
            className="territory-map"
          >
            <TileLayer
              attribution={territoryTileLayer.attribution}
              url={territoryTileLayer.url}
            />
            <TerritoryMapBounds points={points} />
            {points.map(({ lead, coords, pathOptions }) => (
              <TerritoryMarker
                key={lead.id}
                lead={lead}
                coords={coords}
                pathOptions={pathOptions}
                onEdit={onEdit}
                pinned={pinned}
              />
            ))}
          </MapContainer>
        ) : (
          <div className="territory-map-empty">
            Cadastre oportunidades para visualizar o território.
          </div>
        )}
      </div>
    </article>
  );
}

export default function AcquisitionAdminPanel({ onToast }) {
  const leadFormRef = useRef(null);
  const [conversionLead, setConversionLead] = useState(null);
  const [filters, setFilters] = useState({ q: "", status: "all", temperature: "all", followUp: "all" });
  const [leadForm, setLeadForm] = useState(initialLeadForm);
  const leadFormDirty = useRef(false);
  const [editingLeadId, setEditingLeadId] = useState("");
  const [expandedLeadId, setExpandedLeadId] = useState("");
  const [candidateView, setCandidateView] = useState({ leadId: "", view: "all", offset: 0 });
  const [interactionLeadId, setInteractionLeadId] = useState("");
  const [interactionForm, setInteractionForm] = useState(initialInteractionForm);
  const [sourceDraft, setSourceDraft] = useState({ type: "official_agenda", url: "" });
  const [sourceReviewDrafts, setSourceReviewDrafts] = useState({});
  const [analyticsFilters, setAnalyticsFilters] = useState({ days: 30, status: "all" });

  const queryParams = useMemo(
    () => ({
      ...(filters.q ? { q: filters.q } : {}),
      ...(filters.status !== "all" ? { status: filters.status } : {}),
      ...(filters.temperature !== "all" ? { temperature: filters.temperature } : {}),
      ...(filters.followUp !== "all" ? { followUp: filters.followUp } : {})
    }),
    [filters]
  );

  const { data, isLoading } = useAcquisitionLeadsQuery(queryParams);
  const { data: timelineData, isLoading: timelineLoading } = useAcquisitionLeadTimelineQuery(expandedLeadId);
  const activeCandidateView = candidateView.leadId === expandedLeadId ? candidateView : { view: "all", offset: 0 };
  const {
    data: candidateData, isLoading: candidatesLoading, isError: candidatesError, refetch: refetchCandidates
  } = useAcquisitionEventCandidatesQuery(expandedLeadId, activeCandidateView);
  const createLead = useCreateAcquisitionLeadMutation();
  const createSource = useCreateAcquisitionEventSourceMutation();
  const updateSource = useUpdateAcquisitionEventSourceMutation();
  const deleteSource = useDeleteAcquisitionEventSourceMutation();
  const runSourceManual = useRunAcquisitionSourceManualMutation();
  const verifyVenueIdentity = useVerifyAcquisitionVenueIdentityMutation();
  const reviewCandidate = useReviewAcquisitionEventCandidateMutation();
  const curateCandidate = useCurateAcquisitionEventCandidateMutation();
  const updateLead = useUpdateAcquisitionLeadMutation();
  const deleteLead = useDeleteAcquisitionLeadMutation();
  const createInteraction = useCreateAcquisitionInteractionMutation();

  const leads = data?.items || [];
  const summary = data?.summary || {};

  function handleLeadChange(event) {
    leadFormDirty.current = true;
    const { name, value } = event.target;
    if (name === "coordinates") {
      const coordinatePair = parseCoordinatePair(value);
      setLeadForm((current) => ({
        ...current,
        coordinates: value,
        ...(coordinatePair ? {
          latitude: String(coordinatePair.latitude),
          longitude: String(coordinatePair.longitude)
        } : {})
      }));
      return;
    }
    setLeadForm((current) => ({ ...current, [name]: value }));
  }

  function handleFilterChange(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function handleAnalyticsFilterChange(event) {
    const { name, value } = event.target;
    setAnalyticsFilters((current) => ({ ...current, [name]: name === "days" ? Number(value) : value }));
  }

  function resetLeadForm() {
    leadFormDirty.current = false;
    setLeadForm(initialLeadForm);
    setEditingLeadId("");
  }

  async function handleLeadSubmit(event) {
    event.preventDefault();
    try {
      const payload = buildPayload(leadForm);
      let savedId = editingLeadId;
      if (editingLeadId) {
        await updateLead.mutateAsync({ id: editingLeadId, payload });
        setExpandedLeadId(editingLeadId);
        onToast?.(payload.status === "closed" ? "Oportunidade fechada. A ação Criar casa interna está disponível no cartão." : "Oportunidade atualizada.");
      } else {
        const created = await createLead.mutateAsync(payload);
        savedId = created.id;
        setExpandedLeadId(created.id);
        onToast?.("Oportunidade cadastrada.");
      }
      resetLeadForm();
      if (payload.status === "closed") {
        setFilters({ q: "", status: "closed", temperature: "all", followUp: "all" });
        window.requestAnimationFrame(() => document.getElementById(`acquisition-lead-${savedId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
      }
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível salvar a oportunidade.", "error");
    }
  }

  function handleEditLead(lead) {
    if (createLead.isPending || updateLead.isPending) return false;
    if (leadFormDirty.current && !window.confirm("Há alterações não salvas no formulário. Deseja descartá-las e abrir esta oportunidade?")) return false;
    leadFormDirty.current = false;
    setEditingLeadId(lead.id);
    setExpandedLeadId(lead.id);
    setLeadForm({
      venueName: lead.venueName || "",
      city: lead.city || "São Paulo",
      region: lead.region || "",
      neighborhood: lead.neighborhood || "",
      address: lead.address || "",
      addressNumber: lead.addressNumber || "",
      addressComplement: lead.addressComplement || "",
      zipCode: lead.zipCode || "",
      coordinates: formatCoordinatePair(lead.latitude, lead.longitude),
      latitude: lead.latitude ?? "",
      longitude: lead.longitude ?? "",
      instagramUrl: lead.instagramUrl || "",
      websiteUrl: lead.websiteUrl || "",
      phone: lead.phone || "",
      contactName: lead.contactName || "",
      contactRole: lead.contactRole || "",
      email: lead.email || "",
      status: lead.status || "mapped",
      temperature: lead.temperature || "warm",
      nextFollowUpAt: toDateInputValue(lead.nextFollowUpAt),
      presentationAt: toDateInputValue(lead.presentationAt),
      presentationFormat: lead.presentationFormat || "",
      source: lead.source || "",
      potential: lead.potential || "",
      objections: lead.objections || "",
      notes: lead.notes || ""
    });
    window.requestAnimationFrame(() => {
      leadFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      leadFormRef.current?.querySelector("input")?.focus({ preventScroll: true });
    });
  }

  async function handleDeleteLead(leadId) {
    if (!window.confirm("Excluir esta oportunidade de aquisição?")) return;
    try {
      await deleteLead.mutateAsync(leadId);
      if (expandedLeadId === leadId) setExpandedLeadId("");
      if (interactionLeadId === leadId) setInteractionLeadId("");
      onToast?.("Oportunidade removida.");
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível remover a oportunidade.", "error");
    }
  }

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

  async function handleSourceManual(sourceId) {
    try {
      const result = await runSourceManual.mutateAsync(sourceId);
      const blocked = result.reimportsBlocked ? ` ${result.reimportsBlocked} reimportações bloqueadas.` : "";
      onToast?.(`Consulta de ${result.range.fromDate} a ${result.range.toDate}: ${result.candidatesSaved} candidatos processados.${blocked}`);
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível consultar a fonte.", "error");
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

  function handleInteractionChange(event) {
    const { name, value } = event.target;
    setInteractionForm((current) => ({ ...current, [name]: value }));
  }

  async function handleInteractionSubmit(event) {
    event.preventDefault();
    if (!interactionLeadId) return;
    try {
      await createInteraction.mutateAsync({
        leadId: interactionLeadId,
        payload: {
          ...interactionForm,
          nextFollowUpAt: toIsoOrNull(interactionForm.nextFollowUpAt)
        }
      });
      setInteractionLeadId("");
      setInteractionForm(initialInteractionForm);
      onToast?.("Contato registrado.");
    } catch (error) {
      onToast?.(error?.response?.data?.message || "Não foi possível registrar o contato.", "error");
    }
  }

  return (
    <section className="acquisition-panel">
      {conversionLead ? <AcquisitionConversionDialog key={conversionLead.id} lead={conversionLead} onClose={() => setConversionLead(null)} onConverted={() => onToast?.("Casa interna criada. Ela ainda não está publicada.")} /> : null}
      <div className="admin-kpis acquisition-kpis">
        <article className="clean-card"><h4>Total mapeado</h4><p>{summary.total ?? 0}</p></article>
        <article className="clean-card"><h4>Em andamento</h4><p>{summary.active ?? 0}</p></article>
        <article className="clean-card"><h4>Apresentações</h4><p>{summary.presentations ?? 0}</p></article>
        <article className="clean-card"><h4>Propostas</h4><p>{summary.proposals ?? 0}</p></article>
        <article className="clean-card"><h4>Fechadas</h4><p>{summary.closed ?? 0}</p></article>
        <article className="clean-card acquisition-alert-kpi"><h4>Follow-ups vencidos</h4><p>{summary.overdue ?? 0}</p></article>
      </div>

      <div className="admin-content-divider" />

      <AcquisitionDefaultPosters />

      <AcquisitionIntelligence filters={analyticsFilters} onFilterChange={handleAnalyticsFilterChange} />

      <div className="admin-content-divider" />

      <TerritoryMap leads={leads} onEdit={handleEditLead} />

      <div className="acquisition-grid">
        <form ref={leadFormRef} className="venue-form acquisition-form" onSubmit={handleLeadSubmit}>
          <h3>{editingLeadId ? "Editar oportunidade" : "Nova oportunidade"}</h3>
          <p className="meta-line">Use este bloco para organizar contato comercial com casas ainda fora da carteira.</p>
          <input name="venueName" value={leadForm.venueName} onChange={handleLeadChange} placeholder="Nome da casa" required />
          <input name="address" value={leadForm.address} onChange={handleLeadChange} placeholder="Rua / avenida" />
          <div className="form-actions-inline">
            <input name="addressNumber" value={leadForm.addressNumber} onChange={handleLeadChange} placeholder="Número" />
            <input name="addressComplement" value={leadForm.addressComplement} onChange={handleLeadChange} placeholder="Complemento" />
            <input name="zipCode" value={leadForm.zipCode} onChange={handleLeadChange} placeholder="CEP" />
          </div>
          <div className="form-actions-inline">
            <input name="city" value={leadForm.city} onChange={handleLeadChange} placeholder="Cidade" />
            <input name="region" value={leadForm.region} onChange={handleLeadChange} placeholder="Região" />
          </div>
          <div className="form-actions-inline">
            <input name="neighborhood" value={leadForm.neighborhood} onChange={handleLeadChange} placeholder="Bairro" />
            <input name="instagramUrl" value={leadForm.instagramUrl} onChange={handleLeadChange} placeholder="Instagram" />
          </div>
          <label className="field-with-helper">
            <span>Site oficial da casa</span>
            <input name="websiteUrl" type="url" value={leadForm.websiteUrl} onChange={handleLeadChange} placeholder="https://www.exemplo.com.br" />
            <small>Informe o site público em HTTPS. Agendas e outras fontes são registradas nos detalhes da oportunidade.</small>
          </label>
          <label className="field-with-helper">
            <span>Coordenadas do pin</span>
            <input
              name="coordinates"
              value={leadForm.coordinates}
              onChange={handleLeadChange}
              placeholder="-23.55785686465512, -46.69008834914753"
              inputMode="decimal"
            />
            <small>Cole latitude e longitude como o Google Maps entrega. Sem coordenadas, o mapa aproxima pela região.</small>
          </label>
          <div className="form-actions-inline">
            <input name="contactName" value={leadForm.contactName} onChange={handleLeadChange} placeholder="Nome do contato" />
            <input name="contactRole" value={leadForm.contactRole} onChange={handleLeadChange} placeholder="Função do contato" />
          </div>
          <div className="form-actions-inline">
            <input name="phone" value={leadForm.phone} onChange={handleLeadChange} placeholder="Telefone / WhatsApp" />
            <input name="email" value={leadForm.email} onChange={handleLeadChange} placeholder="E-mail" />
          </div>
          <div className="form-actions-inline">
            <select name="status" value={leadForm.status} onChange={handleLeadChange}>
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <select name="temperature" value={leadForm.temperature} onChange={handleLeadChange}>
              {temperatureOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="form-actions-inline">
            <label className="field-with-helper">
              <span>Próximo follow-up</span>
              <input name="nextFollowUpAt" type="datetime-local" value={leadForm.nextFollowUpAt} onChange={handleLeadChange} />
              <small>Quando retomar contato com a casa.</small>
            </label>
            <label className="field-with-helper">
              <span>Data da apresentação</span>
              <input name="presentationAt" type="datetime-local" value={leadForm.presentationAt} onChange={handleLeadChange} />
              <small>Quando apresentar ou registrar a apresentação do projeto.</small>
            </label>
          </div>
          <div className="form-actions-inline">
            <input name="presentationFormat" value={leadForm.presentationFormat} onChange={handleLeadChange} placeholder="Presencial, chamada, WhatsApp..." />
            <input name="source" value={leadForm.source} onChange={handleLeadChange} placeholder="Origem do lead" />
          </div>
          <input name="potential" value={leadForm.potential} onChange={handleLeadChange} placeholder="Potencial: gold, recorrente, estratégico..." />
          <textarea name="objections" value={leadForm.objections} onChange={handleLeadChange} placeholder="Objeções, dúvidas ou travas comerciais" />
          <textarea name="notes" value={leadForm.notes} onChange={handleLeadChange} placeholder="Anotações para follow-up" />
          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={createLead.isPending || updateLead.isPending}>
              {editingLeadId ? "Salvar oportunidade" : "Criar oportunidade"}
            </button>
            {editingLeadId ? <button type="button" className="chip" onClick={resetLeadForm}>Cancelar edição</button> : null}
          </div>
        </form>

        <div className="acquisition-board">
          <div className="acquisition-board-header">
            <h3>Carteira de aquisição</h3>
            <p className="meta-line">Busque, filtre e acompanhe cada negociação sem misturar com o cadastro.</p>
          </div>
          <div className="acquisition-toolbar">
            <input name="q" value={filters.q} onChange={handleFilterChange} placeholder="Buscar casa, contato, bairro ou telefone..." />
            <select name="status" value={filters.status} onChange={handleFilterChange}>
              <option value="all">Todos os status</option>
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <select name="temperature" value={filters.temperature} onChange={handleFilterChange}>
              <option value="all">Todas as temperaturas</option>
              {temperatureOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <select name="followUp" value={filters.followUp} onChange={handleFilterChange}>
              <option value="all">Todos os follow-ups</option>
              <option value="overdue">Vencidos</option>
            </select>
          </div>

          {isLoading ? <p className="empty">Carregando oportunidades...</p> : null}
          {!isLoading && leads.length === 0 ? <p className="empty">Nenhuma oportunidade encontrada. Cadastre a primeira casa para acompanhar a negociação.</p> : null}

          <div className="acquisition-list">
            {leads.map((lead) => {
              const overdue = isOverdue(lead.nextFollowUpAt, lead.status);
              const interactionOpen = interactionLeadId === lead.id;
              const expanded = expandedLeadId === lead.id;
              const followUpTone = getFollowUpTone(lead.nextFollowUpAt, lead.status);
              const shortLocation = [lead.neighborhood, lead.region].filter(Boolean).join(" - ") || "Local a completar";
              return (
                <article id={`acquisition-lead-${lead.id}`} key={lead.id} className={`clean-card acquisition-lead-card acquisition-lead-compact${overdue ? " overdue" : ""}${expanded ? " expanded" : ""}`}>
                  <div className="acquisition-lead-row">
                    <div className="acquisition-lead-title">
                      <h4>{lead.venueName}</h4>
                      <p>{shortLocation}</p>
                    </div>
                    <div className="acquisition-pill-stack">
                      <span className={`acquisition-temp temp-${lead.temperature}`}>{temperatureLabelMap[lead.temperature] || lead.temperature}</span>
                      <span className="acquisition-status">{statusLabelMap[lead.status] || lead.status}</span>
                    </div>
                    <span className={`acquisition-followup acquisition-followup-${followUpTone}`}>
                      {followUpTone !== "none" ? <span className="acquisition-followup-icon">!</span> : null}
                      <span>{formatFollowUpShort(lead.nextFollowUpAt)}</span>
                    </span>
                    <div className="acquisition-card-actions acquisition-row-actions">
                      <button
                        type="button"
                        className="chip acquisition-icon-action acquisition-action-edit"
                        data-tooltip="Editar"
                        onClick={() => handleEditLead(lead)}
                      />
                      <button
                        type="button"
                        className="chip acquisition-icon-action acquisition-action-note"
                        data-tooltip="Registrar contato"
                        onClick={() => {
                          setExpandedLeadId(lead.id);
                          setInteractionLeadId(lead.id);
                          setInteractionForm(initialInteractionForm);
                        }}
                      />
                      <button
                        type="button"
                        className="chip acquisition-expand-toggle"
                        data-tooltip={expanded ? "Recolher" : "Abrir detalhes"}
                        onClick={() => setExpandedLeadId(expanded ? "" : lead.id)}
                      >
                        {expanded ? "-" : "+"}
                      </button>
                    </div>
                  </div>

                  {lead.convertedVenueId ? <div className="acquisition-conversion-entry"><strong>Casa interna criada</strong><Link className="chip" to={`/settings/venues/${lead.convertedVenueId}`}>Abrir ficha da casa</Link></div> : lead.status === "closed" ? <div className="acquisition-conversion-entry">
                    <button type="button" className="chip" onClick={() => {
                      const missing = missingAcquisitionVenueFields(lead);
                      if (missing.length) { handleEditLead(lead); onToast?.(`Complete ${missing.join(", ")} antes de criar a casa.`, "error"); }
                      else setConversionLead(lead);
                    }}>Criar casa interna</button>
                    <p className="meta-line">{missingAcquisitionVenueFields(lead).length ? `Complete: ${missingAcquisitionVenueFields(lead).join(", ")}. Clique para editar.` : "A casa será criada em rascunho, ainda sem publicação."}</p>
                  </div> : null}

                  {expanded ? (
                    <div className="acquisition-lead-details">
                      <div className="acquisition-detail-grid">
                        <p><strong>Endereço</strong><span>{getLeadAddressLine(lead) || "Endereço a completar"}</span></p>
                        <p><strong>Local</strong><span>{[lead.neighborhood, lead.region, lead.city].filter(Boolean).join(" - ") || "Local a completar"}</span></p>
                        <p><strong>Contato</strong><span>{lead.contactName || "Contato não informado"} {lead.contactRole ? `- ${lead.contactRole}` : ""}</span></p>
                        <p><strong>Próximo passo</strong><span>{lead.latestInteraction?.nextAction || "Sem próxima ação registrada"}</span></p>
                      </div>

                      <div className="acquisition-contact-line">
                        {lead.phone ? <span>{lead.phone}</span> : null}
                        {lead.instagramUrl ? <span>{lead.instagramUrl}</span> : null}
                        {lead.websiteUrl ? <a href={lead.websiteUrl} target="_blank" rel="noopener noreferrer">Site oficial</a> : null}
                        {lead.email ? <span>{lead.email}</span> : null}
                      </div>

                      {lead.latestInteraction ? (
                        <p className="acquisition-latest">Último contato: {lead.latestInteraction.summary}</p>
                      ) : (
                        <p className="meta-line">Nenhum contato registrado ainda.</p>
                      )}

                      {lead.notes ? <p className="meta-line">{lead.notes}</p> : null}

                      <section className="acquisition-timeline">
                        <div className="acquisition-timeline-heading">
                          <h5>Fontes públicas da casa</h5>
                          <span>{lead.eventSources?.length || 0} fontes · {lead.monitoringStatus === "sources_ready" ? "elegíveis para avaliação" : "descoberta ou verificação pendente"}</span>
                        </div>
                        <p className="meta-line">Toda oportunidade é candidata à descoberta. Nenhuma fonte é consultada automaticamente nesta etapa.</p>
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
                              {canPreviewVilaSource(source) ? <button type="button" className="chip" onClick={() => handleSourceManual(source.id)} disabled={runSourceManual.isPending || source.eligibilityStatus !== "eligible" || !source.eligibilityNote || source.blockedByAdmin}>Garimpar fim de semana</button> : null}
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

                      <section className="acquisition-timeline">
                        <div className="acquisition-timeline-heading">
                          <h5>Eventos encontrados</h5>
                          {candidateData?.items?.length ? <span>{activeCandidateView.offset + 1}–{activeCandidateView.offset + candidateData.items.length} nesta lista</span> : null}
                        </div>
                        <div className="acquisition-source-actions" role="group" aria-label="Filtrar eventos encontrados">
                          {curationViews.map(([view, label]) => <button key={view} type="button" className={`chip${activeCandidateView.view === view ? " active" : ""}`}
                            aria-pressed={activeCandidateView.view === view}
                            onClick={() => setCandidateView({ leadId: lead.id, view, offset: 0 })}>{label}</button>)}
                        </div>
                        {candidatesLoading ? <p className="meta-line">Carregando candidatos...</p> : null}
                        {candidatesError ? <p className="meta-line">Não foi possível carregar os candidatos. <button type="button" className="chip" onClick={() => refetchCandidates()}>Tentar novamente</button></p> : null}
                        {!candidatesLoading && !candidatesError && !candidateData?.items?.length ? <p className="meta-line">Nenhum candidato neste filtro.</p> : null}
                        {candidateData?.items?.length ? <ul className="acquisition-source-list">
                          {candidateData.items.map((candidate) => <li key={`${candidate.id}-${candidate.updatedAt}`}>
                            <CandidateEditorialReview candidate={candidate} onReview={handleCandidateReview} onCurate={handleCandidateCuration} saving={reviewCandidate.isPending || curateCandidate.isPending} />
                          </li>)}
                        </ul> : null}
                        {activeCandidateView.offset > 0 || candidateData?.nextOffset != null ? <div className="acquisition-source-actions">
                          {activeCandidateView.offset > 0 ? <button type="button" className="chip" onClick={() => setCandidateView({ leadId: lead.id, view: activeCandidateView.view, offset: Math.max(0, activeCandidateView.offset - 10) })}>Anterior</button> : null}
                          {candidateData?.nextOffset != null ? <button type="button" className="chip" onClick={() => setCandidateView({ leadId: lead.id, view: activeCandidateView.view, offset: candidateData.nextOffset })}>Próxima</button> : null}
                        </div> : null}
                      </section>

                      <section className="acquisition-timeline">
                        <div className="acquisition-timeline-heading">
                          <h5>Linha do tempo</h5>
                          <span>{timelineData?.items?.length || 0} movimentos</span>
                        </div>
                        {timelineLoading ? <p className="meta-line">Carregando histórico...</p> : null}
                        {!timelineLoading && timelineData?.items?.length ? (
                          <ol>
                            {timelineData.items.map((item) => (
                              <li key={item.id}>
                                <i className={`timeline-dot timeline-${item.kind}`} />
                                <div>
                                  <strong>{timelineTitle(item)}</strong>
                                  <span>{formatDateTime(item.occurredAt)} · {actorName(item.actor)}</span>
                                  {item.nextAction ? <small>Próxima ação: {item.nextAction}</small> : null}
                                </div>
                              </li>
                            ))}
                          </ol>
                        ) : null}
                        {!timelineLoading && timelineData && !timelineData.items?.length ? <p className="meta-line">Nenhum movimento registrado.</p> : null}
                      </section>

                      {interactionOpen ? (
                        <form className="acquisition-interaction-form" onSubmit={handleInteractionSubmit}>
                          <select name="type" value={interactionForm.type} onChange={handleInteractionChange}>
                            {interactionTypes.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                          </select>
                          <textarea name="summary" value={interactionForm.summary} onChange={handleInteractionChange} placeholder="Resumo do contato realizado" required />
                          <input name="nextAction" value={interactionForm.nextAction} onChange={handleInteractionChange} placeholder="Próxima ação combinada" />
                          <input name="nextFollowUpAt" type="datetime-local" value={interactionForm.nextFollowUpAt} onChange={handleInteractionChange} />
                          <div className="form-actions">
                            <button type="submit" className="chip" disabled={createInteraction.isPending}>Salvar contato</button>
                            <button type="button" className="chip" onClick={() => setInteractionLeadId("")}>Cancelar</button>
                          </div>
                        </form>
                      ) : null}

                      <div className="acquisition-card-actions">
                        <button type="button" className="chip chip-danger" onClick={() => handleDeleteLead(lead.id)} disabled={deleteLead.isPending}>
                          Excluir oportunidade
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
