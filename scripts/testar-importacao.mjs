// Teste local do tratamento: node scripts/testar-importacao.mjs [pasta]  (planilhas ficam fora do Git)
import fs from 'node:fs';
import path from 'node:path';
import { processar } from '../src/lib/importar.js';
import { montarDicionario } from '../src/lib/sentimento.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../src/lib/config.js';

const pasta = path.resolve(process.argv[2] || 'entrada');
const r = await fetch(`${SUPABASE_URL}/rest/v1/dicionario_sentimento?select=lista,padrao,flags&situacao=eq.ativo&order=ordem.asc&limit=5000`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } });
const linhas = await r.json();
const { dicionario, invalidos } = montarDicionario(linhas);
console.log('dicionário:', linhas.length, 'termos,', invalidos, 'inválidos');
const arquivos = fs.readdirSync(pasta).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$')).map((f) => ({ nome: f, dados: fs.readFileSync(path.join(pasta, f)) }));
const t0 = Date.now();
const out = await processar(arquivos, { unidades: {}, dicionario });
console.log(out.log.join('\n'));
const p = out.payload;
const porCanal = {};
for (const a of p.avaliacoes) (porCanal[a.canal] ||= { n: 0, val: 0, com: 0 }, porCanal[a.canal].n++, a.valida && porCanal[a.canal].val++, a.comentario && porCanal[a.canal].com++);
console.log(porCanal, 'total', p.avaliacoes.length, 'volumes', p.volumes.length, 'portal', p.portal.length, 'unidades', p.unidades.length, 'servicos', p.servicos.length, 'criterios', p.criterios.length, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('bytes ~', JSON.stringify(p).length);
