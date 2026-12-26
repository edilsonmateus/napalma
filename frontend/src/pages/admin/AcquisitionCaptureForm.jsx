import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getLatestGarimpeiroBatch, startGarimpeiroBatch } from "../../services/events.service";
import { addCalendarDays, saoPauloDateKey } from "../../utils/exploreDateScope";

function formatDate(date) {
  return date.split("-").reverse().join("/");
}

export function formatCaptureRange({ fromDate, toDate }) {
  return `${formatDate(fromDate)} a ${formatDate(toDate)}`;
}

const batchKey = ["garimpeiro-capture-batch"];
const labels = { running: "Em andamento", completed: "Concluída", partial: "Concluída com pendências", interrupted: "Interrompida" };

export default function AcquisitionCaptureForm({ onCheckedRange }) {
  const [preset, setPreset] = useState("7");
  const [fromDate, setFromDate] = useState(() => saoPauloDateKey(Date.now()));
  const [toDate, setToDate] = useState(() => addCalendarDays(fromDate, 6));
  const queryClient = useQueryClient();
  const batch = useQuery({
    queryKey: batchKey,
    queryFn: getLatestGarimpeiroBatch,
    refetchInterval: (query) => query.state.data?.status === "running" ? 2000 : false
  });
  const capture = useMutation({
    mutationFn: startGarimpeiroBatch,
    onSuccess: (item) => {
      queryClient.setQueryData(batchKey, item);
      onCheckedRange({ fromDate: item.fromDate, toDate: item.toDate });
    }
  });
  const custom = preset === "custom";
  const lastDate = addCalendarDays(fromDate, 89);
  const invalidRange = custom && (!fromDate || !toDate || toDate < fromDate || toDate > lastDate);
  const today = saoPauloDateKey(Date.now());
  const range = custom ? { fromDate, toDate } : { fromDate: today, toDate: addCalendarDays(today, Number(preset) - 1) };
  const result = batch.data;
  const running = result?.status === "running";
  const busy = capture.isPending || running || batch.isPending;
  useEffect(() => {
    if (!result?.id || running) return;
    queryClient.invalidateQueries({ queryKey: ["acquisition-event-candidates"] });
    queryClient.invalidateQueries({ queryKey: ["acquisition-leads"] });
  }, [queryClient, result?.id, running]);

  function submit(event) {
    event.preventDefault();
    if (invalidRange || busy) return;
    capture.mutate(custom ? { preset, fromDate, toDate } : { preset });
  }

  return (
    <div className="acquisition-capture">
      <form className="acquisition-capture-controls" onSubmit={submit}>
        <label>
          Período do garimpo
          <select value={preset} onChange={(event) => setPreset(event.target.value)} disabled={busy}>
            <option value="7">7 dias</option>
            <option value="15">15 dias</option>
            <option value="30">30 dias</option>
            <option value="custom">Personalizado</option>
          </select>
        </label>
        {custom ? <>
          <label>De<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} required disabled={busy} /></label>
          <label>Até<input type="date" value={toDate} min={fromDate} max={lastDate} onChange={(event) => setToDate(event.target.value)} required disabled={busy} /></label>
        </> : null}
        <button className="chip" type="submit" disabled={invalidRange || busy}>{running || capture.isPending ? "Garimpando…" : "Garimpar eventos"}</button>
      </form>
      <p className="meta-line">{invalidRange ? "Informe um intervalo válido de até 90 dias." : formatCaptureRange(range)}</p>
      {capture.isError ? <p role="alert">{capture.error.response?.data?.message || "Não foi possível executar o garimpo."}</p> : null}
      {batch.isError ? <p role="alert">Não foi possível atualizar a rodada. <button className="chip" type="button" onClick={() => batch.refetch()}>Tentar novamente</button></p> : null}
      {result ? <div role="status">
        <p><strong>{labels[result.status]}</strong> · {formatCaptureRange(result)} · {result.processed}/{result.total} casas processadas</p>
        <progress aria-label="Casas processadas na rodada" value={result.processed} max={result.total || 1} />
        {!result.total ? <p className="meta-line">Nenhuma casa sem gestão oficial tem uma agenda compatível cadastrada.</p> : null}
        {result.status === "interrupted" ? <p className="meta-line">Os resultados já processados foram preservados. Inicie uma nova rodada quando a fonte estiver disponível.</p> : null}
        {result.results.map((home) => <div key={home.leadId}>
          <strong>{home.venueName}</strong> · {home.candidatesSaved} candidatos processados
          {home.reimportsBlocked ? ` · ${home.reimportsBlocked} reimportações bloqueadas` : ""}
          <ul className="acquisition-capture-coverage">
            {home.coverage.map((entry) => <li key={entry.fromDate}>
              <strong>{formatCaptureRange(entry)}</strong>
              {entry.status === "checked"
                ? ` · Agenda consultada · ${entry.candidatesExtracted} eventos extraídos`
                : ` · Pendente. ${entry.message}`}
              {entry.lastListedDate ? ` · Último anúncio no período em ${formatDate(entry.lastListedDate)}` : ""}
            </li>)}
          </ul>
        </div>)}
      </div> : null}
    </div>
  );
}
