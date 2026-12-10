import { useEffect, useState } from 'react';
import { Section, DataTable, Estado } from './ui.jsx';
import { chamar, sessao, dicionarioAtivo } from '../lib/api.js';
import { processar, tipoArquivo } from '../lib/importar.js';
import { montarDicionario } from '../lib/sentimento.js';
import { D, fmtN } from '../lib/calc.js';

const TIPOS = {
  'bruto:vaptvupt': 'Avaliações Vapt Vupt',
  'bruto:balcao': 'Avaliações Balcão',
  'bruto:digitais': 'Avaliações Canais Digitais (Web, App e WhatsApp)',
  'bruto:portal': 'Avaliações Portal Web',
  'vol:vaptvupt': 'Atendimentos Vapt Vupt',
  'vol:balcao': 'Atendimentos Balcão',
  'vol:digitais': 'Atendimentos Canais Digitais',
  'vol:portal': 'Acessos Portal Web',
  'orgaos:': 'Órgãos dos serviços',
};
const rotuloTipo = (nome) => {
  const [a, b] = tipoArquivo(nome);
  return a ? TIPOS[`${a}:${b ?? ''}`] : null;
};
const fmtDataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');

function Login({ aoEntrar }) {
  const [primeiro, setPrimeiro] = useState(false);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [conf, setConf] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    if (primeiro && senha !== conf) return setErro('As senhas não conferem.');
    setOcupado(true);
    try {
      if (primeiro) await chamar('senha_inicial', { email, nova: senha });
      const s = await chamar('login', { email, senha });
      sessao.gravar(s);
      aoEntrar(s);
    } catch (e2) {
      setErro(e2.message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Section titulo={primeiro ? 'Primeiro acesso' : 'Entrar'} intro={primeiro ? 'Defina a senha comum da equipe (mínimo de 10 caracteres). Só é possível enquanto nenhuma senha tiver sido definida.' : 'Acesso restrito a e-mails autorizados. Informe o e-mail e a senha comum.'}>
      <form className="cfg-form" onSubmit={enviar}>
        <label>
          E-mail autorizado
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          {primeiro ? 'Nova senha' : 'Senha'}
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete={primeiro ? 'new-password' : 'current-password'} required minLength={primeiro ? 10 : 1} />
        </label>
        {primeiro && (
          <label>
            Repita a senha
            <input type="password" value={conf} onChange={(e) => setConf(e.target.value)} autoComplete="new-password" required />
          </label>
        )}
        {erro && <Estado tipo="erro">{erro}</Estado>}
        <div className="cfg-acoes">
          <button className="btn" type="submit" disabled={ocupado}>{ocupado ? 'Aguarde…' : primeiro ? 'Definir senha e entrar' : 'Entrar'}</button>
          <button className="btn sm" type="button" onClick={() => { setPrimeiro(!primeiro); setErro(''); }}>
            {primeiro ? 'Já tenho senha' : 'Primeiro acesso'}
          </button>
        </div>
      </form>
    </Section>
  );
}

function Importar({ recarregar }) {
  const [arquivos, setArquivos] = useState([]);
  const [fase, setFase] = useState('');
  const [msg, setMsg] = useState('');
  const [tratado, setTratado] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState('');
  const [canal, setCanal] = useState(''); // '' = todos os canais das planilhas

  async function escolher(e) {
    setTratado(null);
    setResultado(null);
    setErro('');
    setArquivos([...e.target.files]);
  }

  async function tratar() {
    setErro('');
    setResultado(null);
    setFase('tratando');
    try {
      setMsg('Carregando o dicionário de sentimento…');
      const { dicionario, invalidos } = montarDicionario(await dicionarioAtivo());
      if (!dicionario.positivos.length) throw new Error('Dicionário de sentimento vazio ou indisponível.');
      const dados = [];
      for (const f of arquivos) dados.push({ nome: f.name, dados: await f.arrayBuffer() });
      const out = await processar(dados, { unidades: D.unidades, dicionario, canais: canal ? [canal] : undefined }, setMsg);
      out.invalidos = invalidos;
      setTratado(out);
    } catch (e) {
      setErro(e.message);
    } finally {
      setFase('');
      setMsg('');
    }
  }

  async function gravar() {
    setErro('');
    setFase('gravando');
    const p = tratado.payload;
    const nomes = arquivos.map((a) => a.name).join('; ');
    const soma = { avaliacoes_novas: 0, avaliacoes_ignoradas: 0, volumes_novos: 0, volumes_atualizados: 0, volumes_ignorados: 0 };
    const acumula = (r) => {
      for (const k of Object.keys(soma)) soma[k] += r[k] ?? 0;
    };
    try {
      setMsg('Gravando cadastros, períodos e volumes…');
      const base = { unidades: p.unidades, servicos: p.servicos, criterios: p.criterios, periodos: p.periodos, volumes: p.volumes, volumes_dia: p.volumes_dia, portal: p.portal, avaliacoes: [], registrar: false };
      acumula((await chamar('importar', { payload: base })).resultado);
      const TAM = 1500;
      for (let i = 0; i < p.avaliacoes.length; i += TAM) {
        setMsg(`Gravando avaliações ${fmtN(Math.min(i + TAM, p.avaliacoes.length))} de ${fmtN(p.avaliacoes.length)}…`);
        const parte = p.avaliacoes.slice(i, i + TAM);
        acumula((await chamar('importar', { payload: { avaliacoes: parte, registrar: false } })).resultado);
      }
      const resumo = `${fmtN(soma.avaliacoes_novas)} avaliações novas, ${fmtN(soma.avaliacoes_ignoradas)} já existentes; volumes: ${fmtN(soma.volumes_novos)} novos, ${fmtN(soma.volumes_atualizados)} atualizados, ${fmtN(soma.volumes_ignorados)} já existentes`;
      await chamar('importar', { payload: { registrar: true, arquivo: `${nomes} — ${resumo}` } });
      setMsg('Atualizando o painel…');
      await recarregar();
      setResultado({ ...soma, resumo });
      setTratado(null);
      setArquivos([]);
    } catch (e) {
      setErro(`${e.message} O que já foi gravado permanece; é seguro enviar os mesmos arquivos de novo (não há duplicidade).`);
    } finally {
      setFase('');
      setMsg('');
    }
  }

  const reconhecidos = arquivos.filter((a) => rotuloTipo(a.name));
  const p = tratado?.payload;
  return (
    <Section titulo="Enviar planilhas" intro="Selecione as planilhas do período (atendimentos/acessos e bruto de avaliações; opcionalmente a de órgãos). O canal e o mês são identificados automaticamente, e só o que ainda não existe é acrescentado ao histórico.">
      <div className="cfg-form">
        <label>
          Planilhas (.xlsx)
          <input type="file" accept=".xlsx" multiple onChange={escolher} disabled={!!fase} />
        </label>
        <label>
          Gravar somente o canal
          <select value={canal} onChange={(e) => { setCanal(e.target.value); setTratado(null); setResultado(null); }} disabled={!!fase}>
            <option value="">Todos os canais das planilhas</option>
            <option value="whatsapp">Somente WhatsApp</option>
            <option value="app">Somente App</option>
            <option value="web">Somente Web (logado)</option>
            <option value="vaptvupt">Somente Vapt Vupt</option>
            <option value="balcao">Somente Balcão</option>
            <option value="portal">Somente Portal Web</option>
          </select>
        </label>
        {arquivos.length > 0 && (
          <ul className="cfg-lista">
            {arquivos.map((a) => (
              <li key={a.name}>
                <strong>{a.name}</strong> — {rotuloTipo(a.name) ?? <em>não reconhecido (será ignorado)</em>}
              </li>
            ))}
          </ul>
        )}
        <div className="cfg-acoes">
          <button className="btn" type="button" onClick={tratar} disabled={!!fase || !reconhecidos.length}>
            Tratar planilhas
          </button>
          {tratado && (
            <button className="btn" type="button" onClick={gravar} disabled={!!fase}>
              Gravar no painel
            </button>
          )}
        </div>
        {fase && <Estado tipo="vazio">{msg || 'Processando…'}</Estado>}
        {erro && <Estado tipo="erro">{erro}</Estado>}
        {resultado && (
          <Estado tipo="ok">
            Importação concluída: {resultado.resumo}. O painel já está atualizado.
          </Estado>
        )}
        {tratado && (
          <>
            <h3>Conferência antes de gravar</h3>
            <p className="desc">
              {fmtN(p.avaliacoes.length)} avaliações · {fmtN(p.volumes.length)} linhas de volume · {fmtN(p.servicos.length)} serviços · {fmtN(p.unidades.length)} unidades novas · {fmtN(p.criterios.length)} critérios. Revise o relatório; avisos com "!" ou "⚠" pedem atenção.
            </p>
            <pre className="cfg-log" tabIndex={0}>{tratado.log.join('\n')}</pre>
          </>
        )}
      </div>
    </Section>
  );
}

function Historico() {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    chamar('importacoes_listar').then((r) => setItens(r.itens), (e) => setErro(e.message));
  }, []);
  return (
    <Section titulo="Histórico de importações" intro="Últimas importações registradas, com quem enviou e o que foi acrescentado.">
      {erro && <Estado tipo="erro">{erro}</Estado>}
      {itens && (
        <DataTable
          caption="Importações"
          cols={[
            { k: 'quando', label: 'Quando', fmt: fmtDataHora },
            { k: 'email', label: 'Quem' },
            { k: 'arquivo', label: 'Arquivos e resultado' },
          ]}
          rows={itens}
          vazio="Nenhuma importação registrada ainda."
        />
      )}
    </Section>
  );
}

function Admin({ eu }) {
  const [emails, setEmails] = useState([]);
  const [log, setLog] = useState([]);
  const [novo, setNovo] = useState('');
  const [novoAdm, setNovoAdm] = useState(false);
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const carregar = async () => {
    try {
      setEmails((await chamar('emails_listar')).itens);
      setLog((await chamar('log_listar')).itens);
    } catch (e) {
      setErro(e.message);
    }
  };
  useEffect(() => {
    carregar();
  }, []);
  const agir = (fn, ok) => async (e) => {
    e?.preventDefault?.();
    setErro('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      await carregar();
    } catch (e2) {
      setErro(e2.message);
    }
  };
  return (
    <>
      <Section titulo="E-mails autorizados" intro="Quem pode entrar em Configurações. Administradores também gerenciam e-mails e a senha comum.">
        {erro && <Estado tipo="erro">{erro}</Estado>}
        {msg && <Estado tipo="ok">{msg}</Estado>}
        <DataTable
          caption="E-mails autorizados"
          cols={[
            { k: 'email', label: 'E-mail' },
            { k: 'administrador', label: 'Perfil', fmt: (v) => (v ? 'Administrador' : 'Usuário') },
            { k: 'ativo', label: 'Situação', fmt: (v) => (v ? 'Ativo' : 'Desativado') },
            {
              k: 'acoes',
              label: 'Ações',
              render: (r) =>
                r.email === eu ? (
                  <em>você</em>
                ) : (
                  <span className="cfg-acoes">
                    <button type="button" className="btn sm" onClick={agir(() => chamar('emails_alterar', { email: r.email, ativo: !r.ativo }), 'Situação alterada.')}>{r.ativo ? 'Desativar' : 'Ativar'}</button>
                    <button type="button" className="btn sm" onClick={agir(() => chamar('emails_alterar', { email: r.email, administrador: !r.administrador }), 'Perfil alterado.')}>{r.administrador ? 'Tornar usuário' : 'Tornar administrador'}</button>
                    <button type="button" className="btn sm" onClick={() => window.confirm(`Remover ${r.email}?`) && agir(() => chamar('emails_remover', { email: r.email }), 'E-mail removido.')()}>Remover</button>
                  </span>
                ),
            },
          ]}
          rows={emails}
        />
        <form className="cfg-form" onSubmit={agir(() => chamar('emails_adicionar', { email: novo, administrador: novoAdm }).then(() => setNovo('')), 'E-mail adicionado.')}>
          <label>
            Adicionar e-mail
            <input type="email" value={novo} onChange={(e) => setNovo(e.target.value)} required />
          </label>
          <label className="cfg-check">
            <input type="checkbox" checked={novoAdm} onChange={(e) => setNovoAdm(e.target.checked)} /> Administrador
          </label>
          <div className="cfg-acoes"><button className="btn" type="submit">Adicionar</button></div>
        </form>
      </Section>
      <Section titulo="Senha comum" intro="Trocar a senha encerra as demais sessões abertas. Mínimo de 10 caracteres.">
        <form className="cfg-form" onSubmit={agir(() => chamar('senha_trocar', { nova: senha }).then(() => setSenha('')), 'Senha trocada.')}>
          <label>
            Nova senha
            <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} minLength={10} autoComplete="new-password" required />
          </label>
          <div className="cfg-acoes"><button className="btn" type="submit">Trocar senha</button></div>
        </form>
      </Section>
      <Section titulo="Registro de atividades" intro="Últimas 100 ações (entradas, importações e alterações de acesso).">
        <DataTable
          caption="Registro de atividades"
          cols={[
            { k: 'quando', label: 'Quando', fmt: fmtDataHora },
            { k: 'email', label: 'E-mail' },
            { k: 'acao', label: 'Ação' },
          ]}
          rows={log}
          max={20}
        />
      </Section>
    </>
  );
}

export default function Config({ recarregar }) {
  const [s, setS] = useState(sessao.ler());
  const [aba, setAba] = useState('importar');
  useEffect(() => {
    if (s) chamar('me').catch(() => setS(null));
  }, []);
  const sair = async () => {
    try {
      await chamar('logout');
    } catch {
      /* sessão já expirada */
    }
    sessao.limpar();
    setS(null);
  };
  if (!s) {
    return (
      <div className="wrap">
        <h1 className="t">Configurações</h1>
        <Login aoEntrar={setS} />
      </div>
    );
  }
  const abas = [['importar', 'Enviar planilhas'], ['historico', 'Histórico'], ...(s.administrador ? [['admin', 'Administração']] : [])];
  return (
    <div className="wrap">
      <h1 className="t">Configurações</h1>
      <p className="intro">
        Conectado como <strong>{s.email}</strong> ({s.administrador ? 'administrador' : 'usuário'}).{' '}
        <button type="button" className="btn sm" onClick={sair}>Sair</button>
      </p>
      <nav className="tabs no-print" aria-label="Seções de Configurações">
        {abas.map(([k, n]) => (
          <a key={k} href="#/configuracoes" aria-current={aba === k ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setAba(k); }}>
            {n}
          </a>
        ))}
      </nav>
      {aba === 'importar' && <Importar recarregar={recarregar} />}
      {aba === 'historico' && <Historico />}
      {aba === 'admin' && s.administrador && <Admin eu={s.email} />}
    </div>
  );
}
