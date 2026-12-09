# Painel Executivo de Monitoramento das Avaliações no EXPRESSO

Painel público com os indicadores de avaliação de 6 canais: **Vapt Vupt, Balcão, Portal Web, Web (ambiente logado), App e WhatsApp**
(NPS, notas, critérios, comentários, volume e taxa de avaliação, comparativo entre canais, exportações em Excel/HTML/PDF).

Stack: React + Vite · Supabase (dados, regras e Edge Function) · Vercel (publicação).

## Atualizar os dados (periodicamente)
1. Abra o painel em **Configurações** e entre com um e-mail autorizado e a senha comum.
   (No primeiro acesso do administrador: **Primeiro acesso** → defina a senha.)
2. Em **Enviar planilhas**, selecione os `.xlsx` do período. O nome do arquivo identifica o tipo:
   `Bruto - Vapt Vupt…`, `Bruto - Balcão…`, `Bruto - Canais Digitais…`, `Bruto - Portal Web…` (avaliações);
   `Vapt Vupt - atendimentos…`, `Balcão - atendimentos…`, `Canais digitais - atendimentos…`, `Portal Web - acessos…` (volumes);
   e, opcionalmente, a planilha **relatório de Serviços** (órgão de cada serviço).
3. Clique em **Tratar planilhas**, confira o relatório (avisos com `!` ou `⚠`) e clique em **Gravar no painel**.

Canal e mês são detectados automaticamente. A gravação **só acrescenta**: reenviar um arquivo não duplica nada e o histórico é preservado.

## Desenvolvimento
```
npm install
npm run dev        # http://localhost:5173
npm run build
npm run testar     # trata as planilhas da pasta entrada/ (fora do Git) e mostra os totais
```

A URL e a chave pública (anon) do Supabase estão em `src/lib/config.js` (ou `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
Detalhes de arquitetura e regras do projeto: `CLAUDE.md`.

## Privacidade
Este repositório é público. Planilhas, comentários e dados de cidadãos **nunca** vão para o Git; ficam apenas no Supabase.
