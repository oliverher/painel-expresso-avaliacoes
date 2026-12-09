import { useMemo, useState } from 'react';
import { CANAIS, intervalo, nomeMes, meses, fmtN, fmt1 } from '../lib/calc.js';
import { exportarExcel, imprimir } from '../lib/export.js';
import { linhasCanais } from './Comparativo.jsx';
import { Section, IconBtn, DataTable } from './ui.jsx';

export default function Nps() {
  const [resumo, setResumo] = useState(false);
  const lim = useMemo(() => {
    const ex = CANAIS.map((c) => intervalo(c.id)).filter((e) => e.ini);
    return { ini: ex.map((e) => e.ini).sort()[0], fim: ex.map((e) => e.fim).sort().slice(-1)[0] };
  }, []);
  const linhas = useMemo(() => linhasCanais(lim.ini, lim.fim).filter((l) => l.validas > 0), [lim]);
  const ms = meses().map(nomeMes).join(', ');
  const xl = () =>
    exportarExcel('Entenda-o-NPS', [
      {
        nome: 'NPS por canal',
        linhas: linhas.map((l) => ({ Canal: l.canal, 'Avaliações válidas': l.validas, 'Promotores (%)': l.pp != null ? +l.pp.toFixed(1) : null, 'Detratores (%)': l.pd != null ? +l.pd.toFixed(1) : null, NPS: l.nps != null ? +l.nps.toFixed(1) : null, Zona: l.zona })),
      },
      {
        nome: 'Regras',
        linhas: [
          { Faixa: 'Notas 0 a 6', Classe: 'Detratores', Painel: 'Pontos de Melhoria' },
          { Faixa: 'Notas 7 e 8', Classe: 'Neutros', Painel: 'Neutros (contam no total, não entram na subtração)' },
          { Faixa: 'Notas 9 e 10', Classe: 'Promotores', Painel: 'Pontos de Destaque' },
          { Faixa: 'NPS de -100 a 49,99', Classe: 'Em Aperfeiçoamento', Painel: '' },
          { Faixa: 'NPS de 50 a 74,99', Classe: 'Qualidade', Painel: '' },
          { Faixa: 'NPS de 75 a 100', Classe: 'Excelência', Painel: '' },
        ],
      },
    ]);
  return (
    <div className="wrap nps-page">
      <div className="titulo">
        <h1 className="t">Entenda o NPS</h1>
        <p className="intro">Veja como o indicador é calculado e interpretado no Painel Executivo EXPRESSO. Período carregado: {ms}.</p>
      </div>
      <div className="acoes-barra no-print no-export">
        <IconBtn icone="info" rotulo={resumo ? 'Ocultar resumo rápido' : 'Ver resumo rápido'} texto="Ver resumo rápido" pressed={resumo} onClick={() => setResumo((v) => !v)} />
        <IconBtn icone="excel" rotulo="Exportar para Excel" texto="Exportar Excel" onClick={xl} />
        <IconBtn icone="print" rotulo="Imprimir" texto="Imprimir" onClick={imprimir} />
      </div>
      {resumo && (
        <aside className="resumo-rapido" role="note">
          <h2>Resumo rápido</h2>
          <p className="intro">NPS = % de promotores (notas 9 e 10) menos % de detratores (notas 0 a 6). Notas 7 e 8 são neutras. Resultado de −100 a +100.</p>
          <ul>
            <li>Abaixo de 50: Em Aperfeiçoamento.</li>
            <li>De 50 a 74,99: Qualidade.</li>
            <li>75 ou mais: Excelência.</li>
          </ul>
        </aside>
      )}

      <Section titulo="O que é o NPS?" intro="O NPS é um indicador usado para medir a percepção de satisfação dos cidadãos em relação aos canais de atendimento e aos serviços avaliados." id="oque">
        <p>No Painel Executivo EXPRESSO, ele ajuda a identificar pontos de melhoria, pontos de destaque e oportunidades de aprimoramento da experiência do cidadão.</p>
      </Section>

      <Section titulo="Como as notas são classificadas?" intro="Cada nota de 0 a 10 cai em uma de três faixas, e cada faixa tem um papel no painel." id="faixas">
        <div className="faixas">
          <article className="faixa faixa-d">
            <p className="faixa-n">Notas 0 a 6</p>
            <h3>Detratores</h3>
            <p className="desc">Indicam cidadãos insatisfeitos ou que encontraram dificuldades na utilização do canal ou do serviço.</p>
            <p className="faixa-c">Classificação no painel: <strong>Pontos de Melhoria</strong></p>
          </article>
          <article className="faixa faixa-u">
            <p className="faixa-n">Notas 7 e 8</p>
            <h3>Neutros</h3>
            <p className="desc">Avaliação intermediária. Contam no total de avaliações, mas não entram no cálculo direto do NPS.</p>
            <p className="faixa-c">Classificação no painel: <strong>Neutros</strong></p>
          </article>
          <article className="faixa faixa-p">
            <p className="faixa-n">Notas 9 e 10</p>
            <h3>Promotores</h3>
            <p className="desc">Indicam cidadãos satisfeitos, que avaliaram positivamente o canal ou o serviço.</p>
            <p className="faixa-c">Classificação no painel: <strong>Pontos de Destaque</strong></p>
          </article>
        </div>
      </Section>

      <Section titulo="Como o NPS é calculado?" intro="Subtrai-se o percentual de detratores do percentual de promotores; os neutros ficam fora da subtração." id="calculo">
        <p className="formula">NPS = % de Promotores − % de Detratores</p>
        <h3 className="sub">Exemplo prático</h3>
        <p className="desc">Em 100 avaliações: 70 notas 9 ou 10, 20 notas 7 ou 8 e 10 notas de 0 a 6.</p>
        <div className="exemplo">
          <div><span>Promotores</span><strong>70%</strong></div>
          <div><span>Neutros</span><strong>20%</strong></div>
          <div><span>Detratores</span><strong>10%</strong></div>
          <div className="res"><span>NPS = 70% − 10%</span><strong>60</strong></div>
        </div>
      </Section>

      <Section titulo="Zonas de classificação no painel" intro="As zonas facilitam a leitura gerencial. A classificação considera o NPS Geral." id="zonas">
        <div className="faixas">
          <article className="faixa zona-aperfeicoamento-card"><h3>Em Aperfeiçoamento</h3><p className="desc">Serviços em estágio de aperfeiçoamento.</p><p className="faixa-n">NPS de −100 a 49,99</p></article>
          <article className="faixa zona-qualidade-card"><h3>Qualidade</h3><p className="desc">Serviços com qualidade percebida.</p><p className="faixa-n">NPS de 50 a 74,99</p></article>
          <article className="faixa zona-excelencia-card"><h3>Excelência</h3><p className="desc">Serviços com desempenho de excelência.</p><p className="faixa-n">NPS de 75 a 100</p></article>
        </div>
      </Section>

      <Section titulo="NPS atual por canal" intro={`Resultado real dos canais com avaliações em ${ms}, calculado com as regras acima.`} id="atual">
        <DataTable
          caption="NPS geral por canal"
          cols={[
            { k: 'canal', label: 'Canal' },
            { k: 'validas', label: 'Avaliações válidas', num: true, fmt: fmtN },
            { k: 'pp', label: 'Promotores', num: true, fmt: (v) => `${fmt1(v)}%` },
            { k: 'pd', label: 'Detratores', num: true, fmt: (v) => `${fmt1(v)}%` },
            { k: 'nps', label: 'NPS', num: true, fmt: fmt1 },
            { k: 'zona', label: 'Zona', render: (r) => <span className={`zona zona-${r.zonaId}`}>{r.zona}</span> },
          ]}
          rows={linhas}
          sort0={{ k: 'nps', dir: -1 }}
        />
      </Section>

      <Section titulo="Como interpretar no contexto dos serviços públicos?" intro="O NPS é um indicador de percepção do cidadão e não deve ser analisado isoladamente." id="interpretar">
        <p>A interpretação deve considerar também os comentários, os pontos de melhoria, os pontos de destaque, o volume de avaliações, o canal utilizado e as características do serviço público avaliado.</p>
        <h3 className="sub">Para que o NPS serve no painel?</h3>
        <p className="desc">Seis usos principais, do diagnóstico à decisão.</p>
        <ul className="lista">
          <li>Identificar serviços e canais com maior insatisfação.</li>
          <li>Priorizar melhorias na experiência digital do cidadão.</li>
          <li>Acompanhar a evolução dos resultados ao longo do tempo.</li>
          <li>Reconhecer serviços com bom desempenho.</li>
          <li>Apoiar decisões da gestão com base em dados.</li>
          <li>Subsidiar a Central de TI na análise de melhorias dos canais digitais.</li>
        </ul>
      </Section>
    </div>
  );
}
