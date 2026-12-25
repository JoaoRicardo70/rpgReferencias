import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import useStore from '../../stores/useStore';
import { getMaximo } from '../../core/attributes.js';
import { fracaoDaAdaptacao } from '../../core/origemAdaptacao';
import { fatorAdaptacao, getTurnosAdaptacao, mediaAdaptacao, zerarAdaptacao } from '../../core/adaptacao';
import AdaptacaoPorTipo from './AdaptacaoPorTipo';
import AdaptacaoOrigem from './AdaptacaoOrigem';
import AdaptacaoFracao from './AdaptacaoFracao';
import { zenkaiLigado, calcularZenkai, zerarZenkai, lerTelemetriaZenkai } from '../../core/zenkai';
import { rotuloComPolaridade } from '../../core/polaridade';
import { useFichaAtiva, useCallSaveAtivo } from './FichaAlvoContext';
import AbasCapitulos from './AbasCapitulos';
import { CATEGORIAS_PODER } from '../../core/categoriasPoder';
import {
    SELOS_HIERARQUIA, GRAUS_HIERARQUIA, GRAU_PADRAO_SINGULARIDADE, CAPITULO_DA_VERTENTE, LABEL_CAPITULO_CLASSIFICACAO,
    lerSelosHierarquia, grauDaSingularidade, grauParaReligar, valorDoSelo, partesVisiveisClassificacao, parteSeladaParaJogador,
} from '../../core/partesClassificacao';
import {
    PASSO_ACESSO, MARCO_SALTO, MARCO_EXTRA, MARCOS_SINGULARIDADE, acessoDaSingularidade, normalizarAcesso, resumoDespertares,
    proximoDegrau, divisorIndividualDaFicha, ligarReducaoAutomatica, desligarReducaoAutomatica,
} from '../../core/singularidadeAcesso';
import {
    arquivoDaSingularidade, resolverItemDaEntrada, podeDesbloquear, desbloquearEntrada, entradaJaDesbloqueada,
    confirmarEntrada, descartarEntrada, adicionarEntradaLivre, rotuloCategoriaEntrada,
} from '../../core/singularidade';

// ==========================================
// 🌌 CONSTANTES DE ELEMENTOS
// ==========================================
const ELEMENTOS_OPCOES = [
    { label: 'Elementos Básicos', opcoes: ['Fogo', 'Agua', 'Raio', 'Terra', 'Vento'] },
    { label: 'Básicos Verdadeiros', opcoes: ['Fogo Verdadeiro', 'Agua Verdadeira', 'Raio Verdadeiro', 'Terra Verdadeira', 'Vento Verdadeiro'] },
    { label: 'Elementos Avançados', opcoes: ['Solar', 'Energia', 'Gelo', 'Vacuo', 'Natureza'] },
    { label: 'Avançados Verdadeiros', opcoes: ['Solar Verdadeiro', 'Energia Verdadeira', 'Gelo Verdadeiro', 'Vacuo Verdadeiro', 'Natureza Verdadeira'] },
    { label: 'Elementos Primordiais', opcoes: ['Luz', 'Trevas', 'Ether', 'Celestial', 'Infernal', 'Caos', 'Criacao', 'Destruicao', 'Cosmos'] },
    { label: 'Elementos Astrais', opcoes: ['Vida', 'Morte', 'Vazio'] },
    { label: 'Kekkei Genkai / Touta', opcoes: ['Elemento Madeira', 'Elemento Mineral', 'Elemento Cinzas', 'Elemento Igneo', 'Elemento Lava', 'Elemento Vapor', 'Elemento Nevoa', 'Elemento Tempestade', 'Elemento Areia', 'Elemento Tufao', 'Elemento Velocidade', 'Elemento Poeira', 'Elemento Calor', 'Elemento Cal', 'Elemento Carbono', 'Elemento Veneno', 'Elemento Magnetismo', 'Elemento Som'] },
    { label: 'Magias Ancestrais', opcoes: ['Truques Ancestrais', 'Magia de Sangue', 'Magia de Osso', 'Magia Draconica', 'Magia de Borracha', 'Magia de Espelho', 'Magia de Sal', 'Magia de Alma', 'Magia de Tremor', 'Magia de Gravidade', 'Magia de Tempo', 'Magia de Equipamento', 'Magia de Explosao', 'Magia Espacial', 'Magia de Metamorfose'] },
    { label: 'Magias Arcanas/Negras', opcoes: ['Truques Arcanos/Negros', 'Magias Arcanas/Negra de 1º Ciclo', 'Magias Arcanas/Negra de 2º Ciclo', 'Magias Arcanas/Negra de 3º Ciclo', 'Magias Arcanas/Negra de 4º Ciclo', 'Magias Arcanas/Negra de 5º Ciclo', 'Magias Arcanas/Negra de 6º Ciclo', 'Magias Arcanas/Negra de 7º Ciclo', 'Magias Arcanas/Negra de 8º Ciclo', 'Magias Arcanas/Negra de 9º Ciclo', 'Magias Arcanas/Negra de 10º Ciclo'] },
    { label: 'Magias de Ciclo', opcoes: ['Truques de Ciclo', 'Magias de 1º Ciclo', 'Magias de 2º Ciclo', 'Magias de 3º Ciclo', 'Magias de 4º Ciclo', 'Magias de 5º Ciclo', 'Magias de 6º Ciclo', 'Magias de 7º Ciclo', 'Magias de 8º Ciclo', 'Magias de 9º Ciclo', 'Magias de 10º Ciclo'] },
    { label: 'Manifestações e Fusões', opcoes: ['Aura Pura', 'Projeção de Aura', 'Artes Marciais', 'Reforço Físico', 'Fusões Básicas', 'Fusões Avançadas'] }
];

// ==========================================
// 🧠 CONTEXTO ISOLADO DA CLASSIFICAÇÃO
// ==========================================
const ClassificacaoContext = createContext(null);

export function useClassificacao() {
    return useContext(ClassificacaoContext);
}

export function ClassificacaoProvider({ children }) {
    // 🔥 GRIMÓRIO DA ENTIDADE: fora de um FichaAlvoProvider (ou mirando o próprio nome do
    // jogador logado), useFichaAtiva() devolve exatamente s.minhaFicha/s.updateFicha de sempre.
    // Dentro de um Provider mirando outra entidade (o Mestre editando pelo Grimório em
    // PainelMestreSandbox.jsx), passa a ler/gravar nela -- ver Marcados.jsx > MarcadosPanel.
    const { ficha: minhaFicha, updateFicha } = useFichaAtiva();
    const isMestre = useStore(s => s.isMestre);
    // 📖 Partes (Poder, Infinity, Singularidade e Comum) e, em cada uma, os capítulos dela (core/partesClassificacao.js).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const partes = useMemo(() => partesVisiveisClassificacao(minhaFicha, isMestre), [minhaFicha, minhaFicha?.hierarquia, minhaFicha?.combate, isMestre]);
    const [parteId, setParteId] = useState(null);
    const parteAtual = partes.find(p => p.id === parteId) || partes[0];
    const capitulos = useMemo(() => parteAtual.capitulos.map(id => ({ id, ...LABEL_CAPITULO_CLASSIFICACAO[id] })), [parteAtual]);
    const [abaEscolhida, setAbaAtual] = useState(null);
    const abaAtual = capitulos.some(c => c.id === abaEscolhida) ? abaEscolhida : capitulos[0].id;
    const escolherParte = useCallback((id) => { setParteId(id); setAbaAtual(null); }, []);

    // Funções de Save
    const callSave = useCallSaveAtivo();

    // Marcadores
    const [novoTrackerNome, setNovoTrackerNome] = useState('');
    const [novoTrackerValor, setNovoTrackerValor] = useState('');

    // Forja
    const [forja, setForja] = useState({ vida: true, energias: true, status: false, multGeral: false, danoBruto: true });
    const [forjaValor, setForjaValor] = useState('');

    // Distorção & Utilitária
    const [novaLeiNome, setNovaLeiNome] = useState('');
    const [novaCopiaNome, setNovaCopiaNome] = useState('');
    const [novaCopiaEfeito, setNovaCopiaEfeito] = useState('');

    const value = {
        minhaFicha, updateFicha, isMestre, abaAtual, setAbaAtual, callSave, partes, parteAtual, escolherParte, capitulos,
        novoTrackerNome, setNovoTrackerNome, novoTrackerValor, setNovoTrackerValor,
        forja, setForja, forjaValor, setForjaValor,
        novaLeiNome, setNovaLeiNome, novaCopiaNome, setNovaCopiaNome, novaCopiaEfeito, setNovaCopiaEfeito
    };

    return <ClassificacaoContext.Provider value={value}>{children}</ClassificacaoContext.Provider>;
}

// ==========================================
// 🖋️ COMPONENTES VISUAIS (ESTILO GRIMÓRIO)
// ==========================================
const CampoMagico = ({ valor, onChange, placeholder, styleExtra = {}, type = "text", disabled = false }) => {
    const { callSave } = useClassificacao();
    return (
        <input 
            type={type} value={valor || ''} onChange={e => onChange(e.target.value)} 
            onBlur={callSave} placeholder={placeholder} disabled={disabled}
            style={{ background: 'transparent', border: 'none', borderBottom: '1px dashed currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'inherit', fontStyle: 'inherit', outline: 'none', padding: '5px', width: '100%', opacity: disabled ? 0.7 : 1, ...styleExtra }} 
        />
    );
};

const AreaMagica = ({ valor, onChange, placeholder, styleExtra = {}, disabled = false }) => {
    const { callSave } = useClassificacao();
    return (
        <textarea 
            value={valor || ''} onChange={e => onChange(e.target.value)} placeholder={placeholder}
            onBlur={callSave} disabled={disabled}
            style={{ width: '100%', minHeight: '60px', background: 'transparent', border: 'none', borderBottom: '2px dotted currentColor', color: 'inherit', fontFamily: 'inherit', padding: '8px', outline: 'none', resize: 'vertical', opacity: disabled ? 0.7 : 1, ...styleExtra }}
        />
    );
};

// 📚 O NAVEGADOR DE CAPÍTULOS
// Partes no topo (as seladas só o Mestre vê, com 🔒) e, embaixo, os capítulos da parte em abas.
function ClassificacaoNavegacao() {
    const { abaAtual, setAbaAtual, partes, parteAtual, escolherParte, capitulos, isMestre, minhaFicha } = useClassificacao();
    return (
        <>
            {partes.length > 1 && (
                <div className="relicario-partes classif-partes" role="group" aria-label="Partes da Classificação">
                    {partes.map(p => {
                        const ativa = p.id === parteAtual.id;
                        const selada = isMestre && parteSeladaParaJogador(p, minhaFicha);
                        return (
                            <button key={p.id} type="button" data-parte={p.id} data-parte-capitulos={p.capitulos.join(' ')} aria-pressed={ativa}
                                className={`relicario-parte classif-parte classif-parte--${p.id}${ativa ? ' ativa' : ''}${selada ? ' relicario-parte--selada' : ''}`}
                                onClick={() => escolherParte(p.id)}
                                title={selada ? 'Selada: o jogador ainda não vê esta parte (libere nos Selos acima).' : undefined}>
                                <span aria-hidden="true">{p.icon}</span> {p.label}
                                {selada && <span className="relicario-parte-selo"><span aria-hidden="true">🔒</span><span className="relicario-sr"> (selada para o jogador)</span></span>}
                            </button>
                        );
                    })}
                </div>
            )}
            <AbasCapitulos capitulos={capitulos} abaAtual={abaAtual} onEscolher={setAbaAtual} rotulo={`Capítulos: ${parteAtual.label}`} />
        </>
    );
}

// ==========================================
// 📖 HIERARQUIA DA ALMA EM PARTES: ✨ Poder, ♾️ Infinity e 🌌 Singularidade (core/partesClassificacao.js)
// ==========================================
const VERTENTES_OPCOES = [
    { valor: 'Acumulativo', rotulo: '📈 Acumulativo (Requer Marcadores e Forja)' },
    { valor: 'Elemental', rotulo: '🌪️ Elemental (Domínio absoluto de forças e natureza)' },
    { valor: 'Conceitual', rotulo: '🧩 Conceitual (Quebra de regras absolutas e espaço/tempo)' },
    { valor: 'Utilitario', rotulo: '🛠️ Utilitário (Hackers da realidade, Mimetismo, Anulação)' },
];

// Textos da Hierarquia: cada edição do Mestre já entra na ficha (o onBlur salva); o jogador só lê.
function useTextosHierarquia() {
    const { minhaFicha, updateFicha, callSave, isMestre } = useClassificacao();
    const h = minhaFicha?.hierarquia || {};
    const valor = (campo) => h[campo] || '';
    const atualizar = (campo, v) => {
        if (!isMestre) return;
        updateFicha(f => {
            if (!f.hierarquia) f.hierarquia = {};
            f.hierarquia[campo] = v;
        });
    };
    return { valor, atualizar, callSave, isMestre };
}

// Banner do Grau de Calamidade (o mais alto que a ficha tem).
function BannerCalamidade() {
    const { minhaFicha } = useClassificacao();
    const h = minhaFicha?.hierarquia || {};
    const grau = grauDaSingularidade(minhaFicha);
    let titulo = 'MUNDANO', classe = 'mundano', nome = '', vertente = '', elemento = '', afeta = '';
    const nomeGrau = { '0': 'GRAU 0 (MARCADO)', '1': 'GRAU 1 (NASCIDA)', '2': 'GRAU 2 (DESENVOLVIDA)', '3': 'GRAU 3 (HERDADA)' };
    if (grau) { titulo = `SINGULARIDADE ${nomeGrau[grau]}`; classe = `grau${grau}`; nome = h.singularidadeNome; }
    else if (h.infinity === true) { titulo = 'INFINITY (MANIPULAÇÃO ABSOLUTA)'; classe = 'infinity'; nome = h.infinityNome; vertente = h.infinityVertente; elemento = h.infinityElemento; afeta = h.infinityAfeta; }
    else if (h.poder === true) { titulo = 'PODER (RESSONÂNCIA NATURAL)'; classe = 'poder'; nome = h.poderNome; vertente = h.poderVertente; elemento = h.poderElemento; afeta = h.poderAfeta; }
    // Mundano usa a tinta do Radar que o jogador escolheu (valor dinâmico).
    const tinta = classe === 'mundano' && minhaFicha?.estetica?.corTintaRadar ? { '--classif-cor': minhaFicha.estetica.corTintaRadar } : undefined;
    const acesso = grau === '0' ? acessoDaSingularidade(minhaFicha) : null;
    return (
        <div className={`classif-banner classif-banner--${classe}`} style={tinta}>
            <h2 className="classif-banner-rotulo">Grau de Calamidade Atual</h2>
            <div className="classif-banner-titulo">{titulo}</div>
            {nome && <div className="classif-banner-nome">"{nome}"</div>}
            <div className="classif-banner-chips">
                {acesso !== null && <span className="classif-banner-chip">🌌 Acesso {acesso}%</span>}
                {vertente && <span className="classif-banner-chip">🎯 Vertente: {vertente}</span>}
                {elemento && vertente === 'Elemental' && <span className="classif-banner-chip">🌪️ Elemento: {elemento}</span>}
                {afeta && vertente === 'Elemental' && <span className="classif-banner-chip">🌊 Consome: {afeta}</span>}
            </div>
        </div>
    );
}

// 🔓 Só o Mestre/Co-Mestre: os selos da Hierarquia desta ficha. Selada, a parte some para o jogador.
// Os mesmos selos estão no Painel do Mestre > Entidades > Hierarquia da Alma.
function SelosHierarquia() {
    const { isMestre, minhaFicha, updateFicha, callSave } = useClassificacao();
    if (!isMestre) return null;
    const selos = lerSelosHierarquia(minhaFicha);
    const grau = grauDaSingularidade(minhaFicha);
    const alternar = (seloId, liberar) => {
        updateFicha(f => {
            if (!f.hierarquia) f.hierarquia = {};
            const selo = SELOS_HIERARQUIA.find(s => s.id === seloId);
            if (seloId === 'singularidade' && !liberar && grau) f.hierarquia.singularidadeGrauAnterior = grau; // religar volta no mesmo Grau
            f.hierarquia[selo.campo] = valorDoSelo(seloId, liberar, seloId === 'singularidade' ? (grau || grauParaReligar(f)) : undefined);
        });
        callSave();
    };
    return (
        <div className="relicario-selos classif-selos" role="group" aria-label="Selos da Hierarquia (só Mestre e Co-Mestre)">
            <span className="relicario-selos-titulo">🔓 Selos</span>
            {SELOS_HIERARQUIA.map(s => (
                <label key={s.id} className={`relicario-selo${selos[s.id] ? ' relicario-selo--liberado' : ''}`}
                    title={selos[s.id] ? 'Liberado para o jogador.' : 'Selado: o jogador não tem.'}>
                    <input type="checkbox" checked={selos[s.id]} onChange={e => alternar(s.id, e.target.checked)} />
                    <span aria-hidden="true">{s.icon}</span> {s.label}
                    <span className="relicario-selo-estado">{selos[s.id] ? (s.id === 'singularidade' ? `grau ${grau}` : 'liberado') : 'selado'}</span>
                </label>
            ))}
        </div>
    );
}

// 💾 Redundante (cada edição já entra na ficha e o onBlur salva), mas o Mestre continua tendo o botão de salvar na hora.
function BotaoSalvarClassificacao() {
    const { isMestre, callSave, updateFicha } = useClassificacao();
    const [salvo, setSalvo] = useState(false);
    useEffect(() => { if (!salvo) return undefined; const t = setTimeout(() => setSalvo(false), 2000); return () => clearTimeout(t); }, [salvo]);
    if (!isMestre) return null;
    return (
        <button type="button" className="classif-salvar" onClick={() => { updateFicha(f => { if (!f.hierarquia) f.hierarquia = {}; }); callSave(); setSalvo(true); }}>
            {salvo ? '✅ REGISTROS MÍSTICOS SALVOS!' : '💾 SALVAR CLASSIFICAÇÃO NA ALMA'}
        </button>
    );
}

function AvisoSomenteLeitura() {
    const { isMestre } = useClassificacao();
    if (isMestre) return null;
    return <div className="classif-aviso-leitura">🔒 Somente leitura: só o Mestre forja e altera a Classificação.</div>;
}

// ✨ Poder e ♾️ Infinity: a mesma página, com o prefixo dos campos.
function PaginaCategoria({ prefixo }) {
    const { valor, atualizar, callSave, isMestre } = useTextosHierarquia();
    const ehPoder = prefixo === 'poder';
    const vertente = valor(`${prefixo}Vertente`);
    const capVertente = CAPITULO_DA_VERTENTE[vertente];
    return (
        <div className={`fade-in classif-pagina classif-pagina--${prefixo}`}>
            <AvisoSomenteLeitura />
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">{ehPoder ? '✨ Poder (Ressonância Natural)' : '♾️ Infinity (Manipulação Absoluta)'}</div>
                <div className="classif-cat-regra">{ehPoder
                    ? 'Habilidade inata que usa as 3 energias para escalar, mas não gasta nenhuma (Custo Zero).'
                    : <>Controle infinito e conceitual. <strong>⚠️ Permite Cópia (Mimetismo).</strong> Libera a aba Infinities no Grimório.</>}</div>
            </div>
            <label className="classif-rotulo" htmlFor={`classif-vertente-${prefixo}`}>Vertente {ehPoder ? 'do Poder' : 'do Infinity'}:</label>
            <select id={`classif-vertente-${prefixo}`} className="classif-select" value={vertente} disabled={!isMestre}
                onChange={e => { atualizar(`${prefixo}Vertente`, e.target.value); callSave(); }}>
                <option value="">Selecione a Vertente...</option>
                {VERTENTES_OPCOES.map(v => <option key={v.valor} value={v.valor}>{v.rotulo}</option>)}
            </select>
            {capVertente && <p className="classif-dica">A Vertente abre o capítulo <strong>{LABEL_CAPITULO_CLASSIFICACAO[capVertente].icon} {LABEL_CAPITULO_CLASSIFICACAO[capVertente].label}</strong> nas abas acima.</p>}
            {vertente === 'Elemental' && (
                <div className="fade-in classif-grade-2">
                    <div>
                        <label className="classif-rotulo" htmlFor={`classif-elemento-${prefixo}`}>Elemento Oficial:</label>
                        <select id={`classif-elemento-${prefixo}`} className="classif-select" value={valor(`${prefixo}Elemento`)} disabled={!isMestre}
                            onChange={e => { atualizar(`${prefixo}Elemento`, e.target.value); callSave(); }}>
                            <option value="">Selecione a raiz elemental...</option>
                            {ELEMENTOS_OPCOES.map(grupo => (
                                <optgroup key={grupo.label} label={grupo.label}>
                                    {grupo.opcoes.map(el => <option key={el} value={el}>{rotuloComPolaridade(el)}</option>)}
                                </optgroup>
                            ))}
                        </select>
                    </div>
                    <div>
                        <span className="classif-rotulo">Afeta/Consome:</span>
                        <CampoMagico disabled={!isMestre} valor={valor(`${prefixo}Afeta`)} onChange={v => atualizar(`${prefixo}Afeta`, v)} placeholder={ehPoder ? 'Ex: Gelo, Vento' : 'Ex: Fogo, Gelo'} />
                    </div>
                </div>
            )}
            <CampoMagico disabled={!isMestre} valor={valor(`${prefixo}Nome`)} onChange={v => atualizar(`${prefixo}Nome`, v)}
                placeholder={ehPoder ? 'Nome do seu Poder (Ex: Chamas do Purgatório)' : 'Nome do seu Infinity (Ex: Frio Zero Absoluto)'} styleExtra={{ fontSize: '1.1em', fontWeight: 'bold', marginBottom: '10px' }} />
            <AreaMagica disabled={!isMestre} valor={valor(`${prefixo}Desc`)} onChange={v => atualizar(`${prefixo}Desc`, v)}
                placeholder={ehPoder ? 'Descreva como a ressonância da sua habilidade se manifesta na realidade...' : 'Descreva as leis conceituais e limites dessa manipulação infinita...'} />
            <BotaoSalvarClassificacao />
        </div>
    );
}

// 🌌 Singularidade: Grau, nome e descrição; no Grau 0 (A Singularidade), o Acesso, os Despertares e a redução automática.
function PaginaSingularidade() {
    const { minhaFicha, updateFicha } = useClassificacao();
    const { valor, atualizar, callSave, isMestre } = useTextosHierarquia();
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const grau = grauDaSingularidade(minhaFicha);
    const ehGrau0 = grau === '0';
    const desp = ehGrau0 ? resumoDespertares(minhaFicha) : null;
    const prox = ehGrau0 ? proximoDegrau(desp.acesso) : null;
    const reducao = minhaFicha?.hierarquia?.singularidadeReducao;
    const reducaoLigada = ehGrau0 && reducao?.ligada === true;
    const divisorAgora = ehGrau0 ? divisorIndividualDaFicha(minhaFicha, divisorPoderMesa) : NaN;
    const fmt = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('pt-BR') : '—');

    const mudarGrau = (g) => { if (!isMestre) return; updateFicha(f => { if (!f.hierarquia) f.hierarquia = {}; f.hierarquia.singularidade = valorDoSelo('singularidade', true, g); }); callSave(); };
    const mudarAcesso = (a) => { if (!isMestre) return; updateFicha(f => { if (!f.hierarquia) f.hierarquia = {}; f.hierarquia.singularidadeAcesso = normalizarAcesso(a); }); callSave(); };
    const alternarReducao = (ligar) => {
        if (!isMestre) return;
        updateFicha(f => { if (ligar) ligarReducaoAutomatica(f, divisorPoderMesa); else desligarReducaoAutomatica(f); });
        callSave();
    };

    return (
        <div className="fade-in classif-pagina classif-pagina--singularidade">
            <AvisoSomenteLeitura />
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">🌌 Singularidade (Anomalia Máxima)</div>
                <div className="classif-cat-regra">Uma falha na própria realidade. <strong>🚫 REGRA ABSOLUTA: Impossível ser copiada.</strong> Libera a aba Singularidades no Grimório.</div>
            </div>
            <label className="classif-rotulo" htmlFor="classif-grau-singularidade">Grau da Singularidade:</label>
            <select id="classif-grau-singularidade" className="classif-select" value={grau || GRAU_PADRAO_SINGULARIDADE} disabled={!isMestre} onChange={e => mudarGrau(e.target.value)}>
                {GRAUS_HIERARQUIA.map(g => <option key={g.valor} value={g.valor}>{g.rotulo}</option>)}
            </select>
            <CampoMagico disabled={!isMestre} valor={valor('singularidadeNome')} onChange={v => atualizar('singularidadeNome', v)} placeholder="Nome da Singularidade (Ex: All For One)" styleExtra={{ fontSize: '1.1em', fontWeight: 'bold', marginBottom: '10px' }} />
            <AreaMagica disabled={!isMestre} valor={valor('singularidadeDesc')} onChange={v => atualizar('singularidadeDesc', v)} placeholder="Descreva como essa anomalia cósmica quebra as regras do universo..." />

            {ehGrau0 && (
                <div className="singular-acesso" data-testid="singularidade-acesso">
                    <div className="singular-acesso-topo">
                        <span className="singular-acesso-rotulo">Acesso à Singularidade</span>
                        <span className="singular-acesso-controle">
                            {isMestre && <button type="button" className="singular-passo" aria-label="Diminuir o acesso em 5%" disabled={desp.acesso <= 0} onClick={() => mudarAcesso(desp.acesso - PASSO_ACESSO)}>−</button>}
                            <strong className="singular-acesso-valor">{desp.acesso}%</strong>
                            {isMestre && <button type="button" className="singular-passo" aria-label="Aumentar o acesso em 5%" disabled={desp.acesso >= 100} onClick={() => mudarAcesso(desp.acesso + PASSO_ACESSO)}>+</button>}
                        </span>
                    </div>
                    <div className="singular-barra" role="meter" aria-label="Acesso à Singularidade" aria-valuemin={0} aria-valuemax={100} aria-valuenow={desp.acesso}>
                        <div className="singular-barra-cheio" style={{ width: `${desp.acesso}%` }} />
                        {MARCOS_SINGULARIDADE.filter((m, i, l) => l.findIndex(x => x.acesso === m.acesso) === i).map(m => (
                            <span key={m.acesso} className={`singular-barra-marco${desp.acesso >= m.acesso ? ' singular-barra-marco--ok' : ''}`} style={{ left: `${m.acesso}%` }} aria-hidden="true" />
                        ))}
                    </div>
                    <div className="singular-numeros">
                        <span>✨ <strong>{desp.livres}</strong> Despertar{desp.livres === 1 ? '' : 'es'} livre{desp.livres === 1 ? '' : 's'}</span>
                        <span>{desp.usados}/{desp.total} usados</span>
                        {desp.acesso > MARCO_SALTO && <span>Acesso efetivo {desp.efetivo}%</span>}
                    </div>
                    <ul className="singular-marcos">
                        <li className="singular-marco singular-marco--ok">A cada {PASSO_ACESSO}%: 1 Despertar (um desbloqueio novo, de vez)</li>
                        {MARCOS_SINGULARIDADE.map(m => (
                            <li key={`${m.acesso}-${m.rotulo}`} className={`singular-marco${desp.acesso >= m.acesso ? ' singular-marco--ok' : ''}`}>
                                <span aria-hidden="true">{desp.acesso >= m.acesso ? '🔓' : '🔒'}</span> {m.acesso}%: {m.rotulo}
                            </li>
                        ))}
                    </ul>
                    {prox && <p className="classif-dica">Próximo degrau: <strong>{prox.acesso}%</strong> → +{prox.despertares} Despertar{prox.despertares === 1 ? '' : 'es'}{prox.marco ? `, e abre ${prox.marco}` : ''}.</p>}

                    <div className={`singular-reducao${reducaoLigada ? ' singular-reducao--ligada' : ''}`}>
                        <div className="singular-reducao-texto">
                            <strong>⚖️ Redução automática do Poder</strong>{' '}
                            {reducaoLigada
                                ? <>ligada: o Scouter divide o Poder por <strong>÷{fmt(divisorAgora)}</strong> agora ({fmt(Number(reducao.divisorRef))} em {normalizarAcesso(reducao.acessoRef)}%, até o normal da mesa em 100%).</>
                                : <>desligada: vale o Divisor de Poder do personagem{Number.isFinite(divisorAgora) && divisorAgora > 0 ? <> (÷{fmt(divisorAgora)})</> : ''}.</>}
                        </div>
                        {isMestre && (
                            <button type="button" className="singular-botao" onClick={() => alternarReducao(!reducaoLigada)}>
                                {reducaoLigada ? 'Desligar' : `Ligar (calibra em ${desp.acesso}% com o divisor atual)`}
                            </button>
                        )}
                    </div>
                </div>
            )}
            <BotaoSalvarClassificacao />
        </div>
    );
}

// 📜 Arquivo de A Singularidade: o que o portador conhece. Visto na luta → o Mestre confirma → um Despertar desbloqueia de vez.
function PaginaArquivo() {
    const { minhaFicha, updateFicha, callSave, isMestre } = useClassificacao();
    const personagens = useStore(s => s.personagens);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [livre, setLivre] = useState({ nome: '', categoria: 'habilidade', descricao: '', extrauniversal: false });
    const arquivo = arquivoDaSingularidade(minhaFicha);
    const desp = resumoDespertares(minhaFicha);
    const pendentes = arquivo.filter(e => e.estado === 'pendente');
    const conhecidos = arquivo.filter(e => e.estado === 'conhecido');

    const mexer = (fn) => { updateFicha(f => { fn(f); }); callSave(); };
    const desbloquear = (entrada) => {
        const item = resolverItemDaEntrada(entrada, personagens);
        let novo = null;
        updateFicha(f => { novo = desbloquearEntrada(f, entrada, item, Date.now() + Math.floor(Math.random() * 1000)); });
        if (novo) { callSave(); adicionarAviso?.(`🌌 ${entrada.nome} desbloqueado pela Singularidade.`, 'info'); }
        else adicionarAviso?.(podeDesbloquear(minhaFicha, entrada, item).motivo || 'Não deu para desbloquear.', 'alerta');
    };
    const adicionarLivre = () => {
        if (!livre.nome.trim()) return;
        mexer(f => { adicionarEntradaLivre(f, livre); });
        setLivre({ nome: '', categoria: 'habilidade', descricao: '', extrauniversal: false });
    };

    return (
        <div className="fade-in classif-pagina classif-pagina--singularidade">
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">📜 Arquivo da Singularidade</div>
                <div className="classif-cat-regra">Ela contém tudo, mas só se usa o que se conhece. O que alguém usar na luta em que você está entra aqui como <strong>visto</strong>; o Mestre confirma, e cada Despertar desbloqueia um item <strong>de vez</strong> (é técnica sua, não cópia).</div>
            </div>
            <div className="singular-numeros"><span>✨ <strong>{desp.livres}</strong> Despertar{desp.livres === 1 ? '' : 'es'} livre{desp.livres === 1 ? '' : 's'}</span><span>Acesso {desp.acesso}%</span></div>

            <h3 className="singular-subtitulo">👁️ Vistos, a confirmar ({pendentes.length})</h3>
            {pendentes.length === 0 ? <p className="classif-vazio">Nada novo. Entra aqui o que os outros usarem na luta em que você estiver.</p> : (
                <ul className="singular-lista">
                    {pendentes.map(e => (
                        <li key={e.id} className="singular-item singular-item--pendente">
                            <span className="singular-item-nome">{e.nome}</span>
                            <span className="singular-item-meta">{rotuloCategoriaEntrada(e)} · de {e.dono}</span>
                            {isMestre ? (
                                <span className="singular-item-acoes">
                                    <button type="button" className="singular-botao" aria-label={`Confirmar que conhece ${e.nome}`} onClick={() => mexer(f => { confirmarEntrada(f, e.id); })}>✔ Conhece</button>
                                    <button type="button" className="singular-botao singular-botao--fraco" aria-label={`Descartar ${e.nome}`} onClick={() => mexer(f => { descartarEntrada(f, e.id); })}>Descartar</button>
                                </span>
                            ) : <span className="singular-item-estado">aguardando o Mestre</span>}
                        </li>
                    ))}
                </ul>
            )}

            <h3 className="singular-subtitulo">📖 Conhecido ({conhecidos.length})</h3>
            {conhecidos.length === 0 ? <p className="classif-vazio">O Arquivo ainda está vazio.</p> : (
                <ul className="singular-lista">
                    {conhecidos.map(e => {
                        const item = resolverItemDaEntrada(e, personagens);
                        const feito = entradaJaDesbloqueada(minhaFicha, e.id);
                        const pode = feito ? { ok: false, motivo: '' } : podeDesbloquear(minhaFicha, e, item);
                        return (
                            <li key={e.id} className={`singular-item${feito ? ' singular-item--feito' : ''}`}>
                                <span className="singular-item-nome">{e.nome}{e.extrauniversal ? ' 🌠' : ''}</span>
                                <span className="singular-item-meta">{rotuloCategoriaEntrada(e)} · {e.origem === 'livre' ? (e.extrauniversal ? 'extrauniversal' : 'escrito pelo Mestre') : `visto em ${e.dono}`}</span>
                                {feito ? <span className="singular-item-estado">🔓 desbloqueado</span> : (
                                    <span className="singular-item-acoes">
                                        <button type="button" className="singular-botao" disabled={!pode.ok} title={pode.motivo || undefined} aria-label={`Desbloquear ${e.nome}`} onClick={() => desbloquear(e)}>🌌 Desbloquear</button>
                                        {!pode.ok && pode.motivo && <span className="singular-item-motivo">{pode.motivo}</span>}
                                        {isMestre && <button type="button" className="singular-botao singular-botao--fraco" aria-label={`Tirar ${e.nome} do Arquivo`} onClick={() => mexer(f => { descartarEntrada(f, e.id); })}>Tirar</button>}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {isMestre && (
                <div className="singular-livre">
                    <h3 className="singular-subtitulo">✍️ Escrever no Arquivo (Mestre)</h3>
                    <p className="classif-dica">Para o que não está em nenhuma ficha: coisas de fora do universo ou que nunca apareceram.</p>
                    <CampoMagico valor={livre.nome} onChange={v => setLivre(l => ({ ...l, nome: v }))} placeholder="Nome (Ex: Lei da Inexistência)" />
                    <select className="classif-select" aria-label="Categoria da entrada" value={livre.categoria} onChange={e => setLivre(l => ({ ...l, categoria: e.target.value }))}>
                        {CATEGORIAS_PODER.map(c => <option key={c.id} value={c.id}>{c.icone} {c.singular}</option>)}
                    </select>
                    <AreaMagica valor={livre.descricao} onChange={v => setLivre(l => ({ ...l, descricao: v }))} placeholder="O que ela faz..." />
                    <label className="singular-check"><input type="checkbox" checked={livre.extrauniversal} onChange={e => setLivre(l => ({ ...l, extrauniversal: e.target.checked }))} /> 🌠 Extrauniversal (só a partir de {MARCO_EXTRA}%)</label>
                    <button type="button" className="singular-botao" disabled={!livre.nome.trim()} onClick={adicionarLivre}>+ Adicionar ao Arquivo</button>
                </div>
            )}
        </div>
    );
}

// 📂 Seção recolhível do Capítulo 2: o resumo mostra o número que importa; enquanto o jogador não escolher,
// fica aberta quando está em uso (ativa), inclusive se passar a estar depois. A escolha fica salva neste aparelho.
function SecaoClassificacao({ id, icone, titulo, resumo, ativa, children }) {
    const chave = `rpgClassifSecao_${id}`;
    const lerEscolha = () => { try { return localStorage.getItem(chave); } catch { return null; } };
    const [aberta, setAberta] = useState(() => { const v = lerEscolha(); return v === null ? !!ativa : v === '1'; });
    useEffect(() => {
        if (ativa && lerEscolha() === null) setAberta(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ativa]);
    const aoAlternar = (e) => {
        if (e.target !== e.currentTarget) return; // o "Como funciona" de dentro não conta
        const v = e.currentTarget.open;
        if (v === aberta) return;
        setAberta(v);
        try { localStorage.setItem(chave, v ? '1' : '0'); } catch { /* sem localStorage */ }
    };
    return (
        <details className={`classif-secao${ativa ? ' classif-secao--ativa' : ''}`} open={aberta} onToggle={aoAlternar}>
            <summary className="classif-secao-resumo">
                <span className="classif-secao-nome"><span aria-hidden="true">{icone}</span> {titulo}</span>
                {resumo && <span className="classif-secao-valor">{resumo}</span>}
            </summary>
            <div className="classif-secao-corpo">{children}</div>
        </details>
    );
}

// ==========================================
// ⚖️ CAPÍTULO 2: MARCADORES DE CENA E ADAPTAÇÃO
// ==========================================
function PaginaMarcadores() {
    const { minhaFicha, updateFicha, callSave, novoTrackerNome, setNovoTrackerNome, novoTrackerValor, setNovoTrackerValor } = useClassificacao();
    const corSuprema = minhaFicha?.estetica?.corTintaRadar || '#000000';
    const qtdMarcadores = Array.isArray(minhaFicha?.marcadores) ? minhaFicha.marcadores.length : 0;

    // Lógica dos Marcadores Padrão
    const addMarcador = () => {
        if (!novoTrackerNome.trim() || !novoTrackerValor) return;
        updateFicha(f => {
            if (!f.marcadores) f.marcadores = [];
            f.marcadores.push({ nome: novoTrackerNome.trim(), bonus: Number(novoTrackerValor), stacks: 1 });
        });
        setNovoTrackerNome(''); setNovoTrackerValor(''); callSave();
    };

    const updateStack = (index, delta) => {
        updateFicha(f => {
            if (!f.marcadores || !f.marcadores[index]) return;
            f.marcadores[index].stacks = Math.max(0, f.marcadores[index].stacks + delta);
        });
        callSave();
    };

    const resetCena = () => {
        if (!window.confirm("Apagar todos os marcadores desta cena e esvaziar o Tanque de Absorção?")) return;
        updateFicha(f => {
            f.marcadores = [];
            if(f.combate) { f.combate.danoAbsorvido = 0; zerarAdaptacao(f); }
        });
        callSave();
    };

    // 🧬 ADAPTAÇÃO (por diferença de Poder) — regra em core/adaptacao.js: no início do turno do portador mede a diferença de Poder para o
    // oponente mais forte da cena e compõe o ganho num fator de combate; ao fim da luta a média das % vira ganho permanente.
    const adaptacaoLigada = minhaFicha?.combate?.adaptacaoLigada === true;
    const adaptacaoFracao = fracaoDaAdaptacao(minhaFicha).valor;
    const adaptacaoTurnos = getTurnosAdaptacao(minhaFicha);
    const adaptacaoFatorAtual = fatorAdaptacao(minhaFicha);
    const adaptacaoMedia = mediaAdaptacao(minhaFicha);
    const adaptacaoUltimo = minhaFicha?.combate?.adaptacaoUltimo && typeof minhaFicha.combate.adaptacaoUltimo === 'object' ? minhaFicha.combate.adaptacaoUltimo : null;
    const fmtAdaptacao = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
    const fmtFatorAdaptacao = (n) => (Number(n) || 1).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
    // 🧬 Verg Avesta (modelo do Mestre) que ligou este interruptor: só informativo, a edição manual continua valendo.
    const poderVergAdaptacao = (Array.isArray(minhaFicha?.poderes) ? minhaFicha.poderes : []).find(p => p && p.modelo && p.modelo.id === 'vergAvesta' && p.modelo.adaptacao && p.modelo.adaptacao.ligou === true) || null;

    const alternarAdaptacao = (ligado) => {
        updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.adaptacaoLigada = !!ligado; });
        callSave();
    };

    // O botão só ZERA o fator e os acumuladores; NÃO converte em ganho permanente (a conversão é do fim da luta).
    const zerarAdaptacaoManual = () => {
        updateFicha(f => { zerarAdaptacao(f); });
        callSave();
    };

    // LÓGICA DO NOVO REATOR DE ADAPTAÇÃO (DANO SOFRIDO) & EVOLUÇÃO (COFRE)
    const danoAbsorvido = minhaFicha?.combate?.danoAbsorvido || 0;
    const conversaoAlvo = minhaFicha?.combate?.conversaoAlvo || 10000;
    const conversaoBonus = minhaFicha?.combate?.conversaoBonus || 1;
    const danoTotalRecebido = minhaFicha?.combate?.danoTotalRecebido || 0;
    const letalidadeTotalRecebida = minhaFicha?.combate?.letalidadeTotalRecebida || 0;

    const [danoTomadoInput, setDanoTomadoInput] = useState('');
    const [letalidadeInput, setLetalidadeInput] = useState('');

    const registrarDanoSofrido = () => {
        const val = Number(danoTomadoInput);
        if (isNaN(val) || val <= 0) return;
        updateFicha(f => {
            if (!f.combate) f.combate = {};
            f.combate.danoAbsorvido = (Number(f.combate.danoAbsorvido) || 0) + val;
            f.combate.danoTotalRecebido = (Number(f.combate.danoTotalRecebido) || 0) + val; // Conta para evolução pós-luta
        });
        setDanoTomadoInput(''); callSave();
    };

    const registrarLetalidade = () => {
        const val = Number(letalidadeInput);
        if (isNaN(val) || val <= 0) return;
        updateFicha(f => {
            if (!f.combate) f.combate = {};
            f.combate.letalidadeTotalRecebida = (Number(f.combate.letalidadeTotalRecebida) || 0) + val;
        });
        setLetalidadeInput(''); callSave();
    };

    // Calcula os pacotes de conversão para a Habilidade de Adaptação
    const pacotesAcumulados = Math.floor(danoAbsorvido / (conversaoAlvo > 0 ? conversaoAlvo : 1));
    const bonusCalculadoMult = pacotesAcumulados * conversaoBonus; 
    const multiplicadorUnicoFormatado = (1 + (bonusCalculadoMult / 100)).toFixed(2); 

    const injetarBuffAdaptação = () => {
        if (bonusCalculadoMult <= 0) return alert("Não há bônus acumulado suficiente no tanque para injetar!");
        updateFicha(f => {
            if (!f.dano) f.dano = {};
            const novoValorStr = String(multiplicadorUnicoFormatado);
            if (!f.dano.mUnico || f.dano.mUnico === '1.0' || f.dano.mUnico === '1') {
                f.dano.mUnico = novoValorStr;
            } else {
                f.dano.mUnico = f.dano.mUnico + ',' + novoValorStr;
            }
        });
        callSave();
        alert(`Adaptação Concluída! Multiplicador Único de x${multiplicadorUnicoFormatado} injetado na sua Ficha!`);
    };

    const resetarEvolucao = () => {
        if (!window.confirm("Atenção! Isso vai zerar o seu Cofre de Evolução (Dano e Letalidade guardados). Só faça isso APÓS gastar os seus pontos de prestígio. Continuar?")) return;
        updateFicha(f => {
            if (f.combate) {
                f.combate.danoTotalRecebido = 0;
                f.combate.letalidadeTotalRecebida = 0;
            }
        });
        callSave();
    };

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {/* ⚖️ BALANÇA DE ADAPTAÇÃO (TANQUE DA CENA) */}
            <SecaoClassificacao id="balanca" icone="⚖️" titulo="Balança de Adaptação" resumo={`Tanque ${Number(danoAbsorvido).toLocaleString('pt-BR')} · +${bonusCalculadoMult}%`} ativa={danoAbsorvido > 0}>
            <div style={{ border: '2px double currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.05)', position: 'relative', overflow: 'hidden' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px dotted currentColor', paddingBottom: '10px', position: 'relative', zIndex: 1 }}>
                    <div>
                        <h2 className="classif-secao-h2" style={{ margin: 0, fontSize: '1.4em', display: 'flex', alignItems: 'center', gap: '10px', color: '#00ffcc' }}>⚖️ Balança de Adaptação (Batalha Atual)</h2>
                        <span style={{ fontSize: '0.85em', opacity: 0.8, fontStyle: 'italic' }}>Absorva o dano sofrido na luta e converta a dor num Multiplicador Único do Poder Calculado.</span>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '15px', background: 'rgba(0,0,0,0.03)', padding: '10px', borderRadius: '6px', border: '1px dashed #00ffcc', position: 'relative', zIndex: 1 }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <span style={{ fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase', opacity: 0.7, color: '#00ffcc' }}>A cada (X) Dano Sofrido...</span>
                        <CampoMagico valor={conversaoAlvo} onChange={v => { updateFicha(f => { if(!f.combate) f.combate={}; f.combate.conversaoAlvo = Number(v); }); callSave(); }} type="number" styleExtra={{ fontSize: '1.1em', fontWeight: 'bold', borderBottomColor: '#00ffcc', color: '#00ffcc' }} />
                    </div>
                    <div style={{ flex: '1 1 200px' }}>
                        <span style={{ fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase', opacity: 0.7, color: '#00ffcc' }}>...Ganha (%) de Buff Único</span>
                        <CampoMagico valor={conversaoBonus} onChange={v => { updateFicha(f => { if(!f.combate) f.combate={}; f.combate.conversaoBonus = Number(v); }); callSave(); }} type="number" styleExtra={{ fontSize: '1.1em', fontWeight: 'bold', borderBottomColor: '#00ffcc', color: '#00ffcc' }} />
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '20px', alignItems: 'stretch', flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
                    <div style={{ flex: '1 1 250px', background: 'rgba(255, 0, 60, 0.05)', border: '1px solid #ff003c', borderRadius: '6px', padding: '15px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                        <span style={{ fontSize: '0.85em', color: '#ff003c', fontWeight: 'bold', textTransform: 'uppercase' }}>Ferimento (Dano Tomado Neste Turno):</span>
                        <div style={{ display: 'flex', gap: '10px', marginTop: '5px' }}>
                            <CampoMagico valor={danoTomadoInput} onChange={setDanoTomadoInput} placeholder="Ex: 500000" type="number" styleExtra={{ borderBottom: '1px solid #ff003c', color: '#ff003c', fontSize: '1.2em' }} />
                            <button onClick={registrarDanoSofrido} style={{ padding: '8px 15px', background: 'transparent', border: '1px solid #ff003c', color: '#ff003c', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>ABSORVER</button>
                        </div>
                        <button onClick={() => { updateFicha(f => { if(f.combate) f.combate.danoAbsorvido = 0; }); callSave(); }} style={{ marginTop: '10px', background: 'transparent', border: 'none', color: '#ff003c', fontSize: '0.8em', cursor: 'pointer', opacity: 0.8, textDecoration: 'underline' }}>Esvaziar Tanque da Cena</button>
                    </div>

                    <div style={{ flex: '1 1 250px', background: 'rgba(0, 255, 204, 0.05)', border: '1px solid #00ffcc', borderRadius: '6px', padding: '15px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.85em', color: '#00ffcc', fontWeight: 'bold', textTransform: 'uppercase' }}>Tanque de Absorção Atual</span>
                        <span style={{ fontSize: '2em', fontWeight: '900', color: '#00ffcc', textShadow: '0 0 10px rgba(0,255,204,0.5)' }}>{Number(danoAbsorvido).toLocaleString('pt-BR')}</span>
                        
                        <div style={{ marginTop: '10px', borderTop: '1px dashed #00ffcc', paddingTop: '10px', width: '100%' }}>
                            <span style={{ fontSize: '0.85em', color: '#aaa' }}>Buff Multiplicador Convertido:</span>
                            <div style={{ fontSize: '1.5em', fontWeight: 'bold', color: 'inherit' }}>+{bonusCalculadoMult}% <span style={{fontSize: '0.6em', opacity: 0.6}}>(x{multiplicadorUnicoFormatado})</span></div>
                        </div>

                        <button onClick={injetarBuffAdaptação} style={{ marginTop: '10px', width: '100%', padding: '8px', background: 'transparent', border: '1px solid #00ffcc', color: '#00ffcc', fontWeight: 'bold', cursor: 'pointer', borderRadius: '4px', transition: '0.2s' }}>
                            ⚡ INJETAR BÔNUS MULT. ÚNICO
                        </button>
                    </div>
                </div>
            </div>
            </SecaoClassificacao>

            {/* 🩸 COFRE DE FERIMENTOS (PARA UPAR PÓS LUTA) */}
            <SecaoClassificacao id="cofre" icone="🩸" titulo="Cofre de Evolução" resumo={`Dano ${Number(danoTotalRecebido).toLocaleString('pt-BR')} · Letalidade ${Number(letalidadeTotalRecebida).toLocaleString('pt-BR')}`} ativa={danoTotalRecebido > 0 || letalidadeTotalRecebida > 0}>
            <div style={{ border: '2px solid #ff003c', padding: '20px', borderRadius: '8px', background: 'rgba(255,0,60,0.05)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px dotted #ff003c', paddingBottom: '10px' }}>
                    <div>
                        <h2 className="classif-secao-h2" style={{ margin: 0, fontSize: '1.4em', display: 'flex', alignItems: 'center', gap: '10px', color: '#ff003c' }}>🩸 Cofre de Evolução (Pós-Combate)</h2>
                        <span style={{ fontSize: '0.85em', opacity: 0.8, fontStyle: 'italic', color: '#ffaaaa' }}>O dano absorvido acima entra aqui automaticamente. Registe a letalidade manualmente.</span>
                    </div>
                    <button onClick={resetarEvolucao} style={{ padding: '8px 15px', border: '1px solid #ff003c', color: '#ff003c', background: 'transparent', cursor: 'pointer', opacity: 0.8, borderRadius: '4px' }}>🧹 Zerar Cofre</button>
                </div>

                <div style={{ display: 'flex', gap: '20px', alignItems: 'stretch', flexWrap: 'wrap' }}>
                    {/* Input de Letalidade */}
                    <div style={{ flex: '1 1 200px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px', padding: '15px', display: 'flex', flexDirection: 'column', justifyContent: 'center', border: '1px dashed #ff003c' }}>
                        <span style={{ fontSize: '0.85em', color: '#ff003c', fontWeight: 'bold', textTransform: 'uppercase' }}>Sofreu Golpe Letal? (Registe):</span>
                        <div style={{ display: 'flex', gap: '10px', marginTop: '5px' }}>
                            <CampoMagico valor={letalidadeInput} onChange={setLetalidadeInput} placeholder="Ex: 50" type="number" styleExtra={{ borderBottom: '1px solid #ff003c', color: '#ff003c', fontSize: '1.2em' }} />
                            <button onClick={registrarLetalidade} style={{ padding: '8px 15px', background: 'transparent', border: '1px solid #ff003c', color: '#ff003c', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>+ REGISTRAR</button>
                        </div>
                    </div>

                    {/* Mostrador do Cofre */}
                    <div style={{ flex: '2 1 300px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div style={{ background: 'rgba(0,0,0,0.4)', borderRadius: '6px', padding: '15px', textAlign: 'center', border: '1px solid #555' }}>
                            <div style={{ fontSize: '0.85em', color: '#aaa', textTransform: 'uppercase', marginBottom: '5px' }}>Total de Dano Histórico</div>
                            <div style={{ fontSize: '1.8em', fontWeight: 'bold', color: '#ffcc00' }}>{Number(danoTotalRecebido).toLocaleString('pt-BR')}</div>
                        </div>
                        <div style={{ background: 'rgba(0,0,0,0.4)', borderRadius: '6px', padding: '15px', textAlign: 'center', border: '1px solid #555' }}>
                            <div style={{ fontSize: '0.85em', color: '#aaa', textTransform: 'uppercase', marginBottom: '5px' }}>Letalidade Acumulada</div>
                            <div style={{ fontSize: '1.8em', fontWeight: 'bold', color: '#ff00ff' }}>{Number(letalidadeTotalRecebida).toLocaleString('pt-BR')}</div>
                        </div>
                    </div>
                </div>
            </div>
            </SecaoClassificacao>

            {/* ⚔️ MARCADORES DE CENA (BUFFS POR TURNO) */}
            <SecaoClassificacao id="stacks" icone="⚔️" titulo="Stacks por Turno" resumo={`${qtdMarcadores} marcador${qtdMarcadores === 1 ? '' : 'es'}`} ativa={qtdMarcadores > 0}>
            <div style={{ border: '2px solid currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.03)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px dotted currentColor', paddingBottom: '10px' }}>
                    <div>
                        <h2 className="classif-secao-h2" style={{ margin: 0, fontSize: '1.4em', display: 'flex', alignItems: 'center', gap: '10px' }}>⚔️ Stacks por Turno (Marcadores Livres)</h2>
                        <span style={{ fontSize: '0.85em', opacity: 0.7, fontStyle: 'italic' }}>Ex: "A cada turno recebe +8 de Acerto". Valor final para somar nos dados.</span>
                    </div>
                    <button onClick={resetCena} style={{ padding: '8px 15px', border: '1px solid currentColor', color: 'inherit', background: 'transparent', cursor: 'pointer', opacity: 0.8, borderRadius: '4px' }}>🧹 Limpar Todos</button>
                </div>

                <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
                    <CampoMagico valor={novoTrackerNome} onChange={setNovoTrackerNome} placeholder="Nome (Ex: Acerto, CA...)" styleExtra={{ flex: 2, border: '1px dashed currentColor' }} />
                    <CampoMagico valor={novoTrackerValor} onChange={setNovoTrackerValor} placeholder="Bônus por Stack (Ex: 8)" type="number" styleExtra={{ flex: 1, border: '1px dashed currentColor', textAlign: 'center' }} />
                    <button onClick={addMarcador} style={{ padding: '10px 20px', background: 'transparent', border: '1px solid currentColor', color: 'inherit', cursor: 'pointer', fontWeight: 'bold', borderRadius: '4px' }}>+ Inscrever</button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {(!minhaFicha.marcadores || minhaFicha.marcadores.length === 0) ? (
                        <div style={{ textAlign: 'center', opacity: 0.5, fontStyle: 'italic', padding: '10px' }}>Nenhum marcador ativo.</div>
                    ) : (
                        minhaFicha.marcadores.map((m, i) => (
                            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.05)', padding: '10px 15px', borderRadius: '6px', borderLeft: '3px solid currentColor' }}>
                                <div style={{ fontSize: '1.2em', fontWeight: 'bold' }}>{m.nome}</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                    <div style={{ fontSize: '1em', opacity: 0.8 }}>(+{m.bonus}/stack)</div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0,0,0,0.05)', padding: '5px 10px', borderRadius: '20px', border: '1px dotted currentColor' }}>
                                        <button onClick={() => updateStack(i, -1)} style={{ background: 'transparent', border: 'none', color: 'inherit', fontSize: '1.2em', cursor: 'pointer' }}>-</button>
                                        <span style={{ fontSize: '1.2em', fontWeight: 'bold', minWidth: '20px', textAlign: 'center' }}>{m.stacks}</span>
                                        <button onClick={() => updateStack(i, 1)} style={{ background: 'transparent', border: 'none', color: 'inherit', fontSize: '1.2em', cursor: 'pointer' }}>+</button>
                                    </div>
                                    <div style={{ fontSize: '1.4em', fontWeight: 'bold', width: '80px', textAlign: 'right', color: corSuprema }}>= +{m.stacks * m.bonus}</div>
                                    <button onClick={() => { updateFicha(f => f.marcadores.splice(i,1)); callSave(); }} style={{ padding: '5px', background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', opacity: 0.5 }}>✖</button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
            </SecaoClassificacao>

            {/* 🧬 ADAPTAÇÃO (POR DIFERENÇA DE PODER) */}
            <SecaoClassificacao id="adaptacao" icone="🧬" titulo="Adaptação" resumo={`×${fmtFatorAdaptacao(adaptacaoFatorAtual)} · ${adaptacaoLigada ? 'ligada' : 'desligada'}`} ativa={adaptacaoLigada || adaptacaoTurnos > 0}>
            <div style={{ border: '2px solid #aa00ff', padding: '20px', borderRadius: '8px', background: 'rgba(170,0,255,0.05)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px dotted #aa00ff', paddingBottom: '10px', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                        <h2 className="classif-secao-h2" style={{ margin: 0, fontSize: '1.4em', display: 'flex', alignItems: 'center', gap: '10px', color: '#aa00ff' }}>🧬 Adaptação (por diferença de Poder)</h2>
                        <details className="grim-explicacao"><summary>Como funciona</summary><span style={{ fontSize: '0.85em', opacity: 0.8, fontStyle: 'italic' }}>No início de cada turno seu, o app compara o seu Poder Calculado com o do oponente mais forte da cena e ganha a "fração" da diferença (ex.: oponente 10% mais forte e fração 50% = +5% neste turno). Durante o combate os ganhos se compõem (×1,05, depois ×1,25...) e a diferença encolhe conforme você se adapta. Se você superar o oponente, repete o ganho do turno anterior até ele voltar a passar você. Ao fim da luta, a média das porcentagens ganhas vira Poder permanente.</span></details>
                    </div>
                    <button onClick={zerarAdaptacaoManual} style={{ padding: '8px 15px', border: '1px solid #aa00ff', color: '#aa00ff', background: 'transparent', cursor: 'pointer', opacity: 0.8, borderRadius: '4px' }}>🧹 Zerar (sem converter)</button>
                </div>

                {poderVergAdaptacao && (
                    <div className="adaptacao-verg" role="note">
                        🧬 Verg Avesta (origem: {poderVergAdaptacao.origem && poderVergAdaptacao.origem.tipo === 'independente' ? 'independente' : `herdada de ${(poderVergAdaptacao.origem && poderVergAdaptacao.origem.fonte) || 'um ser'}`}) controla a Adaptação: fração de {String(adaptacaoFracao).replace('.', ',')}% da diferença
                    </div>
                )}
                <label className="adaptacao-interruptor">
                    <input type="checkbox" checked={adaptacaoLigada} onChange={e => alternarAdaptacao(e.target.checked)} />
                    <span>Ligar Adaptação</span>
                </label>
                <div className="adaptacao-estado" role="status">
                    {adaptacaoLigada
                        ? (adaptacaoFracao > 0 ? `Ligada: ganha ${String(adaptacaoFracao).replace('.', ',')}% da diferença de Poder para o oponente mais forte, no início do seu turno; ao fim da luta ou no descanso a média vira permanente.` : 'Ligada, mas a fração está em 0%: nada é ganho.')
                        : 'Desligada: nenhum turno novo é registrado (o que já foi acumulado continua até o fim da luta).'}
                </div>
                <AdaptacaoOrigem ficha={minhaFicha} updateFicha={updateFicha} salvar={callSave} />

                <div style={{ display: 'flex', gap: '20px', alignItems: 'stretch', flexWrap: 'wrap' }}>
                    <AdaptacaoFracao ficha={minhaFicha} updateFicha={updateFicha} salvar={callSave} />

                    <div style={{ flex: '1 1 200px', background: 'rgba(0,0,0,0.03)', borderRadius: '6px', padding: '15px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: '1px dashed #aa00ff' }}>
                        <span style={{ fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase', opacity: 0.7, color: '#aa00ff' }}>Turnos registrados</span>
                        <span style={{ fontSize: '1.6em', fontWeight: 'bold', minWidth: '30px', textAlign: 'center' }}>{adaptacaoTurnos}</span>
                        <span style={{ fontSize: '0.8em', opacity: 0.75, textAlign: 'center' }} role="status">
                            {adaptacaoUltimo
                                ? `Último turno: ${adaptacaoUltimo.gain > 0 ? `+${fmtAdaptacao(adaptacaoUltimo.gain)}%` : 'sem ganho'}${adaptacaoUltimo.repetido ? ' (mantido: você supera o oponente)' : ''}${adaptacaoUltimo.oponenteNome ? ` (oponente: ${adaptacaoUltimo.oponenteNome}, ${adaptacaoUltimo.diferenca > 0 ? `+${fmtAdaptacao(adaptacaoUltimo.diferenca)}% mais forte` : 'não mais forte'})` : ''}`
                                : 'Nenhum turno registrado ainda.'}
                        </span>
                    </div>

                    <div style={{ flex: '1 1 200px', background: 'rgba(170,0,255,0.08)', border: '1px solid #aa00ff', borderRadius: '6px', padding: '15px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.85em', color: '#aa00ff', fontWeight: 'bold', textTransform: 'uppercase' }}>Fator de combate</span>
                        <span style={{ fontSize: '2em', fontWeight: '900', color: '#aa00ff' }}>×{fmtFatorAdaptacao(adaptacaoFatorAtual)}</span>
                        <span style={{ fontSize: '0.8em', opacity: 0.7 }}>Poder Calculado multiplicado por {fmtFatorAdaptacao(adaptacaoFatorAtual)} agora</span>
                        <span style={{ fontSize: '0.8em', opacity: 0.85, marginTop: '6px' }} role="status">Ficará permanente: +{fmtAdaptacao(adaptacaoMedia)}% (média dos turnos)</span>
                    </div>
                </div>
            </div>
            </SecaoClassificacao>
            <AdaptacaoPorTipo ficha={minhaFicha} updateFicha={updateFicha} salvar={callSave} />
            {/* 💥 ZENKAI (acompanhamento da luta) */}
            <BlocoZenkai />
        </div>
    );
}

// 💥 ZENKAI (esta luta): acompanhamento SOMENTE LEITURA do que a luta já rendeu (core/zenkai.js). Só aparece com Zenkai ligado (modelo "Zenkai" do Mestre).
// O valor final quem decide é o Mestre/Co-Mestre ao encerrar o combate; "Zerar" apaga a telemetria sem aplicar nada.
function BlocoZenkai() {
    const { minhaFicha, updateFicha, callSave } = useClassificacao();
    const ligado = zenkaiLigado(minhaFicha);
    const calc = useMemo(() => (ligado ? calcularZenkai(minhaFicha) : null), [ligado, minhaFicha]);
    const telemetria = useMemo(() => (ligado ? lerTelemetriaZenkai(minhaFicha) : null), [ligado, minhaFicha]);
    if (!ligado || !calc) return null;
    const fmt = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
    const zerar = () => { updateFicha(f => { zerarZenkai(f); }); callSave(); };
    return (
        <div className="zenkai-bloco" data-testid="zenkai-bloco">
            <div className="zenkai-cabecalho">
                <h2 className="zenkai-titulo">💥 Zenkai (esta luta)</h2>
                <button type="button" className="zenkai-zerar" onClick={zerar} disabled={!telemetria}>🧹 Zerar (sem aplicar)</button>
            </div>
            <p className="zenkai-ajuda">Quanto mais DIFÍCIL a luta foi para você (dano, energia gasta, fadiga, duração, quase morte, Formas e oponente mais forte), maior o Poder permanente. O Mestre ajusta e libera ao encerrar o combate.</p>
            {!telemetria ? (
                <p className="zenkai-estado" role="status">Nenhuma luta em andamento: a telemetria começa quando o combate inicia.</p>
            ) : (
                <>
                    <ul className="zenkai-lista">
                        {calc.componentes.map(c => (
                            <li key={c.id} className="zenkai-fator">
                                <span className="zenkai-fator-nome">{c.rotulo}</span>
                                <span className="zenkai-fator-valor">{fmt(c.valor * 100)}%</span>
                                <span className="zenkai-fator-detalhe">{c.detalhe} (peso {fmt(c.peso)})</span>
                            </li>
                        ))}
                    </ul>
                    <p className="zenkai-estado" role="status">{calc.semOponente ? 'Oponente: sem dados ainda (fator ×0,1).' : `Oponente: fator ×${fmt(calc.fatorOponente)} (média de Poder do oponente ÷ o seu).`}</p>
                    <p className="zenkai-estado" role="status">{calc.fatorDuracao < 1 ? `Combate curto: fator ×${fmt(calc.fatorDuracao)} (${calc.turnos} de ${fmt(calc.turnosMinimos)} turnos para o ganho cheio).` : `Duração: sem redução (${calc.turnos} turnos, mínimo ${fmt(calc.turnosMinimos)}).`}</p>
                    <div className="zenkai-projecao" role="status">Zenkai projetado: <strong>+{fmt(calc.pct)}%</strong> <span className="zenkai-teto">(teto {fmt(calc.teto)}%)</span></div>
                </>
            )}
        </div>
    );
}

// ==========================================
// 🌌 CAPÍTULO 3: FORJA DE CALAMIDADE
// ==========================================
function PaginaForja() {
    const { updateFicha, callSave, forja, setForja, forjaValor, setForjaValor } = useClassificacao();

    const injetarForja = () => {
        const val = Number(forjaValor);
        if (isNaN(val) || val === 0) return alert("A Forja exige um valor numérico válido.");
        if (!window.confirm(`Fundir +${val} aos atributos selecionados permanentemente?`)) return;

        updateFicha(f => {
            if (forja.vida) { f.vida = f.vida || {}; f.vida.base = (Number(f.vida.base) || 0) + val; }
            if (forja.energias) { ['mana', 'aura', 'chakra', 'corpo'].forEach(k => { f[k] = f[k] || {}; f[k].base = (Number(f[k].base) || 0) + val; }); }
            if (forja.status) { ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].forEach(k => { f[k] = f[k] || {}; f[k].base = (Number(f[k].base) || 0) + val; }); }
            if (forja.multGeral) { f.dano = f.dano || {}; f.dano.mGeral = (Number(f.dano.mGeral) || 1) + val; }
            if (forja.danoBruto) { f.dano = f.dano || {}; f.dano.danoBruto = (Number(f.dano.danoBruto) || 0) + val; }
        });
        setForjaValor(''); callSave(); alert("Evolução Injetada na Alma!");
    };

    return (
        <div className="fade-in" style={{ border: '2px double currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.05)' }}>
            <div style={{ marginBottom: '15px', borderBottom: '1px dotted currentColor', paddingBottom: '10px' }}>
                <span style={{ fontSize: '0.9em', opacity: 0.7, fontStyle: 'italic' }}>Calcule os ganhos absolutos que o seu Infinity ou Singularidade processou e funda-os na alma.</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '20px', padding: '15px', border: '1px dashed currentColor', borderRadius: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 'bold' }}>
                    <input type="checkbox" checked={forja.vida} onChange={e => setForja({...forja, vida: e.target.checked})} style={{ transform: 'scale(1.2)' }}/> Vida Máxima Base
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 'bold' }}>
                    <input type="checkbox" checked={forja.energias} onChange={e => setForja({...forja, energias: e.target.checked})} style={{ transform: 'scale(1.2)' }}/> Energias Base
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 'bold' }}>
                    <input type="checkbox" checked={forja.status} onChange={e => setForja({...forja, status: e.target.checked})} style={{ transform: 'scale(1.2)' }}/> Status Base
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 'bold' }}>
                    <input type="checkbox" checked={forja.danoBruto} onChange={e => setForja({...forja, danoBruto: e.target.checked})} style={{ transform: 'scale(1.2)' }}/> Dano Bruto Flat (+)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 'bold', gridColumn: 'span 2' }}>
                    <input type="checkbox" checked={forja.multGeral} onChange={e => setForja({...forja, multGeral: e.target.checked})} style={{ transform: 'scale(1.2)' }}/> Multiplicador Geral do Poder (x)
                </label>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
                <CampoMagico valor={forjaValor} onChange={setForjaValor} placeholder="Valor da Evolução (Ex: 25000)" type="number" styleExtra={{ flex: 1, border: '2px dashed currentColor', fontSize: '1.2em', textAlign: 'center' }} />
                <button onClick={injetarForja} style={{ flex: 2, padding: '15px', background: 'transparent', color: 'inherit', border: '2px solid currentColor', borderRadius: '4px', fontSize: '1.2em', fontWeight: 'bold', textTransform: 'uppercase', cursor: 'pointer' }}>
                    ⚡ Injetar Evolução
                </button>
            </div>
        </div>
    );
}

function PaginaReator() {
    const { minhaFicha } = useClassificacao();
    const getAtual = (k) => { const max = getMaximo(minhaFicha, k); return minhaFicha?.[k]?.atual !== undefined ? minhaFicha[k].atual : max; };
    const soma = getAtual('mana') + getAtual('aura') + getAtual('chakra');

    return (
        <div className="fade-in" style={{ border: '2px solid currentColor', padding: '30px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)', textAlign: 'center' }}>
            <p style={{ opacity: 0.8, fontStyle: 'italic', marginBottom: '20px' }}>A força bruta da natureza funde as suas energias passivamente para as suas habilidades Elementais.</p>
            <div style={{ fontSize: '1.4em', fontWeight: 'bold', marginBottom: '10px' }}>Soma das Energias (Mana + Aura + Chakra)</div>
            <div style={{ fontSize: '3em', fontWeight: '900', borderBottom: '3px double currentColor', display: 'inline-block', padding: '0 20px' }}>
                +{soma} <span style={{ fontSize: '0.4em', opacity: 0.6, fontWeight: 'normal' }}>Dano Flat Estimado</span>
            </div>
        </div>
    );
}

function PaginaConceitual() {
    const { minhaFicha, updateFicha, callSave, novaLeiNome, setNovaLeiNome } = useClassificacao();
    const leis = minhaFicha?.combate?.leis || [];

    const addLei = () => {
        if (!novaLeiNome.trim()) return;
        updateFicha(f => { if (!f.combate) f.combate = {}; if (!f.combate.leis) f.combate.leis = []; f.combate.leis.push({ id: Date.now(), texto: novaLeiNome }); });
        callSave(); setNovaLeiNome('');
    };

    return (
        <div className="fade-in" style={{ border: '1px dashed currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
            <p style={{ opacity: 0.8, fontStyle: 'italic', marginBottom: '20px' }}>Anomalias conceituais reescrevem as leis da realidade. Decrete as "Leis da Cena" em vigor.</p>
            <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '20px' }}>
                <CampoMagico valor={novaLeiNome} onChange={setNovaLeiNome} placeholder="Decrete uma nova Lei (Ex: Ninguém pode esquivar)..." styleExtra={{ flex: 1, fontSize: '1.1em', padding: '10px' }} />
                <button onClick={addLei} style={{ background: 'transparent', border: '1px solid currentColor', color: 'inherit', padding: '10px 20px', fontSize: '1.1em', fontWeight: 'bold', cursor: 'pointer' }}>+ DECRETAR</button>
            </div>
            {leis.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {leis.map(lei => (
                        <div key={lei.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.05)', padding: '10px 15px', borderRadius: '5px', borderLeft: '3px solid currentColor' }}>
                            <div style={{ fontWeight: 'bold', fontSize: '1.1em', fontStyle: 'italic' }}>"{lei.texto}"</div>
                            <button onClick={() => { updateFicha(f => { f.combate.leis = f.combate.leis.filter(x => x.id !== lei.id); }); callSave(); }} style={{ background: 'transparent', border: 'none', color: 'inherit', opacity: 0.6, cursor: 'pointer', fontWeight: 'bold' }}>REVOGAR</button>
                        </div>
                    ))}
                </div>
            ) : ( <div style={{ opacity: 0.5, fontStyle: 'italic', textAlign: 'center' }}>Nenhuma lei em vigor.</div> )}
        </div>
    );
}

function PaginaUtilitaria() {
    const { minhaFicha, updateFicha, callSave, novaCopiaNome, setNovaCopiaNome, novaCopiaEfeito, setNovaCopiaEfeito } = useClassificacao();
    const copias = minhaFicha?.combate?.copias || [];

    const addCopia = () => {
        if (!novaCopiaNome.trim()) return;
        updateFicha(f => { if (!f.combate) f.combate = {}; if (!f.combate.copias) f.combate.copias = []; f.combate.copias.push({ id: Date.now(), nome: novaCopiaNome, efeito: novaCopiaEfeito }); });
        callSave(); setNovaCopiaNome(''); setNovaCopiaEfeito('');
    };

    return (
        <div className="fade-in" style={{ border: '1px dashed currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
            <p style={{ opacity: 0.8, fontStyle: 'italic', marginBottom: '20px' }}>Para Infinities de Cópia (ex: Ketsuda). Registe as habilidades ou buffs copiados temporariamente.</p>
            <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap' }}>
                <CampoMagico valor={novaCopiaNome} onChange={setNovaCopiaNome} placeholder="Nome do Poder Copiado" styleExtra={{ flex: '1 1 200px', fontSize: '1.1em', padding: '10px' }} />
                <CampoMagico valor={novaCopiaEfeito} onChange={setNovaCopiaEfeito} placeholder="Efeito Copiado" styleExtra={{ flex: '1 1 200px', fontSize: '1.1em', padding: '10px' }} />
                <button onClick={addCopia} style={{ background: 'transparent', border: '1px solid currentColor', color: 'inherit', padding: '10px 20px', fontSize: '1.1em', fontWeight: 'bold', cursor: 'pointer' }}>+ ARMAZENAR</button>
            </div>
            {copias.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '10px' }}>
                    {copias.map(c => (
                        <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.05)', padding: '10px', borderRadius: '5px', borderLeft: '3px solid currentColor' }}>
                            <div><div style={{ fontWeight: 'bold' }}>{c.nome}</div><div style={{ fontSize: '0.85em', opacity: 0.8, marginTop: '2px' }}>{c.efeito}</div></div>
                            <button onClick={() => { updateFicha(f => { f.combate.copias = f.combate.copias.filter(x => x.id !== c.id); }); callSave(); }} style={{ background: 'transparent', border: 'none', color: 'inherit', opacity: 0.6, cursor: 'pointer', fontWeight: 'bold' }}>✖</button>
                        </div>
                    ))}
                </div>
            ) : ( <div style={{ opacity: 0.5, fontStyle: 'italic', textAlign: 'center' }}>Matriz vazia. Nenhuma cópia ativa.</div> )}
        </div>
    );
}

// ==========================================
// 🚀 O RENDERIZADOR PRINCIPAL DO LIVRO
// ==========================================
export default function ClassificacaoPanel() {
    return (
        <ClassificacaoProvider>
            <div className="ficha-papel" style={{ width: '100%' }}>
                <SelosHierarquia />
                <BannerCalamidade />
                <ClassificacaoNavegacao />
                <ConteudoDinamico />
            </div>
        </ClassificacaoProvider>
    );
}

function ConteudoDinamico() {
    const { abaAtual } = useClassificacao();
    if (abaAtual === 'poder') return <PaginaCategoria key="poder" prefixo="poder" />;
    if (abaAtual === 'infinity') return <PaginaCategoria key="infinity" prefixo="infinity" />;
    if (abaAtual === 'singularidade') return <PaginaSingularidade />;
    if (abaAtual === 'arquivo') return <PaginaArquivo />;
    if (abaAtual === 'acumulativo') return <PaginaMarcadores />;
    if (abaAtual === 'forja') return <PaginaForja />;
    if (abaAtual === 'elemental') return <PaginaReator />;
    if (abaAtual === 'conceitual') return <PaginaConceitual />;
    if (abaAtual === 'utilitario') return <PaginaUtilitaria />;
    return null;
}