import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Building2 } from "lucide-react";
import { publicApi, resolveMediaUrl } from "../../services/api";
import "../../styles/explore-venue-search.css";

const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();

function VenuePhoto({ venue }) {
  const [failed, setFailed] = useState(false);
  const src = venue.images?.thumbnailSmall || venue.images?.thumbnail || venue.thumbnailImageUrl || venue.imageUrl;
  return <span className="explore-venue-photo">{src && !failed
    ? <img src={resolveMediaUrl(src)} alt="" loading="lazy" onError={() => setFailed(true)} />
    : <Building2 size={22} aria-hidden="true" />}</span>;
}

export default function ExploreVenueSearch({ onSelect }) {
  const [query, setQuery] = useState("");
  const term = normalize(query);
  const catalog = useQuery({
    queryKey: ["explore-public-venue-search"],
    enabled: Boolean(term),
    queryFn: async ({ signal }) => {
      // No mock fallback or managed scope: this directory must reflect public houses only.
      const { data } = await publicApi.get("/venues", { params: { scope: "public" }, signal });
      if (!Array.isArray(data?.items)) throw new Error("invalid_public_venues_response");
      return data.items;
    },
    staleTime: 0,
    retry: 1
  });
  const results = useMemo(() => (catalog.data || [])
    .filter(venue => normalize(venue.name).includes(term))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [catalog.data, term]);

  return <section className="explore-sheet-section explore-venue-search" aria-labelledby="explore-venue-label">
    <label id="explore-venue-label" htmlFor="explore-venue-query">Buscar uma casa</label>
    <p id="explore-venue-help" className="meta-line">Encontre uma casa mesmo sem programação. Esta busca não altera o feed.</p>
    <input id="explore-venue-query" className="search-input" type="search" autoComplete="off"
      placeholder="Digite o nome da casa..." value={query} aria-describedby="explore-venue-help"
      onChange={event => setQuery(event.target.value)}
      onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
    <div role="status" aria-live="polite">
      {term && catalog.isFetching ? <p>Buscando casas...</p> : null}
      {term && catalog.isError ? <p>Não foi possível buscar casas. <button className="chip" type="button" onClick={() => catalog.refetch()}>Tentar novamente</button></p> : null}
      {term && !catalog.isFetching && !catalog.isError && catalog.isSuccess
        ? <p>{results.length ? `${results.length} ${results.length === 1 ? "casa encontrada" : "casas encontradas"}` : "Nenhuma casa encontrada"}</p> : null}
    </div>
    {term && !catalog.isFetching && !catalog.isError && results.length > 0 ? <ul className="explore-venue-results" aria-label="Casas encontradas">
      {results.map(venue => <li key={venue.id}>
        <Link to={`/venues/${encodeURIComponent(venue.id)}`} onClick={onSelect}>
          <VenuePhoto venue={venue} />
          <span><strong>{venue.name}</strong><small>{[venue.neighborhood, venue.city].filter(Boolean).join(" · ") || "Localização não informada"}</small></span>
        </Link>
      </li>)}
    </ul> : null}
  </section>;
}
