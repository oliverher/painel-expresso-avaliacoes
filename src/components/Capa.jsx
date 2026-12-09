import { CANAIS, temDados, meses, nomeMes } from '../lib/calc.js';
import { Icon } from './ui.jsx';

export default function Capa() {
  const ms = meses();
  return (
    <div className="capa wrap">
      <p className="eyebrow">Atendimento ao cidadão • Canais integrados</p>
      <h1 className="capa-t">Painel de monitoramento:</h1>
      <div className="capa-linha" aria-hidden="true" />

      <ul className="canais-grid" aria-label="Canais de atendimento">
        {CANAIS.map((c) => {
          const ok = temDados(c.id);
          return (
            <li key={c.id}>
              <a className="canal-card" href={`#/canal/${c.id}`}>
                <span className={`canal-ico tom-${c.tom}`}>
                  <Icon nome={c.icone} tam={26} />
                </span>
                <span className="canal-txt">
                  <h3>{c.nome}</h3>
                  <p className="desc">{c.desc}</p>
                </span>
                <span className={`dot ${ok ? 'on' : ''}`} role="img" aria-label={ok ? 'Dados carregados' : 'Sem dados carregados'} title={ok ? 'Dados carregados' : 'Sem dados carregados'} />
              </a>
            </li>
          );
        })}
      </ul>

      <div className="capa-info">
        <span className="go" aria-hidden="true">GO</span>
        <div>
          <h2>Selecione um canal acima</h2>
          <p className="intro">Clique em qualquer um dos 6 retângulos para visualizar os indicadores em tempo real do canal.</p>
        </div>
      </div>
      <p className="capa-meses">{ms.length ? `Dados carregados: ${ms.map(nomeMes).join(', ')}` : 'Nenhum período carregado.'}</p>
    </div>
  );
}
