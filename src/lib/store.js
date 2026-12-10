// Carrega os dados públicos do painel (funções painel_* do Supabase) e os entrega a calc.js
// no formato usado pelos componentes.
import { rpc } from './api.js';
import { definirDados, ROWS, CANAIS } from './calc.js';

const SENT = { p: 'p', u: 'u', n: 'n' };

export async function carregarDados() {
  const [meta, ...porCanal] = await Promise.all([rpc('painel_meta'), ...CANAIS.map((c) => rpc('painel_avaliacoes', { p_canal: c.id }))]);

  const unidades = { vaptvupt: [], balcao: [] };
  const uIdx = new Map();
  for (const [id, canal, nome] of meta.unidades) {
    (unidades[canal] ||= []).push(nome);
    uIdx.set(id, unidades[canal].length - 1);
  }
  const sIdx = new Map();
  const servicos = meta.servicos.map(([id, nome, orgao], i) => {
    sIdx.set(id, i);
    return { nome, orgao: orgao || null };
  });
  const cIdx = new Map();
  const criterios = meta.criterios.map(([id, canal, nivel, grupo, rotulo], i) => {
    cIdx.set(id, i);
    return { canal, nivel, grupo, rotulo };
  });
  const periodos = meta.periodos.map(([canal, mes, ini, fim]) => ({ canal, mes, ini, fim }));
  const volumes = meta.volumes.map(([canal, mes, u, s, n]) => ({
    canal,
    mes,
    ...(u != null ? { u: uIdx.get(u) } : {}),
    ...(s != null ? { s: sIdx.get(s) } : {}),
    n: Number(n),
  }));
  const volDia = (meta.volumes_dia ?? []).map(([canal, d, s, n]) => ({ canal, d, s: sIdx.get(s) ?? -1, n: Number(n) }));
  const meses = new Map();
  for (const [mes, h, dia, q] of meta.portal) {
    if (!meses.has(mes)) meses.set(mes, new Map());
    const m = meses.get(mes);
    if (!m.has(h)) m.set(h, [0, 0, 0, 0, 0, 0, 0]);
    m.get(h)[dia] = q;
  }
  const portal = [...meses.entries()].map(([mes, m]) => ({ mes, matriz: [...m.entries()].map(([h, v]) => ({ h, v })) }));

  const avaliacoes = [];
  CANAIS.forEach((c, i) => {
    for (const [id, d, u, s, a, b, v, m, t, k] of porCanal[i]) {
      avaliacoes.push({
        c: c.id,
        i: String(id),
        d,
        u: u != null ? uIdx.get(u) ?? -1 : -1,
        s: s != null ? sIdx.get(s) ?? -1 : -1,
        a,
        b,
        v,
        k: k.map((x) => cIdx.get(x)).filter((x) => x != null),
        ...(t ? { t: 1, m: SENT[m] ?? 'u' } : {}),
      });
    }
  });
  definirDados({ unidades, servicos, criterios, periodos, volumes, volDia, portal, avaliacoes, geradoEm: meta.atualizado_em });
}

// Texto dos comentários (carregado quando a pessoa abre a aba Comentários ou exporta).
const jaCarregado = new Set();
export async function carregarComentarios(canal) {
  if (jaCarregado.has(canal)) return;
  const lista = await rpc('painel_comentarios', { p_canal: canal });
  const porId = new Map((ROWS[canal] ?? []).map((r) => [r.i, r]));
  for (const [id, texto] of lista) {
    const r = porId.get(String(id));
    if (r) r.tx = texto;
  }
  jaCarregado.add(canal);
}
export const limparComentarios = () => jaCarregado.clear();
