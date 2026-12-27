# Garimpeiro 77Gira — ordem de execução e registro de decisões

**Estado:** implementação iniciada em localhost; nenhuma publicação em produção autorizada por este plano.

## Referências obrigatórias antes de cada etapa

1. Esta lista de execução: reler o objetivo, os critérios de entrada/saída e marcar somente o que foi verificado.
2. Especificação original: `D:\Users\User\Documents\Clientes\AGÊNCIA GÛAÎU\APLICATIVO 77 GIRA\Documentação - 77 GIRA\77Gira_Especificacao_Novo_Modo_Aquisicao_Eventos.md` (08/11/2026). Tratar como requisito de produto, não como descrição fiel do repositório: ele menciona Next.js/TypeScript, mas o backend atual é Express/JavaScript e o frontend é React/JavaScript.
3. Chat **77GIRA | REDESIGN | T_LINE**, ID `6af0b090-d22c-83e9-9a27-06ae153765ac`: reler as decisões e a matriz antes de escolher casas/fontes e antes de mudar regras de classificação. O chat sugere Bar ao Vivo como descoberta, site oficial da Vila do Samba como confirmação e oito capturas de Samba Cidade como referência. Essas sugestões não provam vínculo no Aquisição nem permissão de coleta.
4. Decisões posteriores deste projeto prevalecem sobre hipóteses do chat: Sympla não é conector nem dependência do piloto; ninguém precisa fornecer token ou conta de produtor; todas as casas em Aquisição são candidatas automaticamente; classificação é por evento; backend decide publicação; não contornar login, CAPTCHA, bloqueios ou restrições.

## Mapeamento herdado do chat — ponto de partida, não cadastro confirmado

| Casa citada | Indício de fonte no chat | Antes de entrar no piloto |
| --- | --- | --- |
| Vila do Samba | Site oficial com agenda; agregadores como confirmação adicional | Conferir ID em Aquisição, endereço, não reivindicação, acesso permitido, data e hora reais. |
| Sirigoela | Bar ao Vivo cita programação; agregadores | Conferir identidade/endereço e fonte oficial disponível. |
| Porto Madalena | Bar ao Vivo cita programação | Conferir identidade/endereço e fonte oficial disponível. |
| Eulália Casa de Samba | Bar ao Vivo cita programação | Conferir identidade/endereço e fonte oficial disponível. |
| Beco do Baixo Bar | Bar ao Vivo cita programação | Desambiguar de nomes semelhantes. |
| Casa Arraia | Casa identificada no chat | Localizar agenda pública elegível. |
| Templo – Bar de Fé | Casa identificada no chat | Localizar agenda pública elegível. |
| Bar Samba | Casa identificada no chat | Desambiguar e localizar agenda pública elegível. |

As oito capturas de Samba Cidade mencionadas no chat só podem servir como conjunto de comparação se estiverem acessíveis para conferência; não são fonte do coletor. Registros de novembro de 2026 envelhecem: verificar URLs e eventos no dia do teste. A [agenda oficial da Vila do Samba](https://viladosamba.com.br/agenda-novembro) foi observada publicamente em 08/11/2026, com título e data, mas vários itens não mostram horário de início. Isso **não** autoriza inventar horário ou publicar automaticamente. A página `robots.txt` do site oficial respondeu 404 na checagem; isso não equivale a uma licença de coleta. A URL `robots.txt` do Bar ao Vivo devolveu HTML da aplicação, portanto a política automática dessa fonte ainda precisa ser esclarecida. Nenhum conector ficará ativo só por essa observação.

## Decisões de arquitetura validadas no código

- `AcquisitionLead` já tem nome, endereço, coordenadas, Instagram, status comercial e `convertedVenueId`. `source` é a **origem comercial do lead**, não URL de agenda.
- `Venue` é o cadastro público e possui `visibilityStatus` (`draft`, `published`, `paused`); conversão de Aquisição cria rascunho. Um lead não é automaticamente uma casa pública. Matching e publicação devem preservar essa fronteira.
- `Event` exige `ticketType`. `endDate` é obrigatório para eventos manuais e demonstrativos, mas pode ser nulo em evento automático não recorrente. Um evento sem fim informado **não pode receber fim inventado**.
- Há rotas e permissões de Aquisição, reivindicação de casa e cadastro manual de eventos. O novo núcleo de ingestão deve usar os mesmos dados e respeitar conteúdo oficial.
- Backend Express/Prisma/PostgreSQL; frontend React. MCP é adaptador posterior; REST interna será o contrato comum de plugin, comando manual e worker.

## Contrato de origem dos itens na mesma timeline

A timeline pública poderá reunir eventos de duas origens operacionais distintas. A diferença deve existir no banco, na API, na apresentação e na curadoria; usar apenas uma distinção visual não basta. Eventos demonstrativos (`isDemo`) continuam sendo uma terceira origem independente.

No modelo atual, `Event.status = confirmed` habilita a exibição; isso **não** significa confirmação da casa. Para conteúdo automático, a origem e a fonte são a verdade sobre quem forneceu a informação. Nenhuma tela deve traduzir `confirmed` como endosso do estabelecimento.

| Origem | Quem registra | Como apresentar | Autoridade e manutenção |
| --- | --- | --- | --- |
| **Casa aderente / oficial** | Gestor ou produtor autorizado no fluxo do 77Gira | Identificar como programação publicada pela casa, quando essa informação for mostrada. Não atribuir ao Garimpeiro. | Casa autorizada controla edição, pausa e cancelamento pelos fluxos existentes. Coleta automática nunca sobrescreve nem republica esse registro. |
| **Programação encontrada / automática** | Backend após fonte pública elegível, validações e política de publicação | Identificar de forma clara, porém discreta, como informação encontrada em fonte pública; oferecer link para a fonte e data da última observação. Não sugerir que a casa confirmou, aderiu ou publicou o evento. | Administração 77Gira pode revisar, retirar e bloquear reimportação. Correções da fonte geram nova avaliação; ausência na fonte não cancela automaticamente. |
| **Demonstração** | Rotina de conteúdo demonstrativo existente | Seguir a identificação e a chave de demonstração já existentes. | Desligar mocks não pode apagar nem alterar eventos oficiais ou automáticos reais. |

Os três tipos podem coexistir na mesma consulta e ordenação da timeline. A origem **não** muda a regra editorial nem concede destaque de distribuição por si só. Definir o rótulo final e testar contraste/responsividade antes do piloto. No detalhe de um evento automático, mostrar proveniência e um caminho para reportar erro; não reaproveitar linguagem de confirmação oficial.

Na reivindicação de uma casa, bloquear novas publicações automáticas para ela. Eventos automáticos já visíveis conservam sua origem e sua fonte; **não** são convertidos silenciosamente em eventos oficiais. Comparar os eventos futuros encontrados com a programação que o gestor publicar, encaminhar coincidências para revisão e retirar duplicatas de forma auditável. Não alterar o evento manual da casa. A política exata de permanência ou retirada dos automáticos futuros na transição deve ser testada e fechada na etapa 5 antes de ativar publicação.

Critérios de aceite: (1) a API informa origem confiável para cada item; (2) a timeline e o detalhe permitem reconhecer a programação encontrada sem atribuí-la à casa; (3) uma rodada do coletor não muda dados de evento oficial; (4) reivindicação interrompe novas publicações automáticas e preserva a proveniência histórica; (5) desligar demonstração ou coleta não remove eventos das outras origens.

## Ordem de execução — dependência, risco e aceite

### 0. Auditoria e escolha do experimento — dificuldade baixa, risco alto de premissa errada

- [x] Auditar models e rotas de Aquisição, casa, evento, visibilidade e claims.
- [x] Reaproveitar o mapeamento do chat sem tratá-lo como evidência atual.
- [x] Conferir no banco de localhost quais dos oito nomes estão em Aquisição; usar ID/endereço, não só nome. Em 08/11/2026 há 4 leads locais; apenas Vila do Samba coincide com a lista do chat. Seu endereço foi preenchido posteriormente com base no site oficial. O piloto de 2–3 casas depende de cadastrar/conferir mais casas no Aquisição local ou de uma base autorizada para teste.
- [ ] Verificar fonte por fonte o acesso técnico e as condições de uso. Se houver dúvida, manter `pending_review` e não coletar.
- [ ] Escolher 2–3 casas distintas para o experimento manual; preferir Vila do Samba + duas casas do chat com fontes elegíveis. Medir cobertura contra amostra conferida, sem usar a amostra para coleta.

### 1. Catálogo de fontes e site — dificuldade média, risco baixo/médio

- [x] Migration aditiva para `websiteUrl` em `AcquisitionLead` e tabela de múltiplas fontes, relacionadas ao lead, com tipo, URL canônica, elegibilidade, estado de consulta, erro resumido e timestamps. Não usar `AcquisitionLead.source` para isso. Aplicada somente ao PostgreSQL local.
- [x] Candidatura derivada da existência do lead; sem flag manual de ativação casa a casa. Bloqueio administrativo explícito apenas como exceção.
- [x] API de leitura/gestão de fontes limitada a administradores autorizados; validar URL HTTPS, host público, tipo e unicidade; impedir SSRF no coletor. Rotas, validação cadastral, DNS público na conexão e bloqueio de redirecionamentos foram implementados. Reavaliar na ampliação para outros conectores.
- [x] Campo de site no formulário de Aquisição, preservando criação/edição existentes. Fontes adicionais em seção separada, com rótulos e estados claros.
- [ ] Testar schema, migração, validação e fluxo de edição. Schema validado, migração local aplicada, build e testes direcionados passaram; revisão de fonte e coleta manual foram verificadas com login admin no localhost. Ainda falta cobrir criação/edição completa de fontes e regressão visual móvel.

### 2. Núcleo de candidatos e proveniência — dificuldade alta, risco médio

- [x] Contrato rígido `EventCandidate`: `leadId`, `venueId?`, título, artistas, data, início/fim opcionais, gêneros, preço estruturado, URL de ingresso, URL/tipo da fonte, horário da observação, confiança geral, evidências curtas e campos ausentes. `null` representa ausência; nunca inventar. Confiança por campo ainda é refinamento pendente.
- [x] Persistir execuções, candidatos e múltiplas evidências de um mesmo evento. Trechos limitados a 8 × 300 caracteres; HTML e imagens não são armazenados.
- [x] REST administrativa/interna para consultar leads/fonte, consultar eventos existentes e submeter lote de candidatos. Rotas limitadas a admin, sem endpoint público de ingestão. Worker/plugin deverão reutilizar o serviço de persistência, não chamar a rota como usuário falso.
- [x] Idempotência por URL/ID externo quando houver, fingerprint estável casa+data+atração e checagem conservadora por casa/data/título/horário; transação e restrições únicas. Coincidência aproximada gera revisão e não une registros automaticamente. Ainda falta deduplicação entre leads distintos da mesma casa.
- [x] Testes de concorrência/repetição, datas com fuso de São Paulo e múltiplas fontes para o núcleo atual. Duas transações paralelas na mesma casa/data produziram um candidato, duas evidências e payload da agenda oficial; os registros artificiais foram removidos. Ainda faltam testes de integração com eventos oficiais e entre leads distintos.

### 3. Primeiro conector e experimento manual — dificuldade média/alta, risco alto de fonte

- [x] Selecionar **uma fonte elegível após checagem**, preferindo agenda oficial que permita acesso. A agenda oficial da Vila do Samba foi revisada e liberada para consulta manual moderada no piloto local em 08/11/2026: página pública HTTPS com HTTP 200, sem login, `robots.txt` com HTTP 404 e nenhuma restrição de coleta identificada nas páginas oficiais examinadas. A decisão e sua justificativa foram registradas pelo admin na interface; reavaliar se o site ou suas regras mudarem. Bar ao Vivo permanece hipótese de descoberta, não dependência. Sympla não é conector; links de ingresso presentes no site oficial podem ser guardados sem consulta à Sympla.
- [x] Conector isolado, timeout, limite de tamanho e frequência, User-Agent identificável, sem login, CAPTCHA, bypass ou acesso a rede interna. Só domínio/padrão de URL conhecido; DNS público validado na conexão e redirecionamentos não são seguidos. Antes do HTML, consultar `robots.txt` do mesmo host; bloquear regras proibitivas, falhas, redirects, 401/403/429 e qualquer `Crawl-delay` positivo enquanto não houver agendamento próprio. Ausência 404/410 segue [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html), mas não substitui a revisão manual dos termos.
- [ ] Execução manual inicial, sem publicação: “garimpe casas do Aquisição para o próximo fim de semana”. A execução autenticada pela interface foi concluída para **uma** fonte da Vila do Samba em 08/11/2026, sem publicação. Foram persistidos 4 candidatos para 13–15/11; Pagode dos Meninos tem início explícito às 22h, os outros 3 não têm início. Todos estão em revisão por falta de confirmação editorial e de perfil público vinculado; 3 também carecem de início. Faltam execução para outras casas elegíveis, medição de custo operacional e fechamento das exceções antes de considerar este item completo.
- [ ] Se a fonte bloquear ou proibir, registrar motivo e escolher outra; não criar contorno técnico.

### 4. Editorial, normalização e deduplicação — dificuldade alta, risco alto de publicação errada

- [x] Taxonomia configurável samba/pagode/samba-rock e vertentes em JSON versionado; regras explícitas por evento, nunca por reputação da casa. Interface administrativa de edição da taxonomia ainda não existe.
- [ ] Classificador em camadas: sinais claros, contexto, interpretação semântica quando disponível; saída `eligible`, `not_eligible`, `uncertain` + evidência. Sinais positivos agora vêm do título/gêneros **do evento**, para que o nome da casa em um trecho de fonte não transforme um evento de jazz em samba. Há revisão administrativa autenticada por candidato, com justificativa, evidência e auditoria; uma mudança material no payload revoga a decisão. O contrato semântico existe, mas ainda não há provedor/agente semântico automático conectado. Sem avaliação semântica ou revisão humana, sinal positivo fica `uncertain`.
- [ ] Matching de casa com ID/endereço/domínio; comparação com eventos manuais e automáticos. A comparação com `Event` da casa convertida, na data local de São Paulo, foi implementada. Fonte oficial prevalece como payload canônico sobre agregador; evidências de ambas permanecem. Conflito de horário, título semelhante ou possível duplicidade gera exceção. A prontidão agora exige evidência de fonte oficial no domínio cadastrado da casa e bloqueia oportunidades distintas com o mesmo domínio ou endereço. Falta vincular o `Venue` com identidade segura na etapa 5.
- [x] Sem início informado, identidade duvidosa, conflito material ou ambiguidade editorial → exceção. Avaliação de prontidão determinística agora lista esses motivos e a interface administrativa os exibe. Fim ausente é permitido apenas para futuro evento automático não recorrente; fim anterior ao início exige a data final explicitada ou curadoria.
- [x] Testar casos samba, pagode, samba-rock, jazz na mesma casa, horários divergentes e títulos semelhantes. Os testes dirigidos cobrem sinais por evento, contaminação pelo nome da casa, divergência de horário, título parecido, domínio divergente, duplicidade de lead e preservação/revogação da revisão após recoleta.

### 5. Publicação automática controlada — dificuldade alta, risco muito alto

- [ ] Ajustar `Event` e timeline para distinguir origem automática/oficial, fim desconhecido e perfil não reivindicado, sem afetar eventos anteriores. Origem persistente, vínculo de proveniência, término desconhecido e apresentação condicional já implementados no localhost. O perfil vindo do Garimpeiro agora tem `creationOrigin` e o detalhe público tem aviso condicional de perfil não reivindicado; falta validar visualmente com evento automático real, depois de liberada a publicação controlada.
- [ ] Publicar apenas candidato que passou por **todas** as regras determinísticas e editoriais; imagem ilustrativa própria, link de fonte e proveniência. Publicação manual de teste validada no localhost com cartão ilustrativo do 77Gira e fonte na timeline. Automação e expansão permanecem pendentes.
- [ ] Casa ainda só em Aquisição: criar/vincular perfil mínimo apenas com matching rigoroso e dados suficientes, sem titularidade e sem sugerir confirmação da casa. Preservar `convertedVenueId` e fluxo de reivindicação. A preparação administrativa agora exige prova vigente de identidade, e a reivindicação do rascunho foi validada localmente. A criação automática do perfil continua pendente.
- [ ] Chave geral desligada por padrão; habilitar em localhost e piloto delimitado somente após comparação manual. Falha segura: exceção, não publicação.
- [ ] Nunca sobrescrever evento oficial ou assumir cancelamento pelo desaparecimento de uma página.

### 6. Curadoria e observabilidade — dificuldade média/alta, risco médio

- [x] Filtros administrativos `Novos`, `Automáticos`, `Exceções`; fonte, evidência, motivo da decisão, execução e status por lead. Filtros paginados e conferidos na interface local.
- [x] Ações separadas: retirar evento e retirar + bloquear reimportação, com motivo e auditoria. Recoleta respeita bloqueio. Validadas por HTTP com registros temporários no banco local.
- [ ] Métricas: o relatório local já mede casas que geraram candidatos, fontes inelegíveis, exceções, suspeitas de duplicidade, publicações, retiradas e bloqueios. Precisão, cobertura real, erros de casa/data/horário e custo precisam de amostra independente e registro de custos do piloto.

### 7. Piloto de 2–3, depois até 10 casas — dificuldade operacional média, risco alto de qualidade

- [ ] Rodar amostra pequena, comparar com evidência independente, revisar erros e só então expandir. Primeira rodada em 25–27/12: três casas verificadas, uma com agenda datada e conector apto. Duas ficaram sem referência suficiente para medir cobertura.
- [ ] Metas iniciais da especificação: precisão ≥95%, duplicidade publicada ≤2%, ≥80% sem intervenção. São metas, não garantia.
- [ ] Checar reivindicação posterior sem duplicar casa/evento; desligar chave deve interromper novas publicações sem tocar conteúdo oficial.
- [x] Criar relatório local somente leitura de prontidão do piloto, separado da publicação. `npm run garimpeiro:pilot-readiness` lista todas as oportunidades, lacunas de identidade, revisão de fontes, candidatos e coexistência com demos. Ainda falta observabilidade operacional da coleta e publicação reais.
- [x] **Controle para substituir a programação demonstrativa:** `DEMO_EVENTS_ENABLED=false` retira os mockups das agendas públicas e pausa a renovação de suas datas. A configuração de cada ambiente é independente.
- [ ] Validar a timeline antes e depois do desligamento, inclusive fim de semana, busca, páginas de casa/evento, Radar e ausência de duplicatas; manter o caminho de reversão operacional até a cobertura estar estável.

### 8. Plugin/MCP e scheduler — dificuldade alta, risco operacional médio

- [ ] Expor o mesmo núcleo REST ao plugin e ao worker. MCP próprio só quando suas ferramentas trouxerem benefício concreto; não é pré-requisito do piloto.
- [ ] Agendamento idempotente e configurável por fonte; limites, retentativas e alertas. Execução não depende de chat aberto.
- [ ] Documentar variáveis de ambiente, credenciais, rollback e custos.

## Regra de avanço

Antes de cada etapa: reler as quatro referências iniciais, revalidar premissas que mudam com o tempo e registrar o resultado nos itens acima. Não marcar como concluído por código apenas: conferir migração, testes e comportamento local. Não subir para `main` nem produção nesta tarefa sem pedido específico do usuário. Não ativar publicação automática enquanto faltarem conector permitido, matching, deduplicação, proveniência, curadoria e critérios de aceite.

## Decisão registrada: retirada futura dos eventos mockup

**Decisão de produto (08/11/2026):** a programação mockup existe hoje em localhost e produção para manter a timeline útil. Assim que o sistema de eventos garimpados estiver operando de modo confiável e a agenda real/garimpada oferecer cobertura adequada, ela poderá sair do ar. Esta é uma etapa explícita de transição do Garimpeiro, a executar depois do piloto e da avaliação dos indicadores, sem retirar eventos reais cadastrados pelas casas nem eventos garimpados.

**Estado técnico verificado:** os eventos demonstrativos persistidos no PostgreSQL são identificados por `Event.isDemo`. `backend/src/server.js` executa `refreshDemoEventDates({ force: true })` a cada inicialização e liga `startDemoEventRefreshScheduler()`; a rotina atualiza datas/status dos registros `isDemo=true`. A consulta pública de `GET /api/events` ainda não os exclui. Não existe, neste momento, uma variável de ambiente que desligue simultaneamente a atualização e a exibição desses registros. `VITE_ENABLE_API_FALLBACK_MOCKS` controla somente dados locais de fallback do frontend quando a API não responde; alterá-la não retira os eventos demonstrativos persistidos no backend. O comando `prisma:refresh-demo-events` também pode atualizá-los manualmente. Portanto, **não presumir que basta trocar uma variável já existente**.

**Trabalho previsto para o corte, ainda não implementado:** criar uma chave explícita e testada para ocultar apenas `isDemo=true` nas respostas públicas e impedir a atualização automática das datas demonstrativas enquanto ela estiver desligada. Revisar também tarefas manuais/deploy que possam chamar `prisma:refresh-demo-events`. A chave deve preservar no banco os registros demonstrativos para reversão controlada durante a transição; eventual limpeza definitiva é uma decisão posterior e separada. Manter o fallback do frontend em produção desabilitado e validar que falhas da API não reintroduzem mocks visíveis.

**Critério para acionar o corte:** medir uma janela representativa, especialmente sexta a domingo, com eventos oficiais e garimpados recentes; revisar precisão editorial, identidade de casa, horários, duplicidade, remoções/cancelamentos e capacidade de reposição automática. Registrar o resultado e verificar que a timeline continua útil sem `isDemo`. Após ligar a chave em localhost e conferir a API/UI, aplicar em produção com monitoramento e possibilidade de retorno. A reversão deve restaurar visibilidade e atualização somente dos demonstrativos, sem tocar eventos oficiais ou automáticos.

## Registro de execução de 08/11/2026

- Migrações aditivas `20261108180000` a `20261108220000` aplicadas somente ao PostgreSQL de localhost (`napalma_samba`). Não houve alteração de `Event` ou de perfil público.
- Interface de Aquisição: site oficial, fontes múltiplas, revisão de elegibilidade com justificativa, bloqueio administrativo, teste manual da agenda da Vila e lista de candidatos.
- API: catálogo de fontes; enumeração de leads; busca de eventos/candidatos existentes; envio estruturado de candidatos; teste manual da fonte. Todas as rotas novas usam `canManageAcquisition` (admin).
- Leitura real da página oficial da Vila em 08/11/2026: 25 cartões no mês; 4 cartões em 13–15/11. Os quatro não trazem horário inicial no cartão. Nenhum evento foi publicado, e o teste de persistência foi revertido pela transação.
- Segurança da coleta: HTTPS, domínio público validado por DNS na conexão, sem redirecionamento, limite de 1 MB, timeout de 8 s, intervalo mínimo de 10 minutos por fonte. Fontes começam em `pending_review` e exigem justificativa para `eligible`.
- Alterar/remover o site oficial preserva uma fonte antiga com evidências ou execuções como fonte histórica bloqueada. Remover uma fonte ou lead com histórico de garimpo retorna conflito; não apaga a proveniência por cascata na API.
- Testes direcionados de Aquisição, contrato, parser e editorial passaram; schema Prisma validado, migrations locais aplicadas, build frontend passou. Ainda falta teste autenticado da UI e revisão de responsividade.
- A suíte completa do backend resultou em 353 testes aprovados e 8 falhas em módulos de cópia legal/ajuda, pagamentos Ads, rodapé de Configurações e posicionamento de anúncio no Explorar. Nenhuma falha aponta para os novos arquivos de Aquisição; verificar o baseline desses módulos antes de associá-las a este trabalho.
- Próximo avanço: terminar matching e deduplicação entre fontes e eventos oficiais; obter fonte que informe horário inicial com acesso permitido; conectar avaliador semântico; só então avaliar publicação controlada. A publicação automática permanece desligada por ausência de seus requisitos de segurança.

### Continuação de 08/11/2026 — matching e limites das fontes

- Migration aditiva `20261108230000_candidate_dedupe_result` aplicada somente ao PostgreSQL local. Guarda a decisão de possível duplicidade e IDs relacionados; nenhuma tabela pública de eventos foi modificada.
- Ingestão serializada por oportunidade/data com bloqueio transacional do PostgreSQL. Repetições exatas continuam idempotentes. Duas fontes sobre a mesma identidade guardam duas evidências e a fonte oficial passa a ser o payload canônico. Título igual com horário divergente, ou horário igual com título divergente, força revisão. Comparação contra eventos existentes da casa convertida usa a data no fuso de São Paulo e nunca altera o evento oficial.
- O estado de prontidão identifica impedimentos: editorial incerto, início ausente, término ainda exigido pelo modelo, possível duplicidade, evidência/fonte inválida, identidade/endereço insuficiente, perfil não vinculado, casa reivindicada e ID de perfil divergente. Para perfil já vinculado, compara nome, cidade, rua e número de modo conservador; diferenças exigem revisão humana. A tela de Aquisição expõe os motivos em português; não há botão de publicação.
- Duas fontes da mesma identidade que discordam sobre preço ou término deixam conflito material registrado em `dedupeResult` e o candidato em revisão, mesmo que a fonte oficial prevaleça como payload principal. O conflito persiste até existir resolução explícita, pois o armazenamento atual de evidência não retém todos os campos de cada observação.
- Antes de gravar, a transação relê a fonte e o vínculo da casa: bloqueio, perda de elegibilidade ou reivindicação posterior rejeitam o lote com conflito HTTP 409. Teste local confirmou rejeição após bloquear uma das fontes; o lote foi revertido. A rota manual registra o erro na execução.
- Teste transacional local com rollback: 2 candidatos, 2 evidências no registro coincidente, prioridade oficial e ambos em revisão por divergência de horário. Teste concorrente real: dois lotes simultâneos geraram 1 candidato e 2 evidências; os registros foram limpos. Prisma validado e gerado; 13 testes direcionados passaram e build do frontend passou. Não houve commit, envio para `main` ou deploy.
- Fontes com horário foram identificadas, mas **não são elegíveis para um conector automático do piloto**: os [termos do TocaOnde](https://tocaonde.com.br/terms) proíbem extração automatizada de acervo para formar base comercial concorrente; os [termos do Radar de Rolês](https://radarderoles.com.br/termos) proíbem robô para copiar a agenda. Não implementar conectores para essas agendas nem usá-las como fonte automatizada de enriquecimento. Uma [página do Evento ON](https://www.eventoon.com.br/evento/quesito-melodia-na-vila-do-samba-em-sao-paulo-13-11-2026) informa 21h para 13/11 na Vila, mas sua elegibilidade operacional ainda não foi comprovada; não coletar automaticamente até revisão documental/técnica.
- Entre os quatro leads locais, o [site oficial da Praça A](https://www.pracaavilamadalena.com.br/) confirma nome e endereço, e seus [termos](https://www.pracaavilamadalena.com.br/termos-de-uso) foram examinados; a página acessível atualmente mostra programação recorrente e horário de abertura, sem cartões datados de eventos. Ela serve para identidade da casa, não para inferir início de cada evento. Bar do Chagas e Dois-Dois não apresentaram, nesta investigação, agenda oficial pública com datas e horários verificáveis. Não usar horário da casa como início do evento.
- A amostra local ainda requer saneamento de identidade antes de perfil público mínimo: Vila do Samba não tem endereço no lead; Dois-Dois não tem número; Praça A tem `city` com problema de codificação (`SÃ£o Paulo`). Esses dados existentes não foram alterados automaticamente.
- Auditoria inicial do término desconhecido: `Event.endDate` é obrigatório no Prisma e na validação de criação; backend usa o término para recorrência, ordenação/filtro, aviso “Tá rolando” e serviços de notificação; frontend usa `endsAt` para progresso, estado ao vivo, texto de término e exportação ao calendário. Não tornar `endDate` nulo isoladamente. A mudança precisa definir semântica de evento sem término em cada consumidor e testes de regressão; não preencher com duração inventada apresentada como fato.
- O contrato atual guarda `endTime` sem a data correspondente. Para um show que termina depois da meia-noite, a data do término deve vir da fonte ou ser confirmada na curadoria; não assumir silenciosamente que `03:00` significa o dia seguinte durante a publicação automática.
- Próximo avanço: achar uma fonte própria da casa ou página pública de evento com horário comprovado e uso permitido; completar identidade da casa e matching entre leads; planejar `endDate` opcional em todas as telas/consultas; conectar avaliador semântico confiável. Manter publicação desligada.
- A deduplicação agora inclui ocorrências semanais de `Event`, respeitando dia da semana, início/fim da recorrência e exceções, no fuso de São Paulo. Enquanto a expansão atual da timeline usar o fuso do servidor, qualquer ocorrência recorrente na mesma casa/data provoca revisão, mesmo com título/horário diferentes; isso evita uma duplicata automática à custa de mais curadoria. A consulta administrativa mostra a ocorrência e sinaliza truncamento de candidatos/eventos. Consulta SQL validada no PostgreSQL local e teste de ocorrência/exceção passou. Ainda é preciso definir como eventos demonstrativos devem influenciar a decisão final e comparar a expansão com os casos de produção da timeline antes da etapa 5.

### Continuação de 08/11/2026 — contrato de origem da timeline

- Migration aditiva `20261108240000_event_origin_provenance` aplicada apenas no PostgreSQL local. `Event.origin` assume `manual` para registros existentes; `isDemo` continua distinguindo demonstração. Um futuro `automated` exige candidato único, URL e horário observado, com restrição no banco e relação que preserva o candidato. Não há criador de eventos automáticos ativo.
- API pública de eventos informa `origin` (`manual`, `demo`, `automated`) e só expõe URL/data da fonte para `automated`. O fluxo de cadastro manual não aceita origem informada pelo usuário; eventos existentes mantêm seu comportamento. A interface só exibe a nota de fonte pública no card automático e oferece fonte, consulta e correção no detalhe automático. Nenhuma fonte ou rótulo novo aparece em eventos atuais.
- Rotas genéricas de editar/excluir devolvem conflito para eventos automáticos. Na lista gerenciada, a programação encontrada tem rótulo próprio e link de leitura; não oferece Editar, Excluir, 77First nem Impulsionar pelo fluxo da casa. A etapa 6 precisa de ações administrativas próprias com auditoria. `manual` isoladamente **não prova** que um gestor da casa publicou o evento, portanto a interface não coloca selo “publicado pela casa” sem evidência adicional de autoria.
- Após a migration, o banco local contém 13 eventos de demonstração, nenhum automático. Build do frontend e 14 testes direcionados passaram. Um evento automático e uma casa sintéticos foram criados temporariamente: `GET /api/events` e `GET /api/events/:id` devolveram origem e fonte corretas; o banco rejeitou um automático sem proveniência. Todos os registros sintéticos foram apagados. Falta revisão visual desktop/mobile e teste de titularidade após reivindicação.
- Antes da publicação, revisar todos os outros consumidores de `Event` (Radar, Histórico, Pela Hora, 77First, exportações e notificações) para que nenhum deles trate programação encontrada como anúncio confirmado pela casa. A timeline Explorar e o detalhe já diferenciam a origem; a cobertura das demais superfícies ainda não foi verificada.
- Releitura da [agenda oficial da Vila do Samba](https://viladosamba.com.br/agenda-novembro) em 08/11: a seção “Sábados na Vila do Samba” informa Pagode dos Meninos a partir das 22h, e existe cartão datado desse grupo em 14/11. O parser só preenche 22:00 quando seção, nome exato e sábado coincidem. Leitura real confirmou 1 dos 4 candidatos com início; os outros 3 continuam `null`. A fonte permanece sujeita à revisão de elegibilidade e não foi executada via ingestão nem publicada.

## Contrato implementado para consumidores internos

### Continuação de 08/11/2026 — horário de término desconhecido

- Migration `20261108250000_automated_event_optional_end` aplicada somente ao PostgreSQL local. `Event.endDate` agora pode ser `null` exclusivamente em evento `origin=automated` e não recorrente, imposto por `CHECK` no banco. O cadastro manual continua exigindo término pelo schema da API e pelo formulário. Não há publicador automático ativo.
- Um candidato sem `endTime` não é mais bloqueado apenas por isso. Término anterior ou igual ao início, sem data final explícita no contrato, gera `end_date_ambiguous` e exige curadoria; não se pressupõe virada de dia. Todas as demais razões de bloqueio permanecem.
- A API mantém `endsAt: null` e `isLiveNow: false`. Eventos sem término aparecem nas listas públicas apenas antes do início informado. Após o início, não se afirma que ainda estão acontecendo; o detalhe continua acessível por ID. O Explorar exibe “término não informado”, sem barra de progresso. O detalhe não oferece exportação de calendário sem fim conhecido.
- `Pela Hora` recusa com 409 eventos sem fim, pois não pode calcular intervalo para deslocamento; a sugestão automática os exclui. `Tô na Pista` pode recomendar um evento futuro sem fim, mas nunca o chama de ao vivo por falta de evidência. A rota 77First recusa programação automática. Outros consumidores já retornam `null` ou usam somente eventos com fim conhecido; revisar essa semântica novamente ao criar a publicação real.
- Schema Prisma validado e cliente gerado; migration local aplicada; 14 testes direcionados e build frontend passaram. Teste local por HTTP criou evento automático sintético com `endDate=null`, confirmou lista e detalhe com `endsAt=null`, `isLiveNow=false`, e apagou evento, candidato, lead e casa de teste. Não houve commit, push ou deploy.
- Segundo teste por HTTP confirmou que, após o início, o evento sem término sai da lista, mas seu detalhe continua disponível por ID. O banco rejeitou um evento manual com `endDate=null`; os dados sintéticos foram apagados. A ficha pública por ID agora oferece o mesmo payload resumido usado pela timeline para permitir consulta direta após a janela da lista.
- A indicação de fonte pública foi acrescentada ao Radar, à página da casa e à agenda pública do artista; a sugestão push do Tô na Pista recebe prefixo “Fonte pública”. Eventos manuais e demonstrativos não recebem essas indicações.
- Permanecem os bloqueios para publicação real: elegibilidade da fonte oficial, início explícito suficiente, identidade/endereço da casa, provedor editorial, deduplicação final, curadoria administrativa e teste visual/autenticado. Não ativar a publicação automática por esta mudança de schema.

### Continuação de 08/11/2026 — preparação da amostra e medição

- A base local tem 4 oportunidades em Aquisição e, antes desta preparação, nenhuma fonte, candidato ou evento automático; os 13 eventos existentes são demonstrativos. Essa amostra local não deve ser confundida com o cadastro de produção.
- Com base no [endereço publicado pela Vila do Samba](https://www.viladosamba.com.br/agenda-novembro), o lead local da Vila recebeu Rua João Rudge, 340, Casa Verde. O site oficial e sua agenda de novembro foram cadastrados como **fontes pendentes de revisão**; nenhum conector foi executado e nenhuma elegibilidade foi concedida. Os dados anteriores desse lead eram endereço/número/site vazios.
- Com base no [site oficial da Praça A](https://www.pracaavilamadalena.com.br/), o lead local recebeu o site e a correção de `SÃ£o Paulo` para `São Paulo`; a fonte também permanece pendente. A página examinada apresenta programação recorrente, mas não fornece cartões datados adequados a um conector de eventos. Não tratar horário de abertura como início de show.
- O script read-only `npm run garimpeiro:pilot-readiness` foi executado: 4 casas, 4 não reivindicadas, 3 com identidade mínima completa, 0 fontes elegíveis revisadas, 0 candidatos, 13 demos e 0 eventos automáticos. A Vila e a Praça A estão em revisão de fonte; Bar do Chagas e Dois-Dois precisam descobrir fonte elegível. O número do Dois-Dois continua ausente no lead local, apesar de referências externas citarem 711; não foi preenchido sem uma fonte primária da casa.
- A investigação pública encontrou referências de agenda em agregadores para Dois-Dois e Bar do Chagas, mas não comprovou autorização de coleta desses agregadores. TocaOnde e Radar de Rolês continuam excluídos pelas restrições já registradas. Não cadastrar essas páginas como fontes elegíveis nem construir conector para elas.
- Próximo critério de avanço: revisão documentada de acesso e termos de uma fonte oficial com eventos datados, teste autenticado do fluxo administrativo, e avaliação semântica confiável. Até lá, a amostra permanece em preparação e a publicação desligada.
- O leitor de HTML passou a verificar a política `robots.txt` a cada execução, com o mesmo User-Agent identificável, DNS público, HTTPS, limite de tamanho e sem seguir redirecionamentos. Um `robots.txt` ausente (404/410) não é tratado como proibição pelo padrão; qualquer outra resposta inesperada bloqueia a coleta. Regras `Disallow` e `Allow` são interpretadas por `robots-parser`; qualquer `Crawl-delay` positivo bloqueia o piloto até existir agendamento que respeite também o intervalo entre a consulta à política e a página. Dez testes direcionados de fonte/parser e verificação de sintaxe passaram. Não houve coleta real nem mudança do estado pendente das fontes locais.

### Continuação de 08/11/2026 — primeiro garimpo autenticado no localhost

- A conta administrativa abriu Aquisição > Vila do Samba > Fontes públicas. A agenda oficial estava pendente e o botão de coleta desabilitado, conforme o bloqueio previsto. A página da agenda respondeu HTTP 200 via HTTPS, sem autenticação, e `robots.txt` respondeu HTTP 404. Nas páginas oficiais examinadas não foi identificada uma restrição de coleta; isso **não** é uma autorização jurídica geral. A revisão foi salva com justificativa e escopo de consulta manual moderada. O site oficial da casa continua pendente, pois somente a agenda foi avaliada.
- Uma execução pelo botão **Garimpar próximo fim de semana** terminou com estado `succeeded` e 4 candidatos persistidos para 13–15/11/2026: Roda de Samba Quesito Melodia (13/11, início ausente), O Samba Merece Respeito (14/11, início ausente), Pagode dos Meninos (14/11, 22:00) e China Pereira e Samba no Gogó (15/11, início ausente). Cada candidato mostra um link à fonte observada. Nenhum foi publicado.
- O relatório local de prontidão após a execução mostra 4 casas em Aquisição, 1 fonte elegível revisada, 4 candidatos, **0 candidatos prontos**, 13 eventos de demonstração e **0 eventos automáticos**. Todos os 4 candidatos requerem confirmação editorial semântica e um perfil público da casa vinculado; 3 também carecem de início. A coleta funcionou, mas a barreira de publicação permaneceu fechada como projetado.
- Próximo avanço: verificar a experiência de revisão administrativa dos candidatos, conectar uma confirmação editorial verificável, definir criação/vínculo seguro do perfil mínimo e encontrar pelo menos mais uma fonte oficial elegível para uma segunda casa. Não acionar publicação nem remover os mocks até que esses pontos e os critérios das etapas 5–7 sejam concluídos.

### Continuação de 08/11/2026 — revisão editorial e identidade da casa

- A Aquisição exibe em cada candidato o trecho observado, a URL da evidência, a decisão editorial, uma justificativa obrigatória e o vínculo à evidência consultada. Uma rota administrativa registra decisão e ator no candidato/auditoria; não publica. A confirmação positiva exige sinal de gênero no título/gêneros do **evento** e fonte elegível. Conflito explícito ou evento fora do recorte não pode ser confirmado positivamente por essa rota.
- A prontidão para publicar exige domínio de site oficial cadastrado no lead e ao menos uma evidência de agenda/site oficial no mesmo domínio. Outro lead com domínio ou endereço equivalente produz exceção. O número do imóvel não é inferido de um número que faça parte do nome da rua (por exemplo, Rua 25 de Março). Fontes de ingresso e agregadores podem acrescentar evidências, mas não comprovam sozinhos a identidade da casa. O vínculo seguro com um perfil público continua pendente na etapa 5.
- Em teste autenticado no localhost, Pagode dos Meninos foi confirmado editorialmente, com justificativa e evidência. Continuou sem publicação por ausência de perfil público. A segunda coleta manteve 4 candidatos, porém expôs uma perda indevida da decisão editorial: a serialização JSON do preço no PostgreSQL mudou a ordem das chaves e alterou o digest. O digest foi corrigido para ordenar objetos recursivamente; testes de regressão passaram. A revisão foi refeita, e os hashes do payload armazenado, da nova extração e da revisão coincidiram. **Uma terceira coleta real**, após o intervalo mínimo de dez minutos, manteve os mesmos 4 candidatos e preservou a decisão, a justificativa e a evidência de Pagode dos Meninos. Nenhum evento foi publicado.
- O vínculo da evidência foi apertado: a URL observada deve corresponder à URL da fonte revisada (host, caminho e consulta normalizados), não apenas ao host. Alterar a URL **ou o tipo** de uma fonte também reinicia sua elegibilidade. Isso evita que uma página qualquer do mesmo domínio ou uma fonte reclassificada aproveite uma revisão anterior.
- Foram executados 33 testes direcionados de fontes, coleta, editorial, deduplicação, identidade, prontidão e ingestão; todos passaram. O frontend compilou e a revisão foi testada visualmente no desktop. Publicação automática, remoção de mocks e envio à produção continuam desligados.

### Avanço local da etapa 5 — perfil mínimo em rascunho

- O backend ganhou um preparo de perfil via `POST /api/acquisition/leads/:id/prepare-venue-draft`, restrito a administrador. A transação trava a oportunidade, revalida identidade completa, domínio/evidência oficial de candidato revisado, resultado explícito de deduplicação sem correspondência e conflitos com outras oportunidades ou casas. `state` é fornecido pelo administrador; não é inferido da agenda. A criação preserva `convertedVenueId` sem marcar a negociação como fechada e não concede conta criadora, gestor, produtor ou acesso.
- `Venue.creationOrigin = garimpeiro` distingue o cadastro preparado do legado. O perfil nasce `draft`; a API pública de casas exige `published`, e a transição administrativa comum para `published` foi bloqueada para essa origem enquanto a publicação controlada não estiver pronta. A apresentação pública condicional do perfil, quando houver publicação futura, informa que os dados vieram de fontes públicas e que a casa ainda não reivindicou o perfil.
- A avaliação de prontidão passou a exigir `dedupeResult.decision = no_match`; resultado ausente não pode mais passar como seguro. No banco local, apenas Vila do Samba tinha um candidato com revisão editorial, início explícito, evidência oficial elegível e ausência de conflito. Foi criado **somente o perfil rascunho local** dessa oportunidade (`Venue 695f125b-6d23-42fa-9ada-71fd46d85c32`). A oportunidade segue `mapped`; o perfil tem 0 eventos, 0 gestores, 0 produtores e nenhum titular. O detalhe público respondeu 404 e a lista pública não o exibiu.
- Migração local e Prisma Client foram aplicados/gerados; 18 testes dirigidos passaram, frontend compilou, a rota sem autenticação respondeu 401. A geração do Prisma exigiu reiniciar apenas o backend localhost por bloqueio da DLL no Windows. Nenhum evento foi publicado e nenhum mock foi removido.
- **Próxima barreira:** registrar prova verificável de nome/endereço do estabelecimento, revalidar conflito com eventos oficiais no instante da publicação, fechar curadoria/retirada/bloqueio de reimportação e testar reivindicação do perfil. Até isso, a preparação permanece administrativa e a publicação automática fica desligada. `creationOrigin` e a migração devem preceder qualquer rollout do backend em produção.

### Continuação da etapa 5 — identidade comprovada e reivindicação

- Em **Aquisição → Fontes públicas da casa**, a equipe pode verificar nome, rua, número, bairro e cidade na URL de uma fonte oficial com revisão de elegibilidade registrada. O backend guarda o resultado com URL, resumo dos dados conferidos, data e hash da página. A prova vale por sete dias. Mudanças nos dados conferidos, na URL ou na elegibilidade invalidam a prova. Uma nova consulta que encontra divergência invalida o resultado anterior daquela fonte. A preparação de rascunho e o relatório de prontidão usam a mesma regra.
- A [página oficial da Vila do Samba](https://www.viladosamba.com.br/agenda-novembro) confirmou a identidade da casa em 26/12/2026. O rascunho original segue vinculado. O candidato de novembro continua como registro histórico e passou a receber o motivo explícito de início vencido, calculado no fuso de São Paulo.
- O diretório autenticado de reivindicação mostra nome e localização resumida de rascunhos do Garimpeiro vinculados ao Aquisição. O catálogo e o detalhe públicos continuam protegidos pelo estado de visibilidade. O teste HTTP com uma casa de teste confirmou solicitação sem acesso imediato, aprovação no mesmo perfil, sem duplicação, e bloqueio de nova coleta após a ativação do gestor. O controle de visibilidade administrativa exige gestor ativo para liberar esse perfil pelo fluxo comum.
- Com a exigência de assinatura formal ativa, o teste de integração confirmou que a pendência impede o acesso. Após simular a conclusão do envelope, o fluxo real de reconciliação concedeu o acesso uma vez, mantendo o perfil em rascunho. O teste não enviou e-mail nem verificou a entrega do código. Os cadastros temporários foram removidos. Passaram 34 testes dirigidos e a compilação do frontend.
- Publicação automática segue pendente. Antes de ativar, revalidar a duplicidade contra eventos oficiais na transação de publicação, preparar curadoria e retirada com bloqueio de reimportação e validar a timeline com evento futuro de fonte elegível.

### Piloto de 26/12/2026 — publicação e retirada no localhost

- A [agenda oficial de dezembro da Vila do Samba](https://www.viladosamba.com.br/agenda-dezembro) foi registrada e revisada para consulta manual. A execução de 25 a 27/12 guardou quatro candidatos. O evento real **Pagode dos Meninos**, em 26/12 às 22h, passou pela revisão editorial e foi publicado localmente. O término continua desconhecido. O navegador confirmou o cartão em **Explorar**, o link **Ver fonte** e a data da consulta no detalhe.
- A publicação é uma ação administrativa explícita. `GARIMPEIRO_LOCAL_PUBLICATION_ENABLED=true` está no processo local e tem padrão desligado. A rota recusa publicar em produção. A transação valida novamente a fonte, a identidade e a revisão editorial e compara o candidato com a agenda atual antes de gravar. O caso de conflito com evento oficial foi recusado sem alterar o oficial.
- A retirada torna o evento indisponível no catálogo e no endereço direto. O registro conserva origem e proveniência. O bloqueio impediu a reimportação exata e a de uma variação no título e no início, na mesma casa e data. Os registros de teste foram removidos após a verificação. O caso real fica disponível para inspeção. Sem identificador externo estável, uma mudança de data pode exigir nova conferência administrativa.
- O painel apresenta **Retirar da timeline** e **Retirar e bloquear reimportação** na lista de candidatos da casa. Uma retirada simples exige observação posterior para republicar. A coleta de fim de semana considera sexta a domingo no fuso de São Paulo, incluindo o fim de semana em curso.

### Ajuste da prévia do piloto

- A timeline e o detalhe identificam a origem em texto. A URL da evidência fica disponível para curadoria no Aquisição, sem link de saída nas telas públicas do evento. Esta decisão substitui a sugestão anterior de link público para a fonte.
- A arte fornecida em `POST#04.png` foi vinculada apenas ao evento local Pagode dos Meninos. O título fica no corpo do cartão e a etiqueta de região sobre a capa. No detalhe, a ilustração é enquadrada inteira.

### Etapa 6 — filtros e acompanhamento no localhost

- Em **Aquisição → Abrir detalhes da oportunidade → Eventos encontrados**, a lista oferece **Todos**, **Novos**, **Automáticos** e **Exceções**. Novos reúne candidatos sem impedimento além de uma revisão editorial de rotina. Automáticos reúne eventos que já foram publicados, inclusive os retirados ou bloqueados. Exceções reúne candidatos sem publicação com impedimento de dados, fonte, identidade, duplicidade ou classificação. A lista mostra a justificativa editorial e o motivo da última ação de curadoria, quando existir.
- O painel mostra o resultado da última coleta por fonte. Anúncios vistos na página, extrações dentro do período, candidatos distintos salvos e reimportações bloqueadas são contados separadamente. Os dois novos contadores ficam desconhecidos em execuções anteriores à migração. O relatório de prontidão passou a expor totais por casa.
- A recoleta de dezembro na Vila do Samba retornou 23 anúncios na página, 4 candidatos extraídos e 4 registros processados, sem reimportação bloqueada nessa execução. O histórico acumulado tinha 8 candidatos: 1 publicado e 7 exceções, em apenas 1 das 4 casas cadastradas no banco local. A API foi conferida com páginas de dois itens. Os três filtros e a última execução foram conferidos na prévia.

### Condições para liberar o Garimpeiro em produção

1. Fechar o piloto local em 2–3 casas. Revisar fontes elegíveis que publiquem data e início explícitos e comparar uma janela de fim de semana com evidência independente. Medir precisão, duplicidade, cobertura, correções e custo. Antes de medir a amostra, as metas são critérios de aceite, não resultados.
2. Fechar a manutenção da agenda. Validar correções de data e cancelamentos explícitos e o bloqueio quando o evento reaparece com outra data ou fonte sem identificador estável. Validar publicação concorrente com edições oficiais e reivindicação, sem sobrepor registros da casa.
3. Preparar o piloto controlado em produção após aprovação. A rota atual bloqueia publicação em produção. A configuração de produção deve nascer desligada, limitar o piloto às casas aprovadas e ter migração, desativação e procedimento de retirada conferidos em homologação. As ilustrações definitivas precisam estar em mídia acessível pela produção.
4. Antes de executar sem supervisão, integrar a classificação semântica prevista, agendamento, alertas de fonte e registro de custo. MCP é adaptador posterior. A retirada da programação demonstrativa depende da cobertura real após a estabilização.

### Período do garimpo manual

- Na aba **Garimpeiro**, **Garimpar eventos** consulta 7, 15 ou 30 dias, incluindo hoje no fuso de São Paulo. O período personalizado aceita até 90 dias.
- A coleta por oportunidade divide o intervalo por mês. Consulta as agendas mensais cadastradas e elegíveis do conector da Vila do Samba e confere o mês e o ano apresentados por cada página. Se uma agenda estiver ausente, indisponível ou fora do período, o resultado mostra o trecho pendente. Cada trecho consultado indica o número de eventos extraídos e a data do último anúncio encontrado no intervalo, quando disponível.
- **Fim de semana**, em **Eventos encontrados**, filtra os candidatos salvos de sexta a domingo dentro do período em exibição. Alterar o filtro ou limpar o período consulta somente os registros já salvos. As fontes gerais e o agendamento seguem como etapas posteriores.

### Aba administrativa Garimpeiro

1. Criar **Garimpeiro** no mesmo nível de **Aquisição**, com as mesmas permissões administrativas das rotas de curadoria. Aquisição concentra o funil comercial. Garimpeiro concentra as fontes por casa, as artes padrão, a coleta e a fila editorial. As duas abas usam as mesmas oportunidades, sem duplicar casas ou evidências.
2. No Dev, oferecer uma coleta em lote por período, usando as agendas mensais cadastradas e elegíveis das casas com conector disponível e sem gestão oficial. Registrar o andamento e a cobertura por casa e mês, conservar resultados parciais e permitir voltar à aba durante a execução. Uma nova rodada reutiliza a deduplicação e os intervalos de consulta por fonte.
3. Exibir uma fila central paginada com casa, data, horário, fontes, evidências e pendências. Permitir filtros por casa, período, fim de semana e situação editorial. Reutilizar os controles de revisão e de publicação de teste, que dependem das validações do backend e da configuração local.
4. Em etapa posterior, acrescentar o catálogo de fontes gerais aprovadas, testar outra casa e validar em homologação a publicação controlada, a retirada e o bloqueio de reimportação. Agendamento recorrente e liberação em produção dependem dessas validações.

Validação no localhost: a rodada de 25/12/2026 a 03/01/2027 processou cinco candidatos da agenda de dezembro da Vila do Samba e registrou a pendência de janeiro. O navegador recuperou a rodada ao retornar à aba e exibiu a fila central com o filtro de fim de semana. A execução em segundo plano desta etapa usa o processo da API. Se ele for interrompido, os resultados já registrados ficam disponíveis e a rodada pode ser iniciada novamente após o prazo de detecção da interrupção.

### Rodada unificada de fontes

**Prioridade editorial.** Onde Tem Pagode e Samba Cidade têm prioridade na fila e podem aprovar editorialmente eventos compatíveis pela origem da evidência. Decisões humanas vigentes e sinais explícitos de conflito ou gênero fora do recorte prevalecem. A regra alcança os candidatos já salvos. A publicação continua exigindo fonte ativa, local verificado, início válido e deduplicação. Samba Cidade aguarda uma integração permitida.

**Descoberta independente de Aquisição.** Anúncios com local identificável entram na fila mesmo sem oportunidade comercial. O banco reutiliza a entidade de vínculo com uma chave de descoberta e exclui esses locais da carteira e dos indicadores de Aquisição. Quando o anúncio omite o bairro, a descoberta fica específica daquele anúncio até a revisão, para evitar juntar unidades homônimas.

A curadoria confirma endereço, bairro e região e registra a página pública consultada. O backend usa um cadastro existente compatível ou cria um perfil mínimo em rascunho, sem gestor. Ambiguidade, possível duplicidade ou gestão oficial bloqueiam essa ação. A publicação de teste continua separada da aprovação editorial e confere fonte ativa, horário futuro e duplicidade antes de exibir o evento.

Na nova validação local, os 91 anúncios do Onde Tem Pagode entraram na fila, associados a 62 locais de descoberta. Um cenário isolado confirmou publicação na API pública com arte do rodízio e bloqueio quando já havia evento oficial correspondente. A fonte geral voltou ao estado anterior ao término do teste.

- O comando **Garimpar eventos** inclui agendas elegíveis por casa e conectores gerais ativos. Cada conector geral lê sua página uma vez por rodada. A ativação administrativa é registrada no catálogo com justificativa e passa a valer para as próximas rodadas.
- O primeiro adaptador geral lê a página de São Paulo do [Onde Tem Pagode](https://ondetempagode.com.br/cidade/sao-paulo). A consulta respeita o [robots.txt](https://ondetempagode.com.br/robots.txt) e usa somente os cartões da página. Horário de abertura e horário de show são tratados separadamente. Os eventos com casa identificada de forma inequívoca entram na fila com evidência e passam pelo mesmo serviço de deduplicação. A rodada informa as ocorrências sem vínculo e exclui casas já geridas oficialmente. A revisão de uso fica registrada antes de ativar a fonte.
- O [Bar ao Vivo](https://baraovivo.com.br/agenda/sp/) respondeu com HTTP 200 na agenda e HTTP 302 em robots.txt, com destino à página inicial do site. A agenda examinada não anuncia feed ou API. O catálogo mostra o [contato oficial](https://baraovivo.com.br/contato/) para solicitar um feed, uma API ou a indicação de uma rota permitida, com escopo de uso e frequência. Após validar esse acesso, o conector poderá entrar na rodada única. VaiDançar, Evento ON e Samba Cidade ficam como referências enquanto estiverem sem acesso operacional ou conector validado. TocaOnde e Radar de Rolês ficam fora pelas restrições registradas. Sympla e Zig ficam fora do piloto.
- A rodada guarda resultados parciais por casa ou fonte. A publicação continua sujeita às regras atuais e aos controles próprios da timeline.
- Validação no localhost para 25/12/2026 a 03/01/2027: um clique executou a coleta da Vila do Samba e do Onde Tem Pagode. A agenda oficial processou cinco candidatos e registrou janeiro sem fonte elegível. A agenda geral retornou 91 anúncios sem vínculo inequívoco com as quatro oportunidades locais. Um teste separado com a Toca da Capivara, cadastrada temporariamente, guardou um candidato com evidência e confirmou que rodar de novo não cria duplicata. A ativação temporária e a oportunidade de teste foram removidas.

### Artes padrão para eventos de fonte pública

- Em **Aquisição → Artes padrão de eventos públicos**, o administrador pode enviar várias artes, conferir as miniaturas e ativar ou desativar cada uma. O banco guarda a URL, o estado e o controle de uso. O upload aceita JPG, PNG e WebP de até 5 MB por arquivo, converte para WebP e guarda os arquivos no localhost durante o desenvolvimento ou no Cloudflare R2 em produção. Para a capa da timeline, o tamanho recomendado é 1080 × 1350 px (4:5).
- Ao publicar um evento garimpado sem arte, o backend sorteia uma imagem ativa ainda não usada na rodada e grava a URL em `Event.posterImageUrl` na mesma transação. As artes mais recentes ficam para o fim da rodada seguinte, conforme a quantidade disponível. Uma arte nova pode entrar na rodada em andamento. Desativar uma imagem preserva a capa dos eventos já publicados. Se a biblioteca estiver vazia, o evento usa a capa em degradê.
- O cadastro de artes e a publicação estão sujeitos a controles separados. A rota de publicação do Garimpeiro continua restrita ao localhost com `GARIMPEIRO_LOCAL_PUBLICATION_ENABLED=true`.

#### Importação do acervo para o Cloudflare R2

1. Usar a pasta **Acervo de Imagens Eventos Padrão** como origem dos arquivos. No inventário inicial, os 23 PNGs passam pelo conversor atual e produzem 23 WebPs distintos, de 67,7 MB para 5,7 MB no total. O acervo contém a mesma imagem hoje vinculada ao Pagode dos Meninos no localhost, com o nome **Trio Alegre em Festa Aquarelada**.
2. Em homologação com R2, enviar primeiro duas ou três artes pelo painel **Aquisição → Artes padrão de eventos públicos**. Conferir a URL HTTPS, o tipo `image/webp`, a miniatura e o enquadramento 4:5 na timeline em desktop e mobile. O conversor respeita a proporção original e a timeline preenche a capa com recorte central. Conferir especialmente as imagens 2:3 e as mais próximas do quadrado.
3. O acervo inicial é carregado por migração, que cadastra as URLs HTTPS do lote validado no R2. O checksum identifica cada arquivo e evita registrar cópias. Novas artes entram pelo painel, que converte os originais e, em produção, grava os WebPs em `events/garimpeiro-posters/`. O painel pausa e retoma o envio ao atingir o limite de 20 uploads por minuto.
4. Conferir a contagem no painel e usar eventos de teste para verificar que as capas sorteadas são entregues pelo R2 e permanecem ao recarregar a timeline. A migração disponibiliza o acervo mesmo com a publicação do Garimpeiro bloqueada em produção. A liberação da publicação segue as condições do piloto acima. Para tirar uma arte do rodízio depois, desativá-la no painel e preservar o arquivo usado por eventos já publicados.

### Piloto local em três casas — fim de semana de 25 a 27/12/2026

Janela de sexta a domingo, no fuso de São Paulo. Comparação de programação anunciada com o que o coletor extraiu. A conferência não comprova realização presencial nem mede ausência de eventos quando não existe agenda datada. Páginas de terceiros serviram somente para comparação pontual, sem ingestão.

| Casa de Aquisição | Referência e acesso | Resultado |
| --- | --- | --- |
| Vila do Samba, Casa Verde | [Agenda oficial de dezembro](https://www.viladosamba.com.br/agenda-dezembro). Página pública HTTPS, leitura pelo coletor disponível, `robots.txt` HTTP 404. [Conferência externa de sábado](https://ondetempagode.com.br/evento/feijoada-e-pagode-na-vila-do-samba-26-dezembro) e [domingo](https://ondetempagode.com.br/evento/domingo-na-vila-do-samba-27-dezembro). As referências externas remetem à agenda da casa. | Três atrações com título e dia conciliados. Uma apresentou início explícito. A coleta anterior também trouxe um aviso de fechamento, classificado como fora do recorte e preservado para auditoria. |
| Praça A, Vila Madalena | [Site oficial](https://www.pracaavilamadalena.com.br/), [termos](https://www.pracaavilamadalena.com.br/termos-de-uso) e [referência externa](https://www.baressp.com.br/bares/praca-a). A página é pública e anuncia uma grade semanal, mas não confirmou edições datadas no fim de semana de Natal. Os termos restringem coleta massiva e reutilização comercial. | Fonte registrada como não elegível para este piloto. Nenhum candidato. Resultado inconclusivo sobre a agenda de 25–27/12. |
| Dois-Dois, Campos Elíseos | [Perfil da casa](https://www.instagram.com/doisdois.sp/) sem acesso de coleta verificável. [Histórico externo](https://tocaonde.com.br/venues/118447-dois-dois-sao-paulo) traz datas anteriores, mas não confirmou 25–27/12 para essa casa. | Perfil registrado como referência não elegível para o coletor. Nenhum candidato. *Pagode da 27* e *Samba da Treze* aparecem na timeline local dessa janela com `isDemo=true` e ficaram fora da comparação. |

| Vila do Samba | Agenda conferida | Resultado do coletor após a correção |
| --- | --- | --- |
| 25/12 — aviso de fechamento | Sexta de Natal sem evento na agenda da casa. | Ignorado em novas coletas. Registro antigo revisado como fora do recorte. |
| 26/12 — O Samba Merece Respeito | Atração da feijoada. A agenda informa abertura da casa e início da venda às 14h. | Título e data corretos. Início da apresentação não confirmado. |
| 26/12 — Pagode dos Meninos | A apresentação está indicada para as 22h. | Título, data e início conferem. É o evento real que já estava publicado no localhost. |
| 27/12 — Samba no Gogó e Vila Carolina | Atrações confirmadas no anúncio. As 17h se referem à entrada gratuita. | Título e data corretos. Horário de cada apresentação não confirmado. |

- Resultado da primeira rodada: uma casa com coleta comparável em três avaliadas. Antes da correção, três atrações e um aviso entre quatro registros extraídos na janela. Após a correção, três atrações entre três candidatos nessa fonte, um com início explícito, dois pendentes e nenhuma publicação nova. Isso é reconciliação da amostra, não valida as metas de precisão, cobertura ou autonomia. O site oficial e as referências externas agrupam as duas atrações de sábado de maneiras diferentes, então a unidade de comparação neste teste é a atração anunciada.
- A próxima rodada precisa de pelo menos mais uma casa com agenda pública datada e elegível. Para Praça A e Dois-Dois, a alternativa é localizar uma agenda oficial ou página de organizador elegível para outro fim de semana. Horário de abertura, grade genérica e eventos demonstrativos não entram como evidência.

As rotas abaixo são administrativas e exigem login com papel `admin`. Elas não constituem um MCP público. O futuro plugin e o worker devem usar o mesmo serviço de ingestão e as mesmas regras de validação.

| Método e rota | Uso atual |
| --- | --- |
| `GET /acquisition/monitoring/venues` | Paginar todos os leads e suas fontes, inclusive sem fonte; mostra `claimStatus`. |
| `GET /acquisition/existing-events?leadId=...&date=YYYY-MM-DD` | Consultar candidatos e eventos existentes da casa convertida no dia de São Paulo. |
| `POST /acquisition/event-candidates` | Enviar até 30 candidatos validados, sem publicação. |
| `GET /acquisition/event-candidates?leadId=...` | Consultar estado editorial e múltiplas evidências. |
| `PATCH /acquisition/event-candidates/:id/editorial-review` | Registrar revisão humana com justificativa e evidência; jamais publicar. |
| `POST /acquisition/event-sources/:sourceId/run-manual` | Consultar manualmente a agenda oficial suportada para a próxima sexta a domingo e armazenar candidatos; sem publicação. |

Exemplo mínimo de item em `events[]` para a ingestão (IDs reais devem vir do Aquisição e do catálogo de fontes):

```json
{
  "leadId": "uuid-do-lead",
  "venueId": null,
  "sourceId": "uuid-da-fonte",
  "externalEventId": null,
  "title": "Roda de Samba",
  "artists": [],
  "date": "2026-11-14",
  "startTime": null,
  "endTime": null,
  "genres": [],
  "price": { "type": "unknown", "min": null, "max": null, "currency": "BRL" },
  "ticketUrl": null,
  "sourceUrl": "https://www.viladosamba.com.br/agenda-novembro",
  "sourceType": "official_agenda",
  "observedAt": "2026-11-08T18:00:00-03:00",
  "confidence": 0.7,
  "evidence": ["A agenda oficial informa título e data."],
  "missingFields": ["startTime", "endTime", "artists", "price"]
}
```

Uma avaliação semântica pode ser enviada em `semanticAssessment` com `decision`, `confidence`, `provider`, `reason` e índices de `evidence`. Ela é validada estruturalmente, mas não dá permissão para publicar. Quando ausente, um sinal positivo explícito permanece `uncertain`; conflito de gêneros também permanece `uncertain`. Uma fonte exige registro de elegibilidade e justificativa antes de aceitar candidatos.

## Pendências que impedem ligar publicação automática

Os itens abaixo registram o diagnóstico inicial de 08/11. A atualização de 27/12 registra a nova regra para horários e o teste da fila local.

1. O primeiro conector encontrou início explícito para apenas 1 dos 4 anúncios do próximo fim de semana; os outros 3 permanecem sem início e em exceção. Não usar horário de abertura da casa como substituto.
2. No banco local, apenas Vila do Samba coincide com a amostra do chat. A identidade já foi conferida na fonte oficial e o rascunho está vinculado por `convertedVenueId`. As oito capturas citadas no chat não estão anexadas a esta tarefa.
3. Falta deduplicação aproximada contra eventos oficiais, decisão de prioridade entre fontes, tratamento de atualizações/cancelamentos e bloqueio de reimportação.
4. Falta provedor semântico real. O schema aceita avaliação estruturada, mas nenhuma IA está conectada ao servidor.
5. O término desconhecido já tem suporte no modelo, API e interfaces principais. Ainda falta a revisão visual autenticada e a política de atualização/cancelamento antes de publicar eventos reais.
6. Faltam curadoria administrativa pós-publicação e teste de ponta a ponta autenticado. A identificação de origem existe no Explorar e detalhe; as demais superfícies precisam de revisão editorial. Até lá, o fluxo novo só armazena candidatos.

## Publicação local com data e horário a confirmar — 27/12/2026

- A data confirmada é suficiente para a publicação individual ou em lote quando o candidato atende às verificações de fonte, local, recorte editorial e duplicidade. O horário de abertura da casa segue separado do início do show.
- A operação guarda a data no fuso de São Paulo e usa `startTimeKnown=false` quando o início está ausente. A timeline exibe «Horário a confirmar» pelo dia inteiro. Lembretes, indicações de evento ao vivo e roteiros por horário dependem de um início conhecido.
- Se a data do término for ambígua, o horário fica na evidência de origem e a publicação omite o término.
- O primeiro lote revisado de 27/12/2026 a 09/01/2027 publicou 69 eventos no localhost. Em 27 registros o início estava ausente. A repetição do lote publicou zero eventos adicionais. Os locais foram conferidos em fontes públicas, e três registros da Vila do Samba foram aprovados com a agenda oficial como evidência.
- Anúncios que identificam a unidade explicitamente podem reaproveitar o endereço já confirmado mesmo quando o bairro vem vazio. Os registros locais repetidos de Bar Brahma Paulista, Boteco Boa Praça Paulista e Eu Tu Eles Paulista foram vinculados a uma unidade por estabelecimento, com as evidências preservadas.
- A publicação segue habilitada para homologação local. A casa com acesso aprovado pode cadastrar sua programação oficial na gestão de agenda. A edição direta dos cards garimpados segue na curadoria administrativa.

## Liberação em produção

- A publicação administrativa em produção usa `GARIMPEIRO_PUBLICATION_ENABLED=true` no backend. Em desenvolvimento, a chave é `GARIMPEIRO_LOCAL_PUBLICATION_ENABLED=true`. O backend inicia com publicação desligada se a chave correspondente estiver ausente.
- Conferir o deploy e `/health/ready` após as migrações. Em Garimpeiro, conferir as fontes gerais aprovadas, garimpar o período, confirmar o local dos candidatos que precisam de revisão e usar **Publicar elegíveis na timeline**. Verificar os eventos na página pública e conferir o histórico de auditoria.
- A fila de cada ambiente usa sua própria base. A cobertura de produção deve ser conferida na coleta e publicação daquele ambiente. A variável pode ser desligada para suspender novas publicações. Eventos publicados podem ser retirados no painel de Garimpeiro, com opção de bloquear a reimportação.

## Desativação dos eventos demonstrativos

- No backend do Render, configure `DEMO_EVENTS_ENABLED=false` e faça o deploy. A configuração oculta apenas registros marcados com `isDemo=true` nas agendas públicas e impede a renovação de suas datas na inicialização, pelo agendador e pelo comando manual. A produção também deixa de recorrer aos eventos fictícios do frontend durante falhas da API.
- Confira em `/api/events?scope=public` que os eventos de origem `demo` sumiram e compare os IDs dos eventos oficiais (`manual`) e garimpados (`automated`) de antes e depois. Confira também um link direto de evento demonstrativo e a timeline.
- Os registros demonstrativos ficam no banco. Para reativar agenda e atualização de datas, altere a chave para `true` e faça um novo deploy. O localhost pode manter sua própria configuração.
