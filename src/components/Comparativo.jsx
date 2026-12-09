import { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { CANAIS, visaoCanal, intervalo, zona, fmtData, fmtN, fmt1, fmt2, fmtPct, fmtTaxa } from '../lib/calc.js';
import { exportarExcel, exportarHtml, imprimir } from '../lib/export.js';
import { Section, Card, DataTable, IconBtn } from './ui.jsx';

const limites = () => {
  const ex = CANAIS.map((c) => intervalo(c.id)).filter((e) => e.ini);
  return { ini: ex.map((e) => e.ini).sort()[0], fim: ex.map((e) => e.fim).sort().slice(-1)[0] };
};

export function linhasCanais(ini, fim) {
  return CANAIS.map((c) => {
    const v = visaoCanal(c.id, { ini, fim, u: '', s: '', o: '' });
    const z = zona(v.s.npsG.nps);
    return {
      id: c.id,
      canal: c.nome,
      volume: v.vol.total,
      validas: v.s.validas,
      taxa: v.taxa,
      mediaA: v.s.mediaA,
      mediaB: v.s.mediaB,
      nps: v.s.npsG.nps,
      zona: z?.nome ?? '—',
      zonaId: z?.id,
      pp: v.s.npsG.pp,
      pd: v.s.npsG.pd,
      comentarios: v.s.comentarios,
      pos: v.s.comentarios ? (v.s.sent.p / v.s.comentarios) * 100 : null,
      neg: v.s.comentarios ? (v.s.sent.n / v.s.comentarios) * 100 : null,
    };
  });
}

function Barras({ dados, chave, fmt, cor, nome }) {
  return (
    <div role="img" aria-label={`Gráfico de barras: ${nome}`} style={{ height: 280 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e3e9e5" />
          <XAxis dataKey="canal" stroke="#5b6b64" fontSize={11} interval={0} tickFormatter={(v) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)} />
          <YAxis stroke="#5b6b64" fontSize={12} />
          <Tooltip formatter={(v) => fmt(v)} />
          <Bar dataKey={chave} radius={[4, 4, 0, 0]} label={{ position: 'top', fontSize: 11, formatter: (v) => fmt(v), fill: '#33433b' }}>
            {dados.map((d) => (
              <Cell key={d.id} fill={cor(d)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Comparativo() {
  const lim = useMemo(limites, []);
  const [f, setF] = useState(lim);
  const [r, setR] = useState(lim);
  const linhas = useMemo(() => linhasCanais(f.ini, f.fim), [f]);
  const COR_Z = { excelencia: '#00663a', qualidade: '#12408f', aperfeicoamento: '#b42318' };
  const cols = [
    { k: 'canal', label: 'Canal' },
    { k: 'volume', label: 'Atendimentos / acessos', num: true, fmt: fmtN },
    { k: 'validas', label: 'Avaliações válidas', num: true, fmt: fmtN },
    { k: 'taxa', label: 'Taxa de avaliação', num: true, fmt: fmtTaxa },
    { k: 'mediaA', label: 'Nota média do canal', num: true, fmt: fmt2 },
    { k: 'mediaB', label: 'Nota média do serviço', num: true, fmt: fmt2 },
    { k: 'nps', label: 'NPS geral', num: true, fmt: fmt1 },
    { k: 'zona', label: 'Zona' },
    { k: 'pos', label: 'Comentários positivos', num: true, fmt: (v) => fmtPct(v, 0) },
    { k: 'neg', label: 'Comentários negativos', num: true, fmt: (v) => fmtPct(v, 0) },
  ];
  const excel = () =>
    exportarExcel(`Comparativo-canais-${f.ini}-a-${f.fim}`, [
      {
        nome: 'Comparativo',
        linhas: linhas.map((l) => ({
          Canal: l.canal,
          'Atendimentos / acessos': l.volume,
          'Avaliações válidas': l.validas,
          'Taxa de avaliação (%)': l.taxa != null ? +l.taxa.toFixed(2) : null,
          'Nota média do canal': l.mediaA != null ? +l.mediaA.toFixed(2) : null,
          'Nota média do serviço': l.mediaB != null ? +l.mediaB.toFixed(2) : null,
          'NPS geral': l.nps != null ? +l.nps.toFixed(1) : null,
          Zona: l.zona,
          'Comentários positivos (%)': l.pos != null ? +l.pos.toFixed(1) : null,
          'Comentários negativos (%)': l.neg != null ? +l.neg.toFixed(1) : null,
        })),
      },
    ]);
  const comDados = linhas.filter((l) => l.validas > 0);
  return (
    <div className="wrap">
      <div className="titulo">
        <h1 className="t">Comparativo entre canais</h1>
        <p className="intro">Os seis canais lado a lado: volume, avaliações, taxa de avaliação, notas, NPS e comentários. Use o período para comparar o mesmo intervalo em todos.</p>
      </div>
      <form className="filtros card no-export" aria-label="Período do comparativo" onSubmit={(e) => { e.preventDefault(); setF(r); }}>
        <div className="campos">
          <label>Data inicial<input type="date" value={r.ini} min={lim.ini} max={r.fim} onChange={(e) => setR({ ...r, ini: e.target.value })} /></label>
          <label>Data final<input type="date" value={r.fim} min={r.ini} max={lim.fim} onChange={(e) => setR({ ...r, fim: e.target.value })} /></label>
        </div>
        <div className="botoes">
          <button type="submit" className="btn">Aplicar filtros</button>
          <button type="button" className="btn sec-btn" onClick={() => { setR(lim); setF(lim); }}>Limpar filtros</button>
        </div>
      </form>
      <p className="estado-filtro" aria-live="polite">Filtros aplicados — Período: {fmtData(f.ini)} a {fmtData(f.fim)}</p>
      <div className="acoes-barra no-export no-print">
        <IconBtn icone="print" rotulo="Imprimir ou salvar em PDF" texto="Imprimir / salvar em PDF" onClick={imprimir} />
        <IconBtn icone="excel" rotulo="Exportar para Excel" texto="Exportar para Excel" onClick={excel} />
        <IconBtn icone="html" rotulo="Exportar em HTML" texto="Exportar em HTML" onClick={() => exportarHtml('Comparativo-canais', 'Comparativo entre canais — Painel EXPRESSO')} />
      </div>

      <Section titulo="Quadro comparativo" intro="Uma linha por canal. Volume e taxa só aparecem quando o período cobre um mês completo; Portal Web não tem nota de serviço." id="quadro">
        <DataTable caption="Comparativo entre canais" cols={cols} rows={linhas} sort0={{ k: 'validas', dir: -1 }} />
      </Section>

      <Section titulo="Gráficos comparativos" intro="Os mesmos indicadores em barras, para ver rapidamente onde cada canal está melhor ou pior." id="graficos">
        <div className="grid2">
          <Card titulo="NPS geral por canal" desc="Cor da barra segue a zona: Em Aperfeiçoamento, Qualidade ou Excelência." dados={comDados.map((l) => ({ Canal: l.canal, NPS: l.nps != null ? +l.nps.toFixed(1) : null, Zona: l.zona }))} arquivo="Comparativo-nps">
            <Barras dados={comDados} chave="nps" fmt={fmt1} cor={(d) => COR_Z[d.zonaId] ?? '#8a9a93'} nome="NPS geral por canal" />
          </Card>
          <Card titulo="Nota média do canal" desc="Média das notas de 0 a 10 dadas ao atendimento ou canal." dados={comDados.map((l) => ({ Canal: l.canal, 'Nota média': l.mediaA != null ? +l.mediaA.toFixed(2) : null }))} arquivo="Comparativo-nota">
            <Barras dados={comDados} chave="mediaA" fmt={fmt2} cor={() => '#00663a'} nome="Nota média do canal" />
          </Card>
          <Card titulo="Avaliações válidas" desc="Quantidade de avaliações consideradas em cada canal." dados={comDados.map((l) => ({ Canal: l.canal, Avaliações: l.validas }))} arquivo="Comparativo-avaliacoes">
            <Barras dados={comDados} chave="validas" fmt={fmtN} cor={() => '#12408f'} nome="Avaliações válidas" />
          </Card>
          <Card titulo="Taxa de avaliação" desc="Avaliações válidas divididas pelos atendimentos ou acessos do canal." dados={comDados.filter((l) => l.taxa != null).map((l) => ({ Canal: l.canal, 'Taxa (%)': +l.taxa.toFixed(2) }))} arquivo="Comparativo-taxa">
            <Barras dados={comDados.filter((l) => l.taxa != null)} chave="taxa" fmt={(v) => fmtPct(v, 2)} cor={() => '#b7791f'} nome="Taxa de avaliação" />
          </Card>
        </div>
      </Section>
    </div>
  );
}
