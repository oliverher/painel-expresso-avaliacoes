# Painel Executivo de Monitoramento das Avaliações no EXPRESSO

Painel público (React + Vite, JavaScript) com 6 canais: Vapt Vupt, Balcão, Portal Web, Web (ambiente logado), App e WhatsApp.
Cópia da arquitetura do painel de monitoramento do WhatsApp: Supabase (dados e regras), Vercel (publicação), GitHub (código).

## Como os dados entram
1. Alguém autorizado abre `#/configuracoes`, entra com e-mail autorizado + senha comum e envia as planilhas `.xlsx` do mês.
2. `src/lib/importar.js` trata as planilhas **no navegador** (regras do prompt de tratamento: colunas, notas, critérios, comentário, canal, unidade) e `src/lib/sentimento.js` classifica os comentários com o dicionário da tabela `dicionario_sentimento`.
3. O navegador envia lotes à Edge Function `config-api` (`supabase/functions/config-api`), que chama `config_importar` (SQL, `security definer`). Gravação **só acrescenta**: `unique (canal, id_resposta)` + `ON CONFLICT DO NOTHING`; reenviar o mesmo arquivo não duplica.
4. O painel lê só pelas funções públicas `painel_meta`, `painel_avaliacoes(canal)` e `painel_comentarios(canal)` (retornam jsonb; as tabelas não têm leitura pública, exceto os termos ativos do dicionário).

## Regras que não podem ser quebradas
- **Nunca** versionar planilhas, `dados.json`, comentários de cidadãos, `.env` ou a chave `service_role`. O repositório é público. (`.gitignore` já cobre `entrada/`, `*.xlsx`, `src/data/dados.json`.)
- A chave `anon` em `src/lib/config.js` é pública por desenho. A senha comum é definida pelo administrador no primeiro acesso; não está em nenhum arquivo.
- Não ler CPF/nome/IP das planilhas brutas; o tratamento só usa as colunas listadas em `importar.js` (`CFG`).
- Sentimento: o texto prevalece; a nota (9–10 positivo, 7–8 neutro, 0–6 negativo) só desempata texto ambíguo/insuficiente. NPS = %promotores(9–10) − %detratores(0–6); zonas: <50 Em Aperfeiçoamento, 50–74,99 Qualidade, ≥75 Excelência.

## Banco (Supabase, região São Paulo)
- Migrações em `supabase/migrations/` (ordem numérica). Ao alterar o banco, crie uma nova migração **e** aplique no projeto.
- Alterou a Edge Function? Reimplante `config-api` no painel do Supabase (verificação de JWT desligada: a função faz a própria autenticação).

## Publicação
- Push em `main` publica na Vercel (produção). `npm run build` precisa passar antes.
- Teste do tratamento com planilhas locais: `npm run testar` (usa a pasta `entrada/`, que fica fora do Git).

## Pendências conhecidas
- Telas de aprovação do dicionário e de revisão manual de sentimento (a Edge Function e o SQL já existem).
- Histórico do WhatsApp anterior a nov/2026; conferir unidades com correspondência aproximada nos relatórios de importação.
