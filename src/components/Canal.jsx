import { useEffect, useMemo, useState } from 'react';
import { carregarComentarios } from '../lib/store.js';
import { ResponsiveContainer, ComposedChart, BarChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, Cell, PieChart, Pie } from 'recharts';
import {
  D, canalPorId, intervalo, opcoes, visaoCanal, diario, atendimentosDia, atendimentosDiaServico, distribuicaoNotas, criterios, ranking, zona,
  fmtData, fmtN, fmt1, fmt2, fmtPct, fmtTaxa, somaDias, nomeMes, nomeUnidade, nomeServico, orgaoDe, temDados, NIVEL, SENT,
} from '../lib/calc.js';
import { exportarExcel, exportarHtml, imprimir } from '../lib/export.js';
import { Section, Kpi, Card, DataTable, IconBtn, Estado, Icon } from './ui.jsx';

const COR = { verde: '#00663a', azul: '#12408f', ambar: '#b7791f', verm: '#b42318', cinza: '#8a9a93', verde2: '#4d9a6e', azul2: '#6f8bc7' };
const COR_FAIXA = { d: COR.verm, u: COR.ambar, p: COR.verde };
const COR_SENT = { p: COR.verde, u: COR.ambar, n: COR.verm };
const REGRA_VALIDAS = {
  vaptvupt: 'Respostas com nota atribuída ao atendimento (pergunta 1), por unidade.',
  balcao: 'Respostas com nota atribuída ao atendimento (pergunta 1), por unidade.',
  portal: 'Respostas com nota para o Portal EXPRESSO; linhas em branco ficam de fora.',
  web: 'Respostas com nota na pergunta 2 (execução do serviço); linhas em branco ficam de fora.',
  app: 'Respostas com nota na pergunta 2 (execução do serviço); linhas em branco ficam de fora.',
  whatsapp: 'Respostas com nota na pergunta 2 (execução do serviço); linhas em branco ficam de fora.',
};
const ABAS = [
  ['geral', 'Visão geral'],
  ['diario', 'Registros diários'],
  ['comentarios', 'Comentários'],
];

const CORES_SERV = ['#00663a', '#0e7c86', '#12408f', '#b7791f', '#7c3aed', '#b42318', '#4d9a6e', '#6f8bc7'];
const CARTOES_INICIAIS = 18;
const ddmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

// cartões diários: um por dia, com o total e o atendimento de cada serviço (só canais com atendimento por serviço)
function CartoesAtendimento({ canal, aplicado, nome }) {
  const [todos, setTodos] = useState(false);
  useEffect(() => setTodos(false), [aplicado.ini, aplicado.fim, aplicado.s, aplicado.o]);
  const dados = useMemo(() => {
    const porDia = atendimentosDiaServico(canal, aplicado);
    const dias = [...porDia.keys()].sort();
    const total = new Map(); // serviço -> total no período
    const primeiro = new Map(); // serviço -> primeiro dia com atendimento
    for (const d of dias) {
      for (const [s, n] of porDia.get(d)) {
        total.set(s, (total.get(s) ?? 0) + n);
        if (n > 0 && !primeiro.has(s)) primeiro.set(s, d);
      }
    }
    const servicos = [...total.keys()].filter((s) => primeiro.has(s)).sort((a, b) => total.get(b) - total.get(a));
    return { porDia, dias, servicos, primeiro };
  }, [canal, aplicado]);
  if (!dados.dias.length) return null;
  const visiveis = todos ? dados.dias : dados.dias.slice(0, CARTOES_INICIAIS);
  const mais = dados.dias.length - CARTOES_INICIAIS;
  return (
    <Section titulo="Atendimentos diários por serviço" intro={`Distribuição diária dos atendimentos dos serviços do canal ${nome} no período selecionado.`}>
      <p className="cartoes-periodo"><Icon nome="calendar" tam={16} /> Período exibido: <strong>{fmtData(aplicado.ini)} a {fmtData(aplicado.fim)}</strong></p>
      <div className="cartoes-dia">
        {visiveis.map((d) => {
          const m = dados.porDia.get(d);
          let soma = 0;
          for (const n of m.values()) soma += n;
          return (
            <article key={d} className="cartao-dia">
              <header>
                <h3><Icon nome="calendar" tam={16} /> {ddmm(d)}</h3>
                <span>Total <strong>{fmtN(soma)}</strong></span>
              </header>
              <dl>
                {dados.servicos.filter((s) => d >= dados.primeiro.get(s) || m.has(s)).map((s) => (
                  <div key={s}>
                    <dt title={nomeServico(s)}>
                      <i style={{ background: CORES_SERV[dados.servicos.indexOf(s) % CORES_SERV.length] }} aria-hidden="true" />
                      <span>{nomeServico(s)}</span>
                    </dt>
                    <dd>{m.has(s) ? fmtN(m.get(s)) : '–'}</dd>
                  </div>
                ))}
              </dl>
            </article>
          );
        })}
      </div>
      {mais > 0 && (
        <div className="cartoes-mais no-export no-print">
          <button type="button" className="btn-sec" onClick={() => setTodos((v) => !v)}>
            {todos ? 'Mostrar menos' : `Ver mais ${mais} dias`}
          </button>
        </div>
      )}
    </Section>
  );
}

const ZonaTag = ({ nps }) => {
  const z = zona(nps);
  return z ? <span className={`zona zona-${z.id}`}>{z.nome}</span> : null;
};

function descreveFiltro(cfg, f) {
  const partes = [`Período: ${fmtData(f.ini)} a ${fmtData(f.fim)}`];
  if (cfg.unidade) partes.push(`Unidade: ${f.u ? nomeUnidade(cfg.id, +f.u) : 'Todas'}`);
  if (cfg.servicos) {
    partes.push(`Órgão: ${f.o || 'Todos'}`);
    partes.push(`Serviço: ${f.s ? nomeServico(+f.s) : 'Todos'}`);
  }
  return partes.join(' · ');
}

function Filtros({ cfg, ext, aplicado, aplicar }) {
  const opts = useMemo(() => opcoes(cfg.id), [cfg.id]);
  const [r, setR] = useState(aplicado);
  const set = (k, v) => setR((x) => ({ ...x, [k]: v }));
  const atalho = (ini, fim) => {
    const n = { ...r, ini, fim };
    setR(n);
    aplicar(n);
  };
  const u = ext.ultimo;
  const servicosVis = (opts.servicos ?? []).filter((s) => !r.o || s.orgao === r.o);
  const limpar = () => {
    const n = { ini: ext.ini, fim: ext.fim, u: '', s: '', o: '' };
    setR(n);
    aplicar(n);
  };
  return (
    <form
      className="filtros card no-export"
      aria-label="Filtros"
      onSubmit={(e) => {
        e.preventDefault();
        aplicar(r);
      }}
    >
      <div className="chips" role="group" aria-label="Atalhos de período">
        <button type="button" className="chip" onClick={() => atalho(u, u)}>Dia mais recente</button>
        <button type="button" className="chip" onClick={() => atalho(somaDias(u, -1), somaDias(u, -1))}>Dia anterior</button>
        <button type="button" className="chip" onClick={() => atalho(somaDias(u, -6), u)}>Últimos 7 dias</button>
        <button type="button" className="chip" onClick={() => atalho(somaDias(u, -29), u)}>Últimos 30 dias</button>
      </div>
      <div className="campos">
        <label>
          Data inicial
          <input type="date" value={r.ini} min={ext.ini} max={r.fim} onChange={(e) => set('ini', e.target.value)} />
        </label>
        <label>
          Data final
          <input type="date" value={r.fim} min={r.ini} max={ext.fim} onChange={(e) => set('fim', e.target.value)} />
        </label>
        {cfg.unidade && (
          <label>
            Unidade
            <select value={r.u} onChange={(e) => set('u', e.target.value)}>
              <option value="">Todas as unidades</option>
              {opts.unidades.map((o) => (
                <option key={o.v} value={o.v}>{o.nome}</option>
              ))}
            </select>
          </label>
        )}
        {cfg.servicos && (
          <>
            <label>
              Órgão
              <select value={r.o} onChange={(e) => setR((x) => ({ ...x, o: e.target.value, s: '' }))}>
                <option value="">Todos os órgãos</option>
                {opts.orgaos.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Serviço
              <select value={r.s} onChange={(e) => set('s', e.target.value)}>
                <option value="">Todos os serviços</option>
                {servicosVis.map((o) => (
                  <option key={o.v} value={o.v}>{o.nome}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className="botoes">
        <button type="submit" className="btn">Aplicar filtros</button>
        <button type="button" className="btn sec-btn" onClick={limpar}>Limpar filtros</button>
      </div>
    </form>
  );
}

function BarrasHoriz({ itens, cor, nome }) {
  const h = Math.max(120, itens.length * 36 + 30);
  return (
    <div role="img" aria-label={`Gráfico de barras: ${nome}`} style={{ height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={itens} layout="vertical" margin={{ left: 8, right: 40, top: 4, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke="#e3e9e5" />
          <XAxis type="number" tickFormatter={(v) => `${v}%`} stroke="#5b6b64" fontSize={12} />
          <YAxis type="category" dataKey="curto" width={270} stroke="#33433b" fontSize={12} tickLine={false} />
          <Tooltip formatter={(v, n, p) => [`${fmt1(v)}% (${fmtN(p.payload.n)} marcações)`, p.payload.rotulo]} labelFormatter={() => ''} />
          <Bar dataKey="pct" fill={cor} radius={[0, 4, 4, 0]} label={{ position: 'right', formatter: (v) => `${fmt1(v)}%`, fontSize: 12, fill: '#33433b' }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Pizza({ dados, cores, nome }) {
  const total = dados.reduce((a, d) => a + d.value, 0);
  return (
    <div className="pizza">
      <div role="img" aria-label={`Gráfico de pizza: ${nome}`} style={{ height: 210, width: 210 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={dados} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={2} stroke="none">
              {dados.map((d, i) => (
                <Cell key={d.name} fill={cores[i]} />
              ))}
            </Pie>
            <Tooltip formatter={(v, n) => [`${fmtN(v)} (${fmtPct(total ? (v / total) * 100 : 0)})`, n]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="legenda">
        {dados.map((d, i) => (
          <li key={d.name}>
            <span className="sw" style={{ background: cores[i] }} aria-hidden="true" />
            {d.name}: <strong>{fmtN(d.value)}</strong> ({fmtPct(total ? (d.value / total) * 100 : 0)})
          </li>
        ))}
      </ul>
    </div>
  );
}

function MapaAcessos({ meses }) {
  const ps = D.portal.filter((p) => meses.includes(p.mes));
  if (!ps.length) return <Estado tipo="vazio">Sem acessos por hora para o período selecionado (é necessário cobrir um mês completo).</Estado>;
  const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const mat = Array.from({ length: 24 }, (_, h) => dias.map((_, d) => ps.reduce((a, p) => a + (p.matriz.find((l) => l.h === h)?.v[d] ?? 0), 0)));
  const max = Math.max(...mat.flat(), 1);
  return (
    <div className="tabela-wrap" role="region" aria-label="Acessos por hora e dia da semana" tabIndex={0}>
      <table className="tabela mapa">
        <caption>Acessos ao Portal por hora (linhas) e dia da semana (colunas). Quanto mais escuro, mais acessos.</caption>
        <thead>
          <tr>
            <th scope="col">Hora</th>
            {dias.map((d) => (
              <th key={d} scope="col" className="num">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {mat.map((l, h) => (
            <tr key={h}>
              <th scope="row">{String(h).padStart(2, '0')}h</th>
              {l.map((v, d) => (
                <td key={d} className="num" style={{ background: `rgba(18,64,143,${(v / max) * 0.85})`, color: v / max > 0.45 ? '#fff' : '#1b2a23' }}>
                  {fmtN(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Comentarios({ cfg, vis }) {
  const [sent, setSent] = useState('');
  const [q, setQ] = useState('');
  const [pag, setPag] = useState(1);
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => {
    carregarComentarios(cfg.id).then(() => setPronto(true), (e) => setErro(e.message));
  }, [cfg.id]);
  const todos = useMemo(() => vis.rows.filter((r) => r.t).sort((a, b) => b.d.localeCompare(a.d)), [vis, pronto]);
  const cont = { p: 0, u: 0, n: 0 };
  for (const r of todos) cont[r.m]++;
  const nq = q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lista = todos.filter((r) => (!sent || r.m === sent) && (!nq || (r.tx ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(nq)));
  const vistos = lista.slice(0, pag * 50);
  if (erro) return <Estado tipo="erro">Não foi possível carregar os comentários: {erro}</Estado>;
  if (!pronto) return <Estado tipo="vazio">Carregando os comentários…</Estado>;
  return (
    <>
      <Section titulo="Comentários dos cidadãos" intro={`Todo registro não vazio é um comentário válido. O sentimento vem do significado do texto; a nota só desempata quando o texto não permite concluir. Total: ${fmtN(todos.length)} comentários no recorte.`}>
        <div className="sent-resumo">
          {[['', 'Todos', todos.length], ['p', 'Positivo', cont.p], ['u', 'Neutro', cont.u], ['n', 'Negativo', cont.n]].map(([k, n, v]) => (
            <button key={k} type="button" className={`sent-btn sent-${k || 'todos'}`} aria-pressed={sent === k} onClick={() => { setSent(k); setPag(1); }}>
              <span>{n}</span>
              <strong>{fmtN(v)}</strong>
              <small>{fmtPct(todos.length ? (v / todos.length) * 100 : 0)}</small>
            </button>
          ))}
        </div>
        <label className="busca">
          Buscar no texto do comentário
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPag(1); }} placeholder="Digite uma palavra ou expressão" />
        </label>
        <p className="desc" aria-live="polite">{fmtN(lista.length)} comentários encontrados.</p>
        {lista.length === 0 ? (
          <Estado tipo="vazio">Não há comentários registrados para o recorte selecionado.</Estado>
        ) : (
          <ul className="coment-lista">
            {vistos.map((r) => (
              <li key={`${r.c}${r.i}`} className="coment">
                <div className="coment-meta">
                  <span className={`tag tag-${r.m}`}>{SENT[r.m]}</span>
                  <span>{fmtData(r.d)}</span>
                  {r.u >= 0 && <span>{nomeUnidade(cfg.id, r.u)}</span>}
                  {r.s >= 0 && <span>{nomeServico(r.s)}</span>}
                  {r.a != null && <span>{cfg.nota1}: <strong>{r.a}</strong></span>}
                  {r.b != null && <span>{cfg.nota2}: <strong>{r.b}</strong></span>}
                </div>
                <p>{r.tx}</p>
              </li>
            ))}
          </ul>
        )}
        {vistos.length < lista.length && (
          <button type="button" className="btn no-export" onClick={() => setPag((p) => p + 1)}>
            Mostrar mais 50 (de {fmtN(lista.length - vistos.length)} restantes)
          </button>
        )}
      </Section>
    </>
  );
}

export default function Canal({ id, aba, filtros, setFiltros }) {
  const cfg = canalPorId(id);
  const ext = useMemo(() => intervalo(id), [id]);
  const padrao = { ini: ext.ini, fim: ext.fim, u: '', s: '', o: '' };
  const aplicado = filtros[id] ?? padrao;
  const aplicar = (f) => setFiltros((x) => ({ ...x, [id]: f }));
  const vis = useMemo(() => visaoCanal(id, aplicado), [id, aplicado]);
  const atend = useMemo(() => atendimentosDia(id, aplicado), [id, aplicado]);
  const temAtend = atend.size > 0;
  const totalAtend = useMemo(() => [...atend.values()].reduce((a, b) => a + b, 0), [atend]);
  const dia = useMemo(() => diario(vis.rows, atend), [vis, atend]);
  const dist = useMemo(() => distribuicaoNotas(vis.rows), [vis]);
  const crit = useMemo(() => criterios(vis.rows), [vis]);
  const rank = useMemo(() => (cfg.unidade ? ranking(id, vis.rows, aplicado, 'u') : cfg.servicos ? ranking(id, vis.rows, aplicado, 's') : []), [id, vis, aplicado, cfg]);
  const { s } = vis;
  const niveis = cfg.unidade ? ['atendimento', 'servico'] : cfg.servicos ? ['canal', 'servico'] : ['canal'];
  const sub = aba || 'geral';
  const periodoTxt = D.periodos.filter((p) => p.canal === id).map((p) => nomeMes(p.mes)).join(', ');

  if (!temDados(id)) {
    return (
      <div className="wrap">
        <h1 className="t">{cfg.nome}</h1>
        <p className="intro">Este canal ainda não tem dados carregados.</p>
        <Estado tipo="vazio">Envie as planilhas do canal em <a href="#/configuracoes">Configurações</a> para carregar os indicadores.</Estado>
      </div>
    );
  }

  const montarComent = () => vis.rows.filter((r) => r.t).map((r) => ({
    Data: fmtData(r.d),
    Unidade: r.u >= 0 ? nomeUnidade(id, r.u) : '',
    Serviço: r.s >= 0 ? nomeServico(r.s) : '',
    Órgão: r.s >= 0 ? orgaoDe(r.s) : '',
    [`Nota ${cfg.nota1}`]: r.a,
    ...(cfg.nota2 ? { [`Nota ${cfg.nota2}`]: r.b } : {}),
    Sentimento: SENT[r.m],
    Comentário: r.tx ?? '',
  }));
  const linhasDia = dia.map((o) => ({
    Data: fmtData(o.d),
    ...(temAtend ? { Atendimentos: o.at, 'Taxa de avaliação (%)': o.taxa != null ? +o.taxa.toFixed(2) : null } : {}),
    'Avaliações válidas': o.n,
    [`Nota média ${cfg.nota1}`]: o.mediaA != null ? +o.mediaA.toFixed(2) : null,
    ...(cfg.nota2 ? { [`Nota média ${cfg.nota2}`]: o.mediaB != null ? +o.mediaB.toFixed(2) : null } : {}),
    'Notas 9–10 (promotoras)': o.p,
    'Notas 7–8 (neutras)': o.u,
    'Notas 0–6 (detratoras)': o.dt,
    NPS: o.nps != null ? +o.nps.toFixed(1) : null,
    Comentários: o.com,
  }));
  const linhasRank = rank.map((r) => ({
    [cfg.unidade ? 'Unidade' : 'Serviço']: r.nome,
    ...(cfg.servicos ? { Órgão: r.orgao } : {}),
    'Avaliações válidas': r.validas,
    [`Nota média ${cfg.nota1}`]: r.mediaA != null ? +r.mediaA.toFixed(2) : null,
    ...(cfg.nota2 ? { [`Nota média ${cfg.nota2}`]: r.mediaB != null ? +r.mediaB.toFixed(2) : null } : {}),
    NPS: r.nps != null ? +r.nps.toFixed(1) : null,
    [cfg.volume]: r.volume,
    'Taxa de avaliação (%)': r.taxa != null ? +r.taxa.toFixed(2) : null,
  }));
  const linhasCrit = Object.entries(crit).flatMap(([k, g]) => {
    const [grupo, nivel] = k.split('|');
    return g.itens.map((i) => ({ Grupo: grupo === 'melhoria' ? 'Pontos de melhoria' : 'Pontos de destaque', Nível: NIVEL[nivel], Critério: i.rotulo, Marcações: i.n, '% das marcações do grupo': +i.pct.toFixed(2) }));
  });
  const resumoLinhas = [
    { Indicador: 'Período', Valor: `${fmtData(aplicado.ini)} a ${fmtData(aplicado.fim)}` },
    { Indicador: 'Filtros', Valor: descreveFiltro(cfg, aplicado) },
    { Indicador: cfg.volume, Valor: vis.vol.total },
    { Indicador: 'Avaliações válidas', Valor: s.validas },
    { Indicador: 'Taxa de avaliação (%)', Valor: vis.taxa != null ? +vis.taxa.toFixed(2) : null },
    { Indicador: 'NPS geral', Valor: s.npsG.nps != null ? +s.npsG.nps.toFixed(1) : null },
    { Indicador: `Nota média ${cfg.nota1}`, Valor: s.mediaA != null ? +s.mediaA.toFixed(2) : null },
    ...(cfg.nota2 ? [{ Indicador: `Nota média ${cfg.nota2}`, Valor: s.mediaB != null ? +s.mediaB.toFixed(2) : null }] : []),
    { Indicador: 'Comentários', Valor: s.comentarios },
  ];
  const baixarExcel = async () => {
    await carregarComentarios(id);
    const linhasComent = montarComent();
    exportarExcel(`${cfg.nome}-${aplicado.ini}-a-${aplicado.fim}`, [
      { nome: 'Resumo', linhas: resumoLinhas },
      { nome: 'Diário', linhas: linhasDia },
      { nome: cfg.unidade ? 'Por unidade' : 'Por serviço', linhas: linhasRank },
      { nome: 'Critérios', linhas: linhasCrit },
      { nome: 'Comentários', linhas: linhasComent },
    ]);
  };

  const colsRank = [
    { k: 'nome', label: cfg.unidade ? 'Unidade' : 'Serviço' },
    ...(cfg.servicos ? [{ k: 'orgao', label: 'Órgão' }] : []),
    { k: 'validas', label: 'Avaliações', num: true, fmt: fmtN },
    { k: 'mediaA', label: `Nota ${cfg.nota1}`, num: true, fmt: fmt2 },
    ...(cfg.nota2 ? [{ k: 'mediaB', label: `Nota ${cfg.nota2}`, num: true, fmt: fmt2 }] : []),
    { k: 'nps', label: 'NPS', num: true, fmt: fmt1 },
    { k: 'volume', label: cfg.volume, num: true, fmt: fmtN },
    { k: 'taxa', label: 'Taxa de avaliação', num: true, fmt: fmtTaxa },
    { k: 'negativos', label: 'Comentários negativos', num: true, fmt: fmtN },
  ];
  const colsDia = [
    { k: 'd', label: 'Data', fmt: fmtData },
    ...(temAtend ? [{ k: 'at', label: 'Atendimentos', num: true, fmt: fmtN }, { k: 'taxa', label: 'Taxa de avaliação', num: true, fmt: fmtTaxa }] : []),
    { k: 'n', label: 'Avaliações válidas', num: true, fmt: fmtN },
    { k: 'mediaA', label: `Nota ${cfg.nota1}`, num: true, fmt: fmt2 },
    ...(cfg.nota2 ? [{ k: 'mediaB', label: `Nota ${cfg.nota2}`, num: true, fmt: fmt2 }] : []),
    { k: 'p', label: 'Notas 9–10 (promotoras)', num: true, fmt: fmtN },
    { k: 'u', label: 'Notas 7–8 (neutras)', num: true, fmt: fmtN },
    { k: 'dt', label: 'Notas 0–6 (detratoras)', num: true, fmt: fmtN },
    { k: 'nps', label: 'NPS', num: true, fmt: fmt1 },
    { k: 'com', label: 'Comentários', num: true, fmt: fmtN },
  ];

  return (
    <div className="wrap canal-page">
      <div className="titulo">
        <h1 className="t">{cfg.nome}: monitoramento das avaliações</h1>
        <p className="intro">
          {cfg.desc}. Indicadores de volume, avaliações, NPS, pontos de melhoria e destaque e comentários dos cidadãos.
          Fonte: planilhas do canal ({periodoTxt || 'sem período'}); dados atualizados em {D.geradoEm ? new Date(D.geradoEm).toLocaleDateString('pt-BR') : '—'}.
        </p>
      </div>

      <nav className="tabs no-export no-print" aria-label={`Visões de ${cfg.nome}`}>
        {ABAS.map(([k, n]) => (
          <a key={k} href={k === 'geral' ? `#/canal/${id}` : `#/canal/${id}/${k}`} aria-current={sub === k ? 'page' : undefined}>
            {n}
          </a>
        ))}
      </nav>

      <Filtros cfg={cfg} ext={ext} aplicado={aplicado} aplicar={aplicar} />
      <p className="estado-filtro" aria-live="polite"><Icon nome="filter" tam={16} /> Filtros aplicados — {descreveFiltro(cfg, aplicado)}</p>

      <div className="acoes-barra no-export no-print">
        <IconBtn icone="print" rotulo="Imprimir ou salvar em PDF" texto="Imprimir / salvar em PDF" onClick={imprimir} />
        <IconBtn icone="excel" rotulo="Exportar para Excel" texto="Exportar para Excel" onClick={baixarExcel} />
        <IconBtn icone="html" rotulo="Exportar em HTML" texto="Exportar em HTML" onClick={() => exportarHtml(`${cfg.nome}-${aplicado.ini}-a-${aplicado.fim}`, `${cfg.nome} — Painel EXPRESSO`)} />
      </div>

      {vis.rows.length === 0 ? (
        <Estado tipo="vazio">Nenhum registro encontrado para os filtros selecionados.</Estado>
      ) : sub === 'comentarios' ? (
        <Comentarios cfg={cfg} vis={vis} />
      ) : sub === 'diario' ? (
        <>
        <Section titulo="Registros diários" intro="Uma linha por dia com atendimentos (quando há planilha do dia), avaliações válidas, notas médias, faixas de nota, NPS e comentários. Clique no título da coluna para ordenar.">
          <DataTable
            caption={`Registros diários — ${cfg.nome}`}
            cols={colsDia}
            rows={dia}
            sort0={{ k: 'd', dir: -1 }}
            rodape={
              <tr>
                <th scope="row">Total do período</th>
                {temAtend && <td className="num">{fmtN(totalAtend)}</td>}
                {temAtend && <td className="num">{totalAtend ? fmtTaxa((s.validas / totalAtend) * 100) : '—'}</td>}
                <td className="num">{fmtN(s.validas)}</td>
                <td className="num">{fmt2(s.mediaA)}</td>
                {cfg.nota2 && <td className="num">{fmt2(s.mediaB)}</td>}
                <td className="num">{fmtN(s.npsG.p)}</td>
                <td className="num">{fmtN(s.npsG.u)}</td>
                <td className="num">{fmtN(s.npsG.d)}</td>
                <td className="num">{fmt1(s.npsG.nps)}</td>
                <td className="num">{fmtN(s.comentarios)}</td>
              </tr>
            }
          />
        </Section>
        {temAtend && <CartoesAtendimento canal={id} aplicado={aplicado} nome={cfg.nome} />}
        </>
      ) : (
        <>
          <Section titulo="Indicadores do período" intro={`Resumo do recorte selecionado, com a regra de cálculo sob cada indicador. ${vis.vol.meses.length || vis.vol.diario ? '' : 'O volume e a taxa só aparecem quando o período cobre um mês completo.'}`} id="kpis">
            <div className="kpis">
              <Kpi rotulo={cfg.volume} valor={fmtN(vis.vol.total)} explica={vis.vol.diario ? `Soma do atendimento diário do canal no período selecionado (${vis.vol.dias} ${vis.vol.dias === 1 ? 'dia' : 'dias'}).` : vis.vol.total != null ? `Total do relatório do canal nos meses completos do período (${vis.vol.meses.map(nomeMes).join(', ')}).` : 'Sem volume: o período não cobre um mês completo.'} />
              <Kpi rotulo="Avaliações válidas" valor={fmtN(s.validas)} explica={REGRA_VALIDAS[id]} />
              <Kpi rotulo="Taxa de avaliação" valor={fmtTaxa(vis.taxa)} explica={`Avaliações válidas ÷ ${cfg.volume.toLowerCase()} ${vis.vol.diario ? 'nos dias do período com atendimento registrado.' : 'nos meses completos do período.'}`} />
              <Kpi
                rotulo="NPS geral"
                valor={fmt1(s.npsG.nps)}
                extra={<ZonaTag nps={s.npsG.nps} />}
                explica="% de promotores (notas 9–10) menos % de detratores (0–6), sobre todas as notas válidas."
                tom="nps"
              />
              <Kpi rotulo={`Nota média — ${cfg.nota1}`} valor={fmt2(s.mediaA)} explica={`Média das notas de 0 a 10 (${fmtN(s.nA)} avaliações).`} />
              {cfg.nota2 && <Kpi rotulo={`Nota média — ${cfg.nota2}`} valor={fmt2(s.mediaB)} explica={`Média das notas de 0 a 10 (${fmtN(s.nB)} avaliações).`} />}
              <Kpi rotulo="Comentários" valor={fmtN(s.comentarios)} explica={`${fmtPct(s.comentarios ? (s.sent.p / s.comentarios) * 100 : 0, 0)} positivos, ${fmtPct(s.comentarios ? (s.sent.n / s.comentarios) * 100 : 0, 0)} negativos.`} />
              <Kpi rotulo="Dias com registro" valor={fmtN(dia.length)} explica="Dias do período com ao menos uma avaliação." />
            </div>
          </Section>

          <Section titulo="Evolução diária" intro="Quantas avaliações chegaram por dia e como a nota média variou ao longo do período." id="evolucao">
            <Card
              titulo="Avaliações por dia e nota média"
              desc={`Barras: avaliações válidas por dia. Linha: nota média do(a) ${cfg.nota1.toLowerCase()} (0 a 10).`}
              dados={linhasDia}
              arquivo={`${cfg.nome}-evolucao-diaria`}
              largo
            >
              <div role="img" aria-label="Gráfico combinado de avaliações por dia e nota média" style={{ height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dia.map((o) => ({ dia: fmtData(o.d).slice(0, 5), Avaliações: o.n, 'Nota média': o.mediaA != null ? +o.mediaA.toFixed(2) : null }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e3e9e5" />
                    <XAxis dataKey="dia" stroke="#5b6b64" fontSize={12} minTickGap={14} />
                    <YAxis yAxisId="l" stroke="#5b6b64" fontSize={12} />
                    <YAxis yAxisId="r" orientation="right" domain={[0, 10]} stroke="#5b6b64" fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar yAxisId="l" dataKey="Avaliações" fill={COR.verde2} radius={[3, 3, 0, 0]} />
                    <Line yAxisId="r" type="monotone" dataKey="Nota média" stroke={COR.azul} strokeWidth={2.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Section>

          <Section titulo="Notas, faixas e sentimento" intro="Como as notas se distribuem, quantos cidadãos são promotores, neutros ou detratores e qual o tom dos comentários." id="notas">
            <div className="grid2">
              <Card
                titulo="Distribuição das notas"
                desc="Quantidade de avaliações para cada nota de 0 a 10."
                dados={dist.map((o) => ({ Nota: o.nota, [cfg.nota1]: o.a, ...(cfg.nota2 ? { [cfg.nota2]: o.b } : {}) }))}
                arquivo={`${cfg.nome}-distribuicao-notas`}
              >
                <div role="img" aria-label="Gráfico de barras com a distribuição das notas" style={{ height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dist.map((o) => ({ nota: String(o.nota), [cfg.nota1]: o.a, ...(cfg.nota2 ? { [cfg.nota2]: o.b } : {}) }))}>
                      <CartesianGrid vertical={false} stroke="#e3e9e5" />
                      <XAxis dataKey="nota" stroke="#5b6b64" fontSize={12} />
                      <YAxis stroke="#5b6b64" fontSize={12} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey={cfg.nota1} fill={COR.verde} radius={[3, 3, 0, 0]} />
                      {cfg.nota2 && <Bar dataKey={cfg.nota2} fill={COR.azul2} radius={[3, 3, 0, 0]} />}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card
                titulo="Promotores, neutros e detratores"
                desc="Notas 9–10 são promotores, 7–8 neutros e 0–6 detratores. Base do NPS."
                dados={[{ Faixa: 'Detratores (0–6)', Avaliações: s.npsG.d }, { Faixa: 'Neutros (7–8)', Avaliações: s.npsG.u }, { Faixa: 'Promotores (9–10)', Avaliações: s.npsG.p }]}
                arquivo={`${cfg.nome}-faixas-nps`}
              >
                <Pizza nome="promotores, neutros e detratores" dados={[{ name: 'Detratores (0–6)', value: s.npsG.d }, { name: 'Neutros (7–8)', value: s.npsG.u }, { name: 'Promotores (9–10)', value: s.npsG.p }]} cores={[COR_FAIXA.d, COR_FAIXA.u, COR_FAIXA.p]} />
              </Card>
              <Card
                titulo="Sentimento dos comentários"
                desc="Classificação do texto em positivo, neutro ou negativo (a nota só desempata)."
                dados={[{ Sentimento: 'Positivo', Comentários: s.sent.p }, { Sentimento: 'Neutro', Comentários: s.sent.u }, { Sentimento: 'Negativo', Comentários: s.sent.n }]}
                arquivo={`${cfg.nome}-sentimento`}
              >
                <Pizza nome="sentimento dos comentários" dados={[{ name: 'Positivo', value: s.sent.p }, { name: 'Neutro', value: s.sent.u }, { name: 'Negativo', value: s.sent.n }]} cores={[COR_SENT.p, COR_SENT.u, COR_SENT.n]} />
              </Card>
            </div>
          </Section>

          <Section titulo="Pontos de melhoria e pontos de destaque" intro="Critérios marcados pelos cidadãos para justificar a nota. Cada barra é o percentual das marcações do grupo (o grupo soma 100%)." id="criterios">
            {niveis.map((nv) => (
              <div key={nv} className="bloco-nivel">
                <h3 className="sub">{NIVEL[nv]}</h3>
                <p className="desc">Critérios sobre {nv === 'servico' ? 'a execução do serviço' : nv === 'atendimento' ? 'o atendimento recebido' : cfg.id === 'portal' ? 'o Portal EXPRESSO' : 'o canal digital'}.</p>
                <div className="grid2">
                  {['melhoria', 'destaque'].map((g) => {
                    const grp = crit[`${g}|${nv}`];
                    const itens = (grp?.itens ?? []).map((i) => ({ ...i, curto: i.rotulo.length > 46 ? `${i.rotulo.slice(0, 45)}…` : i.rotulo }));
                    return (
                      <Card
                        key={g}
                        titulo={g === 'melhoria' ? 'Pontos de melhoria' : 'Pontos de destaque'}
                        desc={g === 'melhoria' ? 'O que os cidadãos apontaram para melhorar ou como justificaram a nota abaixo de 10.' : 'O que os cidadãos mais gostaram.'}
                        dados={itens.map((i) => ({ Critério: i.rotulo, Marcações: i.n, '%': +i.pct.toFixed(2) }))}
                        arquivo={`${cfg.nome}-${g}-${nv}`}
                      >
                        {itens.length ? <BarrasHoriz itens={itens} cor={g === 'melhoria' ? COR.verm : COR.verde} nome={`${g} — ${NIVEL[nv]}`} /> : <Estado tipo="vazio">Sem marcações neste recorte.</Estado>}
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
          </Section>

          {id === 'portal' && (
            <Section titulo="Acessos por hora e dia da semana" intro="Quando o Portal recebe mais acessos. Vale para meses completos incluídos no período." id="mapa">
              <MapaAcessos meses={vis.vol.meses} />
            </Section>
          )}

          {(cfg.unidade || cfg.servicos) && (
            <Section
              titulo={cfg.unidade ? 'Desempenho por unidade' : 'Desempenho por serviço'}
              intro={`${cfg.unidade ? 'Cada unidade' : 'Cada serviço'} com avaliações, notas médias, NPS${cfg.unidade ? ', atendimentos' : ', atendimentos no canal'} e taxa de avaliação. Clique no título da coluna para ordenar.`}
              id="ranking"
            >
              <DataTable caption={`Desempenho por ${cfg.unidade ? 'unidade' : 'serviço'} — ${cfg.nome}`} cols={colsRank} rows={rank} sort0={{ k: 'validas', dir: -1 }} max={25} />
            </Section>
          )}
        </>
      )}
    </div>
  );
}
