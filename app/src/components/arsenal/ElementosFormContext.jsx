import { motivoItemAnulado } from '../../core/anulacao';
import React, { createContext, useContext, useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { efeitosAtivosDoItem } from '../../core/efeitosItem';
import { dadosLimitadosDaTecnica } from '../../core/limiteDados';
import { normalizarTipoAcao } from '../../core/acoesTecnica';
import { lerRespostaTecnicas, prepararImportacaoTecnicas, montarTecnicaFinal } from '../../core/importadorTecnicas';
import { normalizarGatilho, normalizarEfeito, normalizarValorReacao } from '../../core/reacoes';
import useStore from '../../stores/useStore';
import { rascunhoRecente } from '../../core/rascunhoSexta';
import { enviarParaFeed } from '../../services/firebase-sync';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { conexaoDaForca } from '../../core/forca';
import { definirNivelDominio, categoriaDominioDoCapitulo } from '../../core/dominios';
import { normalizarAplicaEstados } from '../../core/estadosGolpe';
import { modificadorDezena } from '../../core/utils';
import { getRawBase } from '../../core/attributes';
import { custoPadraoDaTecnica, faixaCustoDoElemento, aplicarCustoPadraoNaLista, contarForaDoPadrao, maxComMargem } from '../../core/custoPadrao';
import { aplicarConfigNaTecnica } from '../../core/opcoesGolpe';
import { desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';
import { normalizarUsoTecnica } from '../../core/usoHabilidade';
import { lerSemDefesa } from '../../core/semDefesa';
import { categoriaFlexivel, categoriaFixa, energiaGravadaPelaRegra, normalizarEnergiasDasTecnicas, contarEnergiasForaDaRegra } from '../../core/energiaTecnica';
import { avaliarRequisitos, textoFaltaRequisitos, normalizarOrigem, normalizarRequisitos, chaveTecnica, valorDaOrigem, comNomesNasReferencias, renomearNasReferencias } from '../../core/requisitosHabilidade';

// ============================================================================
// 🔮 CONSTANTES MÁGICAS E REGRAS DO SISTEMA
// ============================================================================
export const emogis = {
    'Fogo': '🔥', 'Agua': '💧', 'Raio': '⚡', 'Terra': '🪨', 'Vento': '🌪️',
    'Fogo Verdadeiro': '🔥', 'Agua Verdadeira': '💧', 'Raio Verdadeiro': '⚡', 'Terra Verdadeira': '🪨', 'Vento Verdadeiro': '🌪️',
    'Solar': '☀️', 'Solar Verdadeiro': '☀️', 'Gelo': '❄️', 'Gelo Verdadeiro': '❄️', 'Natureza': '🌿', 'Natureza Verdadeira': '🌿', 'Energia': '💫', 'Energia Verdadeira': '💫', 'Vacuo': '🕳️', 'Vacuo Verdadeiro': '🕳️',
    'Luz': '✨', 'Trevas': '🌒', 'Ether': '🌌', 'Celestial': '🌟', 'Infernal': '🌋', 'Caos': '🌀', 'Criacao': '🎇', 'Destruicao': '💥', 'Cosmos': '♾️',
    'Vida': '🌺', 'Morte': '💀', 'Vazio': '⬛', 'Neutro': '⚪',
    'Magia de Osso': '🦴', 'Magia de Sangue': '🩸', 'Magia de Borracha': '🎈', 'Magia de Sal': '🧂', 'Magia de Alma': '👻', 'Magia de Tremor': '🫨', 'Magia de Gravidade': '🌌', 'Magia de Equipamento': '⚙️', 'Magia de Tempo': '⏳', 'Magia Draconica': '🐉', 'Magia de Espelho': '🪞', 'Magia de Explosao': '💥', 'Magia Espacial': '🌀', 'Magia de Metamorfose': '🎭',
    'Magias Arcanas/Negra de 1º Ciclo': '🔮', 'Magias Arcanas/Negra de 2º Ciclo': '🔮', 'Magias Arcanas/Negra de 3º Ciclo': '🔮', 'Magias Arcanas/Negra de 4º Ciclo': '🔮', 'Magias Arcanas/Negra de 5º Ciclo': '🔮', 'Magias Arcanas/Negra de 6º Ciclo': '🔮', 'Magias Arcanas/Negra de 7º Ciclo': '🔮', 'Magias Arcanas/Negra de 8º Ciclo': '🔮', 'Magias Arcanas/Negra de 9º Ciclo': '🔮', 'Magias Arcanas/Negra de 10º Ciclo': '🔮',
    'Magias de 1º Ciclo': '🔄', 'Magias de 2º Ciclo': '🔄', 'Magias de 3º Ciclo': '🔄', 'Magias de 4º Ciclo': '🔄', 'Magias de 5º Ciclo': '🔄', 'Magias de 6º Ciclo': '🔄', 'Magias de 7º Ciclo': '🔄', 'Magias de 8º Ciclo': '🔄', 'Magias de 9º Ciclo': '🔄', 'Magias de 10º Ciclo': '🔄',
    'Elemento Madeira': '🪵', 'Elemento Mineral': '💎', 'Elemento Cinzas': '🌫️', 'Elemento Igneo': '☄️', 'Elemento Lava': '🌋', 'Elemento Vapor': '♨️', 'Elemento Nevoa': '🌫️', 'Elemento Tempestade': '🌩️', 'Elemento Areia': '🏜️', 'Elemento Tufao': '🌪️',
    'Elemento Velocidade': '💨', 'Elemento Poeira': '🔲', 'Elemento Calor': '🌡️', 'Elemento Cal': '⬜', 'Elemento Carbono': '⬛', 'Elemento Veneno': '☣️', 'Elemento Magnetismo': '🧲', 'Elemento Som': '🔊',
    'Truques de Ciclo': '✨', 'Truques Arcanos/Negros': '🔮', 'Truques Ancestrais': '📜',
    'Aura Pura': '✨', 'Projeção de Aura': '🛡️', 'Artes Marciais': '🥋', 'Reforço Físico': '💪',
    'Ki': '🔆', 'Domínio Simples': '⭕', 'Nen': '🌀', 'Respiração': '🌬️', 'Técnicas de Espada': '🗡️', 'Zona': '🧠', 'Portões Internos': '🚪', 'Kaio-Ken': '🔺', 'Fusões Básicas': '🌀', 'Fusões Avançadas': '⚛️'
};

export const cores = {
    'Fogo': '#ff4d4d', 'Agua': '#4dffff', 'Raio': '#ffff4d', 'Terra': '#d2a679', 'Vento': '#4dff88',
    'Fogo Verdadeiro': '#ff0000', 'Agua Verdadeira': '#00e6e6', 'Raio Verdadeiro': '#ffff00', 'Terra Verdadeira': '#d48846', 'Vento Verdadeiro': '#00ff40',
    'Solar': '#ffb366', 'Solar Verdadeiro': '#ff6600', 'Gelo': '#99ffff', 'Gelo Verdadeiro': '#00ffff', 'Natureza': '#66ff66', 'Natureza Verdadeira': '#00ff00', 'Energia': '#ff66ff', 'Energia Verdadeira': '#ff00ff', 'Vacuo': '#999999', 'Vacuo Verdadeiro': '#ffffff',
    'Luz': '#ffffff', 'Trevas': '#800080', 'Ether': '#b366ff', 'Celestial': '#ffffcc', 'Infernal': '#cc0000', 'Caos': '#ff3399', 'Criacao': '#00ffcc', 'Destruicao': '#8b0000', 'Cosmos': '#4d0099',
    'Vida': '#33ff77', 'Morte': '#4d4d4d', 'Vazio': '#1a1a1a', 'Neutro': '#cccccc',
    'Magia de Osso': '#e6e6e6', 'Magia de Sangue': '#ff0000', 'Magia de Borracha': '#ff99cc', 'Magia de Sal': '#fdfdfd', 'Magia de Alma': '#33cccc', 'Magia de Tremor': '#cc9966', 'Magia de Gravidade': '#6600cc', 'Magia de Equipamento': '#b3b3b3', 'Magia de Tempo': '#ffd700', 'Magia Draconica': '#ff5500', 'Magia de Espelho': '#ccffff', 'Magia de Explosao': '#ff3300', 'Magia Espacial': '#000066', 'Magia de Metamorfose': '#ff66b3',
    'Magias Arcanas/Negra de 1º Ciclo': '#d9b3ff', 'Magias Arcanas/Negra de 2º Ciclo': '#cc99ff', 'Magias Arcanas/Negra de 3º Ciclo': '#bf80ff', 'Magias Arcanas/Negra de 4º Ciclo': '#b366ff', 'Magias Arcanas/Negra de 5º Ciclo': '#a64dff', 'Magias Arcanas/Negra de 6º Ciclo': '#9933ff', 'Magias Arcanas/Negra de 7º Ciclo': '#8c1aff', 'Magias Arcanas/Negra de 8º Ciclo': '#8000ff', 'Magias Arcanas/Negra de 9º Ciclo': '#6600cc', 'Magias Arcanas/Negra de 10º Ciclo': '#4d0099',
    'Magias de 1º Ciclo': '#b3ffe6', 'Magias de 2º Ciclo': '#80ffcc', 'Magias de 3º Ciclo': '#4dffb3', 'Magias de 4º Ciclo': '#1aff99', 'Magias de 5º Ciclo': '#00e68a', 'Magias de 6º Ciclo': '#00cc7a', 'Magias de 7º Ciclo': '#00b36b', 'Magias de 8º Ciclo': '#00995c', 'Magias de 9º Ciclo': '#00804d', 'Magias de 10º Ciclo': '#00663d',
    'Elemento Madeira': '#8b5a2b', 'Elemento Mineral': '#e6e6fa', 'Elemento Cinzas': '#808080', 'Elemento Igneo': '#ff4500', 'Elemento Lava': '#ff0000', 'Elemento Vapor': '#ffb6c1', 'Elemento Nevoa': '#b0e0e6', 'Elemento Tempestade': '#ccccff', 'Elemento Areia': '#f4a460', 'Elemento Tufao': '#98fb98',
    'Elemento Velocidade': '#e6ffff', 'Elemento Poeira': '#d9d9d9', 'Elemento Calor': '#ff6600', 'Elemento Cal': '#e6ccb3', 'Elemento Carbono': '#595959', 'Elemento Veneno': '#9933ff', 'Elemento Magnetismo': '#4169e1', 'Elemento Som': '#a6a6a6',
    'Truques de Ciclo': '#b3ffe6', 'Truques Arcanos/Negros': '#d9b3ff', 'Truques Ancestrais': '#e6e6e6',
    'Aura Pura': '#b366ff', 'Projeção de Aura': '#b366ff', 'Artes Marciais': '#ff3333', 'Reforço Físico': '#ff3333',
    'Ki': '#b366ff', 'Domínio Simples': '#b366ff', 'Nen': '#b366ff', 'Respiração': '#b366ff', 'Técnicas de Espada': '#ff3333', 'Zona': '#ff3333', 'Portões Internos': '#ff3333', 'Kaio-Ken': '#ff3333', 'Fusões Básicas': '#ff00ff', 'Fusões Avançadas': '#ff00ff'
};

// Matriz Base de Capítulos (Será expandida dinamicamente)
const ABAS_GRIMORIO_STATIC = {
    'basicos': {
        label: 'Elementos Básicos', icon: '🔥',
        categorias: [
            { titulo: 'A Natureza Base', itens: ['Fogo', 'Raio', 'Vento', 'Agua', 'Terra'] },
            { titulo: 'Neutro (Sem Elemento)', itens: ['Neutro'] }
        ]
    },
    'basicos_verdadeiros': {
        label: 'Básicos Verdadeiros', icon: '🌋',
        categorias: [{ titulo: 'A Natureza Pura e Intocada', itens: ['Fogo Verdadeiro', 'Raio Verdadeiro', 'Agua Verdadeira', 'Vento Verdadeiro', 'Terra Verdadeira'] }]
    },
    'avancados': {
        label: 'Elementos Avançados', icon: '❄️',
        categorias: [{ titulo: 'As Forças Superiores', itens: ['Solar', 'Energia', 'Gelo', 'Vacuo', 'Natureza'] }]
    },
    'avancados_verdadeiros': {
        label: 'Avançados Verdadeiros', icon: '☀️',
        categorias: [{ titulo: 'O Ápice das Forças Superiores', itens: ['Solar Verdadeiro', 'Energia Verdadeira', 'Gelo Verdadeiro', 'Vacuo Verdadeiro', 'Natureza Verdadeira'] }]
    },
    'primordiais': {
        label: 'Elementos Primordiais', icon: '✨',
        categorias: [{ titulo: 'As Essências da Realidade', itens: ['Luz', 'Trevas', 'Ether'] }]
    },
    'primordiais_verdadeiros': {
        label: 'Primordiais Verdadeiros', icon: '🌟',
        categorias: [{ titulo: 'A Divindade e a Ruína', itens: ['Celestial', 'Infernal', 'Caos'] }]
    },
    'absolutos': {
        label: 'Primordiais Absolutos', icon: '♾️',
        categorias: [{ titulo: 'O Início e o Fim de Tudo', itens: ['Criacao', 'Destruicao', 'Cosmos'] }]
    },
    'astrais': { 
        label: 'Elementos Astrais', icon: '🌌', 
        categorias: [{ titulo: 'As Forças Astrais', itens: ['Vida', 'Morte', 'Vazio'] }] 
    },
    'chakra': { 
        label: 'O Chakra', icon: '🌀', 
        categorias: [
            { titulo: 'Kekkei Genkai (Mutações Genéticas)', itens: ['Elemento Madeira', 'Elemento Mineral', 'Elemento Cinzas', 'Elemento Igneo', 'Elemento Lava', 'Elemento Vapor', 'Elemento Nevoa', 'Elemento Tempestade', 'Elemento Areia', 'Elemento Tufao'] },
            { titulo: 'Kekkei Touta (Seleção Sanguínea)', itens: ['Elemento Velocidade', 'Elemento Poeira', 'Elemento Veneno', 'Elemento Cal', 'Elemento Carbono', 'Elemento Calor', 'Elemento Som', 'Elemento Magnetismo'] }
        ] 
    },
    'mana': { 
        label: 'A Mana', icon: '🔮', 
        categorias: [
            { titulo: 'Magias de Ciclo', itens: ['Truques de Ciclo', 'Magias de 1º Ciclo', 'Magias de 2º Ciclo', 'Magias de 3º Ciclo', 'Magias de 4º Ciclo', 'Magias de 5º Ciclo', 'Magias de 6º Ciclo', 'Magias de 7º Ciclo', 'Magias de 8º Ciclo', 'Magias de 9º Ciclo', 'Magias de 10º Ciclo'] },
            { titulo: 'Magias Arcanas e Negras', itens: ['Truques Arcanos/Negros', 'Magias Arcanas/Negra de 1º Ciclo', 'Magias Arcanas/Negra de 2º Ciclo', 'Magias Arcanas/Negra de 3º Ciclo', 'Magias Arcanas/Negra de 4º Ciclo', 'Magias Arcanas/Negra de 5º Ciclo', 'Magias Arcanas/Negra de 6º Ciclo', 'Magias Arcanas/Negra de 7º Ciclo', 'Magias Arcanas/Negra de 8º Ciclo', 'Magias Arcanas/Negra de 9º Ciclo', 'Magias Arcanas/Negra de 10º Ciclo'] },
            { titulo: 'Magias Ancestrais', itens: ['Truques Ancestrais', 'Magia de Sangue', 'Magia de Osso', 'Magia Draconica', 'Magia de Borracha', 'Magia de Espelho', 'Magia de Sal', 'Magia de Alma', 'Magia de Tremor', 'Magia de Gravidade', 'Magia de Tempo', 'Magia de Equipamento', 'Magia de Explosao', 'Magia Espacial', 'Magia de Metamorfose'] }
        ] 
    },
    'aura': { 
        label: 'A Aura', icon: '🛡️', 
        categorias: [{ titulo: 'Manifestações de Aura', itens: ['Aura Pura', 'Projeção de Aura'] }, { titulo: 'Caminhos da Aura', itens: ['Ki', 'Domínio Simples', 'Nen', 'Respiração'] }] 
    },
    'corpo': { 
        label: 'O Corpo', icon: '💪', 
        categorias: [{ titulo: 'Técnicas Corporais', itens: ['Artes Marciais', 'Reforço Físico'] }, { titulo: 'Limites do Corpo', itens: ['Técnicas de Espada', 'Zona', 'Portões Internos', 'Kaio-Ken'] }] 
    },
    'compostos': { 
        label: 'Elementos Compostos', icon: '⚛️', 
        categorias: [{ titulo: 'Misturas Elementais', itens: ['Fusões Básicas', 'Fusões Avançadas'] }] 
    }
};

export const BONUS_OPTIONS = [
    { value: 'nenhum', label: 'Nenhum (Apenas Elemento)' },
    { value: 'mult_dano', label: 'Mult Poder (ex-Mult Dano)' },
    { value: 'dano_bruto', label: 'Dano Bruto' },
    { value: 'letalidade', label: 'Letalidade' },
];

export const NIVEIS_DOMINIO = {
    1: { nome: "Básico", cor: "#44ff44", desc: "+10% Dano" },
    2: { nome: "Intermediário", cor: "#44ff44", desc: "+25% Dano | −20% Custo" },
    3: { nome: "Avançado", cor: "#44ff44", desc: "+50% Dano | −30% Custo" },
    4: { nome: "Virtuoso", cor: "#0088ff", desc: "Dano x2 | Ignora Resistências Menores" },
    5: { nome: "Maestria", cor: "#0088ff", desc: "Dano x3.5 | −50% Custo | -50% Dano Sofrido" },
    6: { nome: "Perfeito", cor: "#0088ff", desc: "Dano x6 | Imunidade Total | Incancelável" },
    7: { nome: "Molecular", cor: "#aa00ff", desc: "Dano x10 | Ignora Imunidades | Dano Persistente" },
    8: { nome: "Atômico", cor: "#aa00ff", desc: "Dano x50 | −80% Custo | Desintegração de Armadura" },
    9: { nome: "Absoluto", cor: "#ff003c", desc: "Dano x100 | Custo ZERO | Silenciamento de Elemento" },
    10: { nome: "Eterno", cor: "#ffcc00", desc: "Dano Incalculável | Apagamento Conceitual" }
};

const ElementosFormContext = createContext(null);

export function useElementosForm() {
    const ctx = useContext(ElementosFormContext);
    if (!ctx) return null; 
    return ctx;
}

export function ElementosFormProvider({ children }) {
    // 🔥 GRIMÓRIO DA ENTIDADE: dentro de um FichaAlvoProvider mirando outro personagem (livro do
    // Mestre) lê e grava a ficha DELE; fora disso é a minha, como sempre (FichaAlvoContext.jsx).
    const { ficha: fichaAtiva, updateFicha, nome: meuNome, souEuMesmo } = useFichaAtiva();
    const minhaFicha = fichaAtiva || {};
    const abrirFichaNaPagina = useStore(s => s.abrirFichaNaPagina);
    const salvarFichaSilencioso = useCallSaveAtivo();

    // "Editando qual magia" mora na store pra MINHA ficha; para outro personagem fica local.
    const elemEditandoIdGlobal = useStore(s => s.elemEditandoId);
    const cenarioMesa = useStore(s => s.cenario); // 🌳 tipos de arma da mesa nos textos dos requisitos
    const isMestreElem = useStore(s => s.isMestre);
    const setElemEditandoIdGlobal = useStore(s => s.setElemEditandoId);
    const [elemEditandoIdLocal, setElemEditandoIdLocal] = useState(null);
    const elemEditandoId = souEuMesmo ? elemEditandoIdGlobal : elemEditandoIdLocal;
    const setElemEditandoId = souEuMesmo ? setElemEditandoIdGlobal : setElemEditandoIdLocal;

    const [abaAtualBruta, setAbaAtual] = useState('basicos'); 
    const [elemSelecionado, setElemSelecionado] = useState('Neutro');
    // 🛠️ A Sexta-Feira montou uma Técnica Elemental na MINHA ficha: abre o capítulo do elemento dela (core/destaqueSexta.js).
    // Uma vez por destaque (id@em): depois disso o capítulo escolhido à mão não é desfeito por uma atualização da ficha.
    const destaqueSexta = useStore(s => s.destaqueSexta);
    const destaqueTratadoRef = useRef(null);
    useEffect(() => {
        if (!souEuMesmo || !destaqueSexta || destaqueSexta.campo !== 'ataquesElementais') return;
        const chave = `${destaqueSexta.id}@${destaqueSexta.em}`;
        if (destaqueTratadoRef.current === chave) return;
        const magia = (fichaAtiva?.ataquesElementais || []).find(m => m && String(m.id) === String(destaqueSexta.id));
        if (!magia) return;
        destaqueTratadoRef.current = chave;
        setElemSelecionado(magia.elemento || 'Neutro');
    }, [destaqueSexta, souEuMesmo, fichaAtiva]);
    // ✍️ Rascunho de uma Técnica que a Sexta-Feira está escrevendo para a MINHA ficha: abre o capítulo do elemento dela.
    const rascunhoSexta = useStore(s => s.rascunhoSexta);
    const rascunhoTratadoRef = useRef(null);
    useEffect(() => {
        if (!souEuMesmo || !rascunhoSexta || rascunhoSexta.campo !== 'ataquesElementais' || !rascunhoRecente(rascunhoSexta)) return;
        const chave = `${rascunhoSexta.id}@${rascunhoSexta.em}`;
        if (rascunhoTratadoRef.current === chave) return;
        rascunhoTratadoRef.current = chave;
        setElemSelecionado(String(rascunhoSexta.objeto?.elemento || '').trim() || 'Neutro');
    }, [rascunhoSexta, souEuMesmo]);
    // ⇄ Técnicas de elemento gravadas como fixas (ex.: 'mana') viram Flexíveis, e Kekkei gravada como 'flexivel' ganha energia fixa
    // (core/energiaTecnica.js). Na minha ficha ou no livro do Mestre; a energia que pagava continua sendo a escolhida.
    const foraDaRegraEnergia = useMemo(() => contarEnergiasForaDaRegra(fichaAtiva), [fichaAtiva]);
    const energiaAcertadaRef = useRef('');
    useEffect(() => {
        if (!foraDaRegraEnergia) { energiaAcertadaRef.current = ''; return; }
        if (!(souEuMesmo || isMestreElem === true)) return;
        const chave = `${meuNome}:${foraDaRegraEnergia}`;
        if (energiaAcertadaRef.current === chave) return;
        energiaAcertadaRef.current = chave;
        updateFicha((ficha) => { normalizarEnergiasDasTecnicas(ficha); });
        salvarFichaSilencioso();
    }, [foraDaRegraEnergia, souEuMesmo, isMestreElem, meuNome, updateFicha, salvarFichaSilencioso]);
    const [nomeElem, setNomeElem] = useState('');
    const [descricaoElem, setDescricaoElem] = useState(''); 
    const [elementosAfetados, setElementosAfetados] = useState('');
    const [bonusTipo, setBonusTipo] = useState('nenhum');
    const [bonusValor, setBonusValor] = useState('');
    const [custoValor, setCustoValor] = useState(0);
    const [custoValorMax, setCustoValorMax] = useState(0);
    const ultimoSugeridoRef = useRef(null); // último Custo preenchido sozinho pelo padrão da categoria
    // ✋ Custo fora do padrão da categoria (core/custoPadrao.js): só o Mestre marca.
    const [custoManual, setCustoManualBruto] = useState(false);
    const custoValorRef = useRef(0);
    custoValorRef.current = custoValor;
    const [semComoPoder, setSemComoPoder] = useState(false);
    const [limiteDados, setLimiteDados] = useState('');
    const [tipoAcao, setTipoAcao] = useState('');
    const [semDefesaElem, setSemDefesaElem] = useState({}); // 🎯 Indesviável/Imbloqueável (core/semDefesa.js)
    const [reacaoGatilho, setReacaoGatilho] = useState('');
    const [reacaoEfeito, setReacaoEfeito] = useState('');
    const [reacaoValor, setReacaoValor] = useState('');
    const [dadosQtd, setDadosQtd] = useState(0);
    const [dadosFaces, setDadosFaces] = useState(20);
    
    const [energiaCombustao, setEnergiaCombustao] = useState('flexivel');
    const [tipoMecanica, setTipoMecanica] = useState('ataque'); 
    const [savingAttr, setSavingAttr] = useState('destreza'); 
    const [alcanceQuad, setAlcanceQuad] = useState(1);
    
    const [areaQuad, setAreaQuad] = useState(0);
    const [alvosAfetados, setAlvosAfetados] = useState('todos'); 
    const [duracaoZona, setDuracaoZona] = useState(0); 
    const [usoElem, setUsoElem] = useState(''); // ⚔️ '' memorizada | 'infusao' (core/usoHabilidade.js)
    const [nasceDeElem, setNasceDeElem] = useState(null); // 🌳 de onde nasce (core/requisitosHabilidade.js)
    const [requisitosElem, setRequisitosElem] = useState([]); // 🌳 o que precisa para equipar/usar
    const [estadosElem, setEstadosElem] = useState([]); // 🩸 debuffs que a magia aplica (core/estadosGolpe.js), já na criação
    // Os estados como estavam ao abrir a revisão: se o formulário não mexeu neles, vale o que está na ficha (o cartão também edita).
    const estadosCarregadosRef = useRef('[]');

    const formRef = useRef(null);
    const profGlobal = parseInt(minhaFicha?.proficienciaBase) || 2;

    // Regra dos Testes de Perícia: só a DEZENA do atributo (120 -> +12), sem a Ascensão oculta. O Acerto/CA de combate usam a redução do total (core/utils.js > reduzirComBonus).
    const getModificadorDoisDigitos = useCallback((attrKey) => {
        return modificadorDezena(getRawBase(minhaFicha, attrKey));
    }, [minhaFicha]);

    // 🔥 O MOTOR DE CAPÍTULOS DINÂMICOS (Adiciona os Customizados pelo Jogador) 🔥
    const abasDinamicas = useMemo(() => {
        const base = JSON.parse(JSON.stringify(ABAS_GRIMORIO_STATIC)); // Deep Copy para não estragar a original
        const custom = minhaFicha?.elementosCustomizados || {};

        // Injeta as criações nas respetivas abas
        for (const abaKey in custom) {
            if (base[abaKey]) {
                base[abaKey].categorias.push({
                    titulo: 'Conhecimentos Forjados por Mim',
                    itens: custom[abaKey]
                });
            }
        }

        // Recupera elementos extras não categorizados no código ou magias abandonadas da ficha
        const itensJáCategorizados = Object.values(base).flatMap(aba => aba.categorias.flatMap(c => c.itens));
        const magiasSobressalentes = Object.keys(cores).filter(k => !itensJáCategorizados.includes(k));
        const elementosNasMagias = (minhaFicha?.ataquesElementais || []).map(m => m.elemento).filter(Boolean);
        
        const extraFinal = [...new Set([...magiasSobressalentes, ...elementosNasMagias])]
            .filter(k => !itensJáCategorizados.includes(k) && k !== 'Neutro');

        // 🌌 Capítulo 14: A Força (components/forca/ForcaPainel.jsx), só para quem o Mestre conectou (e sempre para o Mestre).
        // Sem categorias de elemento: o painel da Força ocupa a página (ElementosPanel).
        if (isMestreElem || conexaoDaForca(minhaFicha).acesso) {
            base['forca'] = { label: 'A Força', icon: '🌌', categorias: [], especial: 'forca' };
        }

        if (extraFinal.length > 0) {
            base['extras'] = {
                label: 'Pergaminhos Perdidos', icon: '📜',
                categorias: [{ titulo: 'Magias Desconhecidas', itens: extraFinal }]
            };
        }

        return base;
    }, [minhaFicha?.elementosCustomizados, minhaFicha?.ataquesElementais, minhaFicha?.forcaConexao?.acesso, isMestreElem]); // eslint-disable-line react-hooks/exhaustive-deps
    // Capítulo que deixou de existir (ex.: o Mestre tirou a conexão com a Força com o capítulo aberto): volta aos Básicos no mesmo render.
    const abaAtual = abasDinamicas[abaAtualBruta] ? abaAtualBruta : 'basicos';
    // ...e grava a volta, para o capítulo não reabrir sozinho se o acesso voltar depois.
    useEffect(() => { if (abaAtualBruta !== abaAtual) setAbaAtual(abaAtual); }, [abaAtualBruta, abaAtual]);

    // 🔥 CRIAR NOVO ELEMENTO E SALVAR NO FIREBASE 🔥
    const criarElementoCustomizado = useCallback((nome) => {
        if (!nome || !nome.trim()) return;
        const nForm = nome.trim();
        updateFicha(f => {
            if (!f.elementosCustomizados) f.elementosCustomizados = {};
            if (!f.elementosCustomizados[abaAtual]) f.elementosCustomizados[abaAtual] = [];
            if (!f.elementosCustomizados[abaAtual].includes(nForm)) {
                f.elementosCustomizados[abaAtual].push(nForm);
            }
        });
        salvarFichaSilencioso();
        setElemSelecionado(nForm);
    }, [abaAtual, updateFicha, setElemSelecionado, salvarFichaSilencioso]);

    // Lógicas de inatos e combustão...
    const elementosInatos = useMemo(() => {
        if (!minhaFicha) return [];
        const inatos = [];

        const lerInatosDosEfeitos = (efeitos) => {
            if (!efeitos) return;
            efeitos.forEach(ef => {
                if (ef && ef.propriedade === 'elemento_inato' && ef.nome) {
                    ef.nome.split(',').forEach(n => inatos.push(n.toLowerCase().trim()));
                }
            });
        };

        if (minhaFicha.poderes) {
            minhaFicha.poderes.forEach(p => {
                if (p.ativa) {
                    if ((p.vertente || '').toLowerCase().includes('elemental') && p.elemento) {
                        inatos.push(p.elemento.toLowerCase().trim());
                    }
                    lerInatosDosEfeitos(p.efeitos);
                    if (p.formaAtivaId && p.formas) {
                        const f = p.formas.find(x => x.id === p.formaAtivaId);
                        if (f) {
                            lerInatosDosEfeitos(f.efeitos);
                            if (f.configAtivaId && f.configs) {
                                const c = f.configs.find(x => x.id === f.configAtivaId);
                                if (c) lerInatosDosEfeitos(c.efeitos);
                            }
                        }
                    }
                }
                lerInatosDosEfeitos(p.efeitosPassivos);
            });
        }

        const h = minhaFicha.hierarquia || {};
        if (h.poder && (h.poderVertente || '').toLowerCase().includes('elemental') && h.poderElemento) {
            inatos.push(h.poderElemento.toLowerCase().trim());
        }
        if (h.infinity && (h.infinityVertente || '').toLowerCase().includes('elemental') && h.infinityElemento) {
            inatos.push(h.infinityElemento.toLowerCase().trim());
        }
        if (['0', '1', '2', '3'].includes(String(h.singularidade ?? '')) && (h.singularidadeVertente || '').toLowerCase().includes('elemental') && h.singularidadeElemento) {
            inatos.push(h.singularidadeElemento.toLowerCase().trim());
        }

        if (minhaFicha.seresSelados) {
            minhaFicha.seresSelados.forEach(s => {
                if (s.ativo) {
                    if (s.elemento && s.zeraCusto) {
                        inatos.push(s.elemento.toLowerCase().trim());
                    }
                    lerInatosDosEfeitos(s.efeitos);
                    if (s.formaAtivaId && s.formas) {
                        const f = s.formas.find(x => x.id === s.formaAtivaId);
                        if (f) {
                            lerInatosDosEfeitos(f.efeitos);
                            if (f.configAtivaId && f.configs) {
                                const c = f.configs.find(x => x.id === f.configAtivaId);
                                if (c) lerInatosDosEfeitos(c.efeitos);
                            }
                        }
                    }
                }
                lerInatosDosEfeitos(s.efeitosPassivos);
            });
        }
        
        if (minhaFicha.inventario) {
            minhaFicha.inventario.forEach(item => {
                if (item.equipado) {
                    lerInatosDosEfeitos(efeitosAtivosDoItem(item));
                    lerInatosDosEfeitos(item.efeitosPassivos);
                }
            });
        }

        return inatos;
    }, [minhaFicha?.poderes, minhaFicha?.hierarquia, minhaFicha?.seresSelados, minhaFicha?.inventario]);

    const allowedEnergies = useMemo(() => {
        let opts = [];
        const isArcana = elemSelecionado.includes('Arcanas/Negra');
        const isTruque = elemSelecionado.includes('Truque');

        if (isArcana) {
            opts = [
                { value: 'flexivel', label: 'Flexível (Escolher)' },
                { value: 'mana', label: 'Mana (Base: Int)' }, { value: 'aura', label: 'Aura (Base: Eng)' }, { value: 'chakra', label: 'Chakra (Base: Sta)' },
                { value: 'corpo', label: 'Corpo (Base: For/Des)' }, { value: 'pontosVitais', label: 'Pts. Vitais (Const)' }, { value: 'pontosMortais', label: 'Pts. Mortais (Int)' },
                { value: 'livre', label: 'Livre' }
            ];
        } else if (isTruque) {
            opts = [{ value: 'livre', label: 'Livre' }];
        } else if (abaAtual === 'astrais') {
            opts = [{ value: 'pontosVitais', label: 'Pts. Vitais' }, { value: 'pontosMortais', label: 'Pts. Mortais' }];
        } else if (abaAtual === 'chakra') { opts = [{ value: 'chakra', label: 'Chakra' }];
        } else if (abaAtual === 'aura') { opts = [{ value: 'aura', label: 'Aura' }];
        } else if (abaAtual === 'corpo') { opts = [{ value: 'corpo', label: 'Corpo' }];
        } else if (abaAtual === 'mana') { opts = [{ value: 'mana', label: 'Mana' }];
        } else if (categoriaFlexivel(elemSelecionado)) {
            // ⇄ Técnica de elemento: sempre Flexível (Mana, Aura ou Chakra na hora de conjurar).
            opts = [{ value: 'flexivel', label: 'Flexível (Mana, Aura ou Chakra na hora)' }];
        } else if (categoriaFixa(elemSelecionado)) {
            // 🔒 Kekkei Genkai / Kekkei Touta: energia fixa.
            opts = [{ value: 'mana', label: 'Mana (fixa)' }, { value: 'aura', label: 'Aura (fixa)' }, { value: 'chakra', label: 'Chakra (fixa)' }];
        } else {
            opts = [
                { value: 'flexivel', label: 'Flexível' },
                { value: 'mana', label: 'Mana' }, { value: 'aura', label: 'Aura' }, { value: 'chakra', label: 'Chakra' }
            ];
        }

        if (elemEditandoId && !opts.some(o => o.value === energiaCombustao)) {
            opts.push({ value: energiaCombustao, label: `${energiaCombustao} (Forçado)` });
        }
        return opts;
    }, [abaAtual, elemSelecionado, elemEditandoId, energiaCombustao]);

    const selecionarElemento = useCallback((nome) => {
        setElemSelecionado(nome);
        if (nome.includes('Truque')) setEnergiaCombustao('livre');
        else if (nome.includes('Arcanas/Negra')) setEnergiaCombustao('flexivel'); 
        else if (abaAtual === 'chakra') setEnergiaCombustao('chakra');
        else if (abaAtual === 'mana') setEnergiaCombustao('mana');
        else if (abaAtual === 'aura') setEnergiaCombustao('aura');
        else if (abaAtual === 'corpo') setEnergiaCombustao('corpo');
        else if (abaAtual === 'astrais') setEnergiaCombustao('pontosVitais');
        else if (categoriaFixa(nome)) setEnergiaCombustao('chakra');
        else setEnergiaCombustao('flexivel'); 
    }, [abaAtual]);

    // 💠 Custo padrão da categoria (core/custoPadrao.js): sai sozinho pelo dano dos dados (ou pelo Ciclo) dentro da faixa.
    // Automático enquanto não for custo manual do Mestre nem energia Livre; o campo segue o valor calculado.
    // Nas categorias sem teto de nível (Ancestrais, Ki, Nen…) o Limite de Dados é a régua do custo: para o jogador vale só o que
    // a técnica guardada já tem (mesmo elemento), nunca um valor digitado (nem trazido de outra categoria).
    const limiteDoCusto = useMemo(() => {
        const faixa = faixaCustoDoElemento(elemSelecionado);
        const reguaPropria = !!faixa && !faixa.nivel && !faixa.porCiclo && faixa.min !== faixa.max;
        if (!reguaPropria || isMestreElem === true) return limiteDados;
        const guardada = elemEditandoId ? (minhaFicha.ataquesElementais || []).find(i => i.id === elemEditandoId) : null;
        return guardada && (guardada.elemento || 'Neutro') === elemSelecionado ? (guardada.limiteDados || '') : '';
    }, [elemSelecionado, limiteDados, isMestreElem, elemEditandoId, minhaFicha.ataquesElementais]);
    const custoSugerido = useMemo(
        () => custoPadraoDaTecnica({ nome: nomeElem, elemento: elemSelecionado, dadosQtd, dadosFaces, limiteDados: limiteDoCusto }),
        [nomeElem, elemSelecionado, dadosQtd, dadosFaces, limiteDoCusto]
    );
    const custoAutomatico = !!custoSugerido && !custoManual && energiaCombustao !== 'livre';
    const custoCalculado = custoSugerido ? custoSugerido.custo : null;
    useEffect(() => {
        if (custoAutomatico) {
            if (String(custoValor) !== String(custoCalculado)) setCustoValor(custoCalculado);
            ultimoSugeridoRef.current = custoCalculado;
        } else if ((custoCalculado === null || energiaCombustao === 'livre') && ultimoSugeridoRef.current !== null) {
            // Saiu para uma categoria sem faixa (ou energia Livre): limpa só se o Custo ainda é o que o padrão preencheu.
            if (String(custoValor) === String(ultimoSugeridoRef.current)) setCustoValor(0);
            ultimoSugeridoRef.current = null;
        }
    }, [custoAutomatico, custoCalculado, custoValor, energiaCombustao]);
    const setCustoManual = useCallback((v) => { if (isMestreElem === true) setCustoManualBruto(!!v); }, [isMestreElem]);
    // ♻️ Mestre: passa as Técnicas antigas da ficha para o custo padrão (pula as de custo manual e as de energia Livre).
    const custosForaDoPadrao = useMemo(() => contarForaDoPadrao(minhaFicha.ataquesElementais), [minhaFicha.ataquesElementais]);
    const aplicarCustoPadraoFicha = useCallback(() => {
        if (isMestreElem !== true) return 0;
        if (!window.confirm('Passar as técnicas da ficha para o custo padrão da categoria? As de custo manual e as de energia Livre ficam como estão. O Custo Máx. acompanha, mantendo a margem.')) return null;
        let mudou = 0;
        updateFicha((ficha) => { mudou = aplicarCustoPadraoNaLista(ficha.ataquesElementais); });
        if (mudou) salvarFichaSilencioso();
        return mudou;
    }, [isMestreElem, updateFicha, salvarFichaSilencioso]);

    const cancelarEdicaoElem = useCallback(() => {
        setElemEditandoId(null); setNomeElem(''); setDescricaoElem(''); 
        setElementosAfetados(''); 
        const abasFlexiveis = ['basicos', 'basicos_verdadeiros', 'avancados', 'avancados_verdadeiros', 'primordiais', 'primordiais_verdadeiros', 'absolutos', 'compostos'];
        // Abas de uma energia só (Chakra dos Kekkei, Aura, Corpo, Astrais) voltam para a energia delas, não para Mana.
        const energiaDaAba = { chakra: 'chakra', aura: 'aura', corpo: 'corpo', astrais: 'pontosVitais' };
        setEnergiaCombustao(abasFlexiveis.includes(abaAtual) ? 'flexivel' : (energiaDaAba[abaAtual] || 'mana'));
        setTipoMecanica('ataque'); setAlcanceQuad(1); setAreaQuad(0);
        setAlvosAfetados('todos'); setDuracaoZona(0);
        setCustoValorMax(0); setCustoManualBruto(false); ultimoSugeridoRef.current = null; setSemComoPoder(false); setSemDefesaElem({}); setLimiteDados(''); setTipoAcao(''); setReacaoGatilho(''); setReacaoEfeito(''); setReacaoValor('');
        setNasceDeElem(null); setRequisitosElem([]); setUsoElem(''); setEstadosElem([]); estadosCarregadosRef.current = '[]';
    }, [setElemEditandoId, abaAtual]);

    const salvarNovoElem = useCallback(() => {
        const n = nomeElem.trim();
        if (!n) { alert('Sua magia precisa de um nome, Arcano!'); return; }
        // 🎲 Limite de dados do nível do elemento (core/limiteDados.js): o excedente é cortado ao gravar.
        const dadosFinais = dadosLimitadosDaTecnica({ elemento: elemSelecionado, limiteDados: limiteDoCusto }, parseInt(dadosQtd) || 0, parseInt(dadosFaces) || 20);
        // 💠 Custo: o padrão da categoria (com os dados já cortados no limite), salvo se for manual do Mestre ou energia Livre.
        const padraoFinal = custoPadraoDaTecnica({ nome: nomeElem, elemento: elemSelecionado, dadosQtd: dadosFinais.qtd, dadosFaces: dadosFinais.faces, limiteDados: limiteDoCusto });
        // Jogador revisando uma técnica de custo manual: o manual só fica se o elemento e os dados não mudaram.
        const guardada = elemEditandoId ? (minhaFicha.ataquesElementais || []).find(i => i.id === elemEditandoId) : null;
        const manualDoMestreIntacto = !!guardada && !!guardada.custoManual && (guardada.elemento || 'Neutro') === elemSelecionado
            && (Number(guardada.dadosExtraQtd) || 0) === dadosFinais.qtd && (Number(guardada.dadosExtraFaces) || 20) === (dadosFinais.faces || 20);
        const manualFinal = !!padraoFinal && custoManual && energiaCombustao !== 'livre' && (isMestreElem === true || manualDoMestreIntacto);
        if (padraoFinal && custoManual && !manualFinal && energiaCombustao !== 'livre') alert(`O custo manual do Mestre vale para o elemento e os dados que ele aprovou. Como mudaram, o custo voltou ao padrão: ${padraoFinal.custo}%.`);
        const custoFinal = padraoFinal && !manualFinal && energiaCombustao !== 'livre' ? padraoFinal.custo : (parseFloat(custoValor) || 0);
        // Custo Máx.: o digitado, se ficar acima do custo. Revisando sem mexer no máximo, ele acompanha o custo novo mantendo a
        // margem que tinha (o dado por energia e a margem de "como Poder" continuam valendo).
        const maxDigitado = parseFloat(custoValorMax) || 0;
        const maxIntacto = !!guardada && maxDigitado === (Number(guardada.custoValorMax) || 0);
        let maxFinal = maxIntacto && maxDigitado > 0
            ? maxComMargem(custoFinal, guardada.custoValor, guardada.custoValorMax)
            : (maxDigitado > custoFinal ? maxDigitado : 0);
        if (maxFinal <= custoFinal) maxFinal = 0;
        if (maxDigitado > 0 && !maxFinal) alert(`O Custo Máx. (${maxDigitado}%) ficou igual ou abaixo do custo (${custoFinal}%) e foi ignorado. Para ter margem, ponha um Custo Máx. acima do custo.`);
        if (dadosFinais.limitado) alert(`O limite de dados deste elemento é ${dadosFinais.limite} de dano (${dadosFinais.qtd}d${dadosFinais.faces}). A quantidade de dados foi reduzida de ${parseInt(dadosQtd) || 0} para ${dadosFinais.qtd}.`);
        updateFicha((ficha) => {
            if (!ficha.ataquesElementais) ficha.ataquesElementais = [];
            const novaMagia = {
                nome: n, descricao: descricaoElem, elemento: elemSelecionado, elementosAfetados, 
                bonusTipo, bonusValor, custoValor: custoFinal, custoValorMax: maxFinal, semComoPoder: !!semComoPoder, ...lerSemDefesa(semDefesaElem), tipoAcao: normalizarTipoAcao(tipoAcao), reacaoGatilho: normalizarGatilho(reacaoGatilho), reacaoEfeito: normalizarEfeito(reacaoEfeito), reacaoValor: normalizarValorReacao(reacaoEfeito, reacaoValor), 
                dadosExtraQtd: dadosFinais.qtd, dadosExtraFaces: dadosFinais.faces || 20, limiteDados: parseFloat(limiteDoCusto) > 0 ? parseFloat(limiteDoCusto) : undefined,
                energiaCombustao: energiaGravadaPelaRegra(elemSelecionado, energiaCombustao), tipoMecanica, savingAttr, alcanceQuad: parseFloat(alcanceQuad) || 1, 
                areaQuad: parseFloat(areaQuad) || 0, alvosAfetados, duracaoZona: parseInt(duracaoZona) || 0,
                equipado: false
            };
            if (manualFinal) novaMagia.custoManual = true;
            // ⚔️ Infusão: gasta Ação Bônus e desequipa no fim do golpe.
            if (normalizarUsoTecnica(usoElem) === 'infusao') { novaMagia.uso = 'infusao'; novaMagia.tipoAcao = 'bonus'; }
            // 🌳 Origem e Requisitos: nunca a si mesma.
            const chavePropria = elemEditandoId !== null && elemEditandoId !== undefined ? chaveTecnica(elemEditandoId) : '';
            const origemNorm = normalizarOrigem(nasceDeElem);
            const nomeadas = comNomesNasReferencias(ficha, {
                nasceDe: origemNorm && valorDaOrigem(origemNorm, ficha) !== chavePropria ? origemNorm : null,
                requisitos: normalizarRequisitos(requisitosElem).filter(r => !(r.tipo === 'ligado' && r.ref.tipo === 'tecnica' && r.ref.id !== undefined && chaveTecnica(r.ref.id) === chavePropria)),
            });
            if (nomeadas.nasceDe) novaMagia.nasceDe = nomeadas.nasceDe;
            const reqsSalvos = nomeadas.requisitos;
            if (reqsSalvos.length) novaMagia.requisitos = reqsSalvos;
            // 🩸 Estados (debuffs) que a magia aplica: escolhidos no próprio formulário (o cartão continua editando também).
            let estadosSalvos = normalizarAplicaEstados(estadosElem);
            if (elemEditandoId && JSON.stringify(estadosSalvos) === estadosCarregadosRef.current) {
                const atual = (ficha.ataquesElementais || []).find(i => i.id === elemEditandoId);
                estadosSalvos = normalizarAplicaEstados(atual && atual.aplicaEstados); // o formulário não mexeu: mantém o que o cartão gravou
            }
            if (estadosSalvos.length) novaMagia.aplicaEstados = estadosSalvos;
            if (elemEditandoId) {
                const ix = ficha.ataquesElementais.findIndex(i => i.id === elemEditandoId);
                if (ix !== -1) {
                    novaMagia.id = ficha.ataquesElementais[ix].id;
                    novaMagia.equipado = ficha.ataquesElementais[ix].equipado;
                    novaMagia.comoPoder = ficha.ataquesElementais[ix].comoPoder;
                    novaMagia.percComoPoder = ficha.ataquesElementais[ix].percComoPoder;
                    // Descrições do ataque ("Como executo") são editadas na lista, não neste formulário: preserva.
                    if (ficha.ataquesElementais[ix].descricoesAtaque) novaMagia.descricoesAtaque = ficha.ataquesElementais[ix].descricoesAtaque;
                    // Os Estados vêm do formulário (carregados ao abrir a revisão); o Reflexo é editado na lista: preserva.
                    if (ficha.ataquesElementais[ix].reflexo) novaMagia.reflexo = ficha.ataquesElementais[ix].reflexo;
                    if (ficha.ataquesElementais[ix].suporte) novaMagia.suporte = ficha.ataquesElementais[ix].suporte;
                    if (ficha.ataquesElementais[ix].tiposDano) novaMagia.tiposDano = ficha.ataquesElementais[ix].tiposDano;
                    if (ficha.ataquesElementais[ix].percCusto !== undefined) novaMagia.percCusto = ficha.ataquesElementais[ix].percCusto;
                    if (novaMagia.energiaCombustao === 'flexivel' && ficha.ataquesElementais[ix].energiaEscolhida) novaMagia.energiaEscolhida = ficha.ataquesElementais[ix].energiaEscolhida;
                    if (ficha.ataquesElementais[ix].dadoPorCusto) novaMagia.dadoPorCusto = ficha.ataquesElementais[ix].dadoPorCusto;
                    if (ficha.ataquesElementais[ix].dadoPorAlvo) novaMagia.dadoPorAlvo = ficha.ataquesElementais[ix].dadoPorAlvo;
                    if (ficha.ataquesElementais[ix].seBloqueado) novaMagia.seBloqueado = ficha.ataquesElementais[ix].seBloqueado;
                    if (ficha.ataquesElementais[ix].tiposDanoEscolha) novaMagia.tiposDanoEscolha = true;
                    // O Genjutsu da Técnica também é editado na lista (GenjutsuEditor): preserva.
                    if (ficha.ataquesElementais[ix].genjutsu) novaMagia.genjutsu = ficha.ataquesElementais[ix].genjutsu;
                    // "Ao acertar" (core/aoAcertar.js) também é editado na lista (AoAcertarEditor): preserva.
                    if (ficha.ataquesElementais[ix].aoAcertar) novaMagia.aoAcertar = ficha.ataquesElementais[ix].aoAcertar;
                    // A liberação do Mestre só vale enquanto houver requisitos.
                    if (ficha.ataquesElementais[ix].requisitosLiberados && novaMagia.requisitos) novaMagia.requisitosLiberados = true;
                    if (ficha.ataquesElementais[ix].nome !== novaMagia.nome) renomearNasReferencias(ficha, 'tecnica', novaMagia.id, novaMagia.nome, ficha.ataquesElementais[ix].nome);
                    ficha.ataquesElementais[ix] = novaMagia;
                    desligarOQuePerdeuRequisito(ficha, { semBloqueio: true });
                }
            } else {
                novaMagia.id = Date.now();
                ficha.ataquesElementais.push(novaMagia);
            }
        });
        cancelarEdicaoElem();
        salvarFichaSilencioso();
    }, [nomeElem, descricaoElem, elemSelecionado, elementosAfetados, bonusTipo, bonusValor, custoValor, custoValorMax, custoManual, isMestreElem, minhaFicha, semComoPoder, semDefesaElem, limiteDados, limiteDoCusto, tipoAcao, reacaoGatilho, reacaoEfeito, reacaoValor, dadosQtd, dadosFaces, energiaCombustao, tipoMecanica, savingAttr, alcanceQuad, areaQuad, alvosAfetados, duracaoZona, nasceDeElem, requisitosElem, usoElem, estadosElem, elemEditandoId, updateFicha, cancelarEdicaoElem, salvarFichaSilencioso]);

    const editarElem = useCallback((id) => {
        const p = (minhaFicha.ataquesElementais || []).find(i => i.id === id);
        if (!p) return;
        if (p.equipado) {
            updateFicha(f => {
                const idx = f.ataquesElementais.findIndex(i => i.id === id);
                if (idx !== -1) f.ataquesElementais[idx].equipado = false;
                desligarOQuePerdeuRequisito(f);
            });
            salvarFichaSilencioso();
            alert(`O pergaminho de [${p.nome}] foi DESMEMORIZADO para edição.`);
        }
        const el = p.elemento || 'Neutro';
        setElemSelecionado(el);
        let foundAba = 'basicos';
        for (const [abaKey, abaData] of Object.entries(abasDinamicas)) {
            if (abaData.categorias.some(cat => cat.itens.includes(el))) {
                foundAba = abaKey;
                break;
            }
        }
        setAbaAtual(foundAba);
        setElemEditandoId(p.id); setNomeElem(p.nome); setDescricaoElem(p.descricao || ''); setElementosAfetados(p.elementosAfetados || ''); 
        setBonusTipo(p.bonusTipo || 'nenhum'); setBonusValor(p.bonusValor || ''); ultimoSugeridoRef.current = null; setCustoValor(p.custoValor || 0); setCustoValorMax(p.custoValorMax || 0); setCustoManualBruto(!!p.custoManual); setSemComoPoder(!!p.semComoPoder); setSemDefesaElem(lerSemDefesa(p)); setLimiteDados(p.limiteDados || ''); setTipoAcao(normalizarTipoAcao(p.tipoAcao)); setReacaoGatilho(normalizarGatilho(p.reacaoGatilho)); setReacaoEfeito(normalizarEfeito(p.reacaoEfeito)); setReacaoValor(p.reacaoValor || ''); 
        setDadosQtd(p.dadosExtraQtd || 0); setDadosFaces(p.dadosExtraFaces || 20); 
        setEnergiaCombustao(p.energiaCombustao === 'livre' ? 'livre' : energiaGravadaPelaRegra(p.elemento, p.energiaCombustao || 'mana')); setTipoMecanica(p.tipoMecanica || 'ataque'); 
        setSavingAttr(p.savingAttr || 'destreza'); setAlcanceQuad(p.alcanceQuad || 1); 
        setAreaQuad(p.areaQuad || 0); setAlvosAfetados(p.alvosAfetados || 'todos'); setDuracaoZona(p.duracaoZona || 0);
        setNasceDeElem(p.nasceDe || null); setRequisitosElem(normalizarRequisitos(p.requisitos)); setUsoElem(normalizarUsoTecnica(p.uso));
        const estadosDaMagia = normalizarAplicaEstados(p.aplicaEstados);
        setEstadosElem(estadosDaMagia); estadosCarregadosRef.current = JSON.stringify(estadosDaMagia);

        if (formRef.current) formRef.current.scrollIntoView({ behavior: 'smooth' });
    }, [minhaFicha.ataquesElementais, setElemEditandoId, updateFicha, abasDinamicas, salvarFichaSilencioso]);

    const toggleEquiparElem = useCallback((id) => {
        let faltou = '';
        updateFicha((ficha) => {
            if (!ficha.ataquesElementais) return;
            const itemIndex = ficha.ataquesElementais.findIndex(i => i.id === id);
            if (itemIndex === -1) return;
            const t = ficha.ataquesElementais[itemIndex];
            // 🌳 Requisitos (core/requisitosHabilidade.js): sem eles, a Técnica não é equipada.
            if (!t.equipado) {
                // 🚫 Técnica anulada por alguém (core/anulacao.js): não é preparada até o próximo turno.
                const anulada = motivoItemAnulado(ficha, 'ataquesElementais', t);
                if (anulada) { faltou = anulada; return; }
                const req = avaliarRequisitos(ficha, t, cenarioMesa);
                if (!req.ok) { faltou = textoFaltaRequisitos(t, req); return; }
            }
            t.equipado = !t.equipado;
            if (!t.equipado) desligarOQuePerdeuRequisito(ficha);
        });
        if (faltou) { alert(faltou); return; }
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso, cenarioMesa]);

    // ⚙️ Atalho do Mapa: energia da combustão e "conjurar como Poder" da técnica (core/opcoesGolpe.js), gravados nela.
    const ajustarConfigElem = useCallback((id, campos) => {
        updateFicha((ficha) => {
            const tecnica = (ficha.ataquesElementais || []).find(i => i && i.id === id);
            if (tecnica) aplicarConfigNaTecnica(ficha, tecnica, campos);
        });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    const deletarElem = useCallback((id) => {
        if (!window.confirm('Rasgar esta página do Grimório para sempre?')) return;
        updateFicha((ficha) => { ficha.ataquesElementais = (ficha.ataquesElementais || []).filter(i => i.id !== id); desligarOQuePerdeuRequisito(ficha, { semBloqueio: true }); });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    // 🌳 O Mestre libera (ou volta a exigir) os requisitos de uma Técnica. Voltar a exigir desequipa o que ficou sem requisito.
    const liberarRequisitosElem = useCallback((id, liberar) => {
        if (!isMestreElem) return;
        updateFicha((ficha) => {
            const t = (ficha.ataquesElementais || []).find(i => i && String(i.id) === String(id));
            if (!t) return;
            if (liberar) t.requisitosLiberados = true;
            else { delete t.requisitosLiberados; desligarOQuePerdeuRequisito(ficha, { semBloqueio: true }); }
        });
        salvarFichaSilencioso();
    }, [isMestreElem, updateFicha, salvarFichaSilencioso]);

    // 🎚️ Só o Mestre ajusta o Domínio do elemento (passos de 10% = 1 nível); grava na Hierarquia de Domínios (página 3).
    const definirDominioElem = useCallback((elemento, pct) => {
        if (isMestreElem !== true || !elemento) return;
        const nivel = Math.round((parseFloat(pct) || 0) / 10);
        updateFicha((ficha) => { definirNivelDominio(ficha, elemento, nivel, categoriaDominioDoCapitulo(abaAtual, elemento)); });
        salvarFichaSilencioso();
    }, [isMestreElem, abaAtual, updateFicha, salvarFichaSilencioso]);

    const conjurarMagia = useCallback((magia, energiaOverride = null) => {
        // Vendo o Grimório de outro personagem (livro do Mestre): não fala no feed em nome dele nem
        // troca a aba de quem está olhando.
        if (!souEuMesmo) return;
        enviarParaFeed({ tipo: 'sistema', nome: meuNome, texto: `Atenção: A conjuração direta pelo Grimório foi desativada. Equipe a magia e use o painel principal!` });
        abrirFichaNaPagina(8, 'ataque');
    }, [meuNome, souEuMesmo, abrirFichaNaPagina]);

    // Nomes de elemento que o Grimório conhece (abas fixas + criados por mim): a IA só pode usar estes.
    const nomesElementos = useMemo(() => [...new Set(Object.values(abasDinamicas).flatMap(aba => aba.categorias.flatMap(c => c.itens)))], [abasDinamicas]);

    // 1) Lê a resposta da IA e devolve a PRÉVIA ({ ok, itens } com avisos e o que não foi aplicado); nada é gravado.
    const lerImportacao = useCallback((jsonString, chaveInicial = 1) => {
        const lido = lerRespostaTecnicas(jsonString);
        if (!lido.ok) return lido;
        return { ok: true, itens: prepararImportacaoTecnicas(lido.itens, { elementos: nomesElementos, elementoPadrao: elemSelecionado }, chaveInicial) };
    }, [nomesElementos, elemSelecionado]);

    // 2) Grava na ficha só os itens da prévia que o jogador deixou marcados. Devolve quantos entraram.
    const confirmarImportacao = useCallback((itensPrevia) => {
        const lista = (Array.isArray(itensPrevia) ? itensPrevia : []).filter(it => it && it.marcado && it.valido && it.objeto && String(it.objeto.nome || '').trim());
        if (lista.length === 0) return 0;
        const time = Date.now();
        updateFicha((f) => {
            if (!f.ataquesElementais) f.ataquesElementais = [];
            lista.forEach((it, i) => { f.ataquesElementais.push(montarTecnicaFinal(it.objeto, 'ia_el_' + time + '_' + i)); });
        });
        salvarFichaSilencioso();
        return lista.length;
    }, [updateFicha, salvarFichaSilencioso]);

    // Atalho de uma etapa só (sem prévia): lê e grava tudo o que for válido.
    const injetarJsonDaIA = useCallback((jsonString) => {
        const lido = lerImportacao(jsonString);
        if (!lido.ok) { alert(lido.erro); return false; }
        const total = confirmarImportacao(lido.itens);
        if (total === 0) { alert('Nenhuma técnica válida na resposta (confira se todas têm nome).'); return false; }
        alert(`Grimório Atualizado!\n\n🌪️ Foram inscritos ${total} novos pergaminhos mágicos com sucesso.`);
        return total > 0;
    }, [lerImportacao, confirmarImportacao]);

    const ataquesElementais = minhaFicha.ataquesElementais || [];
    const magiasDoGrupo = useMemo(() => ataquesElementais.filter(e => (e.elemento || 'Neutro') === elemSelecionado), [ataquesElementais, elemSelecionado]);
    const magiasConjuradasOutros = useMemo(() => ataquesElementais.filter(e => e.equipado && (e.elemento || 'Neutro') !== elemSelecionado), [ataquesElementais, elemSelecionado]);

    const value = useMemo(() => ({
        abaAtual, setAbaAtual, elemSelecionado, setElemSelecionado,
        nomeElem, setNomeElem, descricaoElem, setDescricaoElem, elementosAfetados, setElementosAfetados, 
        bonusTipo, setBonusTipo, bonusValor, setBonusValor,
        custoValor, setCustoValor, custoSugerido, limiteDoCusto, custoManual, setCustoManual, custoAutomatico, aplicarCustoPadraoFicha, custosForaDoPadrao, custoValorMax, setCustoValorMax, semComoPoder, setSemComoPoder, semDefesaElem, setSemDefesaElem, limiteDados, setLimiteDados, tipoAcao, setTipoAcao, reacaoGatilho, setReacaoGatilho, reacaoEfeito, setReacaoEfeito, reacaoValor, setReacaoValor, dadosQtd, setDadosQtd, dadosFaces, setDadosFaces,
        energiaCombustao, setEnergiaCombustao, tipoMecanica, setTipoMecanica,
        savingAttr, setSavingAttr, alcanceQuad, setAlcanceQuad, areaQuad, setAreaQuad,
        alvosAfetados, setAlvosAfetados, duracaoZona, setDuracaoZona,
        nasceDeElem, setNasceDeElem, requisitosElem, setRequisitosElem, liberarRequisitosElem, usoElem, setUsoElem, estadosElem, setEstadosElem,
        formRef, profGlobal, getModificadorDoisDigitos, allowedEnergies,
        selecionarElemento, salvarNovoElem, editarElem, cancelarEdicaoElem, toggleEquiparElem, ajustarConfigElem,
        deletarElem, conjurarMagia, magiasDoGrupo, magiasConjuradasOutros, elemEditandoId, minhaFicha,
        elementosInatos, injetarJsonDaIA, lerImportacao, confirmarImportacao, nomesElementos, abasDinamicas, criarElementoCustomizado,
        isMestreElem: isMestreElem === true, definirDominioElem
    }), [
        abaAtual, elemSelecionado, nomeElem, descricaoElem, elementosAfetados, bonusTipo, bonusValor, custoValor, custoSugerido, limiteDoCusto, custoManual, setCustoManual, custoAutomatico, aplicarCustoPadraoFicha, custosForaDoPadrao, custoValorMax, semComoPoder, semDefesaElem, limiteDados, tipoAcao, reacaoGatilho, reacaoEfeito, reacaoValor, dadosQtd, dadosFaces,
        energiaCombustao, tipoMecanica, savingAttr, alcanceQuad, areaQuad, alvosAfetados, duracaoZona, nasceDeElem, requisitosElem, liberarRequisitosElem, usoElem, estadosElem, profGlobal, getModificadorDoisDigitos, allowedEnergies,
        selecionarElemento, salvarNovoElem, editarElem, cancelarEdicaoElem, toggleEquiparElem, ajustarConfigElem, deletarElem, conjurarMagia, magiasDoGrupo, magiasConjuradasOutros, elemEditandoId, minhaFicha, elementosInatos, injetarJsonDaIA, lerImportacao, confirmarImportacao, nomesElementos, elemSelecionado, abasDinamicas, criarElementoCustomizado, isMestreElem, definirDominioElem
    ]);

    return <ElementosFormContext.Provider value={value}>{children}</ElementosFormContext.Provider>;
}