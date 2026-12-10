// Dados carregados do Supabase por store.js (definirDados). Objeto mutável: os componentes sempre leem o estado atual.
export const D = { unidades: { vaptvupt: [], balcao: [] }, servicos: [], criterios: [], periodos: [], volumes: [], volDia: [], portal: [], avaliacoes: [], geradoEm: null };

// ---------- canais ----------
export const CANAIS = [
  { id: 'vaptvupt', nome: 'Vapt Vupt', desc: 'Unidades presenciais integradas', icone: 'building', tom: 'verde', unidade: true, volume: 'Atendimentos', nota1: 'Atendimento', nota2: 'Execução do serviço' },
  { id: 'balcao', nome: 'Balcão', desc: 'Guichês setoriais e órgãos', icone: 'desk', tom: 'verde', unidade: true, volume: 'Atendimentos', nota1: 'Atendimento', nota2: 'Execução do serviço' },
  { id: 'portal', nome: 'Portal Web', desc: 'Acesso público go.gov.br', icone: 'globe', tom: 'azul', volume: 'Acessos', nota1: 'Portal EXPRESSO' },
  { id: 'web', nome: 'Web (ambiente logado)', desc: 'Área autenticada do cidadão', icone: 'lock', tom: 'azul', servicos: true, volume: 'Atendimentos', nota1: 'Canal', nota2: 'Execução do serviço' },
  { id: 'app', nome: 'App', desc: 'Aplicativo oficial Expresso', icone: 'phone', tom: 'verde', servicos: true, volume: 'Atendimentos', nota1: 'Canal', nota2: 'Execução do serviço' },
  { id: 'whatsapp', nome: 'WhatsApp', desc: 'Assistente virtual e suporte', icone: 'chat', tom: 'verde', servicos: true, volume: 'Atendimentos', nota1: 'Canal', nota2: 'Execução do serviço' },
];
export const canalPorId = (id) => CANAIS.find((c) => c.id === id);
export const NIVEL = { atendimento: 'Atendimento', servico: 'Execução do serviço', canal: 'Canal' };

// ---------- índices ----------
export const ROWS = {};
const VOL = {};
export function definirDados(novo) {
  Object.assign(D, novo);
  for (const k of Object.keys(ROWS)) delete ROWS[k];
  for (const k of Object.keys(VOL)) delete VOL[k];
  for (const r of D.avaliacoes) (ROWS[r.c] ||= []).push(r);
  for (const v of D.volumes) (VOL[v.canal] ||= []).push(v);
}
export const SEM_ORGAO = 'Órgão não informado';
export const orgaoDe = (s) => (s >= 0 && D.servicos[s]?.orgao) || SEM_ORGAO;
export const nomeUnidade = (canal, u) => (u >= 0 ? D.unidades[canal]?.[u] : null);
export const nomeServico = (s) => (s >= 0 ? D.servicos[s]?.nome : null);
export const temDados = (canal) => (ROWS[canal]?.length ?? 0) > 0;

export function intervalo(canal) {
  const ps = D.periodos.filter((p) => p.canal === canal);
  const rows = ROWS[canal] ?? [];
  // o intervalo cobre os períodos de volume e também as datas das avaliações (que podem ser mais antigas que o volume)
  const datas = rows.map((r) => r.d);
  const ini = [...ps.map((p) => p.ini), ...datas].sort()[0] ?? '';
  const fim = [...ps.map((p) => p.fim), ...datas].sort().slice(-1)[0] ?? '';
  const ultimo = rows.reduce((m, r) => (r.d > m ? r.d : m), '');
  return { ini, fim, ultimo: ultimo || fim };
}
export const meses = () => [...new Set(D.periodos.map((p) => p.mes))].sort();

export function opcoes(canal) {
  const rows = ROWS[canal] ?? [];
  const cfg = canalPorId(canal);
  if (cfg.unidade) {
    const us = [...new Set(rows.map((r) => r.u).concat((VOL[canal] ?? []).map((v) => v.u)))].filter((u) => u != null && u >= 0);
    return { unidades: us.map((u) => ({ v: String(u), nome: D.unidades[canal][u] })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) };
  }
  if (cfg.servicos) {
    const ss = [...new Set(rows.map((r) => r.s))].filter((s) => s >= 0);
    return {
      servicos: ss.map((s) => ({ v: String(s), nome: D.servicos[s].nome, orgao: orgaoDe(s) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      orgaos: [...new Set(ss.map(orgaoDe))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    };
  }
  return {};
}

// ---------- datas ----------
export const fmtData = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
export const somaDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const nomeMes = (m) => {
  const [y, mm] = m.split('-');
  return `${['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][+mm - 1]}/${y}`;
};

// ---------- formatação ----------
export const fmtN = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
export const fmt1 = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const fmt2 = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const fmtPct = (n, c = 1) => (n == null ? '—' : `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })}%`);

// ---------- NPS ----------
export const faixa = (n) => (n >= 9 ? 'p' : n >= 7 ? 'u' : 'd');
export function calcNps(c) {
  const n = c.p + c.u + c.d;
  if (!n) return { n: 0, p: 0, u: 0, d: 0, pp: null, pu: null, pd: null, nps: null };
  const pp = (c.p / n) * 100;
  const pd = (c.d / n) * 100;
  return { n, p: c.p, u: c.u, d: c.d, pp, pu: (c.u / n) * 100, pd, nps: pp - pd };
}
export const zona = (nps) =>
  nps == null ? null : nps >= 75 ? { id: 'excelencia', nome: 'Excelência' } : nps >= 50 ? { id: 'qualidade', nome: 'Qualidade' } : { id: 'aperfeicoamento', nome: 'Em Aperfeiçoamento' };

// ---------- filtros ----------
export function filtrar(canal, f) {
  const orgao = f.o ?? '';
  return (ROWS[canal] ?? []).filter(
    (r) =>
      r.d >= f.ini &&
      r.d <= f.fim &&
      (!f.u || String(r.u) === f.u) &&
      (!f.s || String(r.s) === f.s) &&
      (!orgao || orgaoDe(r.s) === orgao)
  );
}

export function volume(canal, f) {
  // com atendimento por dia gravado, o volume é a soma dos dias do período (não exige mês completo)
  const dd = atendimentosDia(canal, f);
  if (dd.size) {
    let total = 0;
    for (const n of dd.values()) total += n;
    return { total, meses: [], dias: dd.size, diario: true, mapa: dd };
  }
  const orgao = f.o ?? '';
  const cobertos = D.periodos.filter((p) => p.canal === canal && f.ini <= p.ini && f.fim >= p.fim).map((p) => p.mes);
  let total = 0;
  let achou = false;
  for (const v of VOL[canal] ?? []) {
    if (!cobertos.includes(v.mes)) continue;
    if (f.u && String(v.u) !== f.u) continue;
    if (f.s && String(v.s) !== f.s) continue;
    if (orgao && orgaoDe(v.s) !== orgao) continue;
    total += v.n ?? 0;
    achou = true;
  }
  return { total: achou ? total : null, meses: cobertos };
}

// atendimentos por dia (só canais por serviço), com os mesmos filtros de período, serviço e órgão
export function atendimentosDia(canal, f) {
  const out = new Map();
  if (!canalPorId(canal)?.servicos) return out;
  const orgao = f.o ?? '';
  for (const v of D.volDia ?? []) {
    if (v.canal !== canal || v.d < f.ini || v.d > f.fim) continue;
    if (f.s && String(v.s) !== f.s) continue;
    if (orgao && orgaoDe(v.s) !== orgao) continue;
    out.set(v.d, (out.get(v.d) ?? 0) + v.n);
  }
  return out;
}

// atendimentos por dia e por serviço (para os cartões diários): Map dia -> Map serviço -> n
export function atendimentosDiaServico(canal, f) {
  const out = new Map();
  if (!canalPorId(canal)?.servicos) return out;
  const orgao = f.o ?? '';
  for (const v of D.volDia ?? []) {
    if (v.canal !== canal || v.d < f.ini || v.d > f.fim) continue;
    if (f.s && String(v.s) !== f.s) continue;
    if (orgao && orgaoDe(v.s) !== orgao) continue;
    if (!out.has(v.d)) out.set(v.d, new Map());
    const m = out.get(v.d);
    m.set(v.s, (m.get(v.s) ?? 0) + v.n);
  }
  return out;
}

// ---------- agregações ----------
const novoCls = () => ({ p: 0, u: 0, d: 0 });
export function resumo(rows) {
  const A = novoCls();
  const B = novoCls();
  let sA = 0;
  let nA = 0;
  let sB = 0;
  let nB = 0;
  let validas = 0;
  const sent = { p: 0, u: 0, n: 0 };
  let comentarios = 0;
  for (const r of rows) {
    if (r.v) validas++;
    if (r.a != null) {
      sA += r.a;
      nA++;
      A[faixa(r.a)]++;
    }
    if (r.b != null) {
      sB += r.b;
      nB++;
      B[faixa(r.b)]++;
    }
    if (r.t) {
      comentarios++;
      sent[r.m]++;
    }
  }
  const G = { p: A.p + B.p, u: A.u + B.u, d: A.d + B.d };
  return {
    validas,
    nA,
    nB,
    mediaA: nA ? sA / nA : null,
    mediaB: nB ? sB / nB : null,
    npsA: calcNps(A),
    npsB: calcNps(B),
    npsG: calcNps(G),
    comentarios,
    sent,
  };
}

export function distribuicaoNotas(rows) {
  const out = Array.from({ length: 11 }, (_, i) => ({ nota: i, a: 0, b: 0 }));
  for (const r of rows) {
    if (r.a != null) out[r.a].a++;
    if (r.b != null) out[r.b].b++;
  }
  return out;
}

export function diario(rows, atend = new Map()) {
  const m = new Map();
  for (const d of atend.keys()) m.set(d, { d, n: 0, sA: 0, nA: 0, sB: 0, nB: 0, A: novoCls(), B: novoCls(), com: 0 });
  for (const r of rows) {
    let o = m.get(r.d);
    if (!o) m.set(r.d, (o = { d: r.d, n: 0, sA: 0, nA: 0, sB: 0, nB: 0, A: novoCls(), B: novoCls(), com: 0 }));
    if (r.v) o.n++;
    if (r.a != null) {
      o.sA += r.a;
      o.nA++;
      o.A[faixa(r.a)]++;
    }
    if (r.b != null) {
      o.sB += r.b;
      o.nB++;
      o.B[faixa(r.b)]++;
    }
    if (r.t) o.com++;
  }
  return [...m.values()]
    .sort((a, b) => a.d.localeCompare(b.d))
    .map((o) => {
      const g = calcNps({ p: o.A.p + o.B.p, u: o.A.u + o.B.u, d: o.A.d + o.B.d });
      const at = atend.get(o.d) ?? null;
      return { d: o.d, at, taxa: at ? (o.n / at) * 100 : null, n: o.n, mediaA: o.nA ? o.sA / o.nA : null, mediaB: o.nB ? o.sB / o.nB : null, p: g.p, u: g.u, dt: g.d, nps: g.nps, com: o.com };
    });
}

export function criterios(rows) {
  const cont = new Map();
  for (const r of rows) for (const id of r.k) cont.set(id, (cont.get(id) ?? 0) + 1);
  const grupos = {};
  for (const [id, n] of cont) {
    const c = D.criterios[id];
    const k = `${c.grupo}|${c.nivel}`;
    (grupos[k] ||= { total: 0, itens: [] }).itens.push({ rotulo: c.rotulo, n });
    grupos[k].total += n;
  }
  for (const g of Object.values(grupos)) {
    g.itens.sort((a, b) => b.n - a.n);
    for (const i of g.itens) i.pct = (i.n / g.total) * 100;
  }
  return grupos; // chave "melhoria|atendimento" etc.
}

// ranking por unidade (u) ou serviço (s)
export function ranking(canal, rows, f, chave) {
  const grupos = new Map();
  for (const r of rows) {
    const k = r[chave];
    if (k == null || k < 0) continue;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(r);
  }
  const vol = new Map();
  const volG = volume(canal, f);
  const cobertos = volG.meses;
  const diasServ = new Set(); // "serviço|dia" com atendimento gravado
  if (volG.diario && chave === 's') {
    for (const v of D.volDia ?? []) {
      if (v.canal !== canal || v.d < f.ini || v.d > f.fim) continue;
      vol.set(v.s, (vol.get(v.s) ?? 0) + v.n);
      diasServ.add(v.s + '|' + v.d);
    }
  } else {
    for (const v of VOL[canal] ?? []) {
      if (!cobertos.includes(v.mes)) continue;
      vol.set(v[chave], (vol.get(v[chave]) ?? 0) + (v.n ?? 0));
    }
  }
  const nome = chave === 'u' ? (k) => nomeUnidade(canal, k) : nomeServico;
  return [...grupos.entries()].map(([k, rs]) => {
    const s = resumo(rs);
    const cob = rs.filter((r) => (volG.diario && chave === 's' ? diasServ.has(r.s + '|' + r.d) : cobertos.includes(r.d.slice(0, 7))) && r.v).length;
    const v = vol.get(k) ?? null;
    return {
      nome: nome(k),
      orgao: chave === 's' ? orgaoDe(k) : null,
      validas: s.validas,
      mediaA: s.mediaA,
      mediaB: s.mediaB,
      nps: s.npsG.nps,
      volume: v,
      taxa: v ? (cob / v) * 100 : null,
      positivos: s.sent.p,
      neutros: s.sent.u,
      negativos: s.sent.n,
    };
  });
}

export function visaoCanal(canal, f) {
  const rows = filtrar(canal, f);
  const s = resumo(rows);
  const vol = volume(canal, f);
  const cob = rows.filter((r) => (vol.diario ? vol.mapa.has(r.d) : vol.meses.includes(r.d.slice(0, 7))) && r.v).length;
  return { rows, s, vol, taxa: vol.total ? (cob / vol.total) * 100 : null };
}

export const fmtTaxa = (n) => (n == null ? '—' : fmtPct(n, n > 0 && n < 0.1 ? 3 : 2));

export const SENT = { p: 'Positivo', u: 'Neutro', n: 'Negativo' };
