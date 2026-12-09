// Tratamento das planilhas do Painel EXPRESSO.
// Uso: node scripts/processar.mjs [pasta-de-entrada]   (padrão: ./entrada)
// - Identifica canal e período automaticamente a partir dos arquivos.
// - ACRESCENTA ao histórico em src/data/dados.json (não substitui nem duplica).
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { classificar } from './sentimento.mjs';

const ENTRADA = path.resolve(process.argv[2] || 'entrada');
const SAIDA = path.resolve('src/data/dados.json');

const sem = (s) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const num = (v) => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const nota = (v) => {
  if (v == null || String(v).trim() === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 10 ? Math.round(n) : null;
};
const marcado = (v) => v != null && String(v).trim().toLowerCase() === 'x';
const comentarioValido = (v) => v != null && String(v).trim() !== '';
const MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const ultimoDia = (y, m) => new Date(y, m, 0).getDate();

function dataISO(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 10);
  }
  const m = String(v).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const b = String(v).match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return b ? `${b[3]}-${b[2]}-${b[1]}` : null;
}

const lerPlanilha = (arq, aba) => {
  const wb = XLSX.readFile(arq);
  const nome = aba ? wb.SheetNames.find((n) => aba.test(n)) : wb.SheetNames[0];
  if (!nome) return null;
  return XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: null, raw: true });
};

// ---------- estado (histórico) ----------
let D = {
  versao: 1,
  geradoEm: null,
  unidades: { vaptvupt: [], balcao: [] },
  servicos: [], // { nome, orgao, ids[] }
  criterios: [],
  periodos: [],
  volumes: [],
  portal: [],
  avaliacoes: [],
  log: [],
};
if (fs.existsSync(SAIDA)) D = { ...D, ...JSON.parse(fs.readFileSync(SAIDA, 'utf8')) };
const log = [];
const aviso = (m) => {
  log.push(m);
  console.log(m);
};

const vistos = new Set(D.avaliacoes.map((r) => `${r.c}:${r.i}`));
const critIdx = new Map(D.criterios.map((c, i) => [`${c.canal}|${c.nivel}|${c.grupo}|${c.rotulo}`, i]));
const servIdx = new Map(D.servicos.map((s, i) => [sem(s.nome), i]));
const chavesVol = new Set(D.volumes.map((v) => `${v.canal}|${v.mes}|${v.u ?? ''}|${v.s ?? ''}`));
const chavesPeriodo = new Set(D.periodos.map((p) => `${p.canal}|${p.mes}`));

function servico(nome, id) {
  const n = limpa(nome);
  if (!n) return -1;
  const k = sem(n);
  if (!servIdx.has(k)) {
    servIdx.set(k, D.servicos.length);
    D.servicos.push({ nome: n, orgao: null, ids: [] });
  }
  const i = servIdx.get(k);
  if (id != null && !D.servicos[i].ids.includes(String(id))) D.servicos[i].ids.push(String(id));
  return i;
}
function unidadeIdx(canal, nome) {
  const lista = D.unidades[canal];
  let i = lista.indexOf(nome);
  if (i < 0) {
    lista.push(nome);
    i = lista.length - 1;
  }
  return i;
}
function registraPeriodo(canal, ini, fim) {
  const [y, m] = ini.split('-');
  const mes = `${y}-${m}`;
  const k = `${canal}|${mes}`;
  if (!chavesPeriodo.has(k)) {
    chavesPeriodo.add(k);
    D.periodos.push({ canal, mes, ini, fim });
  }
  return mes;
}

// ---------- arquivos ----------
const arquivos = fs.readdirSync(ENTRADA).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$'));
const tipo = (f) => {
  const n = sem(f);
  const bruto = n.startsWith('bruto');
  if (bruto && n.includes('vaptvupt')) return ['bruto', 'vaptvupt'];
  if (bruto && n.includes('balcao')) return ['bruto', 'balcao'];
  if (bruto && n.includes('canaisdigitais')) return ['bruto', 'digitais'];
  if (bruto && n.includes('portalweb')) return ['bruto', 'portal'];
  if (n.includes('orgao') || n.includes('relatoriodeservicos')) return ['orgaos', null];
  if (n.includes('vaptvupt')) return ['vol', 'vaptvupt'];
  if (n.includes('balcao')) return ['vol', 'balcao'];
  if (n.includes('canaisdigitais')) return ['vol', 'digitais'];
  if (n.includes('portalweb')) return ['vol', 'portal'];
  return [null, null];
};

// ---------- volumes de atendimento ----------
function periodoRelatorio(linhas) {
  const textos = linhas.map((r) => r.map((c) => String(c ?? '')).join(' '));
  for (const texto of textos) {
    const b = [...texto.matchAll(/(\d{1,2}) de ([a-zç]+) de (\d{4})/gi)];
    if (b.length >= 2 && MESES[sem(b[0][2])] && MESES[sem(b[1][2])]) {
      const m1 = MESES[sem(b[0][2])];
      const m2 = MESES[sem(b[1][2])];
      const ini = iso(b[0][3], m1, Number(b[0][1]));
      // "está antes de <data>" => fim = véspera
      const fimD = new Date(Date.UTC(Number(b[1][3]), m2 - 1, Number(b[1][1]) - 1));
      return { ini, fim: fimD.toISOString().slice(0, 10) };
    }
  }
  for (const texto of textos.slice(0, 15)) {
    const a = texto.match(/(\d{2})\/(\d{2})\/(\d{4})\s*(?:à|a|-)\s*(\d{2})\/(\d{2})\/(\d{4})/);
    if (a) return { ini: iso(a[3], a[2], a[1]), fim: iso(a[6], a[5], a[4]) };
  }
  return null;
}

function volumeUnidades(arq, canal) {
  const L = lerPlanilha(arq);
  const per = periodoRelatorio(L);
  if (!per) return aviso(`! ${path.basename(arq)}: período não identificado`);
  const mes = registraPeriodo(canal, per.ini, per.fim);
  const h = L.findIndex((r) => r[0] === 'Unidade' && /Senhas Emitidas/i.test(r[1] ?? ''));
  let novos = 0;
  for (let i = h + 1; i < L.length; i++) {
    const r = L[i];
    if (!r[0] || /^total/i.test(String(r[0]))) break;
    const u = unidadeIdx(canal, limpa(r[0]));
    const k = `${canal}|${mes}|${u}|`;
    if (chavesVol.has(k)) continue;
    chavesVol.add(k);
    D.volumes.push({ canal, mes, u, emitidas: num(r[1]), n: num(r[2]), servicos: num(r[3]), canceladas: num(r[4]), naoCompareceu: num(r[6]) });
    novos++;
  }
  aviso(`✓ ${path.basename(arq)} → ${canal} ${mes}: ${novos} unidades com volume`);
}

function volumeDigitais(arq) {
  const L = lerPlanilha(arq);
  const per = periodoRelatorio(L);
  if (!per) return aviso(`! ${path.basename(arq)}: período não identificado`);
  const cab = L[0].map((c) => sem(c));
  const colCanal = { app: cab.indexOf('app'), web: cab.indexOf('web'), whatsapp: cab.indexOf('whatsapp') };
  let novos = 0;
  for (const c of ['app', 'web', 'whatsapp']) registraPeriodo(c, per.ini, per.fim);
  const mes = per.ini.slice(0, 7);
  for (let i = 2; i < L.length; i++) {
    const r = L[i];
    if (!r[0] || /^total/i.test(String(r[0])) || /^filtros/i.test(String(r[0]))) {
      if (/^total/i.test(String(r[0] ?? ''))) break;
      continue;
    }
    const s = servico(r[0]);
    for (const c of ['app', 'web', 'whatsapp']) {
      const v = num(r[colCanal[c]]);
      if (v == null) continue;
      const k = `${c}|${mes}||${s}`;
      if (chavesVol.has(k)) continue;
      chavesVol.add(k);
      D.volumes.push({ canal: c, mes, s, n: v });
      novos++;
    }
  }
  aviso(`✓ ${path.basename(arq)} → app/web/whatsapp ${mes}: ${novos} linhas serviço×canal`);
}

function volumePortal(arq) {
  const L = lerPlanilha(arq);
  const per = periodoRelatorio(L);
  if (!per) return aviso(`! ${path.basename(arq)}: período não identificado`);
  const mes = registraPeriodo('portal', per.ini, per.fim);
  if (D.portal.some((p) => p.mes === mes)) return aviso(`= ${path.basename(arq)}: ${mes} já existe, mantido`);
  const matriz = [];
  for (let i = 2; i < L.length; i++) {
    const r = L[i];
    if (r[0] == null || !/^\d{1,2}$/.test(String(r[0]))) continue;
    matriz.push({ h: Number(r[0]), v: r.slice(1, 8).map((x) => num(x) ?? 0) });
  }
  const total = matriz.reduce((a, l) => a + l.v.reduce((x, y) => x + y, 0), 0);
  D.portal.push({ mes, matriz, total });
  D.volumes.push({ canal: 'portal', mes, n: total });
  chavesVol.add(`portal|${mes}||`);
  aviso(`✓ ${path.basename(arq)} → portal ${mes}: ${total} acessos`);
}

// ---------- avaliações ----------
const CFG = {
  vaptvupt: { cod: 8, n1: 9, n2: 20, com: 33, grupos: [[10, 18, 'atendimento'], [21, 32, 'servico']], valido: 'n1' },
  balcao: { cod: 8, n1: 9, n2: 20, com: 33, grupos: [[10, 18, 'atendimento'], [21, 32, 'servico']], valido: 'n1' },
  digitais: { canal: 35, serv: 41, idServ: 40, n1: 9, n2: 22, com: 34, grupos: [[10, 21, 'canal'], [23, 33, 'servico']], valido: 'n2' },
  portal: { n1: 9, com: 22, grupos: [[10, 21, 'canal']], valido: 'n1' },
};

function grupoDoCabecalho(h) {
  const t = sem(h);
  if (t.includes('maisgostou')) return 'destaque';
  if (t.includes('melhorar') || t.includes('naoumanota10') || t.includes('porquenaoumanota10')) return 'melhoria';
  if (t.includes('totem')) return 'melhoria';
  return null;
}
const rotuloDoCabecalho = (h) => {
  const m = String(h).match(/\[(.*)\]\s*$/s);
  return limpa(m ? m[1] : h).replace(/\.$/, '');
};

function nomeUnidade(canal, codigo, nomes) {
  const bruto = String(codigo ?? '').trim();
  if (!bruto) return null;
  const k = sem(bruto.replace(/^\d+[^a-zA-Z]*/, ''));
  const tabela = nomes.map((n) => [n, sem(n), sem(n.split(' - ')[0])]);
  let m = tabela.filter(([, a, b]) => a === k || b === k);
  if (m.length === 1) return { nome: m[0][0], via: 'exato' };
  m = tabela.filter(([, a]) => a.endsWith(k) || k.endsWith(a));
  if (m.length === 1) return { nome: m[0][0], via: 'aproximado' };
  if (k.includes('procon')) {
    const p = nomes.find((n) => sem(n).includes('procon'));
    if (p) return { nome: p, via: 'regra procon' };
  }
  // distância de edição (ex.: "Luiz" x "Luís")
  const dist = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  const melhor = tabela.map(([n, a]) => [n, dist(a, k)]).sort((x, y) => x[1] - y[1])[0];
  if (melhor && melhor[1] <= 2) return { nome: melhor[0], via: 'aproximado' };
  return { nome: bruto.replace(/^\d+[^a-zA-Z]*/, ''), via: 'sem-correspondencia' };
}

function avaliacoes(arq, canalBase) {
  const L = lerPlanilha(arq);
  const cab = L[0];
  const cfg = CFG[canalBase];
  const lin = L.slice(1);
  // critérios deste arquivo
  const cols = [];
  for (const [a, b, nivel] of cfg.grupos)
    for (let c = a; c <= b; c++) {
      const g = grupoDoCabecalho(cab[c]);
      if (!g) continue;
      const rotulo = rotuloDoCabecalho(cab[c]);
      const canais = canalBase === 'digitais' ? ['app', 'web', 'whatsapp'] : [canalBase];
      const ids = {};
      for (const cn of canais) {
        const key = `${cn}|${nivel}|${g}|${rotulo}`;
        if (!critIdx.has(key)) {
          critIdx.set(key, D.criterios.length);
          D.criterios.push({ canal: cn, nivel, grupo: g, rotulo });
        }
        ids[cn] = critIdx.get(key);
      }
      cols.push({ c, ids });
    }

  const nomesUnid = canalBase === 'vaptvupt' || canalBase === 'balcao' ? [...D.unidades[canalBase]] : [];
  const cacheUnid = new Map();
  const stat = { lidas: lin.length, semData: 0, semUnidade: 0, semCanal: 0, descartadas: 0, novas: 0, duplicadas: 0, validas: 0, comentarios: 0, porSent: { p: 0, u: 0, n: 0 } };
  const aprox = new Map();
  const periodos = new Set();

  for (const r of lin) {
    const id = r[0];
    if (id == null) continue;
    const d = dataISO(r[5]) || dataISO(r[1]);
    if (!d) {
      stat.semData++;
      continue;
    }
    let canal = canalBase;
    if (canalBase === 'digitais') {
      const c = sem(r[cfg.canal]);
      canal = c === 'web' ? 'web' : c === 'app' ? 'app' : c === 'whatsapp' ? 'whatsapp' : null;
      if (!canal) {
        stat.semCanal++;
        continue;
      }
    }
    let u = -1;
    if (cfg.cod != null) {
      const cod = String(r[cfg.cod] ?? '').trim();
      if (!cod) {
        stat.semUnidade++; // linhas sem unidade são descartadas (regra do prompt)
        if (nota(r[cfg.n1]) != null) stat.semUnidadeComNota = (stat.semUnidadeComNota || 0) + 1;
        continue;
      }
      if (!cacheUnid.has(cod)) cacheUnid.set(cod, nomeUnidade(canalBase, cod, nomesUnid));
      const res = cacheUnid.get(cod);
      if (res.via !== 'exato') aprox.set(cod, `${res.nome} (${res.via})`);
      u = unidadeIdx(canalBase, res.nome);
    }
    const n1 = nota(r[cfg.n1]);
    const n2 = cfg.n2 != null ? nota(r[cfg.n2]) : null;
    const valida = cfg.valido === 'n2' ? n2 != null : n1 != null;
    const temComentario = comentarioValido(r[cfg.com]);
    if (!valida && n2 == null && !temComentario) {
      stat.descartadas++;
      continue;
    }
    const chave = `${canal}:${id}`;
    if (vistos.has(chave)) {
      stat.duplicadas++;
      continue;
    }
    vistos.add(chave);
    let s = -1;
    if (canalBase === 'digitais') s = servico(r[cfg.serv], r[cfg.idServ]);
    // digitais: a nota do canal só vale quando a pergunta 2 (W) tem resposta
    const a = canalBase === 'digitais' && !valida ? null : n1;
    const k = [];
    if (valida || n2 != null)
      for (const { c, ids } of cols) if (marcado(r[c])) k.push(ids[canal]);
    const row = { c: canal, i: String(id), d, u, s, a, b: n2, v: valida ? 1 : 0, k };
    if (temComentario) {
      const t = String(r[cfg.com]).trim();
      row.t = t;
      row.m = classificar(t, n2 ?? a);
      stat.comentarios++;
      stat.porSent[row.m]++;
    }
    D.avaliacoes.push(row);
    periodos.add(d.slice(0, 7));
    stat.novas++;
    if (valida) stat.validas++;
  }
  for (const [cod, v] of aprox) aviso(`  · unidade "${cod}" → ${v}`);
  aviso(
    `✓ ${path.basename(arq)} → ${canalBase}: ${stat.novas} novas (${stat.validas} válidas, ${stat.comentarios} comentários), ` +
      `${stat.duplicadas} já existiam, ${stat.descartadas} descartadas (sem nota/comentário), ${stat.semUnidade} sem unidade (${stat.semUnidadeComNota || 0} com nota), ${stat.semCanal} sem canal` +
      ` · sentimento p/u/n = ${stat.porSent.p}/${stat.porSent.u}/${stat.porSent.n}` +
      ` · meses: ${[...periodos].sort().join(', ')}`
  );
}

// ---------- órgãos (opcional) ----------
function orgaos(arq) {
  const wb = XLSX.readFile(arq);
  const nome = wb.SheetNames.find((n) => /relat.rio de servi/i.test(n)) || wb.SheetNames[0];
  const L = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: null, raw: true });
  let n = 0;
  for (const r of L.slice(1)) {
    if (!r[1] || !r[2]) continue;
    const i = servico(r[1], r[0]);
    if (D.servicos[i].orgao !== limpa(r[2])) {
      D.servicos[i].orgao = limpa(r[2]);
      n++;
    }
  }
  aviso(`✓ ${path.basename(arq)} → órgãos de ${n} serviços`);
}

// ---------- execução ----------
const ordem = { orgaos: 0, vol: 1, bruto: 2 };
const lista = arquivos
  .map((f) => ({ f, t: tipo(f) }))
  .filter((x) => x.t[0])
  .sort((a, b) => ordem[a.t[0]] - ordem[b.t[0]]);
for (const { f, t: [k, canal] } of lista) {
  const arq = path.join(ENTRADA, f);
  if (k === 'orgaos') orgaos(arq);
  else if (k === 'vol') {
    if (canal === 'digitais') volumeDigitais(arq);
    else if (canal === 'portal') volumePortal(arq);
    else volumeUnidades(arq, canal);
  } else avaliacoes(arq, canal);
}
for (const f of arquivos) if (!tipo(f)[0]) aviso(`! arquivo ignorado (não reconhecido): ${f}`);

// ---------- validação ----------
const porCanal = {};
for (const r of D.avaliacoes) {
  const p = (porCanal[r.c] ||= { linhas: 0, validas: 0, comentarios: 0 });
  p.linhas++;
  if (r.v) p.validas++;
  if (r.t) p.comentarios++;
}
const dup = D.avaliacoes.length - new Set(D.avaliacoes.map((r) => `${r.c}:${r.i}`)).size;
aviso(`\nValidação: duplicados=${dup}; períodos=${D.periodos.map((p) => `${p.canal}:${p.mes}`).join(', ')}`);
for (const [c, p] of Object.entries(porCanal)) aviso(`  ${c}: ${p.linhas} registros, ${p.validas} avaliações válidas, ${p.comentarios} comentários`);
const semOrgao = D.servicos.filter((s) => !s.orgao).length;
if (semOrgao) aviso(`  ⚠ ${semOrgao} serviços sem órgão (envie a aba "relatório de Serviços" para a pasta entrada)`);

D.geradoEm = new Date().toISOString();
D.log = log;
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, JSON.stringify(D));
aviso(`\nGravado ${SAIDA} (${(fs.statSync(SAIDA).size / 1e6).toFixed(1)} MB)`);
