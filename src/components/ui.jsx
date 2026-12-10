import { useState } from 'react';
import { PAGES, indiceAtual } from '../pages.js';
import { exportarExcel } from '../lib/export.js';
import { fmtN, fmt2 } from '../lib/calc.js';

const ICONES = {
  building: 'M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 7h3M8 11h3M8 15h3',
  desk: 'M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 16l3 2 3-2 3 2 3-2M3 21h18M5 21v-3M19 21v-3',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
  lock: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V8a4 4 0 0 1 8 0v3M12 15v2',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  chat: 'M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12zM9 12h.01M12 12h.01M15 12h.01',
  print: 'M7 9V3h10v6M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v7H7z',
  excel: 'M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4M9 12l4 5M13 12l-4 5',
  html: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  download: 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14',
  filter: 'M4 5h16l-6 7v6l-4 2v-8z',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  up: 'M12 19V5M6 11l6-6 6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  right: 'M5 12h14M13 6l6 6-6 6',
  home: 'M4 11l8-7 8 7M6 10v10h12V10',
};

export function Icon({ nome, tam = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONES[nome]} />
    </svg>
  );
}

// Ícone clicável (R04): botão real, 44x44, rótulo acessível e title.
export function IconBtn({ icone, rotulo, onClick, texto, pressed, className = '' }) {
  return (
    <button type="button" className={`icon-btn ${texto ? 'com-texto' : ''} ${className}`} aria-label={rotulo} title={rotulo} onClick={onClick} aria-pressed={pressed}>
      <Icon nome={icone} />
      {texto && <span>{texto}</span>}
    </button>
  );
}

export function Section({ titulo, intro, children, id, className = '' }) {
  return (
    <section className={`sec ${className}`} id={id} aria-labelledby={id ? `${id}-t` : undefined}>
      <h2 id={id ? `${id}-t` : undefined}>{titulo}</h2>
      <p className="intro">{intro}</p>
      {children}
    </section>
  );
}

export function Kpi({ rotulo, valor, explica, extra, tom }) {
  return (
    <div className={`kpi ${tom ? `kpi-${tom}` : ''}`}>
      <h3>{rotulo}</h3>
      <p className="kpi-v">{valor}</p>
      {extra}
      <p className="desc">{explica}</p>
    </div>
  );
}

const celula = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? fmtN(v) : fmt2(v)) : v ?? '—');

export function DataTable({ cols, rows, caption, sort0, max = 0, vazio = 'Nenhum registro para os filtros selecionados.', rodape }) {
  const [sort, setSort] = useState(sort0 ?? null);
  const [todos, setTodos] = useState(false);
  let linhas = rows;
  if (sort) {
    const { k, dir } = sort;
    linhas = [...rows].sort((a, b) => {
      const x = a[k];
      const y = b[k];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR')) * dir;
    });
  }
  const corte = max && !todos && linhas.length > max;
  const vis = corte ? linhas.slice(0, max) : linhas;
  return (
    <div className="tabela-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="tabela">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.k} scope="col" className={c.num ? 'num' : ''} aria-sort={sort?.k === c.k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => setSort((s) => ({ k: c.k, dir: s?.k === c.k ? -s.dir : c.num ? -1 : 1 }))}>
                  {c.label}
                  <span aria-hidden="true">{sort?.k === c.k ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {vis.length === 0 && (
            <tr>
              <td colSpan={cols.length} className="vazio">
                {vazio}
              </td>
            </tr>
          )}
          {vis.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c.k} className={c.num ? 'num' : ''}>
                  {c.render ? c.render(r) : c.fmt ? c.fmt(r[c.k], r) : celula(r[c.k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {rodape && <tfoot>{rodape}</tfoot>}
      </table>
      {corte && (
        <button type="button" className="btn sm no-export" onClick={() => setTodos(true)}>
          Mostrar todos os {fmtN(linhas.length)} registros
        </button>
      )}
    </div>
  );
}

// Cartão de gráfico: h3 + explicação (R03) + ícones clicáveis de ver dados e baixar (R04).
export function Card({ titulo, desc, children, dados, arquivo, largo, leitura }) {
  const [ver, setVer] = useState(false);
  const cols = dados?.length ? Object.keys(dados[0]).map((k) => ({ k, label: k, num: typeof dados[0][k] === 'number' })) : [];
  return (
    <article className={`card ${largo ? 'largo' : ''}`}>
      <header className="card-h">
        <div>
          <h3>{titulo}</h3>
          <p className="desc">{desc}</p>
        </div>
        {dados && (
          <div className="acoes no-export">
            <IconBtn icone="table" rotulo={ver ? `Ocultar dados de ${titulo}` : `Ver dados de ${titulo}`} pressed={ver} onClick={() => setVer((v) => !v)} />
            <IconBtn icone="download" rotulo={`Baixar dados de ${titulo} em Excel`} onClick={() => exportarExcel(arquivo || titulo, [{ nome: 'Dados', linhas: dados }])} />
          </div>
        )}
      </header>
      {leitura && <p className="leitura">{leitura}</p>}
      {children}
      {ver && dados && <DataTable cols={cols} rows={dados} caption={`Dados de ${titulo}`} />}
    </article>
  );
}

export function Estado({ tipo, children }) {
  return (
    <div className={`estado estado-${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'} aria-live="polite">
      {children}
    </div>
  );
}

export function Header({ hash }) {
  const i = indiceAtual(hash);
  return (
    <header className="top no-print">
      <div className="wrap topo">
        <a className="brand" href="#/" aria-label="Página inicial">
          <img className="logo" src={`${import.meta.env.BASE_URL}logo-goias.png`} alt="" width="100" height="50" />
          <span>
            Painel Executivo EXPRESSO
            <small>Programa EXPRESSO · Governo do Estado de Goiás</small>
          </span>
        </a>
        <nav aria-label="Principal" className="menu">
          {PAGES.map((p, k) => (
            <a key={p.href} href={p.href} aria-current={k === i ? 'page' : undefined} title={p.desc}>
              {p.title}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

// Barra Voltar e Seguir (R06): segue a lista única de páginas.
export function Pager({ hash }) {
  const i = indiceAtual(hash);
  const item = (p, cls, rot) =>
    p ? (
      <a className={`pager-btn ${cls}`} href={p.href} rel={cls}>
        <small>{rot}</small>
        <strong>{p.title}</strong>
      </a>
    ) : (
      <span className={`pager-btn ${cls}`} aria-disabled="true">
        <small>{rot}</small>
        <strong>—</strong>
      </span>
    );
  return (
    <nav className="pager no-export no-print" aria-label="Navegação entre páginas">
      {item(PAGES[i - 1], 'prev', 'Voltar')}
      {item(PAGES[i + 1], 'next', 'Seguir')}
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="rodape no-print">
      <div className="wrap rodape-in">
        <nav aria-label="Rodapé" className="menu">
          {PAGES.map((p) => (
            <a key={p.href} href={p.href}>
              {p.title}
            </a>
          ))}
        </nav>
        <p>Painel Executivo de Monitoramento das Avaliações no EXPRESSO · Governo do Estado de Goiás</p>
        <a className="topo-link" href="#conteudo" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0 }); }}>
          <Icon nome="up" tam={16} /> Voltar ao topo
        </a>
      </div>
    </footer>
  );
}
