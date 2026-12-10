// Tratamento das planilhas do Painel EXPRESSO (roda no navegador, na tela Configurações, e no Node nos testes).
// - Identifica canal e período automaticamente a partir do nome do arquivo e do conteúdo.
// - Só produz dados novos para ACRESCENTAR ao histórico: a gravação (config_importar) ignora o que já existe.
// - Regras de tratamento: prompt de tratamento de dados (colunas, notas, critérios, comentários, canais).
import * as XLSX from 'xlsx';
import { classificar } from './sentimento.js';

export const sem = (s) =>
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

function dataISO(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
  const m = String(v).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const b = String(v).match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return b ? `${b[3]}-${b[2]}-${b[1]}` : null;
}

// ---------- tipo de arquivo (pelo nome) ----------
export function tipoArquivo(nome) {
  const n = sem(nome);
  const bruto = n.startsWith('bruto');
  if (bruto && n.includes('vaptvupt')) return ['bruto', 'vaptvupt'];
  if (bruto && n.includes('balcao')) return ['bruto', 'balcao'];
  if (bruto && n.includes('canaisdigitais')) return ['bruto', 'digitais'];
  if (bruto && n.includes('portalweb')) return ['bruto', 'portal'];
  if (n.includes('orgao') || n.includes('relatoriodeservicos')) return ['orgaos', null];
  if (n.includes('vaptvupt')) return ['vol', 'vaptvupt'];
  if (n.includes('balcao')) return ['vol', 'balcao'];
  if (n.includes('canaisdigitais')) return ['vol', 'digitais']; // pode ser o bruto: confirmado pelo conteúdo (ID da resposta)
  if (n.includes('bigdata')) return ['vol', 'digitais']; // contagem de atendimentos por serviço × App/Web/WhatsApp
  if (n.includes('portalweb')) return ['vol', 'portal'];
  return [null, null];
}

// Período pela data no nome do arquivo (dd.mm.aa): do dia 1º do mês até essa data.
function periodoNome(nome) {
  const m = String(nome).match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
  if (!m) return null;
  const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  return { ini: iso(ano, m[2], 1), fim: iso(ano, m[2], m[1]) };
}

function periodoRelatorio(linhas) {
  const textos = linhas.map((r) => r.map((c) => String(c ?? '')).join(' '));
  for (const texto of textos) {
    const b = [...texto.matchAll(/(\d{1,2}) de ([a-zç]+) de (\d{4})/gi)];
    if (b.length >= 2 && MESES[sem(b[0][2])] && MESES[sem(b[1][2])]) {
      const ini = iso(b[0][3], MESES[sem(b[0][2])], Number(b[0][1]));
      // "está antes de <data>": o fim é a véspera
      const fimD = new Date(Date.UTC(Number(b[1][3]), MESES[sem(b[1][2])] - 1, Number(b[1][1]) - 1));
      return { ini, fim: fimD.toISOString().slice(0, 10) };
    }
  }
  for (const texto of textos.slice(0, 15)) {
    const a = texto.match(/(\d{2})\/(\d{2})\/(\d{4})\s*(?:à|a|-)\s*(\d{2})\/(\d{2})\/(\d{4})/);
    if (a) return { ini: iso(a[3], a[2], a[1]), fim: iso(a[6], a[5], a[4]) };
  }
  return null;
}

// ---------- avaliações: colunas (índice a partir de 0 = coluna A) ----------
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

const distEdicao = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};

function nomeUnidade(codigo, nomes) {
  const bruto = String(codigo ?? '').trim();
  if (!bruto) return null;
  const semNum = bruto.replace(/^\d+[^a-zA-Z]*/, '');
  const k = sem(semNum);
  const tabela = nomes.map((n) => [n, sem(n), sem(n.split(' - ')[0])]);
  let m = tabela.filter(([, a, b]) => a === k || b === k);
  if (m.length === 1) return { nome: m[0][0], via: 'exato' };
  m = tabela.filter(([, a]) => a.endsWith(k) || k.endsWith(a));
  if (m.length === 1) return { nome: m[0][0], via: 'aproximado' };
  if (k.includes('procon')) {
    const p = nomes.find((n) => sem(n).includes('procon'));
    if (p) return { nome: p, via: 'regra procon' };
  }
  const melhor = tabela.map(([n, a]) => [n, distEdicao(a, k)]).sort((x, y) => x[1] - y[1])[0];
  if (melhor && melhor[1] <= 2) return { nome: melhor[0], via: 'aproximado' };
  return { nome: semNum, via: 'sem-correspondencia' };
}

const aba = (wb, re) => {
  const nome = re ? wb.SheetNames.find((n) => re.test(n)) : wb.SheetNames[0];
  return nome ? XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: null, raw: true }) : null;
};

/**
 * arquivos: [{ nome, dados }] (dados = ArrayBuffer/Uint8Array/Buffer do .xlsx)
 * ctx: { unidades: {vaptvupt:[nomes], balcao:[nomes]} (já existentes no banco), dicionario (montarDicionario) }
 * Retorna { payload, log, resumo, ignorados }.
 */
export async function processar(arquivos, ctx, progresso = () => {}) {
  const unidades = { vaptvupt: new Set(ctx.unidades?.vaptvupt ?? []), balcao: new Set(ctx.unidades?.balcao ?? []) };
  const novasUnidades = [];
  const servicos = new Map();
  const criterios = new Map();
  const periodos = new Map();
  const volumes = [];
  const volumesDia = [];
  const portal = [];
  const avaliacoes = [];
  const vistos = new Set();
  const log = [];
  const resumo = {};
  const ignorados = [];
  const aviso = (m) => log.push(m);

  const servico = (nome, id) => {
    const n = limpa(nome);
    if (!n) return null;
    const k = sem(n);
    if (!servicos.has(k)) servicos.set(k, { nome: n, chave: k, orgao: '', ids: new Set() });
    if (id != null && String(id).trim() !== '') servicos.get(k).ids.add(String(id));
    return k;
  };
  const unidade = (canal, nome) => {
    if (!unidades[canal].has(nome)) {
      unidades[canal].add(nome);
      novasUnidades.push({ canal, nome });
    }
    return nome;
  };
  const periodo = (canal, ini, fim) => {
    const mes = ini.slice(0, 7);
    if (!periodos.has(`${canal}|${mes}`)) periodos.set(`${canal}|${mes}`, { canal, mes, ini, fim });
    return mes;
  };

  const lista = arquivos
    .map((a) => ({ ...a, t: tipoArquivo(a.nome) }))
    .sort((a, b) => ({ orgaos: 0, vol: 1, bruto: 2 }[a.t[0]] ?? 9) - ({ orgaos: 0, vol: 1, bruto: 2 }[b.t[0]] ?? 9));

  for (const a of lista) {
    let [tipo, canalBase] = a.t;
    if (!tipo) {
      ignorados.push(a.nome);
      aviso(`! Arquivo ignorado (não reconhecido pelo nome): ${a.nome}`);
      continue;
    }
    progresso(`Lendo ${a.nome}…`);
    await new Promise((r) => setTimeout(r, 0));
    const wb = XLSX.read(a.dados, { type: a.dados instanceof ArrayBuffer || ArrayBuffer.isView(a.dados) ? 'array' : 'buffer' });

    // "Canais Digitais - dd.mm.aa - Completo/Parcial.xlsx" é o bruto de avaliações (sem "Bruto" no nome)
    if (tipo === 'vol' && canalBase === 'digitais' && String(aba(wb)?.[0]?.[0] ?? '').trim() === 'ID da resposta') tipo = 'bruto';

    if (tipo === 'orgaos') {
      const L = aba(wb, /relat.rio de servi/i) ?? aba(wb);
      let n = 0;
      for (const r of L.slice(1)) {
        if (!r[1] || !r[2]) continue;
        const k = servico(r[1], r[0]);
        servicos.get(k).orgao = limpa(r[2]);
        n++;
      }
      aviso(`✓ ${a.nome} → órgão de ${n} serviços`);
      continue;
    }

    if (tipo === 'vol') {
      const L = aba(wb);
      const per = periodoRelatorio(L) ?? (canalBase === 'digitais' ? periodoNome(a.nome) : null);
      if (!per) {
        aviso(`! ${a.nome}: período não identificado — arquivo não importado`);
        continue;
      }
      // o volume é guardado por mês (e por dia): um arquivo que cruza meses não pode ser repartido
      if (per.ini.slice(0, 7) !== per.fim.slice(0, 7)) {
        aviso(`! ${a.nome}: cobre mais de um mês (${per.ini} a ${per.fim}) — arquivo não importado. Exporte um mês (ou um dia) por vez.`);
        continue;
      }
      if (canalBase === 'portal') {
        const mes = periodo('portal', per.ini, per.fim);
        let total = 0;
        for (let i = 2; i < L.length; i++) {
          const r = L[i];
          if (r[0] == null || !/^\d{1,2}$/.test(String(r[0]))) continue;
          r.slice(1, 8).forEach((x, d) => {
            const q = num(x) ?? 0;
            total += q;
            portal.push({ mes, hora: Number(r[0]), dia: d, qtd: q });
          });
        }
        volumes.push({ canal: 'portal', mes, ini: per.ini, fim: per.fim, unidade: null, servico: null, quantidade: total, extra: {} });
        aviso(`✓ ${a.nome} → Portal Web ${mes}: ${total.toLocaleString('pt-BR')} acessos`);
      } else if (canalBase === 'digitais') {
        const cab = L[0].map((c) => sem(c));
        const col = { app: cab.indexOf('app'), web: cab.indexOf('web'), whatsapp: cab.indexOf('whatsapp') };
        for (const c of ['app', 'web', 'whatsapp']) periodo(c, per.ini, per.fim);
        const mes = per.ini.slice(0, 7);
        let n = 0;
        for (let i = 2; i < L.length; i++) {
          const r = L[i];
          if (/^total/i.test(String(r[0] ?? ''))) break;
          if (!r[0] || /^filtros/i.test(String(r[0]))) continue;
          const k = servico(r[0]);
          for (const c of ['app', 'web', 'whatsapp']) {
            const v = num(r[col[c]]);
            if (v == null) continue;
            volumes.push({ canal: c, mes, ini: per.ini, fim: per.fim, unidade: null, servico: k, quantidade: v, extra: {} });
            if (per.ini === per.fim) volumesDia.push({ canal: c, dia: per.ini, servico: k, quantidade: v });
            n++;
          }
        }
        aviso(`✓ ${a.nome} → App, Web e WhatsApp ${per.ini === per.fim ? per.ini : `${per.ini} a ${per.fim}`}: ${n} linhas serviço × canal${per.ini === per.fim ? ' (atendimento do dia)' : ' (sem divisão por dia: envie um arquivo por dia para ver o atendimento diário)'}`);
      } else {
        const mes = periodo(canalBase, per.ini, per.fim);
        const h = L.findIndex((r) => r[0] === 'Unidade' && /Senhas Emitidas/i.test(r[1] ?? ''));
        let n = 0;
        for (let i = h + 1; i < L.length && h >= 0; i++) {
          const r = L[i];
          if (!r[0] || /^total/i.test(String(r[0]))) break;
          const u = unidade(canalBase, limpa(r[0]));
          volumes.push({
            canal: canalBase, mes, ini: per.ini, fim: per.fim, unidade: u, servico: null, quantidade: num(r[2]) ?? 0,
            extra: { emitidas: num(r[1]), servicos: num(r[3]), canceladas: num(r[4]), naoCompareceu: num(r[6]) },
          });
          n++;
        }
        aviso(`✓ ${a.nome} → ${canalBase === 'vaptvupt' ? 'Vapt Vupt' : 'Balcão'} ${mes}: ${n} unidades com volume`);
      }
      continue;
    }

    // ---- avaliações (bruto) ----
    const L = aba(wb);
    const cab = L[0];
    const cfg = CFG[canalBase];
    const lin = L.slice(1);
    const cols = [];
    for (const [ini, fim, nivel] of cfg.grupos)
      for (let c = ini; c <= fim; c++) {
        const g = grupoDoCabecalho(cab[c]);
        if (!g) continue;
        const rotulo = rotuloDoCabecalho(cab[c]);
        const canais = canalBase === 'digitais' ? ['app', 'web', 'whatsapp'] : [canalBase];
        const ids = {};
        for (const cn of canais) {
          const key = `${cn}|${nivel}|${g}|${rotulo}`;
          if (!criterios.has(key)) criterios.set(key, { canal: cn, nivel, grupo: g, rotulo });
          ids[cn] = criterios.get(key);
        }
        cols.push({ c, ids });
      }

    const nomesUnid = canalBase === 'vaptvupt' || canalBase === 'balcao' ? [...unidades[canalBase]] : [];
    const cache = new Map();
    const st = { lidas: lin.length, semData: 0, semUnidade: 0, semUnidadeComNota: 0, semCanal: 0, descartadas: 0, novas: 0, duplicadas: 0, validas: 0, comentarios: 0, sent: { positivo: 0, neutro: 0, negativo: 0 } };
    const aprox = new Map();
    const meses = new Set();
    let cont = 0;

    for (const r of lin) {
      if (++cont % 4000 === 0) {
        progresso(`Tratando ${a.nome}: ${cont.toLocaleString('pt-BR')} de ${lin.length.toLocaleString('pt-BR')} linhas…`);
        await new Promise((res) => setTimeout(res, 0));
      }
      const id = r[0];
      if (id == null) continue;
      const d = dataISO(r[5]) || dataISO(r[1]);
      if (!d) {
        st.semData++;
        continue;
      }
      let canal = canalBase;
      if (canalBase === 'digitais') {
        const c = sem(r[cfg.canal]);
        canal = c === 'web' ? 'web' : c === 'app' ? 'app' : c === 'whatsapp' ? 'whatsapp' : null;
        if (!canal) {
          st.semCanal++;
          continue;
        }
      }
      let un = null;
      if (cfg.cod != null) {
        const cod = String(r[cfg.cod] ?? '').trim();
        if (!cod) {
          st.semUnidade++; // sem unidade: descartada (regra do prompt)
          if (nota(r[cfg.n1]) != null) st.semUnidadeComNota++;
          continue;
        }
        if (!cache.has(cod)) cache.set(cod, nomeUnidade(cod, nomesUnid));
        const res = cache.get(cod);
        if (res.via !== 'exato') aprox.set(cod, `${res.nome} (${res.via})`);
        un = unidade(canalBase, res.nome);
      }
      const n1 = nota(r[cfg.n1]);
      const n2 = cfg.n2 != null ? nota(r[cfg.n2]) : null;
      const valida = cfg.valido === 'n2' ? n2 != null : n1 != null;
      const temCom = comentarioValido(r[cfg.com]);
      if (!valida && n2 == null && !temCom) {
        st.descartadas++;
        continue;
      }
      const chave = `${canal}:${id}`;
      if (vistos.has(chave)) {
        st.duplicadas++;
        continue;
      }
      vistos.add(chave);
      let sv = null;
      if (canalBase === 'digitais') sv = servico(r[cfg.serv], r[cfg.idServ]);
      // canais digitais: a nota do canal só conta quando a nota do serviço (coluna W) foi preenchida
      const a1 = canalBase === 'digitais' && !valida ? null : n1;
      const crit = [];
      if (valida || n2 != null) for (const { c, ids } of cols) if (marcado(r[c])) crit.push(ids[canal]);
      const row = { canal, id_resposta: String(id), data: d, unidade: un, servico: sv, nota1: a1, nota2: n2, valida, criterios: crit, comentario: '', sentimento: '', sem_conteudo: false };
      if (temCom) {
        const t = String(r[cfg.com]).trim();
        row.comentario = t;
        row.sentimento = classificar(t, n2 ?? a1, ctx.dicionario);
        st.comentarios++;
        st.sent[row.sentimento]++;
      }
      avaliacoes.push(row);
      meses.add(d.slice(0, 7));
      st.novas++;
      if (valida) st.validas++;
    }
    for (const [cod, v] of aprox) aviso(`  · unidade "${cod}" → ${v}`);
    aviso(
      `✓ ${a.nome} → ${canalBase}: ${st.novas.toLocaleString('pt-BR')} avaliações lidas (${st.validas.toLocaleString('pt-BR')} válidas, ${st.comentarios.toLocaleString('pt-BR')} comentários); ` +
        `${st.duplicadas} repetidas no arquivo, ${st.descartadas} descartadas (sem nota nem comentário), ${st.semUnidade} sem unidade (${st.semUnidadeComNota} com nota), ${st.semCanal} sem canal` +
        ` · sentimento positivo/neutro/negativo = ${st.sent.positivo}/${st.sent.neutro}/${st.sent.negativo} · meses: ${[...meses].sort().join(', ') || '—'}`
    );
    resumo[canalBase] = st;
  }

  // validação
  const dup = avaliacoes.length - new Set(avaliacoes.map((r) => `${r.canal}:${r.id_resposta}`)).size;
  if (dup) aviso(`⚠ ${dup} identificadores repetidos dentro do lote`);
  const semOrgao = [...servicos.values()].filter((s) => !s.orgao).length;
  if (semOrgao) aviso(`⚠ ${semOrgao} serviços ainda sem órgão (envie a planilha "relatório de Serviços" para completar)`);

  // Filtro opcional por canal (ex.: ctx.canais = ['whatsapp'] grava só o WhatsApp)
  const so = ctx.canais?.length ? new Set(ctx.canais) : null;
  const ok = (x) => !so || so.has(x.canal);
  if (so) aviso(`ℹ Importando somente: ${[...so].join(', ')}`);

  return {
    payload: {
      unidades: novasUnidades.filter(ok),
      servicos: [...servicos.values()].map((s) => ({ nome: s.nome, chave: s.chave, orgao: s.orgao, ids: [...s.ids] })),
      criterios: [...criterios.values()].filter(ok),
      periodos: [...periodos.values()].filter(ok),
      volumes: volumes.filter(ok),
      volumes_dia: volumesDia.filter(ok),
      portal: !so || so.has('portal') ? portal : [],
      avaliacoes: avaliacoes.filter(ok),
    },
    log,
    resumo,
    ignorados,
  };
}
