import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import useStore from '../../stores/useStore';
import { fracaoDaAdaptacao } from '../../core/origemAdaptacao';
import { fatorAdaptacao, getTurnosAdaptacao, mediaAdaptacao, zerarAdaptacao } from '../../core/adaptacao';
import AdaptacaoPorTipo from './AdaptacaoPorTipo';
import AdaptacaoOrigem from './AdaptacaoOrigem';
import AdaptacaoFracao from './AdaptacaoFracao';
import AdaptacaoInfinitaPainel from './AdaptacaoInfinitaPainel';
import { zerarAdaptacaoInfinita } from '../../core/adaptacaoInfinita';
import { zenkaiLigado, calcularZenkai, zerarZenkai, lerTelemetriaZenkai } from '../../core/zenkai';
import { rotuloComPolaridade } from '../../core/polaridade';
import { useFichaAtiva, useCallSaveAtivo } from './FichaAlvoContext';
import AbasCapitulos from './AbasCapitulos';
import { CATEGORIAS_PODER } from '../../core/categoriasPoder';
import { VERTENTES, NIVEIS_HIERARQUIA, PISO_DOMINIO_ELEMENTAL, idVertente, vertentesDaFicha, nivelDaVertente, textoInfluencia, conflitosDeUnicidade, ganhoDeStacksPorTurno, maximoDeLeis, capacidadeDaMatriz } from '../../core/vertentes';
import { ALVOS_STACK, marcadoresDaFicha, criarMarcador, aprovarMarcador, mudarStacks, alternarPorTurno, removerMarcador, rotuloAlvoStack } from '../../core/marcadoresCena';
import { TIPOS_LEI, ALCANCES_LEI, leisDaFicha, podeDecretar, decretarLei, aprovarLei, revogarLei, infoTipoLei, potenciaDaLei, rotuloNivel } from '../../core/leisDaCena';
import { ALVOS_COPIA, LIMITE_VALOR_COPIA, copiasDaFicha, copiasEmEfeito, registrarCopia, aprovarCopia, removerCopia, aprendidasDeOutros, rotuloAlvoCopia } from '../../core/matrizCopias';
import { getNivelDominioTreinado } from '../../core/dominios';
import { enviarParaFeed } from '../../services/firebase-sync';
import { ehNpc } from '../../core/tipoPersonagem';
import { TECNICAS_REALIDADE, AUTORIDADES_REALIDADE, tecnicaDeRealidade, autoridadeDeRealidade, infoTecnica, infoAutoridade, compararRealidade } from '../../core/realidade';
import {
    SELOS_HIERARQUIA, GRAUS_HIERARQUIA, GRAU_PADRAO_SINGULARIDADE, CAPITULO_DA_VERTENTE, LABEL_CAPITULO_CLASSIFICACAO,
    lerSelosHierarquia, grauDaSingularidade, grauParaReligar, valorDoSelo, partesVisiveisClassificacao, parteSeladaParaJogador,
} from '../../core/partesClassificacao';
import {
    PASSO_ACESSO, MARCO_SALTO, MARCO_EXTRA, MARCOS_SINGULARIDADE, acessoDaSingularidade, normalizarAcesso, resumoDespertares,
    proximoDegrau, divisorIndividualDaFicha, ligarReducaoAutomatica, desligarReducaoAutomatica,
} from '../../core/singularidadeAcesso';
import {
    arquivoDaSingularidade, resolverItemDaEntrada, podeDesbloquear, desbloquearEntrada, entradaJaDesbloqueada, entradaEhExpansao,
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
    { label: 'Manifestações e Fusões', opcoes: ['Aura Pura', 'Projeção de Aura', 'Artes Marciais', 'Reforço Físico', 'Fusões Básicas', 'Fusões Avançadas', 'Ki', 'Domínio Simples', 'Nen', 'Respiração', 'Técnicas de Espada', 'Zona', 'Portões Internos', 'Kaio-Ken'] }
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
    const { ficha: minhaFicha, updateFicha, nome: nomeFicha } = useFichaAtiva();
    const isMestre = useStore(s => s.isMestre);
    // 📖 Partes (Poder, Infinity, Singularidade e Comum) e, em cada uma, os capítulos dela (core/partesClassificacao.js).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const partes = useMemo(() => partesVisiveisClassificacao(minhaFicha, isMestre), [minhaFicha, minhaFicha?.hierarquia, minhaFicha?.combate, isMestre]);
    const [parteId, setParteId] = useState(null);
    // Jogador sem nenhuma parte liberada e sem capítulo em uso: a página fica com o aviso (parteAtual null).
    const parteAtual = partes.find(p => p.id === parteId) || partes[0] || null;
    const capitulos = useMemo(() => (parteAtual ? parteAtual.capitulos.map(id => ({ id, ...LABEL_CAPITULO_CLASSIFICACAO[id] })) : []), [parteAtual]);
    const [abaEscolhida, setAbaAtual] = useState(null);
    const abaAtual = capitulos.some(c => c.id === abaEscolhida) ? abaEscolhida : (capitulos[0] ? capitulos[0].id : null);
    const escolherParte = useCallback((id) => { setParteId(id); setAbaAtual(null); }, []);

    // Funções de Save
    const callSave = useCallSaveAtivo();

    // Marcadores
    const [novoTrackerNome, setNovoTrackerNome] = useState('');
    const [novoTrackerValor, setNovoTrackerValor] = useState('');


    const value = {
        minhaFicha, updateFicha, nomeFicha, isMestre, abaAtual, setAbaAtual, callSave, partes, parteAtual, escolherParte, capitulos,
        novoTrackerNome, setNovoTrackerNome, novoTrackerValor, setNovoTrackerValor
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
    if (!parteAtual) return <p className="classif-vazio" role="status">Nada da Hierarquia da Alma liberado ainda: quem libera Poder, Infinity e Singularidade é o Mestre.</p>;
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
    if (grau) { titulo = `SINGULARIDADE ${nomeGrau[grau]}`; classe = `grau${grau}`; nome = h.singularidadeNome; vertente = h.singularidadeVertente; elemento = h.singularidadeElemento; afeta = h.singularidadeAfeta; }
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
    const gravarRealidade = (campo, valor) => { updateFicha(f => { if (!f.hierarquia) f.hierarquia = {}; f.hierarquia[campo] = valor; }); callSave(); };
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
            {/* 🌀 Manipulação de Realidade: o capítulo dela só aparece para quem manipula ou tem Autoridade; é aqui que o Mestre marca */}
            <span className="classif-selo-realidade">
                <span aria-hidden="true">🌀</span> Realidade
                <select className="classif-select" aria-label="Técnica de Realidade (Selos)" value={tecnicaDeRealidade(minhaFicha)} onChange={e => gravarRealidade('realidadeTecnica', Number(e.target.value))}>
                    {TECNICAS_REALIDADE.map(t => <option key={t.nivel} value={t.nivel}>{t.rotulo}</option>)}
                </select>
                <select className="classif-select" aria-label="Autoridade de Realidade (Selos)" value={String(minhaFicha?.hierarquia?.realidadeAutoridade ?? '')} onChange={e => gravarRealidade('realidadeAutoridade', e.target.value)}>
                    <option value="">Autoridade automática ({infoAutoridade(autoridadeDeRealidade({ hierarquia: { ...(minhaFicha?.hierarquia || {}), realidadeAutoridade: '' } })).rotulo})</option>
                    {AUTORIDADES_REALIDADE.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                </select>
            </span>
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

// 🎯 Vertente de um nível (Poder, Infinity ou Singularidade): a mesma lista para os três (core/vertentes.js); o nível decide quanto ela pesa.
// Infinity e Singularidade de um mesmo elemento/conceito são únicos na mesa: o Mestre vê o aviso se outro personagem já tem.
function BlocoVertente({ prefixo }) {
    const { minhaFicha, nomeFicha } = useClassificacao();
    const { valor, atualizar, callSave, isMestre } = useTextosHierarquia();
    const personagens = useStore(s => s.personagens);
    const nivel = NIVEIS_HIERARQUIA.find(n => n.id === prefixo);
    const vertente = idVertente(valor(`${prefixo}Vertente`));
    const elemento = valor(`${prefixo}Elemento`);
    const capVertente = CAPITULO_DA_VERTENTE[vertente];
    const influencia = textoInfluencia(vertente, nivel.nivel, elemento);
    const conflitos = isMestre && prefixo !== 'poder' ? conflitosDeUnicidade(minhaFicha, personagens, nomeFicha).filter(c => c.nivelId === prefixo) : [];
    return (
        <>
            <label className="classif-rotulo" htmlFor={`classif-vertente-${prefixo}`}>Vertente {nivel.id === 'poder' ? 'do Poder' : (nivel.id === 'infinity' ? 'do Infinity' : 'da Singularidade')}:</label>
            <select id={`classif-vertente-${prefixo}`} className="classif-select" value={vertente} disabled={!isMestre}
                onChange={e => { atualizar(`${prefixo}Vertente`, e.target.value); callSave(); }}>
                <option value="">Selecione a Vertente...</option>
                {VERTENTES.map(v => <option key={v.id} value={v.id}>{v.icone} {v.rotulo} ({v.dica})</option>)}
            </select>
            {influencia && <p className="classif-dica classif-influencia">{nivel.icone} Neste nível: {influencia}{capVertente ? <> Capítulo <strong>{LABEL_CAPITULO_CLASSIFICACAO[capVertente].icon} {LABEL_CAPITULO_CLASSIFICACAO[capVertente].label}</strong> nas abas acima.</> : ''}</p>}
            {conflitos.map(c => <p key={c.rotulo} className="classif-aviso-unico" role="alert">⚠️ {c.rotulo} já existe em {c.outros.join(', ')}. {nivel.rotulo} é único na mesa.</p>)}
            {vertente === 'Elemental' && (
                <div className="fade-in classif-grade-2">
                    <div>
                        <label className="classif-rotulo" htmlFor={`classif-elemento-${prefixo}`}>Elemento Oficial:</label>
                        <select id={`classif-elemento-${prefixo}`} className="classif-select" value={elemento} disabled={!isMestre}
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
                        <CampoMagico disabled={!isMestre} valor={valor(`${prefixo}Afeta`)} onChange={v => atualizar(`${prefixo}Afeta`, v)} placeholder="Ex: Gelo, Vento" />
                    </div>
                </div>
            )}
        </>
    );
}

// ✨ Poder e ♾️ Infinity: a mesma página, com o prefixo dos campos.
function PaginaCategoria({ prefixo }) {
    const { valor, atualizar, callSave, isMestre } = useTextosHierarquia();
    const ehPoder = prefixo === 'poder';
    return (
        <div className={`fade-in classif-pagina classif-pagina--${prefixo}`}>
            <AvisoSomenteLeitura />
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">{ehPoder ? '✨ Poder (Ressonância Natural)' : '♾️ Infinity (Manipulação Absoluta)'}</div>
                <div className="classif-cat-regra">{ehPoder
                    ? 'Habilidade inata que usa as 3 energias para escalar, mas não gasta nenhuma (Custo Zero).'
                    : <>Controle infinito e conceitual. <strong>⚠️ Permite Cópia (Mimetismo).</strong> Libera a aba Infinities no Grimório.</>}</div>
            </div>
            <BlocoVertente prefixo={prefixo} />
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
            <BlocoVertente prefixo="singularidade" />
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
                <div className="classif-cat-regra">Ela contém tudo, mas só se usa o que se conhece. O que alguém usar na luta em que você está entra aqui como <strong>visto</strong>; o Mestre confirma, e cada Despertar desbloqueia um item <strong>de vez</strong> (é técnica sua, não cópia). Toda <strong>Expansão de Domínio</strong> que você vir aberta na sua cena já entra conhecida e desbloqueia <strong>sem gastar Despertar</strong>: use sozinha ou junto com o Réquiem da Singularidade.</div>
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
                        const expansao = entradaEhExpansao(e, item);
                        return (
                            <li key={e.id} className={`singular-item${feito ? ' singular-item--feito' : ''}`}>
                                <span className="singular-item-nome">{e.nome}{e.extrauniversal ? ' 🌠' : ''}</span>
                                <span className="singular-item-meta">{rotuloCategoriaEntrada(e)} · {e.origem === 'livre' ? (e.extrauniversal ? 'extrauniversal' : 'escrito pelo Mestre') : `visto em ${e.dono}`}</span>
                                {feito ? <span className="singular-item-estado">🔓 desbloqueado</span> : (
                                    <span className="singular-item-acoes">
                                        <button type="button" className="singular-botao" disabled={!pode.ok} title={pode.motivo || undefined} aria-label={`Desbloquear ${e.nome}`} onClick={() => desbloquear(e)}>{expansao ? '🌀 Desbloquear (grátis)' : '🌌 Desbloquear'}</button>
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
    const { minhaFicha, updateFicha, callSave, nomeFicha, novoTrackerNome, setNovoTrackerNome, novoTrackerValor, setNovoTrackerValor } = useClassificacao();
    const isMestre = useStore(s => s.isMestre);
    const meuNome = useStore(s => s.meuNome);
    const marcadores = marcadoresDaFicha(minhaFicha);
    const pendentesStacks = marcadores.filter(m => !m.aprovado).length;
    const ganhoStacks = ganhoDeStacksPorTurno(minhaFicha);
    const [novoAlvo, setNovoAlvo] = useState('acerto');

    const mexerMarcador = (fn) => { updateFicha(f => { fn(f); }); callSave(); };
    const addMarcador = () => {
        if (!novoTrackerNome.trim() || novoTrackerValor === '') return;
        mexerMarcador(f => { criarMarcador(f, { nome: novoTrackerNome, alvo: novoAlvo, bonus: novoTrackerValor }, { isMestre, autor: meuNome }); });
        setNovoTrackerNome(''); setNovoTrackerValor('');
    };

    const resetCena = () => {
        if (!window.confirm('Apagar todos os Stacks por Turno desta cena e zerar a Adaptação da luta?')) return;
        updateFicha(f => {
            f.marcadores = [];
            // As regras da Adaptação Infinita são do Mestre: só ele zera o que elas renderam.
            if (f.combate) { zerarAdaptacao(f); if (isMestre) zerarAdaptacaoInfinita(f); }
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

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {/* ⚔️ STACKS POR TURNO (core/marcadoresCena.js): somam no combate depois de aprovados; +1 + nível do Acumulativo por turno */}
            <SecaoClassificacao id="stacks" icone="⚔️" titulo="Stacks por Turno" resumo={`${marcadores.length} marcador${marcadores.length === 1 ? '' : 'es'}${pendentesStacks ? ` · ${pendentesStacks} a aprovar` : ''}`} ativa={marcadores.length > 0}>
            <div className="stacks-bloco">
                <div className="stacks-topo">
                    <div>
                        <h2 className="classif-secao-h2">⚔️ Stacks por Turno</h2>
                        <span className="classif-dica">Cada marcador soma bônus × stacks no alvo escolhido, de verdade, nas rolagens. No começo de cada turno seu, os aprovados ganham <strong>+{ganhoStacks}</strong>{ganhoStacks > 1 ? ' (Acumulativo)' : ''}. {isMestre ? 'O que você cria já vale.' : 'O que você cria vale depois que o Mestre aprovar.'}</span>
                    </div>
                    <button type="button" className="singular-botao singular-botao--fraco" onClick={resetCena}>🧹 Limpar todos</button>
                </div>
                <div className="stacks-form">
                    <CampoMagico valor={novoTrackerNome} onChange={setNovoTrackerNome} placeholder="Nome (Ex: Fúria crescente)" styleExtra={{ flex: '2 1 160px' }} />
                    <select className="classif-select stacks-alvo" aria-label="Alvo do novo marcador" value={novoAlvo} onChange={e => setNovoAlvo(e.target.value)}>
                        {ALVOS_STACK.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                    </select>
                    <CampoMagico valor={novoTrackerValor} onChange={setNovoTrackerValor} placeholder="Bônus por stack (Ex: 8)" type="number" styleExtra={{ flex: '1 1 110px' }} />
                    <button type="button" className="singular-botao" onClick={addMarcador} disabled={!novoTrackerNome.trim() || novoTrackerValor === ''}>+ Inscrever</button>
                </div>
                {marcadores.length === 0 ? <p className="classif-vazio">Nenhum marcador ativo.</p> : (
                    <ul className="singular-lista">
                        {marcadores.map(m => (
                            <li key={m.id} className={`singular-item stacks-item${m.aprovado ? '' : ' singular-item--pendente'}`}>
                                <span className="singular-item-nome">{m.nome}</span>
                                <span className="singular-item-meta">{rotuloAlvoStack(m.alvo)} · +{m.bonus}/stack{m.porTurno ? '' : ' · parado'}</span>
                                <span className="stacks-contador">
                                    <button type="button" className="singular-passo" aria-label={`Tirar um stack de ${m.nome}`} onClick={() => mexerMarcador(f => mudarStacks(f, m.id, -1))}>−</button>
                                    <strong>{m.stacks}</strong>
                                    <button type="button" className="singular-passo" aria-label={`Somar um stack em ${m.nome}`} onClick={() => mexerMarcador(f => mudarStacks(f, m.id, 1))}>+</button>
                                </span>
                                <strong className="stacks-total">= {m.bonus * m.stacks >= 0 ? '+' : ''}{m.bonus * m.stacks}</strong>
                                <span className="singular-item-acoes">
                                    {!m.aprovado && (isMestre
                                        ? <button type="button" className="singular-botao" aria-label={`Aprovar ${m.nome}`} onClick={() => mexerMarcador(f => aprovarMarcador(f, m.id))}>✔ Aprovar</button>
                                        : <span className="singular-item-estado">aguardando o Mestre</span>)}
                                    <button type="button" className="singular-botao singular-botao--fraco" aria-label={m.porTurno ? `Parar o ganho por turno de ${m.nome}` : `Voltar o ganho por turno de ${m.nome}`} onClick={() => mexerMarcador(f => alternarPorTurno(f, m.id))}>{m.porTurno ? '⏸' : '▶'}</button>
                                    <button type="button" className="singular-botao singular-botao--fraco" aria-label={`Remover ${m.nome}`} onClick={() => mexerMarcador(f => removerMarcador(f, m.id))}>✖</button>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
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
            {/* ♾️ Regras da Adaptação Infinita (core/adaptacaoInfinita.js): o Mestre liga; o jogador vê as ligadas */}
            <AdaptacaoInfinitaPainel ficha={minhaFicha} updateFicha={updateFicha} salvar={callSave} isMestre={isMestre} nome={nomeFicha || meuNome} />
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
// 🌪️ REATOR DE RESSONÂNCIA (Vertente Elemental): o que a Vertente faz de verdade nesta ficha.
function PaginaReator() {
    const { minhaFicha } = useClassificacao();
    const elementais = vertentesDaFicha(minhaFicha).filter(v => v.vertente === 'Elemental');
    const habilidades = (Array.isArray(minhaFicha?.poderes) ? minhaFicha.poderes : []).filter(p => p && idVertente(p.vertente) === 'Elemental');
    return (
        <div className="fade-in classif-pagina classif-pagina--vertente">
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">🌪️ Reator de Ressonância</div>
                <div className="classif-cat-regra">A Vertente Elemental garante o domínio do seu elemento oficial; as Habilidades de natureza Elemental entram no Poder do golpe sem gastar energia.</div>
            </div>
            <h3 className="singular-subtitulo">Elemento oficial</h3>
            {elementais.length === 0 ? <p className="classif-vazio">Nenhum nível Elemental nesta ficha.</p> : (
                <ul className="singular-lista">
                    {elementais.map(v => {
                        const piso = PISO_DOMINIO_ELEMENTAL[v.nivel];
                        const treinado = v.elemento ? getNivelDominioTreinado(minhaFicha, v.elemento) : 0;
                        return (
                            <li key={v.nivelId} className="singular-item">
                                <span className="singular-item-nome">{NIVEIS_HIERARQUIA[v.nivel - 1].icone} {v.elemento || 'Elemento não escolhido'}</span>
                                <span className="singular-item-meta">{NIVEIS_HIERARQUIA[v.nivel - 1].rotulo} · Domínio treinado {treinado} · piso {piso} → vale <strong>{Math.max(treinado, piso)}</strong></span>
                            </li>
                        );
                    })}
                </ul>
            )}
            <h3 className="singular-subtitulo">Habilidades Elementais (Ressonância Natural)</h3>
            {habilidades.length === 0 ? <p className="classif-vazio">Nenhuma Habilidade com natureza Elemental no Grimório.</p> : (
                <ul className="singular-lista">
                    {habilidades.map(p => (
                        <li key={p.id || p.nome} className="singular-item">
                            <span className="singular-item-nome">{p.nome}</span>
                            <span className="singular-item-meta">{p.elemento || '?'} · {Number(p.custoPercentual) || 0}% de Mana, Aura e Chakra entram no Poder do golpe, sem custo{p.ativa ? ' · ligada' : ''}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

// 📜 LEIS DA CENA (Vertente Conceitual, core/leisDaCena.js): o jogador decreta, o Mestre aprova; aprovada, é pública (Mapa + Feed).
function PaginaConceitual() {
    const { minhaFicha, updateFicha, callSave, isMestre, nomeFicha } = useClassificacao();
    const meuNome = useStore(s => s.meuNome);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [nova, setNova] = useState({ texto: '', tipo: 'livre', alcance: 'todos' });
    const leis = leisDaFicha(minhaFicha);
    const nivel = nivelDaVertente(minhaFicha, 'Conceitual');
    const max = maximoDeLeis(minhaFicha);
    const pode = podeDecretar(minhaFicha, { isMestre });
    const dono = nomeFicha || 'Alguém';
    const anunciar = (t) => { try { enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: t }); } catch (e) { /* sem Feed: a Lei vale mesmo assim */ } };
    const textoLei = (l) => `«${l.texto}»${l.tipo !== 'livre' ? ` (${infoTipoLei(l.tipo).rotulo})` : ''}`;

    const decretar = () => {
        if (!nova.texto.trim()) return;
        let lei = null;
        updateFicha(f => { lei = decretarLei(f, nova, { isMestre, autor: meuNome }); });
        if (!lei) return;
        callSave();
        if (lei.estado === 'ativa') anunciar(`📜 Lei da Cena de ${dono}: ${textoLei(lei)}`);
        setNova({ texto: '', tipo: 'livre', alcance: 'todos' });
    };
    const aprovar = (id) => {
        let lei = null;
        updateFicha(f => { lei = aprovarLei(f, id); });
        if (lei) { callSave(); anunciar(`📜 Lei da Cena de ${dono}: ${textoLei(lei)}`); }
        else adicionarAviso?.('Sem a Vertente Conceitual, esta Lei não pode ser aprovada.', 'alerta');
    };
    const revogar = (id) => { let lei = null; updateFicha(f => { lei = revogarLei(f, id); }); if (lei) { callSave(); if (lei.estado === 'ativa') anunciar(`📜 Revogada a Lei de ${dono}: «${lei.texto}»`); } };

    return (
        <div className="fade-in classif-pagina classif-pagina--vertente">
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">🧩 Leis da Cena</div>
                <div className="classif-cat-regra">Anomalias conceituais reescrevem a realidade. Aprovada pelo Mestre, a Lei é anunciada no Feed e aparece no Mapa para a mesa toda. Não obedece quem está acima do nível da Lei na Hierarquia da Alma ou tem mais Autoridade de Realidade que você; a Lei do próprio Mestre (decretada numa ficha sem a Vertente) vale para todos.</div>
            </div>
            <div className="singular-numeros">
                <span>{nivel > 0 ? `${rotuloNivel(nivel)}: até ${max} Lei${max === 1 ? '' : 's'}, força ${potenciaDaLei(nivel)}` : 'Sem a Vertente Conceitual'}</span>
                <span>{leis.length}/{max || (isMestre ? '∞' : 0)} em uso</span>
            </div>
            {(pode.ok || isMestre) ? (
                <div className="leis-form">
                    <CampoMagico valor={nova.texto} onChange={v => setNova(n => ({ ...n, texto: v }))} placeholder="Decrete uma Lei (Ex: Nesta cena, nada pesa para mim)" />
                    <div className="leis-form-linha">
                        <select className="classif-select" aria-label="Tipo da Lei" value={nova.tipo} onChange={e => setNova(n => ({ ...n, tipo: e.target.value }))}>
                            {TIPOS_LEI.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                        </select>
                        <select className="classif-select" aria-label="Quem obedece" value={nova.alcance} onChange={e => setNova(n => ({ ...n, alcance: e.target.value }))}>
                            {ALCANCES_LEI.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                        </select>
                        <button type="button" className="singular-botao" onClick={decretar} disabled={!nova.texto.trim()}>+ Decretar</button>
                    </div>
                    <p className="classif-dica">{infoTipoLei(nova.tipo).dica}{infoTipoLei(nova.tipo).atributo ? ` (−${potenciaDaLei(nivel)} em quem obedece)` : ''}{isMestre ? '' : ' Vale depois que o Mestre aprovar.'}</p>
                </div>
            ) : <p className="classif-dica">{pode.motivo}</p>}
            {leis.length === 0 ? <p className="classif-vazio">Nenhuma Lei em vigor.</p> : (
                <ul className="singular-lista">
                    {leis.map(l => (
                        <li key={l.id} className={`singular-item${l.estado === 'pendente' ? ' singular-item--pendente' : ' singular-item--feito'}`}>
                            <span className="singular-item-nome">«{l.texto}»</span>
                            <span className="singular-item-meta">{infoTipoLei(l.tipo).rotulo}{infoTipoLei(l.tipo).atributo ? ` · −${potenciaDaLei(l.estado === 'ativa' ? l.nivel : nivel)}` : ''} · {l.alcance === 'inimigos' ? 'só inimigos' : 'todos'}{l.estado === 'ativa' ? ` · nível ${rotuloNivel(l.nivel)}` : ''}</span>
                            <span className="singular-item-acoes">
                                {l.estado === 'pendente' && (isMestre
                                    ? <button type="button" className="singular-botao" aria-label={`Aprovar a Lei ${l.texto}`} onClick={() => aprovar(l.id)}>✔ Aprovar</button>
                                    : <span className="singular-item-estado">aguardando o Mestre</span>)}
                                <button type="button" className="singular-botao singular-botao--fraco" aria-label={`Revogar a Lei ${l.texto}`} onClick={() => revogar(l.id)}>Revogar</button>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

// 🛠️ MATRIZ UTILITÁRIA (Vertente Utilitário, core/matrizCopias.js): cópias com efeito, aprovadas pelo Mestre, até a capacidade do nível.
function PaginaUtilitaria() {
    const { minhaFicha, updateFicha, callSave, isMestre } = useClassificacao();
    const meuNome = useStore(s => s.meuNome);
    const [nova, setNova] = useState({ nome: '', efeito: '', alvo: 'livre', valor: '' });
    const copias = copiasDaFicha(minhaFicha);
    const emEfeito = new Set(copiasEmEfeito(minhaFicha).map(c => c.id));
    const cap = capacidadeDaMatriz(minhaFicha);
    const aprendidas = aprendidasDeOutros(minhaFicha);
    const mexer = (fn) => { updateFicha(f => { fn(f); }); callSave(); };
    const registrar = () => {
        if (!nova.nome.trim()) return;
        mexer(f => { registrarCopia(f, nova, { isMestre, autor: meuNome }); });
        setNova({ nome: '', efeito: '', alvo: 'livre', valor: '' });
    };
    return (
        <div className="fade-in classif-pagina classif-pagina--vertente">
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">🛠️ Matriz Utilitária</div>
                <div className="classif-cat-regra">Guarda o que você copiou. Uma cópia pode trazer um efeito de combate; ela vale depois que o Mestre aprovar, até a capacidade da sua Vertente.</div>
            </div>
            <div className="singular-numeros"><span>Capacidade: <strong>{emEfeito.size}/{cap}</strong> cópias com efeito</span></div>
            <div className="leis-form">
                <div className="leis-form-linha">
                    <CampoMagico valor={nova.nome} onChange={v => setNova(n => ({ ...n, nome: v }))} placeholder="Nome do que foi copiado" styleExtra={{ flex: '2 1 160px' }} />
                    <CampoMagico valor={nova.efeito} onChange={v => setNova(n => ({ ...n, efeito: v }))} placeholder="O que faz (texto)" styleExtra={{ flex: '2 1 160px' }} />
                </div>
                <div className="leis-form-linha">
                    <select className="classif-select" aria-label="Efeito de combate da cópia" value={nova.alvo} onChange={e => setNova(n => ({ ...n, alvo: e.target.value }))}>
                        {ALVOS_COPIA.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                    </select>
                    {nova.alvo !== 'livre' && <CampoMagico valor={nova.valor} onChange={v => setNova(n => ({ ...n, valor: v }))} placeholder={`Valor (±${LIMITE_VALOR_COPIA})`} type="number" styleExtra={{ flex: '1 1 100px' }} />}
                    <button type="button" className="singular-botao" onClick={registrar} disabled={!nova.nome.trim()}>+ Armazenar</button>
                </div>
            </div>
            {copias.length === 0 ? <p className="classif-vazio">Matriz vazia.</p> : (
                <ul className="singular-lista">
                    {copias.map(c => (
                        <li key={c.id} className={`singular-item${c.estado === 'pendente' ? ' singular-item--pendente' : (emEfeito.has(c.id) ? ' singular-item--feito' : '')}`}>
                            <span className="singular-item-nome">{c.nome}</span>
                            <span className="singular-item-meta">{c.efeito}{c.alvo !== 'livre' ? ` · ${rotuloAlvoCopia(c.alvo)} ${c.valor >= 0 ? '+' : ''}${c.valor}` : ''}{c.estado === 'ativa' && c.alvo !== 'livre' && c.valor !== 0 && !emEfeito.has(c.id) ? ' · sem espaço na Matriz' : ''}</span>
                            <span className="singular-item-acoes">
                                {c.estado === 'pendente' && (isMestre
                                    ? <button type="button" className="singular-botao" aria-label={`Aprovar a cópia ${c.nome}`} onClick={() => mexer(f => aprovarCopia(f, c.id))}>✔ Aprovar</button>
                                    : <span className="singular-item-estado">aguardando o Mestre</span>)}
                                <button type="button" className="singular-botao singular-botao--fraco" aria-label={`Descartar a cópia ${c.nome}`} onClick={() => mexer(f => removerCopia(f, c.id))}>✖</button>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            {aprendidas.length > 0 && (
                <>
                    <h3 className="singular-subtitulo">Aprendido de outros</h3>
                    <ul className="singular-lista">
                        {aprendidas.map((a, i) => (
                            <li key={`${a.nome}-${i}`} className="singular-item">
                                <span className="singular-item-nome">{a.nome}</span>
                                <span className="singular-item-meta">{a.como === 'singularidade' ? '🌌 desbloqueado' : '🎓 ensinado'}{a.de ? ` · de ${a.de}` : ''}</span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}

// 🌀 MANIPULAÇÃO DE REALIDADE (core/realidade.js): Técnica (o que reescreve) e Autoridade (quem prevalece). Só o Mestre marca.
function PaginaRealidade() {
    const { minhaFicha, updateFicha, callSave, isMestre, nomeFicha } = useClassificacao();
    const personagens = useStore(s => s.personagens);
    const [oponente, setOponente] = useState('');
    const tecnica = tecnicaDeRealidade(minhaFicha);
    const autoridade = autoridadeDeRealidade(minhaFicha);
    const autoridadeMarcada = String(minhaFicha?.hierarquia?.realidadeAutoridade ?? '');
    // Jogador só compara com outros jogadores (a Autoridade/Técnica de NPC é segredo do Mestre).
    const outros = Object.keys(personagens || {}).filter(n => n !== nomeFicha && personagens[n] && typeof personagens[n] === 'object' && (isMestre || !ehNpc(personagens[n]))).sort((a, b) => a.localeCompare(b));
    const choque = oponente && outros.includes(oponente) ? compararRealidade(minhaFicha, personagens[oponente], { a: nomeFicha || 'Você', b: oponente }) : null;
    const gravar = (campo, valor) => { if (!isMestre) return; updateFicha(f => { if (!f.hierarquia) f.hierarquia = {}; f.hierarquia[campo] = valor; }); callSave(); };
    return (
        <div className="fade-in classif-pagina classif-pagina--realidade">
            <div className="classif-cat-cabeca">
                <div className="classif-cat-titulo">🌀 Manipulação de Realidade</div>
                <div className="classif-cat-regra">A Técnica diz o que você reescreve; a Autoridade diz quem prevalece quando duas manipulações se chocam. Num choque vale a Autoridade, depois a Técnica e, empatadas, a Disputa de Poder. Quem tem mais Autoridade que o autor de uma Lei da Cena não obedece a ela.</div>
            </div>
            <label className="classif-rotulo" htmlFor="classif-realidade-tecnica">Técnica:</label>
            <select id="classif-realidade-tecnica" className="classif-select" value={tecnica} disabled={!isMestre} onChange={e => gravar('realidadeTecnica', Number(e.target.value))}>
                {TECNICAS_REALIDADE.map(t => <option key={t.nivel} value={t.nivel}>{t.rotulo}</option>)}
            </select>
            <p className="classif-dica">{infoTecnica(tecnica).alcance}</p>
            <label className="classif-rotulo" htmlFor="classif-realidade-autoridade">Autoridade:</label>
            <select id="classif-realidade-autoridade" className="classif-select" value={autoridadeMarcada} disabled={!isMestre} onChange={e => gravar('realidadeAutoridade', e.target.value)}>
                <option value="">Automática ({infoAutoridade(autoridadeDeRealidade({ hierarquia: { ...(minhaFicha?.hierarquia || {}), realidadeAutoridade: '' } })).rotulo})</option>
                {AUTORIDADES_REALIDADE.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
            </select>
            <ol className="realidade-escada" aria-label="Escada de Autoridade">
                {AUTORIDADES_REALIDADE.map(a => (
                    <li key={a.id} className={`realidade-degrau${a.id === autoridade ? ' realidade-degrau--atual' : ''}`} aria-current={a.id === autoridade ? 'true' : undefined}>
                        <strong>{a.rotulo}</strong> <span className="classif-dica">{a.dica}</span>
                    </li>
                ))}
            </ol>
            <h3 className="singular-subtitulo">⚔️ Confronto de Realidade</h3>
            <select className="classif-select" aria-label="Confrontar com" value={oponente} onChange={e => setOponente(e.target.value)}>
                <option value="">Escolha com quem comparar...</option>
                {outros.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            {choque && <p className={`realidade-resultado realidade-resultado--${choque.vencedor}`} role="status">{choque.texto}</p>}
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
    if (abaAtual === 'elemental') return <PaginaReator />;
    if (abaAtual === 'conceitual') return <PaginaConceitual />;
    if (abaAtual === 'utilitario') return <PaginaUtilitaria />;
    if (abaAtual === 'realidade') return <PaginaRealidade />;
    return null;
}