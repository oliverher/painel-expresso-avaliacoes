# Painel Executivo de Monitoramento das Avaliações no EXPRESSO

Capa com 6 canais (Vapt Vupt, Balcão, Portal Web, Web logado, App, WhatsApp), painel completo por canal
(filtros, indicadores, gráficos, pontos de melhoria/destaque, desempenho por unidade/serviço, registros
diários, comentários com sentimento), comparativo entre canais e página "Entenda o NPS".

## Atualizar os dados
1. Coloque as planilhas do mês em `entrada/` (mesmos formatos de novembro/2026). O nome do arquivo
   identifica o canal: `Bruto - Vapt Vupt…`, `Bruto - Balcão…`, `Bruto - Canais Digitais…`,
   `Bruto - Portal Web…` (avaliações) e `Vapt Vupt - atendimentos…`, `Balcão - atendimentos…`,
   `Canais digitais - atendimentos…`, `Portal Web - acessos…` (volumes).
   Opcional: planilha com a aba "relatório de Serviços" (ID, nome, órgão) para preencher os órgãos.
2. `npm run dados` — período e canal são detectados automaticamente; o histórico é ACRESCENTADO
   (nada é substituído nem duplicado) e a validação é impressa no terminal.
3. `npm run build` (ou `npm run dev` para testar).

## Regras aplicadas (prompt de tratamento)
- Vapt Vupt/Balcão: linhas sem unidade são descartadas; nome da unidade vem do relatório de atendimentos;
  só contam linhas com nota (J = atendimento, U = serviço); critérios marcados com "X"; coluna T ignorada.
- Canais Digitais: canal pela coluna AJ (WEB e Web agrupados; sem canal descartado); linhas sem nota na
  pergunta 2 (coluna W) não contam como avaliação.
- Comentário válido = qualquer texto não vazio. Sentimento pelo significado do texto; a nota (9–10 positivo,
  7–8 neutro, 0–6 negativo) só desempata (`scripts/sentimento.mjs`).
- NPS = % promotores (9–10) − % detratores (0–6); zonas: <50 Em Aperfeiçoamento, 50–74,99 Qualidade, ≥75 Excelência.
- Taxa de avaliação = avaliações válidas ÷ atendimentos/acessos, só para meses completos dentro do período.
