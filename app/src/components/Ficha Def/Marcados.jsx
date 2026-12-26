import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import useStore from '../../stores/useStore';
import { useShallow } from 'zustand/react/shallow';
import SeletorRaca from '../shared/SeletorRaca';
import BotaoCatalogoRacas from '../shared/BotaoCatalogoRacas';
import DominioRacialFicha from '../shared/DominioRacialFicha';
import { contextoDoViewer, racaPrincipalVisivel } from '../../core/racasVisibilidade';
import { limparVisibilidadeOrfa } from '../../services/composicaoRacial';
import { getRacas, racaIdAposEdicaoDeTexto, composicaoComPrincipal } from '../../core/racas';
import { mesclarOverridesCompendio } from '../../core/compendioOverrides';
import { CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, classeDaFicha } from '../../core/classesFicha';
import { MOLDURAS_DO_SITE } from '../../core/classIcons';
import { recorteDaFotoPelaMoldura } from '../../core/avatar';
import { useImagemQueCarrega } from '../../hooks/useImagemQueCarrega';
import useMolduraTemJanela from '../../hooks/useMolduraTemJanela';
import ClasseMecanicaPainel from './ClasseMecanicaPainel';
import { salvarFichaSilencioso, salvarFirebaseImediato, salvarDivisorPoderMesa, salvarFichaAlvoSilencioso, salvarFichaAlvoImediato, enviarParaFeed } from '../../services/firebase-sync';
import { dispararEventoEmPersonagem } from '../../services/gatilhosEventos';
import { lerImagemComoBase64 } from '../../services/firebase-storage';

// Importação flexível
import * as AtributosCore from '../../core/attributes';
import { getRank } from '../../core/prestige';
import { fatorAdaptacao } from '../../core/adaptacao';
import { formatarPoderCosmico } from '../../core/utils.js';
import { calcularFadigaAtual } from '../../core/fadiga';
import { getTetoOcultacaoPoder, getOcultacaoPoder } from '../../core/percepcaoPoder';
import { getGlobalMultipliers, getPoderDiretoMultiplier, getBaseEquivalenteAscensao, amortecerPoderBruto, getMultiplicadorAscensaoPoder, injetarAscensaoNoPoder, aplicarEscalaPoderCalculado, fatorGanhoComposto as fatorGanhoCompostoDe, fatorGanhoCombate as fatorGanhoCombateDe, ganhoAditivoCombate, FATOR_PODER_MAX, FATOR_PODER_MIN } from '../../core/poder';
import { planejarAjustePrestigioStatus, aplicarAjustePrestigioStatus, recolherPontosAlocados, getTotalPontosAlocados } from '../../core/statusPool';
import { getPontosPrestigioDisponiveis, getPontosDistribuidos, calcularBaseDoPrestigio, validarDistribuicaoPrestigio, registrarDistribuicaoPrestigio, podeAscender, prestigioAposAscensao, aplicarAscensao, CATEGORIAS_PRESTIGIO, PRESTIGIO_PARA_ASCENDER } from '../../core/prestigioDistribuicao';
import { getFracaoDominio, calcularReducaoDanoElemental, chaveDominio, nomeDoDominio } from '../../core/dominios';
import { calcularBarrasVida, aplicarEdicaoBarraVida, getTetoVida, getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { aplicarEdicaoSobVidaFalsa } from '../../core/ilusoes';
import useMinhaVidaFalsa from '../shared/useVidaFalsa';
import { getRegeneracaoManualPct, limitarRegeneracaoPct } from '../../core/regeneracao';

import ClassificacaoPanel from './ClassificacaoPanel';
import EntropiaSelo from '../shared/EntropiaSelo';
import RelicarioPanel from './RelicarioPanel';
import PactosPanel from './PactosPanel';
import RegeneracaoResumo from './RegeneracaoResumo';
import ContadoresResumo from './ContadoresResumo';
import CombateFichaPanel from './CombateFichaPanel';
import { TOTAL_PAGINAS_FICHA, PAGINAS_FICHA } from '../../core/navegacao';
import { TEMA_GRIMORIO } from '../../core/temasApp';
import useTemaAtivo from '../../hooks/useTemaAtivo';
import { estiloDaBarra, cartaPersonalizada, calcularCoresCarta, normalizarCarta, TINTA_GRIMORIO, luminancia } from '../../core/aparenciaGrimorio';
import { CamadasCarta, ehMolduraCarta, URL_CARTA_PRATA } from './CartaRecolorida';
import AparenciaFicha from './AparenciaFicha';
import AjustesPanel from './AjustesPanel';
import SegurarAcao from '../combate/SegurarAcao';
import AjudarAliado from '../combate/AjudarAliado';
import ConcentrarSentidos from '../combate/ConcentrarSentidos';
import SeLivrar from '../combate/SeLivrar';
import { getAcoesExibicao, alternarAcao, restaurarAcoes, ajustarExtraManualAcao, getExtraManualAcao, TIPOS_ACAO, ACOES_MAXIMO, ROTULO_ACAO } from '../../core/acoes';
import { restaurarUsos } from '../../core/usosPoder';
import { zerarRecargas } from '../../core/recargaPoder';
import BarrasVida from '../shared/BarrasVida';
import { FONTES_GANHO, ROTULO_FONTE, detalharGanhos, lerHistorico, removerGanhoDeFonte } from '../../core/ganhosFonte';
import { useFichaAtiva, useCallSaveAtivo } from './FichaAlvoContext';
import { registrarPrestigio } from '../../services/prestigioHistorico';
import { propsDeBotao } from '../shared/propsDeBotao';
import { divisorIndividualDaFicha } from '../../core/singularidadeAcesso.js';

// { nome: { compendioOverrides } } com as MESMAS referências do store (useShallow compara cada uma): muda só quando
// os overrides de alguém mudam. Serve de entrada para mesclarOverridesCompendio.
const SEM_OVERRIDES = {};
function overridesDosPersonagens(personagens) {
    if (!personagens || typeof personagens !== 'object') return SEM_OVERRIDES;
    const saida = {};
    Object.keys(personagens).forEach(nome => { const o = personagens[nome] && personagens[nome].compendioOverrides; if (o) saida[nome] = o; });
    return saida;
}

// ==========================================
// 🛡️ DADOS DO COMPÊNDIO E FUNÇÕES SEGURAS
// ==========================================
function safeGetRawBase(f, k) { return typeof AtributosCore.getRawBase === 'function' ? AtributosCore.getRawBase(f, k) : parseFloat(f?.[k]?.base) || 0; }
function safeGetBuffs(f, k, t, ignorarPoderes = false) { return typeof AtributosCore.getBuffs === 'function' ? AtributosCore.getBuffs(f, k, t, false, ignorarPoderes) : {}; }

function safeGetMaximo(ficha, key) {
    try {
        if (AtributosCore && typeof AtributosCore.getMaximo === 'function') {
            const val = AtributosCore.getMaximo(ficha, key);
            return isNaN(val) ? 0 : val;
        }
    } catch (e) { console.warn("Aviso: getMaximo falhou internamente."); }
    return parseFloat(ficha?.[key]?.base) || 0;
}

// Réplica de safeGetMaximo, só que com o multiplicador de Formas travado fora — decide SÓ a
// escala de notação (calcularBarrasVida, core/vitals.js), nunca o numerador exibido, pra uma
// Forma temporária nunca "pular" de notação e parecer que a energia caiu (ver core/vitals.js >
// getMaximoSemFormas).
function safeGetMaximoSemFormas(ficha, key) {
    try {
        if (AtributosCore && typeof AtributosCore.getMaximoSemFormas === 'function') {
            const val = AtributosCore.getMaximoSemFormas(ficha, key);
            return isNaN(val) ? 0 : val;
        }
    } catch (e) { console.warn("Aviso: getMaximoSemFormas falhou internamente."); }
    return safeGetMaximo(ficha, key);
}

// 🔥 Base + buffs ADITIVOS (sem a pilha de multiplicadores mBase/mGeral/mFormas/mAbsoluto/mUnico).
function safeGetEfetivoBase(ficha, key, ignorarPoderes = false) {
    try {
        if (AtributosCore && typeof AtributosCore.getEfetivoBase === 'function') {
            const buffsCache = ignorarPoderes ? AtributosCore.getBuffs(ficha, key, false, false, true) : null;
            const val = AtributosCore.getEfetivoBase(ficha, key, false, buffsCache);
            return isNaN(val) ? 0 : val;
        }
    } catch (e) { console.warn("Aviso: getEfetivoBase falhou internamente."); }
    return parseFloat(ficha?.[key]?.base) || 0;
}

function safeGetRank(prest, asc) {
    try {
        const r = typeof getRank === 'function' ? getRank(prest, asc) : null;
        if (r && typeof r === 'object') return { ...r };
        return { l: 'F', c: '#ffffff', a: isNaN(asc) ? 1 : asc };
    } catch (e) {
        return { l: 'F', c: '#ffffff', a: isNaN(asc) ? 1 : asc };
    }
}

function getEfetivoMFormas(ficha, k, ignorarPoderes = false) {
    const anchor = k === 'status' ? 'forca' : k;
    let s = ficha?.[anchor] || {};
    let b = safeGetBuffs(ficha, anchor, true, ignorarPoderes) || {};
    let v = parseFloat(s.mFormas) || 1.0;
    if (!b._hasBuff || !b._hasBuff.mformas) return v;
    return (v === 1.0 ? 0 : v) + b.mformas;
}

// getGlobalMultipliers vem de core/poder.js (a mesma do Mapa/Mestre): os antigos Multiplicadores
// de Dano agora só valem no Poder Calculado, e duas cópias desse cálculo já divergiram antes.

// getPoderDiretoMultiplier vem de core/poder.js (Poderes, Pactos e Itens equipados + Formas).

// 🧬 Adaptação (core/adaptacao.js > fatorAdaptacao): fator de combate F, composto turno a turno pela diferença de Poder para o oponente; zera no fim da luta
// (vira ganho permanente). Aplicado junto de multiplicadorPoderDireto (mesmo estágio pós-injeção de Ascensão), como o antigo mUnico Crescente, e NÃO entra no
// array `unicos` de getGlobalMultipliers (senão a injeção de Ascensão o diluiria). A MESMA função alimenta core/poder.js > calcularPoderAtual.

function getPoderAbsolutoAtributo(key, ficha) {
    if (!ficha) return 0;
    const mults = { vida: 1000000, mana: 10000000, aura: 10000000, chakra: 10000000, corpo: 10000000, forca: 1000, destreza: 1000, inteligencia: 1000, sabedoria: 1000, energiaEsp: 1000, carisma: 1000, stamina: 1000, constituicao: 1000, energiaForca: 10000000, status: 1000 };
    
    const rawBase = parseFloat(ficha?.[key]?.base) || 0;
    const isStatus = !['vida', 'mana', 'aura', 'chakra', 'corpo', 'energiaForca', 'status'].includes(key);
    const kDiv = isStatus ? 'status' : key;
    const div = parseFloat(ficha?.divisores?.[kDiv]) || 1;
    
    let prestigioBruto = 0;
    if (key === 'status') {
        let m = 0;
        ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].forEach(s => {
            m += parseFloat(ficha?.[s]?.base) || 0;
        });
        prestigioBruto = Math.floor(((m / 8) / mults.status) * div) || 0;
    } else {
        prestigioBruto = Math.floor((rawBase / (mults[key] || 1)) * div) || 0;
    }
    
    const ascensaoBase = parseInt(ficha?.ascensaoBase) || 1;
    const multP = parseFloat(ficha?.multiplicadorForcaPrestigio) || 1;
    const multA = parseFloat(ficha?.multiplicadorForcaAscensao) || 1;

    const { prestigioFinal, ascensaoFinal } = aplicarMultiplicadorForca(prestigioBruto, ascensaoBase, multP, multA);
    const pontosTotais = (ascensaoFinal * 100) + prestigioFinal;

    let poderPuro = Math.floor((pontosTotais / div) * (mults[key] || 1));

    if (isStatus) {
        let prestIndiv = Math.floor((rawBase / mults[key]) * div) || 0;
        const { prestigioFinal: prestIndivFinal, ascensaoFinal: ascIndivFinal } = aplicarMultiplicadorForca(prestIndiv, ascensaoBase, multP, multA);
        let pontosTotaisIndiv = (ascIndivFinal * 100) + prestIndivFinal;
        poderPuro = Math.floor((pontosTotaisIndiv / div) * mults[key]);
    }

    return isNaN(poderPuro) ? 0 : poderPuro;
}

function getPoderVerdadeiro(key, ficha, isAtual, supressao = 100, fator = 1) {
    try {
        if (!ficha || !key) return 0;
        const f = parseFloat(fator) || 1;
        let poderBase = getPoderAbsolutoAtributo(key, ficha) * f;

        let mF = 1;
        if (isAtual) {
            mF = getEfetivoMFormas(ficha, key);
            if (isNaN(mF) || mF < 1) mF = 1;
        }

        let sup = parseFloat(supressao);
        if (isNaN(sup)) sup = 100;

        let power = poderBase * mF * (sup / 100);
        return isNaN(power) ? 0 : Math.floor(power);
    } catch (e) {
        return 0;
    }
}

function getTemaScouter(supressao, limite = 1) {
    if (supressao >= 100) return { cor: '#ffcc00', glow: '#ff8800', nome: 'Poder Máximo (Liberto)', pulse: '0.8s' };
    if (supressao >= 50)  return { cor: '#00e5ff', glow: '#0088ff', nome: 'Supressão Leve (Restrito)', pulse: '1.5s' };
    if (supressao >= 10)  return { cor: '#b142ff', glow: '#6a00ff', nome: 'Ocultação Profunda', pulse: '3s' };
    if (supressao > limite) return { cor: '#00ff66', glow: '#00aa44', nome: 'Furtividade Extrema', pulse: '5s' };
    return { cor: '#ff003c', glow: '#880000', nome: 'Anulação no Limite', pulse: '8s' };
}


// 🔥 Opções canônicas de Classe Mística pro <select> — precisam bater exatamente com os ids usados
// em core/classIcons.js e no cálculo de bônus (core/attributes.js), senão o ícone no Mapa e o
// bônus no Poder Calculado somem silenciosamente. Um campo de texto livre já causou esse bug.
const CLASSE_SELECT_OPTIONS = [
    { id: '', nome: 'Nenhuma / Mundano', icone: '' },
    ...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE.filter(c => c.id !== 'desconhecido')
];


const NIVEIS_DOMINIO = {
    1: { nome: "Básico", cor: "#44ff44", desc: "+10% Dano Mágico" },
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

const CATEGORIAS_DOMINIO = {
    'elementos_basicos': { titulo: 'Elementos Básicos', icone: '🔥', cor: '#ff6600' },
    'elementos_basicos_verdadeiros': { titulo: 'Básicos Verdadeiros', icone: '🌋', cor: '#ff3300' },
    'elementos_avancados': { titulo: 'Elementos Avançados', icone: '☄️', cor: '#ffaa00' },
    'elementos_avancados_verdadeiros': { titulo: 'Avançados Verdadeiros', icone: '☀️', cor: '#ffcc00' },
    'mana': { titulo: 'Artes de Mana (Grimório)', icone: '🔮', cor: '#0088ff' },
    'chakra': { titulo: 'Artes de Chakra (Shinobi)', icone: '🌀', cor: '#00ffcc' },
    'aura': { titulo: 'Artes de Aura (Manifestação)', icone: '✨', cor: '#ff00ff' },
    'primordiais': { titulo: 'Artes Primordiais Cósmicas', icone: '🌌', cor: '#aa00ff' },
    'astral': { titulo: 'Artes Astrais (Vida/Morte)', icone: '👁️', cor: '#ffffff' },
    'marciais': { titulo: 'Artes Marciais (Taijutsu)', icone: '🥋', cor: '#ff3333' },
    'armas': { titulo: 'Maestria de Armas (Kenjutsu)', icone: '⚔️', cor: '#aaaaaa' },
    'cura': { titulo: 'Atributos de Cura e Suporte', icone: '💚', cor: '#00ff00' },
    'summons': { titulo: 'Contratos & Invocações', icone: '👹', cor: '#ffcc00' }
};

const PREDEFINIDOS_LORE = {
    elementos_basicos: [ { label: "Elementos Básicos", itens: ["Fogo", "Raio", "Agua", "Vento", "Terra"] } ],
    elementos_basicos_verdadeiros: [ { label: "Básicos Verdadeiros", itens: ["Fogo Verdadeiro", "Raio Verdadeiro", "Agua Verdadeira", "Vento Verdadeiro", "Terra Verdadeira"] } ],
    elementos_avancados: [ { label: "Elementos Avançados", itens: ["Solar", "Energia", "Gelo", "Vacuo", "Natureza"] } ],
    elementos_avancados_verdadeiros: [ { label: "Avançados Verdadeiros", itens: ["Solar Verdadeiro", "Energia Verdadeira", "Gelo Verdadeiro", "Vacuo Verdadeiro", "Natureza Verdadeira"] } ],
    mana: [ { label: "Magias de Ciclo", itens: ["Truques de Ciclo", "Magias de 1º a 10º Ciclo"] }, { label: "Magias Arcanas/Negras", itens: ["Truques Arcanos/Negros", "Magias Arcanas/Negra de 1º a 10º Ciclo"] }, { label: "Magias Ancestrais", itens: ["Truques Ancestrais", "Magia de Sangue", "Magia de Osso", "Magia Draconica", "Magia de Alma", "Magia de Tempo", "Magia de Gravidade", "Magia Espacial", "Magia de Borracha", "Magia de Espelho", "Magia de Sal", "Magia de Tremor", "Magia de Equipamento", "Magia de Explosao", "Magia de Metamorfose"] } ],
    chakra: [ { label: "Kekkei Genkai", itens: ["Elemento Madeira", "Elemento Mineral", "Elemento Cinzas", "Elemento Igneo", "Elemento Lava", "Elemento Vapor", "Elemento Nevoa", "Elemento Tempestade", "Elemento Areia", "Elemento Tufao"] }, { label: "Kekkei Touta", itens: ["Elemento Velocidade", "Elemento Poeira", "Elemento Veneno", "Elemento Cal", "Elemento Carbono", "Elemento Calor", "Elemento Som", "Elemento Magnetismo"] } ],
    aura: [ { label: "Manifestação", itens: ["Aura Pura", "Projeção de Aura", "Reforço de Aura"] }, { label: "Fusões", itens: ["Fusões Básicas", "Fusões Avançadas"] } ],
    primordiais: [ { label: "Primordiais Base", itens: ["Luz", "Trevas", "Ether"] }, { label: "Primordiais Verdadeiros", itens: ["Celestial", "Infernal", "Caos"] }, { label: "Absolutos", itens: ["Criacao", "Destruicao", "Cosmos"] } ],
    astral: [ { label: "Domínios da Existência", itens: ["Vida", "Morte", "Vazio", "Neutro", "Energia Astral"] } ],
    marciais: [ { label: "Fundamentos", itens: ["Artes Marciais (Combate Corpo-a-Corpo)", "Reforço Físico"] }, { label: "Estilos de Combate", itens: ["Punho do Dragão", "Palma Suave", "Caminho do Tigre", "Boxe Demoníaco", "Artes de Assassino", "Estilo Bêbado", "Punho de Ferro"] } ],
    armas: [ { label: "Kenjutsu (Espadas)", itens: ["Ittouryu (1 Espada)", "Nitouryu (2 Espadas)", "Santouryu (3 Espadas)", "Iaido", "Kenjutsu"] }, { label: "Posturas de Combate", itens: ["Postura da Montanha", "Postura da Água", "Postura do Vento", "Postura do Trovão"] }, { label: "Outras Armas", itens: ["Maestria com Lança", "Maestria com Foice", "Maestria com Arco", "Maestria com Armas de Fogo", "Maestria com Escudo"] } ],
    cura: [ { label: "Medicina", itens: ["Regeneração Básica", "Cura Celular", "Purificação", "Reversão Temporal", "Transferência Vital", "Ressurreição Limitada"] } ],
    summons: [ { label: "Pactos", itens: ["Pacto Demoníaco", "Feras Divinas", "Espíritos Ancestrais", "Contrato Dracônico", "Exército de Sombras", "Invocação de Armamento Sagrado"] } ]
};

function encontrarCategoriaPorLore(nome) {
    const nomeClean = chaveDominio(nome).toLowerCase();
    for (const [catKey, grupos] of Object.entries(PREDEFINIDOS_LORE)) {
        for (const grupo of grupos) {
            if (grupo.itens.some(item => chaveDominio(item).toLowerCase() === nomeClean)) return catKey;
        }
    }
    return null;
}

// 🧭 Navegação da página de Domínios: grupos de categorias (filtros) e busca sem acento/maiúscula.
const GRUPOS_DOMINIO = [
    { id: 'tudo', rotulo: 'Tudo' },
    { id: 'meus', rotulo: 'Meus' },
    { id: 'elementos', rotulo: '🔥 Elementos', cats: ['elementos_basicos', 'elementos_basicos_verdadeiros', 'elementos_avancados', 'elementos_avancados_verdadeiros'] },
    { id: 'energias', rotulo: '🔮 Energias', cats: ['mana', 'chakra', 'aura', 'primordiais', 'astral'] },
    { id: 'combate', rotulo: '⚔️ Combate', cats: ['marciais', 'armas'] },
    { id: 'suporte', rotulo: '💚 Suporte', cats: ['cura', 'summons'] },
];
const CHAVE_GRUPO_DOMINIO = 'rpg_ficha_dominios_grupo';
const normalizarBusca = (t) => nomeDoDominio(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Domínios salvos que pertencem a uma categoria (mesma regra que o quadrante sempre usou).
function dominiosDaCategoria(dominiosSalvos, catKey) {
    return Object.entries(dominiosSalvos || {}).filter(([nome, dados]) => {
        if (!dados || typeof dados !== 'object' || !dados.nivel) return false;
        const nomeLower = String(nome).trim().toLowerCase();
        if (['elementos', 'mana', 'chakra', 'aura', 'astral', 'primordiais'].includes(nomeLower)) return false;
        return dados.categoria === catKey || encontrarCategoriaPorLore(nome) === catKey;
    });
}

export function getCamadasTinta(cor) {
    if (!cor || cor === '#ffffff' || cor === 'transparent') return null;
    return { modo1: 'color', op1: 0.85, modo2: 'multiply', op2: 0.5 };
}

// ==========================================
// 🛡️ FUNÇÕES AUXILIARES DA TABELA
// ==========================================
function getBasePFor(ficha, k) {
    const mults = { vida: 1000000, mana: 10000000, aura: 10000000, chakra: 10000000, corpo: 10000000, status: 1000 };
    const div = parseFloat(ficha?.divisores?.[k]) || 1;
    if (k === 'status') {
        let m = 0;
        ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].forEach(s => { m += safeGetRawBase(ficha, s); });
        return Math.floor(((m / 8) / mults.status) * div) || 0;
    }
    return Math.floor((safeGetRawBase(ficha, k) / (mults[k] || 1)) * div) || 0;
}

function aplicarMultiplicadorForca(prestigioBase, ascensaoBase, multiplicadorForcaPrestigio, multiplicadorForcaAscensao) {
    const multP = parseFloat(multiplicadorForcaPrestigio) || 1;
    const multA = parseFloat(multiplicadorForcaAscensao) || 1;
    const ascensaoBaseEfetiva = (parseInt(ascensaoBase) || 1) * multA;
    const prestigioTotal = (prestigioBase || 0) * multP;
    const bonusAscensao = Math.floor(prestigioTotal / 100);
    const prestigioFinal = prestigioTotal % 100;
    const ascensaoFinal = ascensaoBaseEfetiva + bonusAscensao;
    const rankInfo = safeGetRank(prestigioFinal, ascensaoFinal);
    return { ...rankInfo, prestigioFinal, ascensaoFinal };
}

function calcularPrestAtual(ficha, attrKey, baseP, ignorarPoderes = false) {
    const mFormas = getEfetivoMFormas(ficha, attrKey, ignorarPoderes);
    const multForma = mFormas >= 10 ? (mFormas / 10) : (mFormas > 1 ? mFormas : 1);
    return Math.floor((baseP || 0) * multForma) || 0;
}

function getPontosParaAscensao(ficha, key) {
    if (key === 'status') return parseFloat(ficha?.statusPrestigioAplicado) || 0;
    return getBasePFor(ficha, key);
}

let globalTimer = null;
// 🔥 GRIMÓRIO DA ENTIDADE: esta é só a implementação "eu mesmo" (minhaFicha) -- os componentes
// que chamavam a antiga função livre `callSave()` diretamente (CampoMagico/LabelMagico, abaixo)
// agora resolvem qual salvar usar via useCallSaveAtivo() (FichaAlvoContext.jsx), que cai aqui
// quando não há Mestre editando outra entidade, e redireciona pro alvo certo quando há.
function callSaveMinhaFicha(fn) {
    if (globalTimer) clearTimeout(globalTimer);
    globalTimer = setTimeout(() => {
        if (typeof salvarFirebaseImediato === 'function') Promise.resolve(salvarFirebaseImediato()).catch(() => {});
        else if (typeof salvarFichaSilencioso === 'function') salvarFichaSilencioso();
        if(fn) fn();
    }, 400);
}

let divisorPoderMesaTimer = null;

// ==========================================
// 🖋️ COMPONENTES ISOLADOS (BLINDADOS)
// ==========================================
// 🔧 Campo numérico que só APLICA ao sair do campo (blur) ou Enter — Esc cancela. Usado no
// Prestígio de Status: com CampoMagico cada tecla aplicava na hora, então apagar "130" pra digitar
// "30" passava por "3" (e por vazio = 0), creditando/debitando o pool a cada tecla e disparando
// avisos no meio da digitação — o que tornava corrigir o Prestígio de Status impraticável.
const CampoNumeroConfirmavel = ({ valor, onConfirmar, styleExtra = {} }) => {
    const [rascunho, setRascunho] = useState(null);
    const editando = rascunho !== null;
    const numeroAtual = Number(valor) || 0;
    const exibido = editando ? rascunho : numeroAtual.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

    const confirmar = () => {
        if (rascunho === null) return;
        const texto = String(rascunho).replace(',', '.').trim();
        setRascunho(null);
        if (texto === '') return;
        const novo = Number(texto);
        if (Number.isNaN(novo) || novo === numeroAtual) return;
        onConfirmar(novo);
    };

    return (
        <input type={editando ? 'number' : 'text'} step="any" value={exibido}
            onFocus={() => setRascunho(String(numeroAtual))}
            onChange={(e) => setRascunho(e.target.value)}
            onBlur={confirmar}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') { setRascunho(null); setTimeout(() => e.target.blur(), 0); }
            }}
            title="Digite o novo valor e pressione Enter (ou clique fora) para aplicar. Esc cancela."
            style={{ background: 'transparent', border: 'none', borderBottom: '1px dashed currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', outline: 'none', padding: '0 2px', ...styleExtra }}
        />
    );
};

const CampoMagico = ({ valor, onChange, placeholder, styleExtra = {}, type = "text", isNumber = false, onFocusChange, displayOverride, soAoSair = false, className }) => {
    const [focused, setFocused] = useState(false);
    // soAoSair: o que se digita fica num rascunho e só é aplicado ao sair do campo (ou Enter). Campo vazio não muda nada.
    const [rascunho, setRascunho] = useState(null);
    const callSave = useCallSaveAtivo();
    const aplicar = (val) => {
        if (isNumber && val !== '') {
            val = val.replace(',', '.');
            let num = Number(val);
            if (!isNaN(num)) val = num; else val = 0;
        }
        onChange(val);
    };
    const handleChange = (e) => (soAoSair ? setRascunho(e.target.value) : aplicar(e.target.value));
    const sair = () => {
        setFocused(false);
        if (onFocusChange) onFocusChange(false);
        if (rascunho !== null && rascunho !== '') aplicar(rascunho);
        setRascunho(null);
        callSave();
    };

    let displayValue = displayOverride !== undefined && displayOverride !== '' ? displayOverride : (valor !== undefined && valor !== null ? String(valor) : '');
    if (rascunho !== null) displayValue = rascunho;
    let currentType = type;
    if (isNumber && !focused && displayValue !== '' && displayOverride === undefined) {
        let num = Number(displayValue);
        if (!isNaN(num)) displayValue = num.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
        currentType = 'text';
    } else if (isNumber && focused) { currentType = 'number'; }

    return (
        <input type={currentType} step={isNumber ? "any" : undefined} value={displayValue} onChange={handleChange}
            onFocus={() => { setFocused(true); if (onFocusChange) onFocusChange(true); }}
            onBlur={sair}
            onKeyDown={soAoSair ? (e) => { if (e.key === 'Enter') e.currentTarget.blur(); } : undefined}
            placeholder={placeholder}
            className={className}
            style={{ background: 'transparent', border: 'none', borderBottom: '1px dashed currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'inherit', fontStyle: 'inherit', outline: 'none', padding: '0 5px', width: '100px', ...styleExtra }}
        />
    );
};

const LabelMagico = ({ valor, onChange, fallback }) => {
    const callSave = useCallSaveAtivo();
    return (
        <input type="text" value={valor !== undefined ? valor : fallback} onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => { e.target.style.borderBottom = '1px solid transparent'; callSave(); }}
            size={Math.max(String(valor !== undefined ? valor : fallback).length, 3)}
            style={{ background: 'transparent', border: 'none', borderBottom: '1px solid transparent', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'bold', fontStyle: 'italic', outline: 'none', padding: '0', cursor: 'text', transition: '0.2s' }}
            onFocus={(e) => e.target.style.borderBottom = '1px dashed currentColor'}
        />
    );
};

// 🔥 Reformulação de Status (pedido do usuário): os números de Força/Destreza/etc. exibidos
// aqui estavam "inflados" (ex.: 50.000 em vez de 50). Este divisor só existe na EXIBIÇÃO/EDIÇÃO
// desta linha — o valor bruto salvo em ficha[attrKey].base continua exatamente como sempre foi,
// porque é ele que alimenta o Poder Calculado (core/attributes.js > getRawBase/getEfetivoBase) e
// não pode mudar, senão o Poder mudaria junto.
const FATOR_EXIBICAO_STATUS = 1000;

// Os 8 atributos da Análise de Poder (rótulo editável pela chave labelKey).
const ATRIBUTOS_ANALISE = [
    { labelKey: 'lblFor', rotulo: 'Força', attrKey: 'forca' },
    { labelKey: 'lblDes', rotulo: 'Destreza', attrKey: 'destreza' },
    { labelKey: 'lblInt', rotulo: 'Inteligência', attrKey: 'inteligencia' },
    { labelKey: 'lblSab', rotulo: 'Sabedoria', attrKey: 'sabedoria' },
    { labelKey: 'lblEsp', rotulo: 'Energia Espiritual', attrKey: 'energiaEsp' },
    { labelKey: 'lblCar', rotulo: 'Carisma', attrKey: 'carisma' },
    { labelKey: 'lblSta', rotulo: 'Stamina', attrKey: 'stamina' },
    { labelKey: 'lblCon', rotulo: 'Constituição', attrKey: 'constituicao' },
];

// 📊 Uma linha da tabela da Análise de Poder: Base (editável, com Pool) e Atual (c/ Formas) lado a lado. A pílula de
// Poder segue a visão escolhida (isAtual). fatorBase/fatorAtual: os mesmos fatores que as duas listas antigas usavam.
const LinhaAtributoCru = ({ labelKey, fallbackLabel, attrKey, isAtual, ficha, getLabel, setLabel, salvar, fatorBase, fatorAtual, attrBaseFocado, setAttrBaseFocado, poolDisponivel = 0, onAlocarPool, poolGastoDisponivel = 0, onDevolverPool }) => {
    const [qtdAlocar, setQtdAlocar] = useState(1);
    const [qtdDevolver, setQtdDevolver] = useState(1);
    const baseValRaw = ficha[attrKey]?.base;
    const rawBase = parseFloat(baseValRaw) || 0;
    let maxVal = parseFloat(safeGetMaximo(ficha, attrKey)) || 0;
    const fatorSeguro = parseFloat(fatorBase) || 1;
    const fatorAtualSeguro = parseFloat(fatorAtual) || 1;
    const baseExibido = (baseValRaw === undefined || baseValRaw === null || baseValRaw === '') ? '' : Math.floor((rawBase * fatorSeguro) / FATOR_EXIBICAO_STATUS);
    const valorAtual = Math.floor((maxVal * fatorAtualSeguro) / FATOR_EXIBICAO_STATUS);
    const subiu = valorAtual > (Number(baseExibido) || 0);
    const editandoBase = attrBaseFocado === attrKey;
    const baseEditavel = (baseValRaw === undefined || baseValRaw === null || baseValRaw === '') ? '' : (rawBase / FATOR_EXIBICAO_STATUS);
    const valorCampoBase = editandoBase ? baseEditavel : baseExibido;

    let supressao = ficha?.supressaoPoder !== undefined ? Number(ficha.supressaoPoder) : 100;
    if (isNaN(supressao)) supressao = 100;
    let limiteSupressao = ficha?.limiteSupressao !== undefined ? Number(ficha.limiteSupressao) : 1;
    if (isNaN(limiteSupressao)) limiteSupressao = 1;
    if (supressao < limiteSupressao) supressao = limiteSupressao;
    
    const tema = getTemaScouter(supressao, limiteSupressao);
    const poderVerdadeiro = getPoderVerdadeiro(attrKey, ficha, isAtual, supressao);

    return (
        <div className="analise-linha">
            <div className="analise-nome">
                <LabelMagico valor={getLabel(labelKey, fallbackLabel)} onChange={(v) => setLabel(labelKey, v)} />
                <span className="ficha-poder-pilula" style={{ fontSize: '0.7em', color: '#fff', border: `1px solid ${tema.cor}`, padding: '2px 6px', borderRadius: '10px', background: 'rgba(0,0,0,0.5)', whiteSpace: 'nowrap', fontWeight: 'bold', textShadow: `0 0 5px ${tema.glow}`, boxShadow: `inset 0 0 5px ${tema.cor}80` }}>
                    Poder: {formatarPoderCosmico(Number(poderVerdadeiro) || 0)}
                </span>
            </div>
                <div className="analise-base">
                    <CampoMagico valor={valorCampoBase} onChange={(v) => salvar(`${attrKey}.base`, v === '' ? '' : (parseFloat(v) || 0) * FATOR_EXIBICAO_STATUS)} onFocusChange={(focado) => setAttrBaseFocado(focado ? attrKey : null)} styleExtra={{ width: '100px', textAlign: 'right', fontWeight: 'bold' }} type="number" isNumber={true} />
                    {onAlocarPool && poolDisponivel > 0 && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.7em', opacity: 0.85 }} title={`Pool de Status disponível: ${poolDisponivel}`}>
                            <input type="number" min="1" max={poolDisponivel} value={qtdAlocar}
                                onChange={(e) => setQtdAlocar(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') onAlocarPool(attrKey, qtdAlocar); }}
                                style={{ width: '45px', background: 'rgba(0,0,0,0.15)', border: '1px solid currentColor', borderRadius: '3px', color: 'inherit', textAlign: 'center', padding: '1px 2px' }} />
                            <button type="button" onClick={() => setQtdAlocar(poolDisponivel)}
                                style={{ background: 'rgba(0,255,150,0.08)', border: '1px dashed currentColor', borderRadius: '3px', cursor: 'pointer', color: 'inherit', opacity: 0.85, padding: '1px 5px' }}
                                title="Preencher com todo o pool disponível">Máx</button>
                            <button type="button" onClick={() => onAlocarPool(attrKey, qtdAlocar)}
                                style={{ background: 'rgba(0,255,150,0.15)', border: '1px solid currentColor', borderRadius: '3px', cursor: 'pointer', color: 'inherit', fontWeight: 'bold', padding: '1px 6px' }}
                                title="Distribuir pontos do pool de Status para este atributo (Enter também funciona)">+ Pool</button>
                        </span>
                    )}
                    {onDevolverPool && poolGastoDisponivel > 0 && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.7em', opacity: 0.85 }} title={`Total já distribuído pelo pool (pode devolver até): ${poolGastoDisponivel}`}>
                            <input type="number" min="1" max={poolGastoDisponivel} value={qtdDevolver}
                                onChange={(e) => setQtdDevolver(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') onDevolverPool(attrKey, qtdDevolver); }}
                                style={{ width: '45px', background: 'rgba(0,0,0,0.15)', border: '1px solid currentColor', borderRadius: '3px', color: 'inherit', textAlign: 'center', padding: '1px 2px' }} />
                            <button type="button" onClick={() => onDevolverPool(attrKey, qtdDevolver)}
                                style={{ background: 'rgba(255,80,80,0.12)', border: '1px solid currentColor', borderRadius: '3px', cursor: 'pointer', color: 'inherit', fontWeight: 'bold', padding: '1px 6px' }}
                                title="Devolver pontos deste atributo para o pool de Status (Enter também funciona) — facilita reverter uma alocação">− Pool</button>
                        </span>
                    )}
                </div>
            <span className={`analise-atual${subiu ? ' analise-atual--subiu' : ''}`} title={subiu ? 'Acima da Base: Formas, efeitos e bônus ativos' : 'Atual (c/ Formas)'}>{Number(valorAtual).toLocaleString('pt-BR')}</span>
        </div>
    );
};

// alertaBaixa: só nos vitais que se gastam (Vida/Mana/Aura/Chakra/Corpo); PV, PM e Força começam vazios.
const BarraVital = ({ atual, maximo, pVit, cor, corTexto = "#fff", onChangeAtual, soAoSair, alertaBaixa = false }) => {
    let maxSafe = Number(maximo) || 0;
    let atSafe = Number(atual) || 0;
    const pct = maxSafe > 0 ? Math.min(100, Math.max(0, (atSafe / maxSafe) * 100)) : 0;
    const isDark = corTexto === '#fff';
    const baixa = alertaBaixa && maxSafe > 0 && pct <= 25;
    return (
        <div className={`ficha-barra${baixa ? ' ficha-barra--baixa' : ''}`} style={{ position: 'relative', width: '100%', height: '35px', border: '2px solid currentColor', borderRadius: '6px', background: 'rgba(255,255,255,0.2)', overflow: 'hidden', marginTop: '5px', boxShadow: 'inset 0 0 10px rgba(0,0,0,0.5)', display: 'flex' }}>
            {pVit > 0 && <div style={{ width: '35px', height: '100%', background: 'rgba(0,0,0,0.9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '1.2em', borderRight: '2px solid rgba(0,0,0,0.8)', zIndex: 5, boxShadow: `inset 0 0 10px ${cor}` }}>{pVit}</div>}
            <div style={{ flex: 1, position: 'relative' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: cor, transition: 'width 0.3s ease' }} />
                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '1.2em', color: corTexto, textShadow: isDark ? '1px 1px 3px #000, -1px -1px 3px #000' : 'none' }}>
                    <CampoMagico valor={atSafe} onChange={onChangeAtual} soAoSair={soAoSair} isNumber={true} styleExtra={{ width: '120px', textAlign: 'right', color: corTexto, textShadow: 'inherit', borderBottom: `1px dashed ${isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)'}` }} />
                    <span style={{ margin: '0 8px' }}>/</span>
                    <span>{maxSafe.toLocaleString('pt-BR')}</span>
                </div>
            </div>
        </div>
    );
};

// 🔥 RADAR DESENHADO 🔥
const RadarDesenhado = ({ ficha, isAtual, corTinta = "#000000", fator = 1 }) => {
    const eixos = [ { label: 'VIDA', key: 'vida' }, { label: 'MANA', key: 'mana' }, { label: 'AURA', key: 'aura' }, { label: 'CHAKRA', key: 'chakra' }, { label: 'CORPO', key: 'corpo' }, { label: 'STATUS', key: 'status' } ];
    const angulos = Array.from({length: 6}).map((_, i) => Math.PI * 2 * i / 6 - Math.PI / 2);
    
    const ascensao = parseInt(ficha?.ascensaoBase) || 1;
    const multP = parseFloat(ficha?.multiplicadorForcaPrestigio) || 1;
    const multA = parseFloat(ficha?.multiplicadorForcaAscensao) || 1;
    
    const rankInfos = [];
    const dataPoints = eixos.map((e, i) => {
        const displayP = getPontosParaAscensao(ficha, e.key);
        
        let mF = 1;
        if (isAtual) { mF = getEfetivoMFormas(ficha, e.key); if (isNaN(mF) || mF < 1) mF = 1; }
        const pAtualValor = Math.floor(displayP * mF);
        
        const efetivo = aplicarMultiplicadorForca(pAtualValor, ascensao, multP, multA);
        rankInfos.push(efetivo);

        let valNorm = parseFloat(efetivo.prestigioFinal) || 0;
        if (valNorm === 0 && Math.floor(efetivo.ascensaoFinal || 1) > 1) { valNorm = 100; } 
        else if (valNorm >= 100) { valNorm = valNorm % 100 === 0 ? 100 : valNorm % 100; }

        let frac = Math.min(Math.max(valNorm / 100, 0.05), 1);
        if (isNaN(frac)) frac = 0.05;
        
        let cx = 100 + 75 * frac * Math.cos(angulos[i]);
        let cy = 100 + 75 * frac * Math.sin(angulos[i]);
        if (isNaN(cx)) cx = 100;
        if (isNaN(cy)) cy = 100;

        return `${cx},${cy}`;
    }).join(' ');

    const hexToRgba = (hex, alpha) => {
        const r = parseInt(hex.slice(1, 3), 16) || 0;
        const g = parseInt(hex.slice(3, 5), 16) || 0;
        const b = parseInt(hex.slice(5, 7), 16) || 0;
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    return (
        <svg viewBox="0 0 240 240" style={{ width: '100%', maxWidth: '340px', height: 'auto', overflow: 'visible', filter: 'drop-shadow(2px 2px 2px rgba(0,0,0,0.2))' }}>
            <g transform="translate(20, 20)">
                {[0.33, 0.66, 1.0].map((scale, i) => <polygon key={i} fill="none" stroke={hexToRgba(corTinta, 0.2)} strokeWidth="1" strokeDasharray="3" points={angulos.map(a => `${100 + 75 * scale * Math.cos(a)},${100 + 75 * scale * Math.sin(a)}`).join(' ')} />)}
                {angulos.map((a, i) => <line key={i} x1="100" y1="100" x2={100 + 75 * Math.cos(a)} y2={100 + 75 * Math.sin(a)} stroke={hexToRgba(corTinta, 0.2)} strokeWidth="1" strokeDasharray="3" />)}
                <polygon points={dataPoints} fill={hexToRgba(corTinta, isAtual ? 0.3 : 0.1)} stroke={corTinta} strokeWidth="2" strokeLinejoin="round" style={{ transition: 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)' }} />
                {eixos.map((e, i) => {
                    const rk = rankInfos[i];
                    return (
                        <text key={i} x={100 + 105 * Math.cos(angulos[i])} y={100 + 105 * Math.sin(angulos[i])} textAnchor="middle" dominantBaseline="central" fill={rk.c} fontSize="11" fontWeight="bold" style={{ textShadow: `0 0 5px ${rk.c}`, fontStyle: 'italic', transition: 'fill 0.3s' }}>
                            [{rk.l}] A{Math.floor(rk.ascensaoFinal || 1)} {e.label}
                        </text>
                    );
                })}
            </g>
        </svg>
    );
};

// 📖 Estilo Grimório: o "papel" da ficha vira página de livro — bordas limpas no lugar do traço de rascunho, botões com a
// cor da energia, títulos em Cormorant. Vai dentro do <style> da ficha, depois das regras do papel, só com o Grimório ativo.
const CSS_PAPEL_GRIMORIO = `
    .ficha-grimorio .ficha-papel .def-box, .ficha-grimorio .ficha-papel [style*="background: rgba"] { border: 1px solid var(--grim-linha) !important; border-radius: 6px !important; }
    .ficha-grimorio .ficha-papel h2, .ficha-grimorio .ficha-papel h3, .ficha-grimorio .ficha-papel h4 { font-family: 'Cormorant Garamond', 'EB Garamond', serif !important; font-weight: 700 !important; }
    .ficha-grimorio .ficha-papel button { border: 1px solid var(--grim-energia-texto) !important; border-radius: 6px !important; color: var(--grim-energia-texto) !important; font-family: 'Inter', system-ui, sans-serif !important; font-weight: 600 !important; letter-spacing: 0 !important; text-transform: none !important; }
    .ficha-grimorio .ficha-papel button:hover { background: var(--grim-energia) !important; color: var(--grim-sobre-energia) !important; transform: none !important; }
    .ficha-grimorio .ficha-papel input, .ficha-grimorio .ficha-papel textarea, .ficha-grimorio .ficha-papel select { background: transparent !important; border-bottom: 1px solid var(--grim-tinta-suave) !important; }
    .ficha-grimorio .ficha-papel input:focus, .ficha-grimorio .ficha-papel textarea:focus { border-bottom: 1px solid var(--grim-energia-texto) !important; }
    .ficha-grimorio .ficha-papel option { background: var(--grim-pagina); color: var(--grim-tinta); }
    .ficha-grimorio :is([style^="color: rgb(0, 0, 0)"], [style*="; color: rgb(0, 0, 0)"], [style^="color: black"], [style*="; color: black"], [style^="color: rgb(17, 17, 17)"], [style*="; color: rgb(17, 17, 17)"], [style^="color: rgb(34, 34, 34)"], [style*="; color: rgb(34, 34, 34)"], [style^="color: rgb(51, 51, 51)"], [style*="; color: rgb(51, 51, 51)"], [style^="color: rgb(68, 68, 68)"], [style*="; color: rgb(68, 68, 68)"], [style^="color: rgb(85, 85, 85)"], [style*="; color: rgb(85, 85, 85)"], [style^="color: rgb(102, 102, 102)"], [style*="; color: rgb(102, 102, 102)"]):not(.ficha-modal-estilo, .ficha-modal-estilo *, .ficha-botoes-topo, .ficha-botoes-topo *) { color: var(--grim-tinta) !important; }
    .ficha-grimorio :is([style*="border: 3px double rgb(0, 0, 0)"], [style*="border: 2px solid rgb(0, 0, 0)"], [style*="border: 1px solid rgb(0, 0, 0)"]):not(.ficha-modal-estilo, .ficha-modal-estilo *, .ficha-botoes-topo, .ficha-botoes-topo *) { border-color: var(--grim-linha) !important; }
`;

// 📖 Estilo Grimório: barra compacta de um vital na coluna da carta (só leitura; a edição fica na página 1).
// Mesma conta da LinhaVital (calcularBarrasVida + Vida falsa), para os números baterem.
const VitalCompacto = ({ nome, vitalKey, ficha, fator = 1, cor }) => {
    const fatorSeguro = parseFloat(fator) || 1;
    const rawMaximo = (parseFloat(safeGetMaximo(ficha, vitalKey)) || 0) * fatorSeguro;
    const rawMaximoEstavel = (parseFloat(safeGetMaximoSemFormas(ficha, vitalKey)) || 0) * fatorSeguro;
    const minhaVidaFalsa = useMinhaVidaFalsa();
    const real = calcularBarrasVida(rawMaximo, vitalKey, ficha?.[vitalKey]?.atual, rawMaximoEstavel);
    const mostrado = vitalKey === 'vida' && minhaVidaFalsa !== null
        ? calcularBarrasVida(rawMaximo, vitalKey, (real.totalMax * minhaVidaFalsa) / 100, rawMaximoEstavel)
        : real;
    const total = Math.max(0, mostrado.totalMax || 0);
    const atual = Math.max(0, Math.min(total, mostrado.atual || 0));
    const pct = total > 0 ? (atual / total) * 100 : 0;
    const exibir = (v) => Math.floor(v / FATOR_EXIBICAO_VITAIS);
    const texto = `${exibir(atual).toLocaleString('pt-BR')} / ${exibir(total).toLocaleString('pt-BR')}`;
    return (
        <div className="grim-vital">
            <div className="grim-vital-nome">{nome}</div>
            <div className="grim-vital-barra" style={{ '--vital-cor': cor }} role="meter" aria-label={nome}
                aria-valuemin={0} aria-valuemax={exibir(total)} aria-valuenow={exibir(atual)} aria-valuetext={texto}>
                <div className="grim-vital-cheio" style={{ width: `${pct}%` }} />
                <span className="grim-vital-valor">{texto}</span>
            </div>
        </div>
    );
};

const LinhaVital = ({ labelKey, fallbackLabel, vitalKey, subItens, corBarra, corTextoBarra = '#fff', ficha, supressao, temaScouter, salvar, getLabel, setLabel, fator = 1 }) => {
    const [aberto, setAberta] = useState(false);
    const fatorSeguro = parseFloat(fator) || 1;
    let rawMaximo = (parseFloat(safeGetMaximo(ficha, vitalKey)) || 0) * fatorSeguro;
    let rawMaximoEstavel = (parseFloat(safeGetMaximoSemFormas(ficha, vitalKey)) || 0) * fatorSeguro;

    // 🩸 MÚLTIPLAS BARRAS DE VIDA (pedido do usuário): a cada ponto de Vitalidade (p) o personagem
    // ganha mais uma barra CHEIA de Vida, do mesmo tamanho (mxDisplay) que as anteriores — só Vida
    // faz isso, as demais (mana/aura/chakra/corpo) continuam com 1 barra só. "atual" continua
    // sendo um ÚNICO número guardado na ficha — o TOTAL restante somando todas as barras — as
    // barras individuais são só DERIVADAS dele por calcularBarrasVida (core/vitals.js, ÚNICA fonte
    // de verdade dessa conta, reaproveitada por toda a Ficha/Mapa/Mestre): a barra da frente
    // (índice 0) esvazia primeiro, o excesso da mesma pancada transborda pra próxima.
    // ❤️ Vida falsa (ilusão sobre mim): a tela mostra o valor falso; uma edição aplica só a diferença na Vida real.
    const minhaVidaFalsa = useMinhaVidaFalsa();
    const vidaReal = calcularBarrasVida(rawMaximo, vitalKey, ficha?.[vitalKey]?.atual, rawMaximoEstavel);
    const falseada = vitalKey === 'vida' && minhaVidaFalsa !== null;
    const { mxDisplay, p: pVit, numBarras, totalMax, atual: atualTotal, barras } = falseada
        ? calcularBarrasVida(rawMaximo, vitalKey, (vidaReal.totalMax * minhaVidaFalsa) / 100, rawMaximoEstavel)
        : vidaReal;
    const salvarAtual = (editado) => salvar(`${vitalKey}.atual`, falseada ? aplicarEdicaoSobVidaFalsa(vidaReal.atual, atualTotal, editado, vidaReal.totalMax) : editado);

    const poderVerdadeiro = getPoderVerdadeiro(vitalKey, ficha, true, supressao);

    // 💖 Regeneração deste vital — mesmo campo manual (ficha[vitalKey].regeneracao) editado na aba
    // Ficha > Editor de Atributos, mais o bônus de Poderes/Passivas/Itens ativos (getBuffs, ver
    // core/vitals.js > aplicarRegeneracaoDeTurno) que realmente entra na conta a cada turno/clique
    // em "Regenerar". Trazido pra cá pra não precisar trocar de aba só pra ver/ajustar isso.
    // 💖 Agora em PORCENTAGEM do máximo por turno (core/regeneracao.js).
    let regenTeto = 0;
    try { regenTeto = getTetoExibidoComFator(vitalKey, ficha); } catch (e) { /* ficha incompleta */ }
    const regenManual = Math.round(getRegeneracaoManualPct(ficha?.[vitalKey], regenTeto) * 100) / 100;
    const regenBuff = Math.max(0, safeGetBuffs(ficha, vitalKey, false, false)?.regeneracao || 0);
    const regenTotal = limitarRegeneracaoPct(regenManual + regenBuff);

    return (
        <div style={{ marginBottom: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', fontSize: '1.2em' }}>
                    {subItens && <span {...propsDeBotao(() => setAberta(!aberto), aberto ? 'Recolher' : 'Expandir')} style={{ cursor: 'pointer', width: '20px', display: 'inline-block', userSelect: 'none', fontWeight: 'bold' }}>{aberto ? 'v ' : '> '}</span>}
                    <LabelMagico valor={getLabel(labelKey, fallbackLabel)} onChange={(v) => setLabel(labelKey, v)} />
                </div>
                <div className="ficha-vital-direita">
                    {/* 💖 Regeneração manual (% do máximo por turno) + o que Poderes/Passivas/Itens somam; detalhe no resumo de Regeneração */}
                    <label className={`ficha-regen-mini${regenTotal > 0 ? ' ficha-regen-mini--ativa' : ''}`} title="Regeneração manual deste vital, em % do máximo por turno">
                        <span aria-hidden="true">💖</span>
                        <input
                            type="number" min="0" max="100" step="0.1" value={regenManual}
                            onChange={(e) => salvar(`${vitalKey}.regeneracaoPct`, limitarRegeneracaoPct(e.target.value))}
                            aria-label={`Regeneração de ${getLabel(labelKey, fallbackLabel)} (% por turno)`}
                        />
                        <span>%</span>
                        {regenBuff > 0 && <span className="ficha-regen-mini-buff" title="Somado por Poder/Passiva/Item ativos">+ {regenBuff}% = <strong>{regenTotal}</strong>%/turno</span>}
                    </label>
                    <div className="ficha-poder-pilula" style={{ fontSize: '0.85em', color: '#fff', border: `1px solid ${temaScouter.cor}`, padding: '2px 10px', borderRadius: '4px', background: temaScouter.bgDark, fontWeight: 'bold', boxShadow: `inset 0 0 8px ${temaScouter.cor}80` }}>
                        Poder: {formatarPoderCosmico(Number(poderVerdadeiro) || 0)}
                    </div>
                </div>
            </div>
            {numBarras > 1 ? (
                // 💔 BREAK BARS: 2+ barras (ver core/vitals.js > calcularBarrasVida/montarBarrasVida) usam o visual
                // novo de barras em pílula com losangos e "quebra" animada ao esvaziar (pedido do
                // usuário) — componente compartilhado com Status/Mestre/Mapa (components/shared/BarrasVida.jsx).
                // 🔥 Reformulação de Vida/Energias: atualSeguro/maxSeguro aqui embaixo continuam no valor
                // BRUTO (o mesmo usado pra clampar/gravar) — só a EXIBIÇÃO divide por FATOR_EXIBICAO_VITAIS;
                // o onChange converte o número digitado (já na escala nova) de volta multiplicando por
                // FATOR_EXIBICAO_VITAIS antes de gravar, preservando o valor bruto de sempre.
                <BarrasVida
                    barras={barras}
                    cor={corBarra}
                    corTexto={corTextoBarra}
                    altura={35}
                    renderTexto={(atualSeguro, maxSeguro, i) => (
                        <>
                            <CampoMagico valor={Math.floor(atualSeguro / FATOR_EXIBICAO_VITAIS)} onChange={(v) => salvarAtual(aplicarEdicaoBarraVida(barras, maxSeguro, i, (parseFloat(v) || 0) * FATOR_EXIBICAO_VITAIS))} soAoSair={falseada} isNumber={true} styleExtra={{ width: '120px', textAlign: 'right', color: corTextoBarra, textShadow: 'inherit', borderBottom: `1px dashed ${corTextoBarra === '#fff' ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)'}` }} />
                            <span style={{ margin: '0 8px' }}>/</span>
                            <span>{Math.floor(maxSeguro / FATOR_EXIBICAO_VITAIS).toLocaleString('pt-BR')}</span>
                        </>
                    )}
                />
            ) : (
                // 🔥 Mesma reformulação: BarraVital recebe atual/máximo JÁ divididos (o % de preenchimento
                // da barra não muda, pois numerador e denominador são divididos igualmente); o
                // onChangeAtual multiplica de volta por FATOR_EXIBICAO_VITAIS antes de gravar o valor bruto.
                <BarraVital
                    atual={Math.floor(barras[0].atual / FATOR_EXIBICAO_VITAIS)}
                    maximo={Math.floor(barras[0].max / FATOR_EXIBICAO_VITAIS)}
                    pVit={pVit}
                    cor={corBarra}
                    corTexto={corTextoBarra}
                    soAoSair={falseada}
                    alertaBaixa
                    onChangeAtual={(v) => salvarAtual(aplicarEdicaoBarraVida(barras, barras[0].max, 0, (parseFloat(v) || 0) * FATOR_EXIBICAO_VITAIS))}
                />
            )}

            {aberto && subItens && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginLeft: '35px', marginTop: '12px' }}>
                    {subItens.map(sub => {
                        const subBaseRaw = ficha?.[sub.key]?.base;
                        const trueSubBase = getPoderVerdadeiro(sub.key, ficha, true, supressao);
                        return (
                            <div key={sub.labelKey} style={{ fontSize: '1.05em', display: 'flex', alignItems: 'center' }}>
                                <LabelMagico valor={getLabel(sub.labelKey, sub.fallbackLabel)} onChange={(v) => setLabel(sub.labelKey, v)} />
                                <span style={{ fontWeight: 'bold', fontStyle: 'italic', margin: '0 5px' }}>: (</span>
                                <CampoMagico valor={subBaseRaw || ''} displayOverride={trueSubBase !== '' ? formatarPoderCosmico(Number(trueSubBase) || 0) : ''} onChange={(v) => salvar(`${sub.key}.base`, v)} styleExtra={{ width: '90px' }} isNumber={true} type="number" />
                                <span style={{ fontWeight: 'bold', fontStyle: 'italic' }}>)</span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

// ==========================================
// 📜 O COMPONENTE: HIERARQUIA DE DOMÍNIOS
// ==========================================
// `podeEditar`: só o Mestre muda os Domínios (nível, adicionar, riscar, mover); o jogador só vê. O Grimório mostra o nível como % (nível × 10).
function QuadranteCategoria({ catKey, catData, dominiosSalvos, updateFicha, callSave, busca = '', podeEditar = true }) {
    const [selectValue, setSelectValue] = useState('');
    const [inputValue, setInputValue] = useState('');
    // 🔥 EVOLUÇÃO EM MASSA (pedido do usuário): marca vários domínios deste quadrante e sobe todos
    // de uma vez pro nível escolhido, em vez de um select por um select.
    const [marcados, setMarcados] = useState(() => new Set());
    const [nivelAlvoMassa, setNivelAlvoMassa] = useState(1);
    // ＋ Os controles de adicionar (Lore, Tudo, Criar) ficam recolhidos atrás do botão do cabeçalho.
    const [adicionando, setAdicionando] = useState(false);
    const corTema = catData.cor || '#ffffff';
    // 🛡️ Resistência/Redução de Dano (pedido do usuário): core/dominios.js já é 100% genérico —
    // getNivelDominio/getFracaoDominio/calcularReducaoDanoElemental leem qualquer Domínio pelo NOME,
    // sem checar categoria — e ElementosMagiaCard (arsenal/ElementosSubComponents.jsx) já exibe/
    // aplica esse mesmo bloco pra magias de QUALQUER categoria (mana/chakra/aura/etc.), não só
    // Elementos. Antes esta página só MOSTRAVA o bloco pras 4 categorias de Elementos Básicos/
    // Avançados/Verdadeiros — agora todas as categorias de Domínio exibem a mesma informação.
    const fichaParaDominio = { dominios: dominiosSalvos };

    const todosDaCategoria = dominiosDaCategoria(dominiosSalvos, catKey);
    // Com busca ativa, só os que batem com o texto (a evolução em massa age sobre o que está à vista).
    const dominiosFiltrados = busca ? todosDaCategoria.filter(([nome]) => normalizarBusca(nome).includes(busca)) : todosDaCategoria;

    const handleAdd = (val) => {
        const nome = chaveDominio(val); if (!nome) return;
        updateFicha(f => {
            if (!f.dominios) f.dominios = {};
            if (!f.dominios[nome] || typeof f.dominios[nome] !== 'object') f.dominios[nome] = { nivel: 1, categoria: catKey };
            else f.dominios[nome].categoria = catKey;
        });
        callSave(); setSelectValue(''); setInputValue('');
    };

    const handleAddTudo = () => {
        if (!window.confirm(`Deseja preencher esta aba adicionando todos os itens oficiais de ${catData.titulo}?`)) return;
        updateFicha(f => {
            if (!f.dominios) f.dominios = {};
            (PREDEFINIDOS_LORE[catKey] || []).forEach(grupo => {
                grupo.itens.forEach(nomeLore => {
                    const nome = chaveDominio(nomeLore);
                    if (!f.dominios[nome] || typeof f.dominios[nome] !== 'object') {
                        f.dominios[nome] = { nivel: 1, categoria: catKey };
                    } else {
                        f.dominios[nome].categoria = catKey;
                    }
                });
            });
        });
        callSave();
    };

    const handleRemove = (nome) => {
        if (!window.confirm(`Riscar o domínio [${nome}] das suas páginas?`)) return;
        updateFicha(f => { if (f.dominios) delete f.dominios[nome]; }); callSave();
        setMarcados(prev => { if (!prev.has(nome)) return prev; const s = new Set(prev); s.delete(nome); return s; });
    };

    const handleChangeNivel = (nome, nivel) => {
        if (!podeEditar) return;
        updateFicha(f => { if (f.dominios && f.dominios[nome]) f.dominios[nome].nivel = parseInt(nivel); });
        callSave();
    };

    const handleMove = (nome, newCat) => {
        if (!newCat) return;
        updateFicha(f => { if (f.dominios && f.dominios[nome]) f.dominios[nome].categoria = newCat; });
        callSave();
    };

    const toggleMarcado = (nome) => {
        setMarcados(prev => {
            const atual = new Set(prev);
            if (atual.has(nome)) atual.delete(nome); else atual.add(nome);
            return atual;
        });
    };

    const selecionarTodosMassa = (marcar) => {
        setMarcados(marcar ? new Set(dominiosFiltrados.map(([nome]) => nome)) : new Set());
    };

    const aplicarNivelEmMassa = () => {
        const nomesAlvo = dominiosFiltrados.map(([nome]) => nome).filter(nome => marcados.has(nome));
        if (nomesAlvo.length === 0) return;
        updateFicha(f => {
            if (!f.dominios) return;
            nomesAlvo.forEach(nome => { if (f.dominios[nome]) f.dominios[nome].nivel = nivelAlvoMassa; });
        });
        callSave();
        setMarcados(new Set());
    };

    const total = todosDaCategoria.length;
    // Marcados que estão à vista (com busca, os escondidos não contam no botão nem são alterados).
    const marcadosVisiveis = dominiosFiltrados.filter(([nome]) => marcados.has(nome)).length;
    return (
        <div className={`dominio-quadrante${total === 0 ? ' dominio-quadrante--vazio' : ''}`} style={{ '--dom-cor': corTema }}>
            <h3 className="dominio-quadrante-titulo">
                <span>{catData.icone}</span> {catData.titulo}
            </h3>
            <span className="dominio-quadrante-contagem" role="img" aria-label={`${total} domínio${total === 1 ? '' : 's'}`}>{total}</span>
            {podeEditar && <button type="button" className="dominio-quadrante-mais" aria-expanded={adicionando} onClick={() => setAdicionando(v => !v)}
                aria-label={`${adicionando ? 'Fechar' : 'Adicionar em'} ${catData.titulo}`} title={adicionando ? 'Fechar' : 'Adicionar da Lore ou criar'}>{adicionando ? '−' : '＋'}</button>}

            {podeEditar && adicionando && (
                <div className="dominio-adicionar">
                    <div className="dominio-adicionar-linha">
                    <select value={selectValue} onChange={e => setSelectValue(e.target.value)} style={{ flex: 1, background: '#0a0a0f', border: `1px solid ${corTema}`, color: '#fff', padding: '10px', borderRadius: '4px', outline: 'none', fontFamily: 'inherit', fontSize: '0.95em' }}>
                        <option value="">-- Escolher da Lore --</option>
                        {(PREDEFINIDOS_LORE[catKey] || []).map(g => (
                            <optgroup key={g.label} label={`— ${g.label} —`} style={{ color: '#fff', background: '#0a0a0f' }}>{g.itens.map(item => <option key={item} value={item}>{item}</option>)}</optgroup>
                        ))}
                    </select>
                    <div style={{ display: 'flex', gap: '5px' }}>
                        <button onClick={() => handleAdd(selectValue)} className="dominio-btn">+ ADD</button>
                        {(PREDEFINIDOS_LORE[catKey] && PREDEFINIDOS_LORE[catKey].length > 0) && (
                            <button onClick={handleAddTudo} className="dominio-btn dominio-btn--tudo" title="Adicionar toda a Lore de uma vez">+ TUDO</button>
                        )}
                    </div>
                </div>

                    <div className="dominio-adicionar-linha">
                    <input type="text" placeholder="Criar novo..." value={inputValue} onChange={e => setInputValue(e.target.value)} style={{ flex: 1, background: '#0a0a0f', border: '1px solid #ffcc00', color: '#fff', padding: '10px', borderRadius: '4px', outline: 'none' }} />
                    <button onClick={() => handleAdd(inputValue)} className="dominio-btn dominio-btn--criar">+ CRIAR</button>
                </div>
                </div>
            )}

            {dominiosFiltrados.length === 0 ? (
                !adicionando && <div className="dominio-vazio">Vazio...</div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '5px' }}>
                    {podeEditar && dominiosFiltrados.length > 1 && (
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '10px', border: `1px dashed ${corTema}`, borderRadius: '6px', background: `${corTema}0d` }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8em', color: '#ccc', cursor: 'pointer', flex: '1 0 auto' }}>
                                <input type="checkbox" checked={dominiosFiltrados.every(([nome]) => marcados.has(nome))} onChange={e => selecionarTodosMassa(e.target.checked)} />
                                Selecionar Todos
                            </label>
                            <select value={nivelAlvoMassa} onChange={e => setNivelAlvoMassa(parseInt(e.target.value))} style={{ background: '#0a0a0f', color: NIVEIS_DOMINIO[nivelAlvoMassa].cor, border: `1px solid ${NIVEIS_DOMINIO[nivelAlvoMassa].cor}`, borderRadius: '4px', padding: '4px 8px', outline: 'none', fontWeight: 'bold' }}>
                                {Object.entries(NIVEIS_DOMINIO).map(([n, d]) => (<option key={n} value={n}>Lv {n} - {d.nome}</option>))}
                            </select>
                            <button onClick={aplicarNivelEmMassa} disabled={marcadosVisiveis === 0} style={{ background: marcadosVisiveis === 0 ? 'transparent' : `${corTema}22`, border: `1px solid ${corTema}`, color: corTema, cursor: marcadosVisiveis === 0 ? 'default' : 'pointer', padding: '6px 12px', borderRadius: '4px', fontWeight: 'bold', fontSize: '0.8em', opacity: marcadosVisiveis === 0 ? 0.5 : 1 }}>
                                ⚡ APLICAR A {marcadosVisiveis} SELECIONADO{marcadosVisiveis === 1 ? '' : 'S'}
                            </button>
                        </div>
                    )}
                    {dominiosFiltrados.map(([nomeDom, dadosDom]) => {
                        const nivel = dadosDom?.nivel || 1;
                        const infoNivel = NIVEIS_DOMINIO[nivel] || NIVEIS_DOMINIO[1];
                        return (
                            <div key={nomeDom} className={`dominio-item${marcados.has(nomeDom) ? ' dominio-item--marcado' : ''}`} style={{ '--nivel-cor': infoNivel.cor }}>
                                <div className="dominio-item-topo">
                                    <label className="dominio-item-nome">
                                        {podeEditar && <input type="checkbox" checked={marcados.has(nomeDom)} onChange={() => toggleMarcado(nomeDom)} />}
                                        <strong>{nomeDom}</strong>
                                    </label>
                                    <select value={nivel} onChange={e => handleChangeNivel(nomeDom, e.target.value)} disabled={!podeEditar} title={podeEditar ? undefined : 'Só o Mestre ajusta o Domínio'} className="dominio-item-nivel" aria-label={`Nível de ${nomeDom}`}>
                                            {Object.entries(NIVEIS_DOMINIO).map(([n, d]) => (<option key={n} value={n}>Lv {n}</option>))}
                                        </select>
                                    {podeEditar && <button type="button" className="dominio-item-remover" onClick={() => handleRemove(nomeDom)} title={`Riscar ${nomeDom}`}>✖</button>}
                                </div>
                                <div className="dominio-item-desc"><span className="dominio-item-raio">⚡</span> {infoNivel.desc}</div>
                                {nivel > 0 && (
                                    <div className="dominio-item-res">
                                        🛡️ Resistência: <strong>{Math.round(getFracaoDominio(fichaParaDominio, nomeDom) * 100)}%</strong>
                                        {' '}| Redução de Dano (máx., vs. Domínio 0): <strong>{Math.round(calcularReducaoDanoElemental(nivel, 0) * 100)}%</strong>
                                    </div>
                                )}
                                {podeEditar && !encontrarCategoriaPorLore(nomeDom) && (
                                            <select value={dadosDom.categoria || catKey} onChange={e => handleMove(nomeDom, e.target.value)} className="dominio-item-mover" aria-label={`Mover ${nomeDom} para outra categoria`} title="Mover para outro quadrante">
                                                {Object.entries(CATEGORIAS_DOMINIO).map(([k, c]) => (
                                                    <option key={k} value={k}>➔ {c.titulo.split(' ')[0]}</option>
                                                ))}
                                            </select>
                                        )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function DominiosPanel({ ficha, updateFicha, callSave }) {
    // 🎚️ Só o Mestre ajusta os Domínios (pedido do usuário): o jogador vê a Hierarquia, mas não muda nível nem a lista.
    const podeEditarDominios = useStore(s => s.isMestre) === true;
    const salvos = ficha?.dominios || {};
    const chaves = Object.keys(CATEGORIAS_DOMINIO);
    const contagens = useMemo(() => Object.fromEntries(chaves.map(k => [k, dominiosDaCategoria(salvos, k).length])), [salvos]); // eslint-disable-line react-hooks/exhaustive-deps
    // Nomes únicos (um domínio movido de categoria pode aparecer em duas): é o que o resumo e "Meus" contam.
    const aprendidos = useMemo(() => {
        const mapa = new Map();
        chaves.forEach(k => dominiosDaCategoria(salvos, k).forEach(([nome, dados]) => mapa.set(nome, Number(dados.nivel) || 0)));
        return mapa;
    }, [salvos]); // eslint-disable-line react-hooks/exhaustive-deps
    const total = aprendidos.size;
    const maiorNivel = Math.max(0, ...aprendidos.values());
    const aprendidosNormalizados = useMemo(() => new Set([...aprendidos.keys()].map(normalizarBusca)), [aprendidos]);

    const [grupo, setGrupo] = useState(() => { try { const g = localStorage.getItem(CHAVE_GRUPO_DOMINIO); return GRUPOS_DOMINIO.some(x => x.id === g) ? g : 'tudo'; } catch { return 'tudo'; } });
    const escolherGrupo = useCallback((g) => { setGrupo(g); try { localStorage.setItem(CHAVE_GRUPO_DOMINIO, g); } catch { /* sem localStorage */ } }, []);
    const grupoEfetivo = grupo === 'meus' && total === 0 ? 'tudo' : grupo;
    const [texto, setTexto] = useState('');
    const busca = normalizarBusca(texto);

    const contagemDoGrupo = (g) => g.id === 'tudo' || g.id === 'meus' ? total
        : new Set(g.cats.flatMap(k => dominiosDaCategoria(salvos, k).map(([nome]) => nome))).size;
    const noGrupo = (k) => {
        if (grupoEfetivo === 'meus') return contagens[k] > 0;
        const g = GRUPOS_DOMINIO.find(x => x.id === grupoEfetivo);
        return !g || !g.cats || g.cats.includes(k);
    };
    const bateBusca = (k) => !busca || dominiosDaCategoria(salvos, k).some(([nome]) => normalizarBusca(nome).includes(busca));
    // Categorias à vista: as do filtro (e, com busca, só as que têm resultado); as que têm domínios vêm primeiro.
    const visiveis = chaves.filter(k => noGrupo(k) && bateBusca(k)).sort((a, b) => (contagens[b] > 0) - (contagens[a] > 0));

    // Sugestões da Lore para a busca: itens oficiais que este personagem ainda não tem.
    const sugestoes = useMemo(() => {
        if (busca.length < 2) return [];
        const lista = [];
        Object.entries(PREDEFINIDOS_LORE).forEach(([catKey, grupos]) => (grupos || []).forEach(g => g.itens.forEach(nome => {
            const ja = aprendidosNormalizados.has(normalizarBusca(nome));
            if (!ja && CATEGORIAS_DOMINIO[catKey] && normalizarBusca(nome).includes(busca)) lista.push({ nome, catKey });
        })));
        return lista.slice(0, 8);
    }, [busca, aprendidosNormalizados]);

    const adicionar = (nomeLore, catKey) => {
        const nome = chaveDominio(nomeLore);
        updateFicha(f => {
            if (!f.dominios) f.dominios = {};
            if (!f.dominios[nome] || typeof f.dominios[nome] !== 'object') f.dominios[nome] = { nivel: 1, categoria: catKey };
            else { f.dominios[nome].categoria = catKey; if (!f.dominios[nome].nivel) f.dominios[nome].nivel = 1; }
        });
        callSave();
        // Se o filtro atual esconde essa categoria, volta para "Tudo" para o domínio novo aparecer.
        const g = GRUPOS_DOMINIO.find(x => x.id === grupoEfetivo);
        if (g && g.cats && !g.cats.includes(catKey)) escolherGrupo('tudo');
    };

    return (
        <div style={{ width: '100%' }}>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                <h1 style={{ fontSize: '3em', fontStyle: 'italic', fontWeight: 'bold', margin: '0', paddingBottom: '10px', borderBottom: `2px dashed currentColor` }}>A Hierarquia de Domínios</h1>
                <p style={{ opacity: 0.7, fontStyle: 'italic', marginTop: '5px' }}>O Conhecimento Absoluto das Artes Místicas e Marciais</p>
                {!podeEditarDominios && <p className="dominios-so-mestre">🔒 Só o Mestre ajusta os Domínios. No Grimório cada nível vale 10% e as magias do elemento seguem essa %.</p>}
            </div>

            {/* 🧭 Barra de navegação: busca (filtra os seus e sugere da Lore), filtros por grupo e um resumo. */}
            <div className="dominios-barra">
                <div className="dominios-busca">
                    <input type="search" value={texto} onChange={e => setTexto(e.target.value)} placeholder={podeEditarDominios ? '🔎 Buscar ou adicionar domínio…' : '🔎 Buscar domínio…'} aria-label={podeEditarDominios ? 'Buscar ou adicionar domínio' : 'Buscar domínio'} />
                    {podeEditarDominios && sugestoes.length > 0 && (
                        <div className="dominios-sugestoes" role="group" aria-label="Adicionar da Lore">
                            {sugestoes.map(sg => (
                                <button type="button" key={`${sg.catKey}-${sg.nome}`} className="dominios-sugestao" style={{ '--dom-cor': CATEGORIAS_DOMINIO[sg.catKey].cor }}
                                    onClick={() => adicionar(sg.nome, sg.catKey)} aria-label={`Adicionar ${sg.nome} em ${CATEGORIAS_DOMINIO[sg.catKey].titulo}`}>
                                    ＋ {sg.nome} <small>{CATEGORIAS_DOMINIO[sg.catKey].icone} {CATEGORIAS_DOMINIO[sg.catKey].titulo}</small>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="dominios-filtros" role="group" aria-label="Filtrar categorias">
                    {GRUPOS_DOMINIO.map(g => (
                        <button type="button" key={g.id} aria-pressed={grupoEfetivo === g.id} disabled={g.id === 'meus' && total === 0} onClick={() => escolherGrupo(g.id)}>
                            {g.rotulo}{g.id !== 'tudo' && <>{' '}<span className="dominios-filtro-num">{contagemDoGrupo(g)}</span></>}
                        </button>
                    ))}
                </div>
                <p className="dominios-resumo" aria-live="polite">
                    {total === 0 ? 'Nenhum domínio ainda: busque acima ou use o ＋ de uma categoria.' : `${total} domínio${total === 1 ? '' : 's'} · maior nível Lv ${maiorNivel}`}
                </p>
            </div>

            {visiveis.length === 0 ? (
                <p className="dominios-nada">Nada encontrado{busca ? ` para “${texto.trim()}”` : ''}{sugestoes.length > 0 ? ': adicione uma das sugestões acima.' : '.'}</p>
            ) : (
                <div className="dominios-grade">
                    {visiveis.map(catKey => (<QuadranteCategoria key={catKey} catKey={catKey} catData={CATEGORIAS_DOMINIO[catKey]} dominiosSalvos={salvos} updateFicha={updateFicha} callSave={callSave} busca={busca} podeEditar={podeEditarDominios} />))}
                </div>
            )}
        </div>
    );
}

// ==========================================
// 📖 PAINEL PRINCIPAL (A FICHA DEFINITIVA)
// ==========================================
export default function MarcadosPanel() {
    // 🔥 GRIMÓRIO DA ENTIDADE: minhaFicha/updateFicha continuam se chamando assim (evita renomear
    // as centenas de usos abaixo), mas agora vêm de useFichaAtiva() -- fora de um
    // FichaAlvoProvider (ou mirando o próprio nome do jogador logado), é byte a byte
    // s.minhaFicha/s.updateFicha de sempre; dentro de um Provider mirando OUTRA entidade (o
    // Mestre editando pelo Grimório em PainelMestreSandbox.jsx), passa a ler/gravar nela.
    const { ficha: minhaFicha, updateFicha, nome: nomeFichaAtiva, souEuMesmo } = useFichaAtiva();
    const meuNome = useStore(s => s?.meuNome);
    const isMestreStatus = useStore(s => s?.isMestre) || false;
    const catalogoCenario = useStore(s => s?.cenario);
    const divisorPoderMesa = useStore(s => s?.divisorPoderMesa) || 1;
    const setDivisorPoderMesa = useStore(s => s?.setDivisorPoderMesa);

    // Mesmo motivo do callSave "instance-scoped" em CampoMagico/LabelMagico (useCallSaveAtivo),
    // mas aqui usa useFichaAtiva() de qualquer forma (o componente já assina minhaFicha inteira
    // pra tudo mais), então só redireciona pro alvo certo -- os ~25 `callSave()` já espalhados
    // pelo corpo de MarcadosPanel abaixo continuam funcionando sem editar nenhum deles: como esta
    // constante SOMBREIA o antigo nome livre `callSaveMinhaFicha` só dentro deste escopo, toda
    // closure definida aqui dentro (handlers inline, `salvar`, etc.) resolve pra ESTA versão.
    const callSave = useCallback((fn) => {
        if (souEuMesmo) { callSaveMinhaFicha(fn); return; }
        salvarFichaAlvoSilencioso(nomeFichaAtiva);
        if (fn) fn();
    }, [souEuMesmo, nomeFichaAtiva]);

    const [uploadingImg, setUploadingImg] = useState(false);
    const [modalEstilo, setModalEstilo] = useState(false);
    // Quem manda abrir a Ficha numa página (ex.: conjurar → Combate) deixa o pedido no store.
    const pedidoPagina = useStore(s => s.fichaPaginaPedida);
    const [paginaAtual, setPaginaAtual] = useState(() => {
        const p0 = pedidoPagina;
        return p0 && p0.pagina >= 1 && p0.pagina <= TOTAL_PAGINAS_FICHA ? p0.pagina : 1;
    });
    useEffect(() => {
        if (pedidoPagina && pedidoPagina.pagina >= 1 && pedidoPagina.pagina <= TOTAL_PAGINAS_FICHA) setPaginaAtual(pedidoPagina.pagina);
    }, [pedidoPagina]);
    // 🔥 Correção: "Guardar Ficha" mostrava "✅ Guardado!" na hora do clique, ANTES da gravação no
    // Firebase sequer começar (o antigo callSave não aguardava salvarFirebaseImediato) — se o
    // jogador saísse da página logo depois, a gravação podia nunca terminar e ele não teria como
    // saber. Agora o estado só vira "salvo" depois que a gravação de fato confirma, e "erro" se
    // ela falhar, em vez de fingir sucesso sempre.
    const [estadoSalvar, setEstadoSalvar] = useState('idle'); // 'idle' | 'salvando' | 'salvo' | 'erro'
    const tentativaSalvarRef = useRef(0); // evita que o timeout de uma tentativa antiga reverta pra "idle" por cima de uma tentativa mais nova em andamento
    const [attrBaseFocado, setAttrBaseFocado] = useState(null);
    // 📊 Visão do radar na Análise de Poder ('base' | 'atual'), lembrada neste aparelho.
    const [visaoAnalise, setVisaoAnalise] = useState(() => { try { return localStorage.getItem('rpg_ficha_analise_visao') === 'base' ? 'base' : 'atual'; } catch { return 'atual'; } });
    const mudarVisaoAnalise = useCallback((v) => { setVisaoAnalise(v); try { localStorage.setItem('rpg_ficha_analise_visao', v); } catch { /* sem localStorage */ } }, []);
    const [animDirection, setAnimDirection] = useState('next');
    
    const [localCorFundo, setLocalCorFundo] = useState('#bba9d8');
    const [localCorTexto, setLocalCorTexto] = useState('#000000');
    const [localCorTinta, setLocalCorTinta] = useState('#000000');
    const [localBgImg, setLocalBgImg] = useState('');
    const [localMolduraAvatar, setLocalMolduraAvatar] = useState('');
    const [localCorMoldura, setLocalCorMoldura] = useState('#ffffff');
    const [localIconeClasse, setLocalIconeClasse] = useState('');
    const [localModoMoldura, setLocalModoMoldura] = useState('screen'); 
    const [localModoFundo, setLocalModoFundo] = useState('normal'); 
    const [localCorFundoTint, setLocalCorFundoTint] = useState('#ffffff'); 
    const [localIconeOffsetY, setLocalIconeOffsetY] = useState(-45);
    const [localIconeTamanho, setLocalIconeTamanho] = useState(70);
    const [localFotoNaMoldura, setLocalFotoNaMoldura] = useState(true);
    
    // 🔥 NOVOS REGULADORES DE PINTURA 🔥
    const [localMolduraOpColor, setLocalMolduraOpColor] = useState(1);
    const [localMolduraOpMultiply, setLocalMolduraOpMultiply] = useState(0.85);
    const [localMolduraOpOverlay, setLocalMolduraOpOverlay] = useState(0.6);
    // 📖 Cores da moldura "Carta (prata)" e das barras vitais (salvas na ficha: a mesa toda vê).
    const [localCarta, setLocalCarta] = useState(null);
    const [localCoresBarras, setLocalCoresBarras] = useState(null);
    const temaAtivo = useTemaAtivo();
    const noGrimorio = temaAtivo === TEMA_GRIMORIO;


    // 🔥 NOVA PALETA OFICIAL RPG/ANIME 🔥
    const PALETA_PREMIUM = [
        { cor: '#ffffff', nome: 'Luz (Branco)' },
        { cor: '#000000', nome: 'Morte (Preto)' },
        { cor: '#ff003c', nome: 'Sangue (Vermelho)' },
        { cor: '#aa00ff', nome: 'Energia (Roxo)' },
        { cor: '#ffcc00', nome: 'Conhecimento (Dourado)' },
        { cor: '#00e5ff', nome: 'Medo (Ciano)' },
        { cor: '#00ff66', nome: 'Natureza (Verde)' },
        { cor: '#0088ff', nome: 'Oceano (Azul)' }
    ];

    useEffect(() => {
        if (minhaFicha) {
            setLocalCorFundo(minhaFicha.estetica?.diarioCor || '#bba9d8');
            setLocalCorTexto(minhaFicha.estetica?.corTexto || '#000000');
            setLocalCorTinta(minhaFicha.estetica?.corTintaRadar || '#000000');
            setLocalBgImg(minhaFicha.estetica?.bgImg || '');
            setLocalMolduraAvatar(minhaFicha.estetica?.molduraAvatar || '');
            setLocalCorMoldura(minhaFicha.estetica?.corMoldura || '#ffffff');
            setLocalIconeClasse(minhaFicha.estetica?.iconeClasse || '');
            setLocalModoMoldura(minhaFicha.estetica?.modoMoldura || 'screen'); 
            setLocalModoFundo(minhaFicha.estetica?.modoFundo || 'normal');
            setLocalCorFundoTint(minhaFicha.estetica?.corFundoTint || '#ffffff');
            setLocalIconeOffsetY(minhaFicha.estetica?.iconeOffsetY ?? -45);
            setLocalIconeTamanho(minhaFicha.estetica?.iconeTamanho ?? 70);
            setLocalFotoNaMoldura(minhaFicha.estetica?.fotoNaMoldura !== false);
            setLocalMolduraOpColor(minhaFicha.estetica?.molduraOpColor ?? 1);
            setLocalMolduraOpMultiply(minhaFicha.estetica?.molduraOpMultiply ?? 0.85);
            setLocalMolduraOpOverlay(minhaFicha.estetica?.molduraOpOverlay ?? 0.6);
            setLocalCarta(minhaFicha.estetica?.carta || null);
            setLocalCoresBarras(minhaFicha.estetica?.coresBarras || null);
        }
    }, [minhaFicha?.estetica]);

    const { ascensaoGeralEfetiva, ascensaoGeralEfetivaParaPoder, fatorCrescimentoBase, fatorCrescimentoAtual, fatorAtributosBase, fatorAtributosAtual, fatoresVitaisAtual } = useMemo(() => {
        const fatoresVitaisPadrao = { vida: 1, mana: 1, aura: 1, chakra: 1, corpo: 1 };
        if (!minhaFicha) return { ascensaoGeralEfetiva: 1, ascensaoGeralEfetivaParaPoder: 1, fatorCrescimentoBase: 1, fatorCrescimentoAtual: 1, fatorAtributosBase: 1, fatorAtributosAtual: 1, fatoresVitaisAtual: fatoresVitaisPadrao };
        const ascensaoBase = parseInt(minhaFicha.ascensaoBase) || 1;
        const multP = minhaFicha.multiplicadorForcaPrestigio ?? 1;
        const multA = parseFloat(minhaFicha.multiplicadorForcaAscensao) || 1;
        const ascensaoBaseEfetiva = ascensaoBase * multA;

        const calcularFator = (comFormas, ignorarPoderes = false, continuo = false) => {
            const bonusPorCategoria = ['vida', 'mana', 'aura', 'chakra', 'corpo', 'status'].map(k => {
                const displayP = getPontosParaAscensao(minhaFicha, k);
                let pAtual = displayP;
                if (comFormas) {
                    let mF = getEfetivoMFormas(minhaFicha, k, ignorarPoderes);
                    let multForma = mF >= 10 ? (mF / 10) : (mF > 1 ? mF : 1);
                    pAtual = Math.floor(displayP * multForma);
                }
                const rankInfo = aplicarMultiplicadorForca(pAtual, ascensaoBase, multP, multA);
                return Math.max(0, (rankInfo.ascensaoFinal || 0) - ascensaoBaseEfetiva);
            });
            // 🔥 CORREÇÃO (1): antes usava Math.min(...) — travava o ganho geral na categoria mais
            // fraca das 6, então multiplicadorForcaPrestigio só tinha efeito se TODAS as 6
            // categorias subissem de nível juntas. Trocado pela MÉDIA, igual core/poder.js — mesma
            // fonte de verdade, ver comentário lá para o motivo.
            //
            // 🔥 CORREÇÃO (2): pra quem alimenta o Poder Calculado (continuo=true, ver
            // ascensaoGeralEfetivaParaPoder abaixo), a média NÃO é mais arredondada pra baixo — um
            // segundo Math.floor em cima da média (que já soma bônus individualmente arredondados)
            // fazia falta acumular Prestígio×multiplicadorForcaPrestigio suficiente pra mover a
            // média em 1 nível INTEIRO antes do Poder Calculado sequer reagir, mesmo com o
            // multiplicador claramente maior. O indicador "Ascensão Geral Efetiva" exibido pro
            // jogador (continuo=false, o padrão) continua arredondado — ali faz sentido ser um
            // número inteiro de Rank/Ascensão.
            const nivelMedio = bonusPorCategoria.reduce((a, b) => a + b, 0) / bonusPorCategoria.length;
            const nivelCompletos = continuo ? nivelMedio : Math.floor(nivelMedio);
            const geral = (ascensaoBase + nivelCompletos) * multA;
            const fator = geral / (ascensaoBase || 1);
            return { geral: isNaN(geral) ? ascensaoBase : geral, fator: isNaN(fator) ? 1 : fator };
        };

        const calcularFatorCategoria = (key, comFormas) => {
            const displayP = getPontosParaAscensao(minhaFicha, key);
            let pAtual = displayP;
            if (comFormas) {
                let mF = getEfetivoMFormas(minhaFicha, key);
                let multForma = mF >= 10 ? (mF / 10) : (mF > 1 ? mF : 1);
                pAtual = Math.floor(displayP * multForma);
            }
            const rankInfo = aplicarMultiplicadorForca(pAtual, ascensaoBase, multP, multA);
            const geral = rankInfo.ascensaoFinal || ascensaoBaseEfetiva;
            const fator = geral / (ascensaoBase || 1);
            return isNaN(fator) ? 1 : fator;
        };

        const fatoresVitais = {};
        ['vida', 'mana', 'aura', 'chakra', 'corpo'].forEach(k => { fatoresVitais[k] = calcularFatorCategoria(k, true); });

        return {
            ascensaoGeralEfetiva: calcularFator(true).geral,
            ascensaoGeralEfetivaParaPoder: calcularFator(true, true, true).geral,
            fatorCrescimentoBase: calcularFator(false).fator,
            fatorCrescimentoAtual: calcularFator(true).fator,
            fatorAtributosBase: calcularFatorCategoria('status', false),
            fatorAtributosAtual: calcularFatorCategoria('status', true),
            fatoresVitaisAtual: fatoresVitais,
        };
    }, [minhaFicha]);

    // 🌌 Guarda o máximo real da barra de Força (com os fatores de Ascensão, igual a getSupremas) em energiaForca.max: as técnicas
    // da Força (core/forca.js) cobram em % dele fora daqui. Só para quem tem a conexão com a Força, só o dono ou o Mestre gravam,
    // e só quando o valor muda (fichas sem a Força ficam intocadas).
    const isMestreForca = useStore(s => s.isMestre);
    const temConexaoForca = minhaFicha?.forcaConexao?.acesso === true;
    useEffect(() => {
        if (!minhaFicha || !temConexaoForca || !(souEuMesmo || isMestreForca)) return;
        const fator = ((fatoresVitaisAtual?.mana || 1) + (fatoresVitaisAtual?.aura || 1) + (fatoresVitaisAtual?.chakra || 1) + (fatoresVitaisAtual?.corpo || 1)) / 4;
        const bases = ['mana', 'aura', 'chakra', 'corpo'].reduce((t, k) => t + (Number(minhaFicha?.[k]?.base) || 0), 0);
        const max = Math.floor((bases / 4) * fator);
        if (!(max > 0) || Number(minhaFicha.energiaForca?.max) === max) return;
        updateFicha(f => { f.energiaForca = { ...(f.energiaForca || {}), max }; });
        callSave();
    }, [minhaFicha?.mana?.base, minhaFicha?.aura?.base, minhaFicha?.chakra?.base, minhaFicha?.corpo?.base, minhaFicha?.energiaForca?.max, fatoresVitaisAtual, souEuMesmo, isMestreForca, temConexaoForca]); // eslint-disable-line react-hooks/exhaustive-deps

    const { poderGlobal, vitalidadeGlobal, supressao, limiteSupressao, temaScouter } = useMemo(() => {
        if (!minhaFicha) return { poderGlobal: 0, vitalidadeGlobal: 0, supressao: 100, limiteSupressao: 1, temaScouter: getTemaScouter(100, 1) };
        
        let sup = parseFloat(minhaFicha.supressaoPoder);
        if (isNaN(sup)) sup = 100;
        let lim = parseFloat(minhaFicha.limiteSupressao);
        if (isNaN(lim)) lim = 1;
        if (sup < lim) sup = lim; 
        
        const tema = getTemaScouter(sup, lim);

        const calcPoderBase = () => {
            // ⬆️ + a Base equivalente às Ascensões manuais (core/poder.js > getBaseEquivalenteAscensao):
            // converter 100 de Prestígio em +1 de Ascensão Base nunca pode derrubar o Poder.
            const efetivo = (k) => { const v = safeGetEfetivoBase(minhaFicha, k, true) + getBaseEquivalenteAscensao(minhaFicha, k); return isNaN(v) ? 0 : v; };
            let somaStatus = 0;
            ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].forEach(s => { somaStatus += efetivo(s); });
            const statusEfetivo = somaStatus / 8 + getBaseEquivalenteAscensao(minhaFicha, 'status');
            return ((efetivo('vida') * 10) + efetivo('chakra') + efetivo('mana') + efetivo('corpo') + efetivo('aura') + (statusEfetivo * 100)) / 6;
        };

        const poderBase = calcPoderBase();
        const glob = getGlobalMultipliers(minhaFicha);

        const ascensaoSegura = Number(ascensaoGeralEfetivaParaPoder) || 0;
        // ⚖️ Curva do Poder (bruto^0,9, base 1,1, injeção suave) — core/poder.js, a mesma de
        // calcularPoderAtual, pra Ficha e Mapa/Mestre nunca divergirem.
        const multiplicadorAscensao = getMultiplicadorAscensaoPoder(ascensaoSegura);

        const SATURACAO_SEGURA = 1e308;
        const clampFinito = (v) => Number.isFinite(v) ? v : (Number.isNaN(v) ? 0 : Math.sign(v) * SATURACAO_SEGURA);

        let poderMultiplicado = amortecerPoderBruto(poderBase) * multiplicadorAscensao * glob.finalF * glob.totalDano;
        poderMultiplicado = clampFinito(poderMultiplicado);

        let poderComAscensao = clampFinito(injetarAscensaoNoPoder(poderMultiplicado, ascensaoSegura));

        // 🔥 TODO mUnico se junta aqui, no mesmo estágio (pós-injeção de Ascensão):
        // glob.finalUni (Balança de Adaptação / buffs / texto de habilidades),
        // multiplicadorPoderDireto (mUnicos de Poderes/poder_direto) e
        // multiplicadorAdaptacao (Adaptação por diferença de Poder) — nenhuma
        // fonte de mUnico fica isolada do resto, então mUnico sempre multiplica
        // mUnico, não importa de onde venha.
        const multiplicadorPoderDireto = clampFinito(getPoderDiretoMultiplier(minhaFicha));
        const multiplicadorAdaptacao = clampFinito(fatorAdaptacao(minhaFicha));
        const multiplicadorMunicoTotal = clampFinito(glob.finalUni) * multiplicadorPoderDireto * multiplicadorAdaptacao;
        poderComAscensao = clampFinito(poderComAscensao * multiplicadorMunicoTotal);

        let power = poderComAscensao * (sup / 100);
        power = clampFinito(power);

        // 😮‍💨 Fadiga de Combate (ver "Marcadores & Adaptação" > Fadiga): desgaste acumulado
        // durante a cena/luta reduz o Poder Calculado do Scouter proporcionalmente.
        // calcularFadigaAtual (core/fadiga.js) é a única fonte de verdade pra este número,
        // compartilhada com core/poder.js, pra a Ficha e o Mapa nunca mostrarem valores diferentes.
        const fadigaAtualParaPoder = calcularFadigaAtual(minhaFicha);
        power = power * (1 - fadigaAtualParaPoder / 100);
        power = clampFinito(power);

        // 🌌 A Singularidade com redução automática: o divisor segue o acesso (core/singularidadeAcesso.js); sem ela, o de sempre.
        const divisorIndividual = divisorIndividualDaFicha(minhaFicha, divisorPoderMesa);
        const divisorMesaSeguro = parseFloat(divisorPoderMesa);
        const divisorEfetivo = (!isNaN(divisorIndividual) && divisorIndividual > 0)
            ? divisorIndividual
            : ((!isNaN(divisorMesaSeguro) && divisorMesaSeguro > 0) ? divisorMesaSeguro : 1);
        power = power / divisorEfetivo;
        power = clampFinito(power);

        let strVal = String(Math.floor(power));
        let digitos = strVal.length;
        if (strVal.includes('e')) {
            let parts = strVal.split('e');
            let exponent = parseInt(parts[1].replace('+', ''));
            if (!isNaN(exponent)) digitos = exponent + 1;
        }
        return { poderGlobal: aplicarEscalaPoderCalculado(power), vitalidadeGlobal: Math.max(0, digitos - 8), supressao: sup, limiteSupressao: lim, temaScouter: tema };
    }, [minhaFicha, divisorPoderMesa, ascensaoGeralEfetivaParaPoder]);

    // 🛡️ Moldura/ícone da classe: ícones do Compêndio de toda a mesa + imagem de reserva (link quebrado cai pro símbolo padrão, nunca fica vazio).
    // ⚡ Só os overrides do Compêndio de cada um (não a mesa inteira): a ficha não redesenha a cada mudança de outro jogador.
    const overridesDaMesa = useStore(useShallow(s => overridesDosPersonagens(s.personagens)));
    const classesGlobais = useMemo(() => {
        const comoFichas = {};
        Object.keys(overridesDaMesa).forEach(nome => { comoFichas[nome] = { compendioOverrides: overridesDaMesa[nome] }; });
        return mesclarOverridesCompendio(comoFichas, minhaFicha).classes;
    }, [overridesDaMesa, minhaFicha]);
    const classeInfo = classeDaFicha(minhaFicha, classesGlobais);
    const candidatasIconeClasse = [localIconeClasse, classeInfo?.iconeUrl].filter(u => typeof u === 'string' && u.trim() !== '');
    const iconeFinal = useImagemQueCarrega(candidatasIconeClasse);
    // A foto só é recortada pela janela da moldura se a moldura TEM janela transparente (moldura opaca/JPG esconderia a foto inteira).
    const molduraTemJanelaDaFoto = useMolduraTemJanela(localModoMoldura === 'normal' ? localMolduraAvatar : '');

    if (!minhaFicha) return <div style={{ color: '#000', padding: 20, fontFamily: 'cursive' }}>Abrindo a Ficha...</div>;

    const isMestre = isMestreStatus || (minhaFicha?.isMestre === true);
    // 🔥 Cor do "glow" do avatar/ícone de classe — usa a cor da classe do personagem quando
    // definida (ficha sem classe, ou classe sem "cor" cadastrada) cai no ciano neon padrão do tema.
    const glowColor = classeInfo?.cor || '#00ffcc';
    
    // ⚡ Ações de Turno: máximo calculado (base 2, +efeitos, teto 5) e quantas ainda restam.
    const acoesExibicao = getAcoesExibicao(minhaFicha);
    const alternarAcaoDeTurno = (tipo, disponivel) => { updateFicha(f => alternarAcao(f, tipo, disponivel)); callSave(); };
    const ajustarAcaoExtra = (tipo, delta) => { updateFicha(f => ajustarExtraManualAcao(f, tipo, delta)); callSave(); };

    const mudarPagina = (nova) => { setAnimDirection(nova > paginaAtual ? 'next' : 'prev'); setPaginaAtual(nova); };
    // 🃏 Moldura "Carta (prata)" com cores próprias: as camadas novas substituem a tinta antiga da moldura.
    const cartaRecolorida = ehMolduraCarta(localMolduraAvatar) && localModoMoldura === 'normal' && cartaPersonalizada(localCarta);
    const barraDe = (id) => estiloDaBarra(localCoresBarras, id);
    // 📖 Moldura da página do livro nas cores da carta (metal, painel e estrelas); sem cor de moldura escolhida, o painel
    // segue a energia do Grimório.
    const coresDaCarta = calcularCoresCarta(localCarta);
    const varsLivro = {
        '--carta-metal': coresDaCarta.metalMeio,
        '--carta-metal-claro': coresDaCarta.metalClaro,
        '--carta-painel': normalizarCarta(localCarta).moldura === 'propria' ? coresDaCarta.corPainel : 'var(--grim-energia)',
        '--carta-estrela': coresDaCarta.corEstrela
    };

    // 🕶️ Ocultação de Poder (core/percepcaoPoder.js): só aparece pra quem pode ocultar (Assassino ou efeito OCULTACAO_PODER).
    const tetoOcultacaoPoder = getTetoOcultacaoPoder(minhaFicha);
    const ocultacaoPoderAtual = getOcultacaoPoder(minhaFicha);

    // 🏆 Ganhos permanentes de Poder (gatilho `ganhoPermanente`; entra em getGlobalMultipliers como Ganho_Permanente).
    const ganhoPermanentePoder = (() => { const n = Number(minhaFicha?.ganhosPermanentes?.poderCalculado); return Number.isFinite(n) && n > 0 ? n : 0; })();
    // 🏆 Rastro por fonte (Adaptação / Zenkai / Gatilhos / Outros) e histórico: core/ganhosFonte.js (só leitura; o total continua sendo poderCalculado).
    const detalheGanhos = detalharGanhos(minhaFicha);
    const historicoGanhos = lerHistorico(minhaFicha);
    const fmtGanhoPct = (fracao) => Number((fracao * 100).toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
    // 🧹 Correção do Mestre: tira o ganho rastreado de UMA fonte (com confirmação), nunca abaixo de 0, e registra 'removido' no histórico. Grava pela ficha ativa (a de outro jogador, se for o caso).
    const removerFonteDoGanho = (fonte) => {
        if (!isMestre) return;
        if (!window.confirm(`Remover o ganho de ${ROTULO_FONTE[fonte]} (+${fmtGanhoPct(detalheGanhos.fontes[fonte])}%) do Poder permanente? Isso diminui o total.`)) return;
        updateFicha(f => { removerGanhoDeFonte(f, fonte, { cena: 'Mestre' }); });
        callSave();
    };
    // Fator composto (modo "multiplicar"; entra em glob.totalDano via getGlobalMultipliers). 1 = sem ganho.
    const fatorGanhoComposto = fatorGanhoCompostoDe(minhaFicha);
    // ⚔️ Ganhos DO COMBATE (gatilho com duração 'combate'): zeram no fim da luta. Mesma fonte de verdade de core/poder.js.
    const ganhoCombatePoder = ganhoAditivoCombate(minhaFicha);
    const fatorGanhoCombate = fatorGanhoCombateDe(minhaFicha);

    const salvar = (caminho, valor) => {
        const valFinal = (valor === undefined || (isNaN(valor) && typeof valor === 'number')) ? null : valor;
        updateFicha(f => {
            const chaves = caminho.split('.');
            let atual = f;
            for (let i = 0; i < chaves.length - 1; i++) {
                if (typeof atual[chaves[i]] !== 'object' || atual[chaves[i]] === null) atual[chaves[i]] = {};
                atual = atual[chaves[i]];
            }
            atual[chaves[chaves.length - 1]] = valFinal;
        });
        callSave();
    };

    // 🙈 Raça principal oculta para quem olha (privada p/ outros, secreta p/ o próprio jogador): mostra "❓ Raça desconhecida" e não deixa editar.
    const racaPrincipalVis = racaPrincipalVisivel(catalogoCenario, minhaFicha, contextoDoViewer({ souDono: souEuMesmo, isMestre: isMestreStatus }));
    const racaPrincipalOculta = racaPrincipalVis.oculta;

    // 🧬 Raça: grava nome + racaId (e, só para o Mestre, alinha a composição racial) num único update/save.
    const salvarRaca = (novoTexto, { doCatalogo = false } = {}) => {
        const cen = catalogoCenario;
        updateFicha(f => {
            if (!f.bio || typeof f.bio !== 'object') f.bio = {};
            f.bio.racaId = racaIdAposEdicaoDeTexto(cen, f.bio.racaId, f.bio.raca, novoTexto);
            f.bio.raca = novoTexto;
            if (isMestre && doCatalogo) { const comp = composicaoComPrincipal(cen, f); if (comp) f.bio.composicaoRacial = comp; }
            limparVisibilidadeOrfa(f, cen);
        });
        callSave();
    };

    const salvarDivisorPoderMesaHandler = (valor) => {
        let v = parseFloat(valor);
        if (isNaN(v) || v <= 0) v = 1;
        setDivisorPoderMesa(v); // atualização otimista local — some não espera o Firebase pra refletir na UI

        // 🔥 Se a gravação no Firebase falhar, este navegador fica "sozinho" com o valor novo (só
        // localStorage) enquanto o resto da mesa continua vendo o valor antigo — cada um calculando
        // um Poder Atual diferente pro MESMO personagem sem nenhum aviso. Por isso o alerta aqui.
        // Debounced (input sem debounce próprio, disparava uma escrita por tecla) pra não empilhar
        // um alert() por dígito digitado se a rede estiver instável.
        if (divisorPoderMesaTimer) clearTimeout(divisorPoderMesaTimer);
        divisorPoderMesaTimer = setTimeout(() => {
            salvarDivisorPoderMesa(v).then((ok) => {
                if (!ok) alert('⚠️ Não foi possível sincronizar o Divisor de Poder Padrão com o servidor — os outros jogadores podem continuar vendo o valor antigo. Verifique sua conexão e tente de novo.');
            });
        }, 500);
    };

    // Estilo pendente de gravar (debounce 800 ms), POR INSTÂNCIA: guarda também o updateFicha/callSave da ficha em que a mudança foi feita, para que o
    // flush (ao trocar de ficha alvo ou desmontar) grave na ficha certa e nada se perca.
    const estiloRef = useRef({ pendentes: {}, timer: null, updateFicha: null, callSave: null });
    const flushEstilo = useCallback(() => {
        const rec = estiloRef.current;
        if (rec.timer) { clearTimeout(rec.timer); rec.timer = null; }
        const pendentes = rec.pendentes;
        if (!rec.updateFicha || Object.keys(pendentes).length === 0) return;
        rec.pendentes = {};
        rec.updateFicha(f => { if (!f.estetica) f.estetica = {}; Object.keys(pendentes).forEach((k) => { f.estetica[k] = pendentes[k]; }); });
        if (rec.callSave) rec.callSave();
    }, []);
    useEffect(() => () => flushEstilo(), [nomeFichaAtiva, flushEstilo]);
    const handleStyleChange = (key, val) => {
        if (key === 'diarioCor') setLocalCorFundo(val);
        else if (key === 'corTexto') setLocalCorTexto(val);
        else if (key === 'corTintaRadar') setLocalCorTinta(val);
        else if (key === 'bgImg') setLocalBgImg(val);
        else if (key === 'molduraAvatar') setLocalMolduraAvatar(val);
        else if (key === 'corMoldura') setLocalCorMoldura(val);
        else if (key === 'iconeClasse') setLocalIconeClasse(val);
        else if (key === 'modoMoldura') setLocalModoMoldura(val);
        else if (key === 'modoFundo') setLocalModoFundo(val);
        else if (key === 'corFundoTint') setLocalCorFundoTint(val);
        else if (key === 'iconeOffsetY') setLocalIconeOffsetY(val);
        else if (key === 'iconeTamanho') setLocalIconeTamanho(val);
        else if (key === 'fotoNaMoldura') setLocalFotoNaMoldura(val);
        else if (key === 'molduraOpColor') setLocalMolduraOpColor(val);
        else if (key === 'molduraOpMultiply') setLocalMolduraOpMultiply(val);
        else if (key === 'molduraOpOverlay') setLocalMolduraOpOverlay(val);
        else if (key === 'carta') setLocalCarta(val);
        else if (key === 'coresBarras') setLocalCoresBarras(val);

        // Debounce de 800 ms com as mudanças PENDENTES acumuladas por chave: trocar duas coisas em sequência grava as duas (um timer único perdia a 1ª).
        const rec = estiloRef.current;
        rec.pendentes[key] = val;
        rec.updateFicha = updateFicha;
        rec.callSave = callSave;
        if (rec.timer) clearTimeout(rec.timer);
        rec.timer = setTimeout(flushEstilo, 800);
    };

    // 🔥 Upload como arquivo (base64 direto no Realtime Database) — o Firebase Storage
    // (uploadImagem de firebase-sync.js) não estava funcionando (avatares somem/não sobem pra
    // outros jogadores); lerImagemComoBase64 evita o Storage por completo, mesmo padrão já usado
    // em RelicarioPanel.jsx/FormasEditor.jsx/CompendioFormContext.jsx.
    const handleBgUpload = (e) => { const file = e.target.files[0]; if (!file) return; lerImagemComoBase64(file).then(url => handleStyleChange('bgImg', url)).catch(err => alert(err.message || 'Erro ao enviar a imagem!')); };
    const handleMolduraUpload = (e) => { const file = e.target.files[0]; if (!file) return; lerImagemComoBase64(file).then(url => handleStyleChange('molduraAvatar', url)).catch(err => alert(err.message || 'Erro ao enviar a moldura!')); };
    const handleIconeUpload = (e) => { const file = e.target.files[0]; if (!file) return; lerImagemComoBase64(file).then(url => handleStyleChange('iconeClasse', url)).catch(err => alert(err.message || 'Erro ao enviar o ícone!')); };

    const handleImageUpload = (e) => {
        const file = e.target.files[0]; if (!file) return;
        setUploadingImg(true);
        lerImagemComoBase64(file)
            .then((url) => {
                updateFicha(f => { if (!f.avatar) f.avatar = { base: "" }; f.avatar.base = url; });
                callSave();
            })
            .catch((err) => alert(err.message || 'Erro ao pintar o avatar!'))
            .finally(() => setUploadingImg(false));
    };

    const calcularAscensaoAtualStatus = (displayPStatus = getPontosParaAscensao(minhaFicha, 'status')) => {
        let mF = 1;
        if (fatorCrescimentoAtual > 1) { mF = getEfetivoMFormas(minhaFicha, 'status'); if (isNaN(mF) || mF < 1) mF = 1; }
        const pAtualValor = Math.floor(displayPStatus * mF);
        const rankInfo = aplicarMultiplicadorForca(pAtualValor, minhaFicha.ascensaoBase || 1, minhaFicha.multiplicadorForcaPrestigio ?? 1, minhaFicha.multiplicadorForcaAscensao ?? 1);
        return Math.max(1, Math.floor(rankInfo.ascensaoFinal || 1));
    };

    const handleTabelaChange = (k, tipo, valor) => {
        let numVal = Number(valor); if (isNaN(numVal)) numVal = 0;
        const divAtual = parseFloat(minhaFicha.divisores?.[k]) || 1;
        const prestAtual = safeGetMaximo(minhaFicha, k);
        let novoP = tipo === 'prestigio' ? numVal : prestAtual;
        let novoDiv = tipo === 'divisor' ? (numVal > 0 ? numVal : 1) : divAtual;
        const novaBase = calcularBaseDoPrestigio(k, novoP, novoDiv);

        // 🎖️ Jogador só DISTRIBUI os Pontos de Prestígio que o Mestre concedeu (e só desfaz o que ele
        // mesmo distribuiu desde a última Ascensão) — core/prestigioDistribuicao.js. O Mestre/Co-Mestre
        // continua editando livre.
        const prestigioAntes = tipo === 'prestigio' ? getPontosParaAscensao(minhaFicha, k) : 0;
        let deltaDistribuido = 0;
        if (tipo === 'divisor' && !isMestre) return;
        if (tipo === 'prestigio' && !isMestre) {
            const validacao = validarDistribuicaoPrestigio(minhaFicha, k, prestigioAntes, novoP);
            if (!validacao.ok) { if (validacao.motivo) alert(validacao.motivo); return; }
            deltaDistribuido = validacao.delta;
        }

        // 🔧 Status: reduzir o Prestígio recolhe sozinho (proporcionalmente) os pontos que já tinham
        // sido distribuídos nos atributos (core/statusPool.js), com confirmação antes. A Ascensão
        // usada no crédito/débito é a do MENOR dos dois Prestígios, pra subir e desfazer o mesmo
        // trecho valerem exatamente os mesmos pontos (senão cruzar 100 creditava x1 e debitava x2).
        let avisoReducaoIncompleta = null;
        const ascensaoStatus = (tipo === 'prestigio' && k === 'status') ? calcularAscensaoAtualStatus(Math.min(prestigioAntes, novoP)) : 1;
        if (tipo === 'prestigio' && k === 'status') {
            const plano = planejarAjustePrestigioStatus(minhaFicha, novoP, ascensaoStatus);
            if (plano.semOrigem > 0 && !isMestre) {
                alert(`Não dá para reduzir o Prestígio de Status para ${novoP}: ${plano.semOrigem} ponto(s) dessa redução não vieram do pool (a Base dos atributos foi editada direto). Peça ao Mestre para ajustar.`);
                return;
            }
            if (plano.aRecolher > 0 && !window.confirm(`Reduzir o Prestígio de Status para ${novoP} precisa de ${plano.aRecolher} pontos que já foram distribuídos nos atributos.\n\nEles serão retirados dos atributos proporcionalmente ao que cada um recebeu do pool. Continuar?`)) return;
            if (plano.semOrigem > 0) {
                avisoReducaoIncompleta = `Não foi possível remover ${plano.semOrigem} pontos: essa parte da Base dos atributos não veio do pool (foi editada direto no campo Base). Ajuste esses atributos manualmente.`;
            }
        }

        updateFicha(f => {
            if (f.overridePrestigio) f.overridePrestigio = null;
            if (tipo === 'divisor') { if (!f.divisores) f.divisores = {}; f.divisores[k] = novoDiv; }
            if (tipo === 'prestigio') {
                if (k === 'status') aplicarAjustePrestigioStatus(f, novoP, ascensaoStatus);
                else { if (!f[k]) f[k] = {}; f[k].base = novaBase; }
                if (deltaDistribuido) registrarDistribuicaoPrestigio(f, k, deltaDistribuido);
            }
        });
        callSave();
        if (avisoReducaoIncompleta) alert(avisoReducaoIncompleta);
    };

    // ↩️ Devolve TODOS os pontos já distribuídos de volta ao pool (pra refazer a distribuição do
    // zero depois de um erro, sem precisar tirar "− Pool" de cada atributo).
    const devolverTodoPool = () => {
        const total = getTotalPontosAlocados(minhaFicha);
        if (total <= 0) return;
        if (!window.confirm(`Devolver os ${total} pontos distribuídos nos 8 atributos de volta ao pool de Status?`)) return;
        updateFicha(f => { recolherPontosAlocados(f, Infinity); });
        callSave();
    };

    // 🎖️ Pontos de Prestígio concedidos — só o Mestre/Co-Mestre altera (core/prestigioDistribuicao.js).
    const salvarPontosPrestigioDisponiveis = (valor) => {
        if (!isMestre) return;
        const pontos = Math.max(0, Math.floor(Number(valor) || 0));
        const antes = getPontosPrestigioDisponiveis(minhaFicha);
        updateFicha(f => { f.prestigioPontosDisponiveis = pontos; });
        callSave();
        // 📜 Entra no histórico sem motivo; o Mestre completa no painel (Entidades > Pontos de Prestígio em lote).
        registrarPrestigio({ personagem: nomeFichaAtiva, antes, depois: pontos }, { origem: 'ficha' });
    };

    const prestigiosPorCategoria = () => {
        const mapa = {};
        CATEGORIAS_PRESTIGIO.forEach(k => { mapa[k] = getPontosParaAscensao(minhaFicha, k); });
        return mapa;
    };

    // ⬆️ Todas as 6 categorias em 100: cada uma volta pra 1 e a
    // Ascensão Base sobe 1. O Poder Calculado não cai (core/poder.js > getBaseEquivalenteAscensao).
    const ascenderPersonagem = () => {
        const prestigios = prestigiosPorCategoria();
        if (!podeAscender(prestigios)) return;
        const ascensaoAtual = parseInt(minhaFicha.ascensaoBase) || 1;
        const resumo = CATEGORIAS_PRESTIGIO.map(k => `${k.toUpperCase()}: ${Math.floor(prestigios[k])} → ${prestigioAposAscensao()}`).join('\n');
        if (!window.confirm(`Ascender para a Ascensão Base ${ascensaoAtual + 1}?\n\n${resumo}\n\nO Poder Calculado não diminui: você ascende em Poder.`)) return;
        updateFicha(f => { aplicarAscensao(f, prestigios); });
        callSave();
    };

    const alocarPontoStatus = (attrKey, qtd) => {
        const pontos = Math.floor(Number(qtd)) || 0;
        if (pontos <= 0) return;
        const divStatus = parseFloat(minhaFicha.divisores?.status) || 1;
        updateFicha(f => {
            const poolAtual = Math.max(0, parseFloat(f.statusPool) || 0);
            const usar = Math.min(pontos, poolAtual);
            if (usar <= 0) return;
            const acrescimo = Math.floor((usar / divStatus) * 1000);
            if (acrescimo <= 0) return;
            if (!f[attrKey]) f[attrKey] = {};
            f[attrKey].base = (parseFloat(f[attrKey].base) || 0) + acrescimo;
            f.statusPool = poolAtual - usar;
            f.statusPoolGasto = (parseFloat(f.statusPoolGasto) || 0) + usar;
            if (!f.statusPoolAlocado) f.statusPoolAlocado = {};
            f.statusPoolAlocado[attrKey] = (parseFloat(f.statusPoolAlocado[attrKey]) || 0) + acrescimo;
        });
        callSave();
    };

    const devolverPontoStatus = (attrKey, qtd) => {
        const pontosPedidos = Math.floor(Number(qtd)) || 0;
        if (pontosPedidos <= 0) return;
        const divStatus = parseFloat(minhaFicha.divisores?.status) || 1;
        const alocadoAttrAntes = Math.max(0, parseFloat(minhaFicha.statusPoolAlocado?.[attrKey]) || 0);
        const reducaoBasePedida = Math.floor((pontosPedidos / divStatus) * 1000);
        const avisoDevolucaoIncompleta = reducaoBasePedida > alocadoAttrAntes
            ? `Só foi possível devolver o equivalente a ${alocadoAttrAntes.toLocaleString('pt-BR')} de base: este atributo não tem mais do que isso alocado por este pool (o resto da Base dele veio de outra fonte).`
            : null;

        updateFicha(f => {
            if (!f.statusPoolAlocado) f.statusPoolAlocado = {};
            const alocadoAttr = Math.max(0, parseFloat(f.statusPoolAlocado[attrKey]) || 0);
            const baseAtual = parseFloat(f[attrKey]?.base) || 0;
            const reducaoBase = Math.min(reducaoBasePedida, alocadoAttr, baseAtual);
            if (reducaoBase <= 0) return;
            const usar = Math.floor((reducaoBase / 1000) * divStatus);
            if (usar <= 0) return;
            if (!f[attrKey]) f[attrKey] = {};
            f[attrKey].base = baseAtual - reducaoBase;
            f.statusPoolAlocado[attrKey] = alocadoAttr - reducaoBase;
            f.statusPoolGasto = Math.max(0, (parseFloat(f.statusPoolGasto) || 0) - usar);
            f.statusPool = (parseFloat(f.statusPool) || 0) + usar;
        });
        callSave();
        if (avisoDevolucaoIncompleta) alert(avisoDevolucaoIncompleta);
    };

    const pontosAlocadosStatus = (attrKey) => {
        const divStatus = parseFloat(minhaFicha.divisores?.status) || 1;
        return Math.floor(((minhaFicha.statusPoolAlocado?.[attrKey] || 0) / 1000) * divStatus);
    };

    const totalPontosAlocadosStatus = getTotalPontosAlocados(minhaFicha);

    const distribuirPoolIgualmente = () => {
        const stats8 = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
        const divStatus = parseFloat(minhaFicha.divisores?.status) || 1;
        updateFicha(f => {
            const poolAtual = Math.max(0, parseFloat(f.statusPool) || 0);
            const porAtributo = Math.floor(poolAtual / stats8.length);
            if (porAtributo <= 0) return;
            const acrescimo = Math.floor((porAtributo / divStatus) * 1000);
            if (acrescimo <= 0) return;
            if (!f.statusPoolAlocado) f.statusPoolAlocado = {};
            stats8.forEach(attrKey => {
                if (!f[attrKey]) f[attrKey] = {};
                f[attrKey].base = (parseFloat(f[attrKey].base) || 0) + acrescimo;
                f.statusPoolAlocado[attrKey] = (parseFloat(f.statusPoolAlocado[attrKey]) || 0) + acrescimo;
            });
            const usarTotal = porAtributo * stats8.length;
            f.statusPool = poolAtual - usarTotal;
            f.statusPoolGasto = (parseFloat(f.statusPoolGasto) || 0) + usarTotal;
        });
        callSave();
    };

    const handleSalvarTudo = async () => {
        const minhaTentativa = ++tentativaSalvarRef.current;
        setEstadoSalvar('salvando');
        try {
            await (souEuMesmo ? salvarFirebaseImediato() : salvarFichaAlvoImediato(nomeFichaAtiva));
            setEstadoSalvar('salvo');
            setTimeout(() => { if (tentativaSalvarRef.current === minhaTentativa) setEstadoSalvar('idle'); }, 1500);
        } catch (err) {
            setEstadoSalvar('erro');
            setTimeout(() => { if (tentativaSalvarRef.current === minhaTentativa) setEstadoSalvar('idle'); }, 3000);
        }
    };

    const getLabel = (key, fallback) => minhaFicha.labels?.[key] !== undefined ? minhaFicha.labels[key] : fallback;
    const setLabel = (key, val) => salvar(`labels.${key}`, val);
    const fonteDiario = minhaFicha.estetica?.diarioFonte || '"Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive';
    // 📖 No Grimório o papel da ficha é a página do livro: tinta, fundo e letra do tema (o Estilo da ficha vale nos outros estilos).
    const tintaPapel = noGrimorio ? 'var(--grim-tinta)' : (localCorTinta || '#000');
    const fundoPapel = noGrimorio ? 'var(--grim-pagina)' : (localCorFundo || '#fff');
    // Papel claro (fora do Grimório): as cores feitas para fundo escuro (categorias de Domínio etc.) escurecem no CSS.
    const papelClaro = !noGrimorio && (() => { try { return luminancia(localCorFundo || '#ffffff') > 0.3; } catch { return false; } })();
    const fontePapel = noGrimorio ? "'EB Garamond', Georgia" : fonteDiario;

    const getSupremas = () => {
        const pVida = getBasePFor(minhaFicha, 'vida'); const pChakra = getBasePFor(minhaFicha, 'chakra'); const pCorpo = getBasePFor(minhaFicha, 'corpo');
        const pMana = getBasePFor(minhaFicha, 'mana'); const pAura = getBasePFor(minhaFicha, 'aura'); const pStatus = getBasePFor(minhaFicha, 'status');
        const mPV = parseFloat(minhaFicha.multiplicadorVida) || 1; const mPM = parseFloat(minhaFicha.multiplicadorMorte) || 1;
        const ascensao = parseInt(minhaFicha.ascensaoBase) || 1; const bonusAscensao = (ascensao - 1) * 100;
        
        const fatorForca = ((fatoresVitaisAtual?.mana || 1) + (fatoresVitaisAtual?.aura || 1) + (fatoresVitaisAtual?.chakra || 1) + (fatoresVitaisAtual?.corpo || 1)) / 4;
        
        return {
            pvMax: Math.floor((((pVida + pChakra + pCorpo) / 3) + bonusAscensao) * mPV) || 1,
            pmMax: Math.floor((((pMana + pAura + pStatus) / 3) + bonusAscensao) * mPM) || 1,
            forcaMax: Math.floor((((Number(minhaFicha?.mana?.base) || 0) + (Number(minhaFicha?.aura?.base) || 0) + (Number(minhaFicha?.chakra?.base) || 0) + (Number(minhaFicha?.corpo?.base) || 0)) / 4) * fatorForca) || 1
        };
    };
    const { pvMax, pmMax, forcaMax } = getSupremas();

    const handleRegenerarTudo = () => {
        if (!window.confirm('Recuperar toda a Vida, Energias, Pontos e Ações de Turno?')) return;
        updateFicha(f => {
            ['vida', 'mana', 'aura', 'chakra', 'corpo'].forEach(k => {
                let mx = safeGetMaximo(minhaFicha, k) * (fatoresVitaisAtual[k] || 1);
                let mxEstavel = safeGetMaximoSemFormas(minhaFicha, k) * (fatoresVitaisAtual[k] || 1);
                // 🩸 Vida cura até a SOMA de todas as barras (getTetoVida, core/vitals.js), não só uma.
                const teto = getTetoVida(mx, k, mxEstavel);
                f[k] = { ...f[k], atual: teto || 0 };
            });
            f.pv = { ...f.pv, atual: pvMax || 0 }; f.pm = { ...f.pm, atual: pmMax || 0 }; f.energiaForca = { ...f.energiaForca, atual: forcaMax || 0 };
            restaurarAcoes(f);
            // 🔁⏳ Descansar também devolve os usos limitados e zera as recargas (Poderes e Habilidades), como no descanso do Mapa.
            restaurarUsos(f);
            zerarRecargas(f);
            if (f.combate) { f.combate.fadigaTurnos = 0; f.combate.fadigaExtra = 0; }
        });
        callSave();
        // 🔔 Descansar encerra a luta: contadores 'cena' zeram e gatilhos fimDeLuta disparam (na ficha ativa: a minha, ou a que o Mestre edita).
        const donoDescanso = nomeFichaAtiva || meuNome;
        const fimDescanso = dispararEventoEmPersonagem(donoDescanso, { tipo: 'fimDeLuta' });
        if (fimDescanso.textos?.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${donoDescanso}: ${fimDescanso.textos.join(' · ')}` });
        if (fimDescanso.partes?.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${donoDescanso}: ${fimDescanso.partes.join(' · ')}` }); // uma parte por fonte
    };

    // 😮‍💨 FADIGA DE COMBATE: desgaste que se acumula a cada turno/grande gasto e
    // reduz o Poder Calculado do Scouter (poderGlobal acima). Guardada como
    // contagem de turnos + taxa por turno (não a % final) pra a taxa poder ser
    // ajustada a qualquer momento sem perder o histórico de turnos já passados.
    // fadigaExtra soma os pontos ganhos AUTOMATICAMENTE no Mapa (energia gasta, vida perdida,
    // Formas ativas — ver core/fadiga.js e MapaFormContext.jsx) em cima do contador manual.
    const fadigaTurnos = minhaFicha.combate?.fadigaTurnos || 0;
    const fadigaPorTurno = minhaFicha.combate?.fadigaPorTurno ?? 5;
    const fadigaExtraAtual = Math.max(0, Number(minhaFicha.combate?.fadigaExtra) || 0);
    // Arredondado só pra exibição — o cálculo real do Poder (dentro do useMemo acima) usa
    // calcularFadigaAtual sem arredondar, então a redução do Poder continua precisa.
    const fadigaAtual = Math.round(calcularFadigaAtual(minhaFicha));
    // Nível só para o visual da faixa de Fadiga (cor e brilho): calma (0), leve, media, alta.
    const nivelFadiga = fadigaAtual <= 0 ? 'calma' : fadigaAtual < 25 ? 'leve' : fadigaAtual < 50 ? 'media' : 'alta';

    const updateFadigaTurnos = (delta) => {
        updateFicha(f => {
            if (!f.combate) f.combate = {};
            f.combate.fadigaTurnos = Math.max(0, (Number(f.combate.fadigaTurnos) || 0) + delta);
        });
        callSave();
    };

    const zerarFadiga = () => {
        updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.fadigaTurnos = 0; f.combate.fadigaExtra = 0; });
        callSave();
    };

    // 😮‍💨 Explicação da Fadiga (no Grimório fica dentro de "Como funciona", recolhível).
    const textoFadiga = <span style={{ fontSize: '0.85em', opacity: 0.8, fontStyle: 'italic' }}>A cada turno (ou grande gasto) o cansaço se acumula e reduz o Poder Calculado no Scouter. No Mapa, o retorno do seu turno já soma isso sozinho — mais rápido quanto mais Energia gasta e Vida perdida você tiver, escalado pelo quanto do seu Poder está liberado (Supressão do Scouter): usando pouco Poder gera pouca Fadiga, usando 100% gera o máximo. Acima de 80% de Poder, só lutar já cansa um pouco (até 3% por turno), mesmo com Vida e Energias cheias. Formas ativas também pesam, mas cada ponto de Maestria naquela Forma (editável junto dela) reduz esse peso — 100% de Maestria numa Forma zera a Fadiga que ela gera. Overcharge de Técnicas Elementais também soma um pouco na hora, descontado pelo Domínio (página 3) do elemento usado — e um Domínio bem treinado ainda reduz a Fadiga de dano recebido daquele mesmo elemento. "Turnos Cansativos" ao lado é só um contador informativo, não gera Fadiga sozinho.{fadigaExtraAtual > 0 ? ` (+${fadigaExtraAtual.toFixed(1)}% ganhos automáticos no Mapa até agora)` : ''}</span>;

    // 🃏 Retrato com moldura: na página 1 normalmente; no estilo Grimório vai para a coluna da carta, ao lado da página.
    const blocoRetrato = (
        <>
                            {/* 🔥 AVATAR COM DUPLA CAMADA DE TINTA (MÁSCARAS OU SCREEN COM SUPORTE TOTAL AOS SLIDERS) 🔥 */}
                            <div style={{ 
                                marginTop: '20px', position: 'relative', width: '320px', height: '480px', display: 'flex', flexDirection: 'column', 
                                borderRadius: '8px', 
                                border: minhaFicha.avatar?.base ? 'none' : '2px dashed currentColor',
                                boxShadow: minhaFicha.avatar?.base ? '8px 8px 0px rgba(0,0,0,0.4)' : 'none',
                                isolation: 'isolate'
                            }}>
                                {uploadingImg ? (
                                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', color: '#fff', fontWeight: 'bold', zIndex: 20 }}>✍️ Forjando...</div>
                                ) : minhaFicha.avatar?.base ? (
                                    <>
                                        <img src={minhaFicha.avatar.base} alt="Avatar" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', zIndex: 1, borderRadius: '8px', ...recorteDaFotoPelaMoldura(localMolduraAvatar, localModoMoldura, localFotoNaMoldura && molduraTemJanelaDaFoto !== false) }} />
                                        
                                        {localMolduraAvatar && (
                                            <div style={{ position: 'absolute', top: '-3.5%', left: '-3%', width: '106%', height: '107%', zIndex: 2, pointerEvents: 'none', mixBlendMode: localModoMoldura, isolation: 'isolate' }}>
                                                {/* Recolorida: a borda prata da moldura original não aparece nem 1px fora das camadas (ficava uma linha clara à direita) */}
                                                <img src={localMolduraAvatar} alt="Moldura" className={cartaRecolorida ? 'carta-base-recortada' : undefined} style={{ width: '100%', height: '100%', objectFit: 'fill', position: 'absolute', top: 0, left: 0, filter: 'contrast(1.2) saturate(1.2)' }} />
                                                {cartaRecolorida && <CamadasCarta carta={localCarta} />}
                                                
                                                {localCorMoldura !== '#ffffff' && !cartaRecolorida && (
                                                    <>
                                                        {localModoMoldura === 'normal' ? (
                                                            <>
                                                                <div style={{ position: 'absolute', inset: 0, backgroundColor: localCorMoldura, mixBlendMode: 'multiply', opacity: localMolduraOpMultiply, WebkitMaskImage: `url('${localMolduraAvatar}')`, WebkitMaskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskImage: `url('${localMolduraAvatar}')`, maskSize: '100% 100%', maskRepeat: 'no-repeat' }} />
                                                                <div style={{ position: 'absolute', inset: 0, backgroundColor: localCorMoldura, mixBlendMode: 'color', opacity: localMolduraOpColor, WebkitMaskImage: `url('${localMolduraAvatar}')`, WebkitMaskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskImage: `url('${localMolduraAvatar}')`, maskSize: '100% 100%', maskRepeat: 'no-repeat' }} />
                                                                <div style={{ position: 'absolute', inset: 0, backgroundColor: localCorMoldura, mixBlendMode: 'overlay', opacity: localMolduraOpOverlay, WebkitMaskImage: `url('${localMolduraAvatar}')`, WebkitMaskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskImage: `url('${localMolduraAvatar}')`, maskSize: '100% 100%', maskRepeat: 'no-repeat' }} />
                                                            </>
                                                        ) : (
                                                            <>
                                                                <div style={{ position: 'absolute', inset: 0, backgroundColor: localCorMoldura, mixBlendMode: 'multiply', opacity: localMolduraOpMultiply }} />
                                                                <div style={{ position: 'absolute', inset: 0, backgroundColor: localCorMoldura, mixBlendMode: 'color', opacity: localMolduraOpColor }} />
                                                                <div style={{ position: 'absolute', inset: 0, backgroundColor: localCorMoldura, mixBlendMode: 'overlay', opacity: localMolduraOpOverlay }} />
                                                            </>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        {/* 🔥 SÍMBOLO DA CLASSE ALINHADO (DEFAULT -45PX) E COM SLIDER DE CONTROLO 🔥 */}
                                        {(classeInfo || localIconeClasse) && (
                                            <div style={{ position: 'absolute', bottom: `${localIconeOffsetY}px`, left: '50%', transform: 'translateX(-50%)', zIndex: 3, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', width: `${localIconeTamanho}px`, height: `${localIconeTamanho}px` }}>
                                                {iconeFinal ? (
                                                    <div style={{ position: 'relative', width: '100%', height: '100%', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))', isolation: 'isolate' }}>
                                                        <img src={iconeFinal} alt="Classe" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
                                                        
                                                        {localCorMoldura !== '#ffffff' && (
                                                            <>
                                                                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: localCorMoldura, mixBlendMode: 'multiply', opacity: localMolduraOpMultiply, WebkitMaskImage: `url("${iconeFinal}")`, WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskImage: `url("${iconeFinal}")`, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center' }} />
                                                                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: localCorMoldura, mixBlendMode: 'color', opacity: localMolduraOpColor, WebkitMaskImage: `url("${iconeFinal}")`, WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskImage: `url("${iconeFinal}")`, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center' }} />
                                                                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: localCorMoldura, mixBlendMode: 'overlay', opacity: localMolduraOpOverlay, WebkitMaskImage: `url("${iconeFinal}")`, WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskImage: `url("${iconeFinal}")`, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center' }} />
                                                            </>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div style={{ width: `${Math.round(localIconeTamanho * 0.71)}px`, height: `${Math.round(localIconeTamanho * 0.71)}px`, background: glowColor, transform: 'rotate(45deg)', border: '2px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.8)' }}>
                                                        <span style={{ transform: 'rotate(-45deg)', fontSize: '1.5em', textShadow: '0 2px 4px rgba(0,0,0,0.5)', color: '#fff' }}>{classeInfo?.icone || '👤'}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        
                                        <label style={{ cursor: 'pointer', position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 10 }}>
                                            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                                        </label>
                                    </>
                                ) : (
                                    <label style={{ cursor: 'pointer', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'currentColor', opacity: 0.7, background: 'rgba(255,255,255,0.1)' }}>
                                        Colar Fotografia Aqui 📸
                                        <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                                    </label>
                                )}
                            </div>
                            {minhaFicha.avatar?.base && <button onClick={() => {if(window.confirm('Apagar?')) { updateFicha(f => {f.avatar.base = ""}); callSave(); } }} style={{ background: 'transparent', border: '1px dashed #ff003c', color: '#ff003c', marginTop: '10px', padding: '5px 15px', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold', fontFamily: 'inherit', width: 'fit-content' }}>🗑️ Remover Foto</button>}
        </>
    );

    const paginaFicha = (
        <div className={`ficha-diario${noGrimorio ? ' ficha-grimorio' : ''}${papelClaro ? ' ficha-papel--claro' : ''}`} style={{
            width: '95%', maxWidth: '1200px', margin: '0 auto', minHeight: '100%', height: 'auto',
            backgroundColor: localCorFundo, color: localCorTexto, fontFamily: fonteDiario,
            padding: '40px 40px 80px 40px', borderRadius: '12px', position: 'relative', transition: 'background 0.3s ease, color 0.3s ease',
            boxShadow: 'inset 0 0 40px rgba(0,0,0,0.1), 0 10px 30px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column',
            overflow: 'visible',
            ...(noGrimorio ? varsLivro : {})
        }}>
            {localBgImg && (
                <div className="ficha-fundo-img" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none', borderRadius: '12px', overflow: 'hidden', mixBlendMode: localModoFundo, isolation: 'isolate' }}>
                    <img src={localBgImg} alt="Fundo" style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', top: 0, left: 0, filter: localModoFundo !== 'normal' ? 'contrast(1.2) saturate(1.2)' : 'none' }} />
                    <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: localCorFundoTint, mixBlendMode: 'color', opacity: 0.85 }} />
                    <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: localCorFundoTint, mixBlendMode: 'multiply', opacity: 0.5 }} />
                </div>
            )}

            <style>{`
                .swoop-container { transform-style: preserve-3d; z-index: 1; position: relative; }
                @keyframes pageSwoopNext { 0% { transform: perspective(1500px) rotateY(-15deg) translateX(30px) scale(0.98); opacity: 0; } 100% { transform: perspective(1500px) rotateY(0deg) translateX(0) scale(1); opacity: 1; } }
                @keyframes pageSwoopPrev { 0% { transform: perspective(1500px) rotateY(15deg) translateX(-30px) scale(0.98); opacity: 0; } 100% { transform: perspective(1500px) rotateY(0deg) translateX(0) scale(1); opacity: 1; } }
                .page-swoop-next { animation: pageSwoopNext 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) forwards; }
                .page-swoop-prev { animation: pageSwoopPrev 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) forwards; }

                .ficha-papel { --tinta: ${tintaPapel}; --fundo: ${fundoPapel}; color: var(--tinta) !important; }
                .ficha-papel * { font-family: ${fontePapel}, 'Courier New', serif !important; text-shadow: none !important; box-shadow: none !important; }
                .ficha-papel .def-box, .ficha-papel [style*="background: rgba"] { background: transparent !important; border: 2px solid var(--tinta) !important; border-radius: 2px 255px 3px 25px / 255px 5px 225px 3px !important; position: relative; }
                .ficha-papel .def-box::before, .ficha-papel [style*="background: rgba"]::before { content: ''; position: absolute; top:0; left:0; right:0; bottom:0; background: var(--tinta); opacity: 0.03; pointer-events: none; border-radius: inherit; }
                .ficha-papel h2, .ficha-papel h3, .ficha-papel h4 { color: var(--tinta) !important; display: inline-block; }
                .ficha-papel button { background: transparent !important; border: 2px dashed var(--tinta) !important; border-radius: 255px 15px 225px 15px / 15px 225px 15px 255px !important; color: var(--tinta) !important; font-weight: bold !important; text-transform: uppercase !important; transition: all 0.2s ease !important; }
                .ficha-papel button:hover { background: var(--tinta) !important; color: var(--fundo) !important; border-style: solid !important; transform: scale(1.02) rotate(-1deg) !important; }
                .ficha-papel input, .ficha-papel textarea, .ficha-papel select { background: rgba(0,0,0,0.03) !important; border: none !important; border-bottom: 2px dotted var(--tinta) !important; color: var(--tinta) !important; border-radius: 0 !important; outline: none !important; }
                .ficha-papel input:focus, .ficha-papel textarea:focus { background: rgba(0,0,0,0.06) !important; border-bottom: 2px solid var(--tinta) !important; }
                .ficha-diario .combate-ficha-folhear { display: none !important; }
                .ficha-papel input::placeholder, .ficha-papel textarea::placeholder { color: var(--tinta) !important; opacity: 0.5 !important; font-style: italic !important; }
                ${noGrimorio ? CSS_PAPEL_GRIMORIO : ''}
            `}</style>

            <div className="ficha-botoes-topo" style={{ position: 'absolute', top: '-25px', right: '30px', zIndex: 20, display: 'flex', gap: '15px' }}>
                <div style={{ position: 'relative' }}>
                    <button onClick={handleSalvarTudo} disabled={estadoSalvar === 'salvando'} style={{ background: estadoSalvar === 'erro' ? '#e57373' : estadoSalvar === 'salvo' ? '#a5d6a7' : estadoSalvar === 'salvando' ? '#ffd54f' : '#4caf50', color: '#fff', border: '1px solid #333', borderBottom: '3px solid #222', padding: '10px 20px', fontFamily: 'inherit', fontWeight: 'bold', fontSize: '1.1em', cursor: estadoSalvar === 'salvando' ? 'default' : 'pointer', borderRadius: '4px', boxShadow: '2px 4px 8px rgba(0,0,0,0.4)', transform: 'rotate(1deg)' }}>
                        {estadoSalvar === 'salvando' ? '⏳ Guardando...' : estadoSalvar === 'salvo' ? '✅ Guardado!' : estadoSalvar === 'erro' ? '⚠️ Erro ao Guardar!' : '💾 Guardar Ficha'}
                    </button>
                </div>
                <div style={{ position: 'relative' }}>
                    <button onClick={() => setModalEstilo(!modalEstilo)} style={{ background: '#ff94c2', color: '#000', border: '1px solid #333', borderBottom: '3px solid #222', padding: '10px 20px', fontFamily: 'inherit', fontWeight: 'bold', fontSize: '1.1em', cursor: 'pointer', borderRadius: '4px', boxShadow: '2px 4px 8px rgba(0,0,0,0.4)', transform: 'rotate(-2deg)' }}>🎨 Estilo</button>
                    {modalEstilo && (
                        <div className="fade-in ficha-modal-estilo" style={{ position: 'absolute', top: '55px', right: '0', background: '#ffe4f0', padding: '15px', border: '1px solid #ccc', boxShadow: '5px 5px 15px rgba(0,0,0,0.3)', width: '320px', zIndex: 20, borderRadius: '6px', color: '#000', maxHeight: '75vh', overflowY: 'auto' }}>
                            <p className="ficha-modal-dica">{noGrimorio
                                ? '📖 No estilo Grimório, a cor do texto, o papel, a imagem de fundo e a tinta dos radares seguem o livro (voltam a valer nos outros estilos). As cores da carta e das barras ficam no painel Aparência, embaixo do Sumário.'
                                : '🎨 As cores da carta e das barras ficam no painel Aparência, embaixo do Sumário.'}</p>
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>Cor do Texto da Ficha:</label>
                            <input type="color" value={localCorTexto} onChange={(e) => handleStyleChange('corTexto', e.target.value)} style={{ width: '100%', height: '40px', border: 'none', cursor: 'pointer', marginBottom: '15px', background: 'transparent' }} />
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>Cor do Papel (Fundo Base):</label>
                            <input type="color" value={localCorFundo} onChange={(e) => handleStyleChange('diarioCor', e.target.value)} style={{ width: '100%', height: '40px', border: 'none', cursor: 'pointer', marginBottom: '15px', background: 'transparent' }} />
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>🖼️ Imagem de Fundo (URL):</label>
                            <div style={{ display: 'flex', gap: '5px', marginBottom: '5px' }}>
                                <input type="text" value={localBgImg} onChange={(e) => handleStyleChange('bgImg', e.target.value)} placeholder="Cole o Link aqui..." style={{ flex: 1, padding: '8px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', color: 'inherit' }} />
                                <button onClick={() => handleStyleChange('bgImg', '')} style={{ background: 'rgba(255,0,0,0.1)', border: '1px solid red', color: 'red', cursor: 'pointer', padding: '0 8px', fontWeight: 'bold', borderRadius: '4px' }} title="Remover Imagem">✖</button>
                                <label style={{ background: 'rgba(0,0,0,0.1)', border: '1px solid rgba(0,0,0,0.2)', padding: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }} title="Fazer upload de Fundo">
                                    📁<input type="file" accept="image/*" onChange={handleBgUpload} style={{ display: 'none' }} />
                                </label>
                            </div>
                            <select value={localModoFundo} onChange={(e) => handleStyleChange('modoFundo', e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', fontFamily: 'inherit', marginBottom: '5px' }}>
                                <option value="normal">Fundo Normal</option>
                                <option value="screen">Apagar Preto (Screen)</option>
                                <option value="multiply">Apagar Branco (Multiply)</option>
                            </select>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9em', marginBottom: '15px', color: '#555', fontWeight: 'bold' }}>
                                <span>Tingir Fundo:</span>
                                <input type="color" value={localCorFundoTint} onChange={(e) => handleStyleChange('corFundoTint', e.target.value)} style={{ width: '40px', height: '25px', border: 'none', cursor: 'pointer', background: 'transparent' }} />
                            </label>
                            <hr style={{ border: '1px dashed #ccc', margin: '15px 0' }}/>
                            
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>✨ Moldura do Personagem:</label>
                            <div style={{ display: 'flex', gap: '5px', marginBottom: '5px' }}>
                                <input type="text" value={localMolduraAvatar} onChange={(e) => handleStyleChange('molduraAvatar', e.target.value)} placeholder="Cole o Link da moldura..." style={{ flex: 1, padding: '8px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', color: 'inherit' }} />
                                <button onClick={() => handleStyleChange('molduraAvatar', '')} style={{ background: 'rgba(255,0,0,0.1)', border: '1px solid red', color: 'red', cursor: 'pointer', padding: '0 8px', fontWeight: 'bold', borderRadius: '4px' }} title="Remover Moldura">✖</button>
                                <label style={{ background: 'rgba(0,0,0,0.1)', border: '1px solid rgba(0,0,0,0.2)', padding: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }} title="Upload de Moldura">
                                    📁<input type="file" accept="image/*" onChange={handleMolduraUpload} style={{ display: 'none' }} />
                                </label>
                            </div>
                            {/* Molduras que vêm com o site: um clique, sem subir arquivo (janela transparente → modo PNG e foto dentro). */}
                            <div className="galeria-molduras" role="group" aria-label="Molduras prontas">
                                {MOLDURAS_DO_SITE.map(m => (
                                    <button key={m.id} type="button" title={m.nome} aria-pressed={localMolduraAvatar === m.url}
                                        className={`galeria-moldura-botao${localMolduraAvatar === m.url ? ' ativa' : ''}`}
                                        onClick={() => { handleStyleChange('molduraAvatar', m.url); handleStyleChange('modoMoldura', 'normal'); handleStyleChange('fotoNaMoldura', true); }}>
                                        <img src={m.url} alt="" />
                                        <span>{m.nome}</span>
                                    </button>
                                ))}
                            </div>
                            <select value={localModoMoldura} onChange={(e) => handleStyleChange('modoMoldura', e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', fontFamily: 'inherit', marginBottom: '10px' }}>
                                <option value="screen">Fundo Preto (Magia Screen)</option>
                                <option value="multiply">Fundo Branco (Magia Multiply)</option>
                                <option value="normal">Nenhum / Imagem PNG Transparente</option>
                            </select>
                            {localModoMoldura === 'normal' && (
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85em', color: '#555', marginBottom: '10px', fontWeight: 'bold' }} title="A foto só aparece pela janela transparente da moldura e nunca passa por cima da arte dela. Desmarque se a sua moldura não tem janela transparente.">
                                    <input type="checkbox" checked={localFotoNaMoldura} onChange={(e) => handleStyleChange('fotoNaMoldura', e.target.checked)} />
                                    <span>🖼️ Foto dentro da moldura (recortar pela janela)</span>
                                </label>
                            )}
                            
                            {/* 🔥 NOVA PALETA PREMIUM NAS BORDAS 🔥 */}
                            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9em', color: '#555', marginTop: '10px', fontWeight: 'bold' }}>
                                <span>{cartaRecolorida ? 'Tingir Ícone:' : 'Tingir Moldura & Ícone:'}</span>
                                <input type="color" value={localCorMoldura} onChange={(e) => handleStyleChange('corMoldura', e.target.value)} style={{ width: '40px', height: '25px', border: 'none', cursor: 'pointer', background: 'transparent' }} title="Tinge o dourado/metálico da moldura!" />
                            </label>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '15px', marginTop: '5px' }}>
                                {PALETA_PREMIUM.map(p => (
                                    <div key={`moldura-${p.cor}`} {...propsDeBotao(() => handleStyleChange('corMoldura', p.cor), `Cor da moldura ${p.nome || p.cor}`)} style={{ width: '24px', height: '24px', backgroundColor: p.cor, border: localCorMoldura === p.cor ? '2px solid #000' : '1px solid rgba(0,0,0,0.5)', cursor: 'pointer', borderRadius: '50%', boxShadow: `0 0 8px ${p.cor}80` }} title={`Pintar de ${p.nome}`} />
                                ))}
                            </div>

                            {/* 🔥 NOVOS REGULADORES DE PINTURA E BRILHO DA MOLDURA 🔥 (a carta repintada usa as próprias cores, acima) */}
                            {!cartaRecolorida && (
                            <div style={{ background: 'rgba(0,0,0,0.05)', border: '1px solid rgba(0,0,0,0.1)', padding: '10px', borderRadius: '6px', marginBottom: '15px' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.85em', color: '#555', fontWeight: 'bold' }}>
                                    <span>🎨 Intensidade da Cor:</span>
                                    <input type="range" min="0" max="100" value={localMolduraOpColor * 100} onChange={(e) => handleStyleChange('molduraOpColor', parseInt(e.target.value) / 100)} style={{ flex: 1, accentColor: localCorMoldura !== '#ffffff' ? localCorMoldura : '#000', cursor: 'pointer' }} />
                                    <span style={{ width: '35px', textAlign: 'right' }}>{Math.round(localMolduraOpColor * 100)}%</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.85em', color: '#555', marginTop: '5px', fontWeight: 'bold' }}>
                                    <span>🌑 Escurecimento (Sombra):</span>
                                    <input type="range" min="0" max="100" value={localMolduraOpMultiply * 100} onChange={(e) => handleStyleChange('molduraOpMultiply', parseInt(e.target.value) / 100)} style={{ flex: 1, accentColor: localCorMoldura !== '#ffffff' ? localCorMoldura : '#000', cursor: 'pointer' }} />
                                    <span style={{ width: '35px', textAlign: 'right' }}>{Math.round(localMolduraOpMultiply * 100)}%</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.85em', color: '#555', marginTop: '5px', fontWeight: 'bold' }}>
                                    <span>✨ Brilho Metálico (Luz):</span>
                                    <input type="range" min="0" max="100" value={localMolduraOpOverlay * 100} onChange={(e) => handleStyleChange('molduraOpOverlay', parseInt(e.target.value) / 100)} style={{ flex: 1, accentColor: localCorMoldura !== '#ffffff' ? localCorMoldura : '#000', cursor: 'pointer' }} />
                                    <span style={{ width: '35px', textAlign: 'right' }}>{Math.round(localMolduraOpOverlay * 100)}%</span>
                                </label>
                            </div>
                            )}
                            
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>🔷 Ícone da Classe Manual (Opcional):</label>
                            <div style={{ display: 'flex', gap: '5px', marginBottom: '10px' }}>
                                <input type="text" value={localIconeClasse} onChange={(e) => handleStyleChange('iconeClasse', e.target.value)} placeholder="Link do Ícone..." style={{ flex: 1, padding: '8px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', color: 'inherit' }} />
                                <button onClick={() => handleStyleChange('iconeClasse', '')} style={{ background: 'rgba(255,0,0,0.1)', border: '1px solid red', color: 'red', cursor: 'pointer', padding: '0 8px', fontWeight: 'bold', borderRadius: '4px' }} title="Remover Ícone">✖</button>
                                <label style={{ background: 'rgba(0,0,0,0.1)', border: '1px solid rgba(0,0,0,0.2)', padding: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }} title="Upload do Ícone">
                                    📁<input type="file" accept="image/*" onChange={handleIconeUpload} style={{ display: 'none' }} />
                                </label>
                            </div>

                            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9em', color: '#555', marginBottom: '15px', fontWeight: 'bold' }}>
                                <span>↕️ Ajuste Vertical do Ícone:</span>
                                <input type="range" min="-100" max="50" value={localIconeOffsetY} onChange={(e) => handleStyleChange('iconeOffsetY', parseInt(e.target.value))} style={{ flex: 1, accentColor: localCorMoldura !== '#ffffff' ? localCorMoldura : '#000', cursor: 'pointer' }} />
                                <span style={{ width: '40px', textAlign: 'right' }}>{localIconeOffsetY}px</span>
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9em', color: '#555', marginBottom: '15px', fontWeight: 'bold' }}>
                                <span>📏 Tamanho do Ícone:</span>
                                <input type="range" min="30" max="160" value={localIconeTamanho} onChange={(e) => handleStyleChange('iconeTamanho', parseInt(e.target.value))} style={{ flex: 1, accentColor: localCorMoldura !== '#ffffff' ? localCorMoldura : '#000', cursor: 'pointer' }} />
                                <span style={{ width: '40px', textAlign: 'right' }}>{localIconeTamanho}px</span>
                            </label>

                            <hr style={{ border: '1px dashed #ccc', margin: '15px 0' }}/>
                            
                            {/* 🔥 NOVA PALETA PREMIUM NA TINTA DO RADAR 🔥 */}
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>Cor da Tinta (Radar/Textos):</label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                                <input type="color" value={localCorTinta} onChange={(e) => handleStyleChange('corTintaRadar', e.target.value)} style={{ width: '40px', height: '25px', border: 'none', cursor: 'pointer', background: 'transparent' }} />
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    {PALETA_PREMIUM.map(p => (
                                        <div key={`tinta-${p.cor}`} {...propsDeBotao(() => handleStyleChange('corTintaRadar', p.cor), `Cor do radar ${p.nome || p.cor}`)} style={{ width: '18px', height: '18px', backgroundColor: p.cor, border: localCorTinta === p.cor ? '2px solid #000' : '1px solid rgba(0,0,0,0.5)', cursor: 'pointer', borderRadius: '50%' }} title={`Tinta ${p.nome}`} />
                                    ))}
                                </div>
                            </div>
                            
                            <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px', fontWeight: 'bold' }}>Fonte da Letra:</label>
                            <select value={fonteDiario} onChange={(e) => { salvar('estetica.diarioFonte', e.target.value); callSave(); }} style={{ width: '100%', padding: '8px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', fontFamily: 'inherit' }}>
                                <option value='"Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive'>✏️ Escrito à Mão</option>
                                <option value="'Courier New', Courier, monospace">🖨️ Máquina de Escrever</option>
                                <option value="'Times New Roman', Times, serif">📖 Grimório Clássico</option>
                            </select>
                        </div>
                    )}
                </div>
            </div>

            {/* 📖 Estilo Grimório: cabeçalho corrido do livro e os adornos da moldura (estrelas e losango nas cores da carta). */}
            {noGrimorio && (
                <>
                    <div className="grim-livro-estrelas" aria-hidden="true">{'★★★★★'}</div>
                    <div className="grim-livro-losango" aria-hidden="true" />
                    <div className="grim-cabecalho-livro">
                        <span>Grimório de {minhaFicha.bio?.apelido || nomeFichaAtiva}</span>
                        <span>{PAGINAS_FICHA[paginaAtual - 1]?.numeral} · {PAGINAS_FICHA[paginaAtual - 1]?.nome}</span>
                    </div>
                </>
            )}

            <div key={paginaAtual} className={noGrimorio ? 'swoop-container' : `swoop-container ${animDirection === 'next' ? 'page-swoop-next' : 'page-swoop-prev'}`} style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: '40px', paddingBottom: '30px' }}>
                
                {paginaAtual === 1 && (
                    <>
                        <div className="ficha-diario-coluna" style={{ flex: '1 1 450px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            <div className="ficha-diario-nome-linha" style={{ display: 'flex', alignItems: 'baseline', borderBottom: '2px solid currentColor', paddingBottom: '5px', marginBottom: '10px', width: 'fit-content' }}>
                                <span style={{ fontSize: '3.5em', fontStyle: 'italic', fontWeight: 'bold', margin: 0 }}>/</span>
                                <CampoMagico valor={minhaFicha.bio?.apelido !== undefined ? minhaFicha.bio.apelido : nomeFichaAtiva} onChange={(v) => salvar('bio.apelido', v)} placeholder="Nome" className="ficha-diario-nome" styleExtra={{ fontSize: '3.5em', fontStyle: 'italic', fontWeight: 'bold', minWidth: '300px', width: 'auto', borderBottom: 'none' }} />
                                <span style={{ fontSize: '3.5em', fontStyle: 'italic', fontWeight: 'bold', margin: 0 }}>©</span>
                            </div>
                            <h2 className="ficha-diario-titulo" style={{ fontSize: '2.2em', fontStyle: 'italic', fontWeight: 'bold', margin: '0 0 20px 0', display: 'flex', alignItems: 'center' }}>
                                <LabelMagico valor={getLabel('tituloLv', '- Limite quebrado - LV')} onChange={(v) => setLabel('tituloLv', v)} />
                                <CampoMagico valor={minhaFicha.bio?.nivel} onChange={(v) => salvar('bio.nivel', v)} styleExtra={{ width: '60px', borderBottom: 'none', marginLeft: '10px' }} isNumber={true} type="number" />
                            </h2>

                            {/* 🌟 SCOUTER HOLOGRÁFICO BLINDADO 🌟 */}
                            <div className="ficha-scouter" style={{
                                marginTop: '15px', marginBottom: '25px', padding: '25px 30px',
                                background: 'rgba(15, 15, 20, 0.75)',
                                backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
                                border: '1px solid rgba(255, 255, 255, 0.1)', borderTop: '1px solid rgba(255, 255, 255, 0.25)', borderLeft: `4px solid ${temaScouter.cor}`,
                                borderRadius: '6px 12px 12px 6px',
                                boxShadow: `0 15px 35px rgba(0,0,0,0.6), inset -5px -5px 20px rgba(0,0,0,0.8), inset 0 0 40px ${temaScouter.cor}1a`,
                                display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden'
                            }}>
                                <div className="ficha-scouter-brilho" style={{ position: 'absolute', bottom: '-40%', right: '-10%', width: '300px', height: '300px', background: `radial-gradient(circle, ${temaScouter.cor}22 0%, transparent 70%)`, borderRadius: '50%', pointerEvents: 'none', animation: `pulse-aura ${temaScouter.pulse} ease-in-out infinite` }} />

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 1, position: 'relative' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                                            <div style={{ width: '8px', height: '8px', background: temaScouter.cor, borderRadius: '50%', boxShadow: `0 0 10px ${temaScouter.cor}, 0 0 20px ${temaScouter.cor}` }} />
                                            <span style={{ color: '#fff', opacity: 0.8, fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '4px' }}>
                                                {temaScouter.nome}
                                            </span>
                                        </div>
                                        
                                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '15px' }}>
                                            <span className="ficha-scouter-valor" style={{
                                                fontSize: '3.2em', fontWeight: '900', letterSpacing: '-1px',
                                                color: '#ffffff',
                                                textShadow: `0 0 10px ${temaScouter.glow}, 0 0 20px ${temaScouter.glow}, 0 0 40px ${temaScouter.glow}`
                                            }}>
                                                {formatarPoderCosmico(isNaN(poderGlobal) ? 0 : poderGlobal)}
                                            </span>
                                            <span style={{ fontSize: '0.5em', color: '#fff', opacity: 0.6, fontWeight: 'bold', letterSpacing: '1px' }}>
                                                {Number(isNaN(poderGlobal) ? 0 : poderGlobal).toExponential(2).replace('+', '').toUpperCase()}
                                            </span>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingLeft: '20px' }}>
                                        <span style={{ color: '#fff', opacity: 0.6, fontSize: '0.65em', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '3px', marginBottom: '8px' }}>Grau Vital</span>
                                        <div className="ficha-scouter-grau" style={{
                                            fontSize: '2.5em', fontWeight: '900', color: temaScouter.cor,
                                            background: 'rgba(0,0,0,0.6)',
                                            padding: '8px 25px', borderRadius: '8px',
                                            border: `1px solid ${temaScouter.cor}55`,
                                            boxShadow: `inset 0 0 15px ${temaScouter.cor}33, 0 5px 15px rgba(0,0,0,0.5)`,
                                            lineHeight: '1', textShadow: `0 0 10px ${temaScouter.cor}`
                                        }}>
                                            V{isNaN(vitalidadeGlobal) ? 0 : vitalidadeGlobal}
                                        </div>
                                    </div>
                                </div>

                                <div className="ficha-scouter-restringir" style={{ marginTop: '20px', display: 'flex', alignItems: 'center', gap: '15px', position: 'relative', zIndex: 1, borderTop: `1px solid rgba(255,255,255,0.05)`, paddingTop: '15px' }}>
                                    <span title="Restringir o Poder: quanto do seu Poder Calculado você está USANDO (de 0% a 100%). Menos Poder em uso = menos Fadiga (ou 'pegar leve' com o adversário). Não esconde nada de ninguém. É uma AÇÃO LIVRE: dá pra mudar a qualquer momento, até fora do seu turno, sem gastar nada." style={{ color: '#fff', opacity: 0.7, fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase' }}>Restringir Poder:</span>
                                    <input 
                                        type="range" min={Math.min(limiteSupressao, 100)} max="100" step="0.1" value={supressao > 100 ? 100 : supressao}
                                        onChange={e => { salvar('supressaoPoder', e.target.value); }}
                                        style={{ flex: 1, accentColor: temaScouter.cor, cursor: 'pointer', filter: `drop-shadow(0 0 5px ${temaScouter.cor})` }}
                                    />
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <input 
                                            type="number" min={limiteSupressao} max="100" step="any" value={supressao}
                                            onChange={e => {
                                                let val = Number(e.target.value);
                                                if (isNaN(val)) val = limiteSupressao;
                                                if (val < limiteSupressao) val = limiteSupressao;
                                                salvar('supressaoPoder', val);
                                            }}
                                            style={{ width: '80px', background: 'rgba(0,0,0,0.5)', color: temaScouter.cor, border: `1px solid ${temaScouter.cor}`, padding: '4px', borderRadius: '4px', textAlign: 'center', fontWeight: 'bold', outline: 'none' }}
                                        />
                                        <span style={{ color: temaScouter.cor, fontWeight: 'bold', fontSize: '1.1em' }}>%</span>
                                    </div>
                                </div>

                                {tetoOcultacaoPoder > 0 && (
                                    <div className="ocultacao-poder-box">
                                        <span className="ocultacao-poder-rotulo" title="Esconder a sua presença: o Poder continua todo lá (você luta com ele inteiro), mas os outros não conseguem senti-lo. Eles só veem uma estimativa; com 100% fica totalmente oculto (a não ser pra quem tem Percepção de Poder). O Mestre sempre vê o valor exato.">🕶️ Ocultar Presença:</span>
                                        <input
                                            type="range" min="0" max={tetoOcultacaoPoder} step="1" value={ocultacaoPoderAtual}
                                            onChange={e => { salvar('ocultacaoPoder', Number(e.target.value)); }}
                                            aria-label="Ocultação de Poder"
                                        />
                                        <input
                                            type="number" min="0" max={tetoOcultacaoPoder} step="1" value={ocultacaoPoderAtual}
                                            onChange={e => {
                                                let val = Number(e.target.value);
                                                if (isNaN(val)) val = 0;
                                                salvar('ocultacaoPoder', Math.min(tetoOcultacaoPoder, Math.max(0, val)));
                                            }}
                                            className="ocultacao-poder-num"
                                        />
                                        <span className="ocultacao-poder-pct">%</span>
                                    </div>
                                )}

                                {(ganhoPermanentePoder > 0 || fatorGanhoComposto !== 1 || isMestre) && (
                                    <div className="ganho-permanente-linha" data-testid="ganho-permanente-poder">
                                        <span title="Soma acumulada por gatilhos (ex.: Ego Superior, Verg Avesta). Entra no Poder Calculado como um multiplicador somado aos demais (1 + soma); 1 = +100%.">🏆 Ganhos permanentes: +{Number(ganhoPermanentePoder.toFixed(6)).toLocaleString('pt-BR', { maximumFractionDigits: 6 })}{ganhoPermanentePoder > 0 ? ` (+${Number((ganhoPermanentePoder * 100).toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%)` : ''}</span>
                                        {fatorGanhoComposto !== 1 && <span title="Fator composto por gatilhos em modo Multiplicar: multiplica o Poder Calculado.">×{Number(fatorGanhoComposto.toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</span>}
                                        {/* 🏆 Detalhamento por fonte (core/ganhosFonte.js): o total acima é a soma; aqui se vê de onde veio cada parte. */}
                                        {(ganhoPermanentePoder > 0 || fatorGanhoComposto !== 1) && (
                                            <div className="ganho-fontes" data-testid="ganho-fontes">
                                                {FONTES_GANHO.map(f => (detalheGanhos.fontes[f] > 0 || (f === 'gatilhos' && fatorGanhoComposto !== 1)) && (
                                                    <span key={f} className="ganho-fonte" data-testid={`ganho-fonte-${f}`}>
                                                        {ROTULO_FONTE[f]} +{fmtGanhoPct(detalheGanhos.fontes[f])}%{f === 'gatilhos' && fatorGanhoComposto !== 1 ? ` (fator ×${Number(fatorGanhoComposto.toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })})` : ''}
                                                        {isMestre && detalheGanhos.fontes[f] > 0 && (
                                                            <button type="button" className="ganho-fonte-remover" aria-label={`Remover ganho de ${ROTULO_FONTE[f]}`} onClick={() => removerFonteDoGanho(f)}>Remover ganho de {ROTULO_FONTE[f]}</button>
                                                        )}
                                                    </span>
                                                ))}
                                                {detalheGanhos.excede && <span className="ganho-fonte ganho-fonte-aviso" data-testid="ganho-fontes-aviso" role="note">total editado manualmente abaixo da soma das fontes</span>}
                                                {detalheGanhos.outros > 0 && <span className="ganho-fonte" data-testid="ganho-fonte-outros">{ROTULO_FONTE.outros} +{fmtGanhoPct(detalheGanhos.outros)}%</span>}
                                            </div>
                                        )}
                                        {historicoGanhos.length > 0 && (
                                            <details className="ganho-historico" data-testid="ganho-historico">
                                                <summary>Histórico</summary>
                                                <ul>
                                                    {[...historicoGanhos].reverse().map((r, i) => (
                                                        <li key={`${r.ts}-${i}`}>{Number.isFinite(Number(r.ts)) && !Number.isNaN(new Date(r.ts).getTime()) ? new Date(r.ts).toLocaleString('pt-BR') : '—'} · {ROTULO_FONTE[r.fonte] || r.fonte} · {r.decisao === 'removido' ? '−' : '+'}{fmtGanhoPct(r.pct / 100)}% · {r.decisao}{r.cena ? ` · ${r.cena}` : ''}{r.rodada ? ` (rodada ${r.rodada})` : ''}{r.nota ? ` · ${r.nota}` : ''}</li>
                                                    ))}
                                                </ul>
                                            </details>
                                        )}
                                        {isMestre && (
                                            <>
                                                <input type="number" min="0" step="any" aria-label="Ganhos permanentes de Poder (Mestre)" key={ganhoPermanentePoder} defaultValue={ganhoPermanentePoder} onBlur={e => { const v = parseFloat(e.target.value); const novo = Number.isFinite(v) && v > 0 ? Math.min(v, 1e9) : 0; if (novo !== ganhoPermanentePoder) salvar('ganhosPermanentes.poderCalculado', novo); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                                                <input type="number" min={FATOR_PODER_MIN} max={FATOR_PODER_MAX} step="any" aria-label="Fator composto de Poder (Mestre)" key={`fp${fatorGanhoComposto}`} defaultValue={fatorGanhoComposto} onBlur={e => { const v = parseFloat(e.target.value); const novo = Number.isFinite(v) && v > 0 ? Math.round(Math.min(FATOR_PODER_MAX, Math.max(FATOR_PODER_MIN, v)) * 1e9) / 1e9 : 1; if (novo !== fatorGanhoComposto) salvar('ganhosPermanentes.fatorPoder', novo); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                                                <button type="button" className="btn-neon" onClick={() => { updateFicha(f => { if (!f.ganhosPermanentes || typeof f.ganhosPermanentes !== 'object') f.ganhosPermanentes = {}; f.ganhosPermanentes.poderCalculado = 0; f.ganhosPermanentes.fatorPoder = 1; }); callSave(); }}>Zerar</button>
                                                <span className="ganho-permanente-dica">(só o Mestre corrige à mão)</span>
                                            </>
                                        )}
                                    </div>
                                )}

                                {(ganhoCombatePoder > 0 || fatorGanhoCombate !== 1 || isMestre) && (
                                    <div className="ganho-permanente-linha" data-testid="ganho-combate-poder">
                                        <span title="Ganhos de Poder que valem só durante o combate (gatilhos com duração Combate). Zeram no fim da luta e ao descansar. Entram no Poder Calculado como o ganho permanente: soma no multiplicador geral e fator composto.">⚔️ Ganhos do combate: +{Number(ganhoCombatePoder.toFixed(6)).toLocaleString('pt-BR', { maximumFractionDigits: 6 })}{ganhoCombatePoder > 0 ? ` (+${Number((ganhoCombatePoder * 100).toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%)` : ''}</span>
                                        {fatorGanhoCombate !== 1 && <span title="Fator composto de combate (modo Multiplicar): multiplica o Poder Calculado junto com o fator permanente.">×{Number(fatorGanhoCombate.toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</span>}
                                        {isMestre && (
                                            <>
                                                <input type="number" min="0" step="any" aria-label="Ganhos do combate de Poder (Mestre)" key={`gc${ganhoCombatePoder}`} defaultValue={ganhoCombatePoder} onBlur={e => { const v = parseFloat(e.target.value); const novo = Number.isFinite(v) && v > 0 ? Math.min(v, 1e9) : 0; if (novo !== ganhoCombatePoder) salvar('ganhosCombate.poderCalculado', novo); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                                                <input type="number" min={FATOR_PODER_MIN} max={FATOR_PODER_MAX} step="any" aria-label="Fator composto de combate (Mestre)" key={`fc${fatorGanhoCombate}`} defaultValue={fatorGanhoCombate} onBlur={e => { const v = parseFloat(e.target.value); const novo = Number.isFinite(v) && v > 0 ? Math.round(Math.min(FATOR_PODER_MAX, Math.max(FATOR_PODER_MIN, v)) * 1e9) / 1e9 : 1; if (novo !== fatorGanhoCombate) salvar('ganhosCombate.fatorPoder', novo); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                                                <button type="button" className="btn-neon" onClick={() => { updateFicha(f => { if (!f.ganhosCombate || typeof f.ganhosCombate !== 'object') f.ganhosCombate = {}; f.ganhosCombate.poderCalculado = 0; f.ganhosCombate.fatorPoder = 1; }); callSave(); }}>Zerar</button>
                                            </>
                                        )}
                                    </div>
                                )}

                                {isMestre && (
                                    <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(255, 0, 60, 0.1)', padding: '8px', borderRadius: '6px', border: '1px dashed rgba(255, 0, 60, 0.5)' }}>
                                        <span title="Menor % do Poder que este personagem pode manter em uso ao Restringir o Poder." style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase' }}>🔒 Controle do GM (Limite de Restrição):</span>
                                        <input 
                                            type="number" min="0.000001" step="any" value={limiteSupressao}
                                            onChange={e => { salvar('limiteSupressao', e.target.value); }}
                                            style={{ width: '80px', background: 'rgba(0,0,0,0.8)', color: '#ff003c', border: '1px solid #ff003c', padding: '4px', borderRadius: '4px', textAlign: 'center', fontWeight: 'bold', outline: 'none' }}
                                        />
                                        <span style={{ color: '#ff003c', fontWeight: 'bold', fontSize: '1em' }}>%</span>
                                    </div>
                                )}

                                {isMestre && (
                                    <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(255, 0, 60, 0.1)', padding: '8px', borderRadius: '6px', border: '1px dashed rgba(255, 0, 60, 0.5)' }}>
                                        <span title="Quanto da Presença este personagem pode ocultar além do que a classe (Assassino = 100%) e as Habilidades já permitem. 0 = só o que ele já tem." style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase' }}>🔒 Controle do GM (Ocultar Presença permitida):</span>
                                        <input
                                            type="number" min="0" max="100" step="1" value={parseFloat(minhaFicha.permissaoOcultacao) || 0}
                                            onChange={e => { const v = Number(e.target.value); salvar('permissaoOcultacao', Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0))); }}
                                            style={{ width: '80px', background: 'rgba(0,0,0,0.8)', color: '#ff003c', border: '1px solid #ff003c', padding: '4px', borderRadius: '4px', textAlign: 'center', fontWeight: 'bold', outline: 'none' }}
                                        />
                                        <span style={{ color: '#ff003c', fontWeight: 'bold', fontSize: '1em' }}>%</span>
                                    </div>
                                )}

                                {isMestre && (
                                    <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', background: 'rgba(255, 0, 60, 0.1)', padding: '8px', borderRadius: '6px', border: '1px dashed rgba(255, 0, 60, 0.5)' }}>
                                        <span style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase' }}>🔒 Divisor de Poder (Este Personagem):</span>
                                        <input
                                            type="number" min="0" step="any"
                                            placeholder={`Padrão (÷${divisorPoderMesa})`}
                                            value={parseFloat(minhaFicha.divisorPoder) > 0 ? minhaFicha.divisorPoder : ''}
                                            onChange={e => { salvar('divisorPoder', e.target.value === '' ? 0 : e.target.value); }}
                                            style={{ width: '110px', background: 'rgba(0,0,0,0.8)', color: '#ff003c', border: '1px solid #ff003c', padding: '4px', borderRadius: '4px', textAlign: 'center', fontWeight: 'bold', outline: 'none' }}
                                        />
                                        <span style={{ color: '#ff003c', opacity: 0.6, fontSize: '0.75em' }}>(vazio = usa o padrão da mesa)</span>
                                        {minhaFicha?.hierarquia?.singularidadeReducao?.ligada === true && String(minhaFicha?.hierarquia?.singularidade) === '0' && (
                                            <span className="divisor-singularidade-aviso">🌌 Redução automática da Singularidade ligada: o Scouter usa ÷{Math.round(divisorIndividualDaFicha(minhaFicha, divisorPoderMesa)).toLocaleString('pt-BR')} (Classificação › Singularidade).</span>
                                        )}
                                    </div>
                                )}

                                {isMestre && (
                                    <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', background: 'rgba(255, 0, 60, 0.1)', padding: '8px', borderRadius: '6px', border: '1px dashed rgba(255, 0, 60, 0.5)' }}>
                                        <span style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold', textTransform: 'uppercase' }}>🔒 Divisor de Poder Padrão (Todos os Jogadores):</span>
                                        <input
                                            type="number" min="0.000001" step="any"
                                            value={divisorPoderMesa}
                                            onChange={e => { salvarDivisorPoderMesaHandler(e.target.value); }}
                                            style={{ width: '110px', background: 'rgba(0,0,0,0.8)', color: '#ff003c', border: '1px solid #ff003c', padding: '4px', borderRadius: '4px', textAlign: 'center', fontWeight: 'bold', outline: 'none' }}
                                        />
                                        <span style={{ color: '#ff003c', opacity: 0.6, fontSize: '0.75em' }}>(aplicado a todo mundo que não tiver um divisor próprio)</span>
                                    </div>
                                )}
                                <style>{` @keyframes pulse-aura { 0% { opacity: 0.3; transform: scale(0.9); } 50% { opacity: 0.8; transform: scale(1.1); } 100% { opacity: 0.3; transform: scale(0.9); } } `}</style>
                            </div>

                            {/* 😮‍💨 FADIGA DE COMBATE: uma faixa só (valor, medidor, por turno, turnos e zerar); a explicação fica em "Como funciona". */}
                            <div className={`ficha-fadiga ficha-fadiga--${nivelFadiga}`} style={{ '--fadiga-pct': `${Math.min(100, Math.max(0, fadigaAtual))}%` }}>
                                <div className="ficha-fadiga-topo">
                                    <h2 className="ficha-fadiga-titulo">😮‍💨 Fadiga de Combate</h2>
                                    <span className="ficha-fadiga-valor" title={`Poder Calculado reduzido em ${fadigaAtual}%`}>{fadigaAtual}%</span>
                                    <button type="button" className="ficha-fadiga-zerar" onClick={zerarFadiga}>🧹 Zerar Fadiga</button>
                                </div>
                                <div className="ficha-fadiga-medidor" role="meter" aria-label="Fadiga atual" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, fadigaAtual))}><span /></div>
                                <div className="ficha-fadiga-linha">
                                    <label className="ficha-fadiga-campo" title="Fadiga por Turno (%)">Por turno <CampoMagico valor={fadigaPorTurno} onChange={v => { const n = Number(v); if (isNaN(n)) return; updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.fadigaPorTurno = n; }); callSave(); }} type="number" styleExtra={{ width: '3.2em', textAlign: 'center', fontWeight: 'bold' }} /> %</label>
                                    <div className="ficha-fadiga-turnos">
                                        <span title="Sobe sozinho a cada turno no Mapa, só como contagem informativa de quanto tempo a luta dura — não gera Fadiga por si só, isso vem da % dinâmica ao lado. Editável manualmente aqui se precisar corrigir.">Turnos Cansativos</span>
                                        <div className="ficha-fadiga-contador">
                                            <button type="button" onClick={() => updateFadigaTurnos(-1)} aria-label="Tirar 1 turno cansativo">-</button>
                                            <span>{fadigaTurnos}</span>
                                            <button type="button" onClick={() => updateFadigaTurnos(1)} aria-label="Somar 1 turno cansativo">+</button>
                                        </div>
                                    </div>
                                    <details className="grim-explicacao"><summary>Como funciona</summary>{textoFadiga}</details>
                                </div>
                            </div>

                            {/* 📜 Identidade em grade (2 colunas quando cabe); Raça, Linha Temporal e Classe ocupam a linha inteira. */}
                            <div className="ficha-bio">
                                {[{ k: 'idade', lbl: 'Idade' }, { k: 'aniversario', lbl: 'Aniversário' }, { k: 'alturaPeso', lbl: 'Altura / Peso' }, { k: 'alinhamento', lbl: 'Alinhamento' }, { k: 'afiliacao', lbl: 'Afiliação' }, { k: 'fisico', lbl: 'Físico' }, { k: 'sangue', lbl: 'Tipo Sanguíneo' }, { k: 'dinheiro', lbl: 'Dinheiro' }, { k: 'raca', lbl: 'Raça' }, { k: 'mesa', lbl: 'Linha Temporal' }, { k: 'classe', lbl: 'Classe' }].map(item => (
                                    <div key={item.k} className={`ficha-bio-item${['raca', 'mesa', 'classe'].includes(item.k) ? ' ficha-bio-item--largo' : ''}`}>
                                        <div className="ficha-bio-rotulo">
                                            <LabelMagico valor={getLabel(`bio_${item.k}`, item.lbl)} onChange={(v) => setLabel(`bio_${item.k}`, v)} />
                                        </div>
                                        <span className="ficha-bio-dois-pontos">:</span>
                                        {item.k === 'mesa' ? (
                                            <select value={minhaFicha.bio?.mesa || 'presente'} onChange={(e) => salvar('bio.mesa', e.target.value)}
                                                style={{ flex: 1, background: 'transparent', border: 'none', borderBottom: '1px dotted currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'inherit', outline: 'none', padding: '0 5px' }}>
                                                <option value="presente" style={{ color: '#000' }}>⚔️ Lendas do Presente</option>
                                                <option value="futuro" style={{ color: '#000' }}>🚀 Lendas do Futuro</option>
                                                <option value="npc" style={{ color: '#000' }}>👹 NPC / Inimigo / Invocações</option>
                                            </select>
                                        ) : item.k === 'classe' ? (
                                            <select value={minhaFicha.bio?.classe || ''} onChange={(e) => { const v = e.target.value; salvar('bio.classe', v); if (v !== 'alterego' && v !== 'pretender') salvar('bio.subClasse', ''); }}
                                                style={{ flex: 1, background: 'transparent', border: 'none', borderBottom: '1px dotted currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'inherit', outline: 'none', padding: '0 5px' }}>
                                                {CLASSE_SELECT_OPTIONS.map(opt => <option key={opt.id} value={opt.id} style={{ color: '#000' }}>{opt.icone ? `${opt.icone} ${opt.nome}` : opt.nome}</option>)}
                                            </select>
                                        ) : item.k === 'raca' ? (
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                {racaPrincipalOculta ? (
                                                    <SeletorRaca key={nomeFichaAtiva || 'ficha'} variante="ficha" oculta textoOculto={racaPrincipalVis.texto} aoMudar={salvarRaca} />
                                                ) : getRacas(catalogoCenario).length > 0 ? (
                                                    <SeletorRaca key={nomeFichaAtiva || 'ficha'} variante="ficha" mostrarCatalogo={isMestre} valor={minhaFicha.bio?.raca} aoMudar={salvarRaca}
                                                        dica={isMestre ? '' : 'Suas Habilidades de Raça dependem desta Raça; o Domínio é definido pelo Mestre.'} />
                                                ) : (
                                                    <>
                                                        <CampoMagico valor={minhaFicha.bio?.raca} onChange={salvarRaca} styleExtra={{ flex: 1, borderBottom: '1px dotted currentColor' }} />
                                                        <BotaoCatalogoRacas forcarVisivel={isMestre} rotulo="⚙️ Catálogo de Raças" className="racas-seletor--ficha-link" />
                                                    </>
                                                )}
                                            </div>
                                        ) : (
                                            <CampoMagico valor={minhaFicha.bio?.[item.k]} onChange={(v) => salvar(`bio.${item.k}`, v)} styleExtra={{ flex: 1, borderBottom: '1px dotted currentColor' }} />
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* 🧬 Composição Racial e Domínio (visibilidade por Raça; Mestre edita) */}
                            <DominioRacialFicha />

                            {/* 🛡️ Foto + painel da Classe lado a lado (ClasseMecanicaPainel) */}
                            <div className="avatar-com-classe">
                            <ClasseMecanicaPainel ficha={minhaFicha} salvar={salvar} meuNome={meuNome} opcoesClasses={CLASSE_SELECT_OPTIONS} />
                            {/* 🌀 Entropia da Entidade ligada nesta ficha (o Mestre vê todas; o dono só as não secretas) */}
                            <EntropiaSelo ficha={minhaFicha} isMestre={isMestre} />
                            </div>
                        </div>

                        <div className="ficha-diario-coluna" style={{ flex: '1 1 450px', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 10px 5px' }}>
                                <h2 style={{ fontSize: '2em', fontStyle: 'italic', fontWeight: 'bold', margin: 0, display: 'flex' }}>
                                    <LabelMagico valor={getLabel('tituloBase', '> STATUS PRINCIPAIS')} onChange={(v) => setLabel('tituloBase', v)} />
                                </h2>
                                <button className="ficha-descansar" onClick={handleRegenerarTudo} style={{ background: 'rgba(255,255,255,0.4)', border: '2px solid currentColor', padding: '5px 15px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontFamily: 'inherit', fontSize: '0.9em', display: 'flex', alignItems: 'center', gap: '5px', boxShadow: '2px 2px 5px rgba(0,0,0,0.2)' }} title="Recuperar toda a Vida, Energias e Ações">
                                    <span>💖</span> Descansar
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <LinhaVital labelKey="lblVida" fallbackLabel="Vida (HP)" vitalKey="vida" corBarra={barraDe('vida').cor} corTextoBarra={barraDe('vida').texto} ficha={minhaFicha} supressao={supressao} temaScouter={temaScouter} salvar={salvar} getLabel={getLabel} setLabel={setLabel} fator={fatoresVitaisAtual.vida} />
                                <LinhaVital labelKey="lblMana" fallbackLabel="Mana" vitalKey="mana" corBarra={barraDe('mana').cor} corTextoBarra={barraDe('mana').texto} ficha={minhaFicha} supressao={supressao} temaScouter={temaScouter} salvar={salvar} getLabel={getLabel} setLabel={setLabel} fator={fatoresVitaisAtual.mana} subItens={[ { labelKey: 'lblInt', fallbackLabel: 'Inteligência', key: 'inteligencia' }, { labelKey: 'lblSab', fallbackLabel: 'Sabedoria', key: 'sabedoria' } ]} />
                                <LinhaVital labelKey="lblAura" fallbackLabel="Aura" vitalKey="aura" corBarra={barraDe('aura').cor} corTextoBarra={barraDe('aura').texto} ficha={minhaFicha} supressao={supressao} temaScouter={temaScouter} salvar={salvar} getLabel={getLabel} setLabel={setLabel} fator={fatoresVitaisAtual.aura} subItens={[ { labelKey: 'lblEsp', fallbackLabel: 'Energia Espiritual', key: 'energiaEsp' }, { labelKey: 'lblCar', fallbackLabel: 'Carisma', key: 'carisma' } ]} />
                                <LinhaVital labelKey="lblChakra" fallbackLabel="Chakra" vitalKey="chakra" corBarra={barraDe('chakra').cor} corTextoBarra={barraDe('chakra').texto} ficha={minhaFicha} supressao={supressao} temaScouter={temaScouter} salvar={salvar} getLabel={getLabel} setLabel={setLabel} fator={fatoresVitaisAtual.chakra} subItens={[ { labelKey: 'lblSta', fallbackLabel: 'Stamina', key: 'stamina' }, { labelKey: 'lblCon', fallbackLabel: 'Constituição', key: 'constituicao' } ]} />
                                <LinhaVital labelKey="lblCorpo" fallbackLabel="Corpo" vitalKey="corpo" corBarra={barraDe('corpo').cor} corTextoBarra={barraDe('corpo').texto} ficha={minhaFicha} supressao={supressao} temaScouter={temaScouter} salvar={salvar} getLabel={getLabel} setLabel={setLabel} fator={fatoresVitaisAtual.corpo} subItens={[ { labelKey: 'lblDes', fallbackLabel: 'Destreza', key: 'destreza' }, { labelKey: 'lblFor', fallbackLabel: 'Força', key: 'forca' } ]} />
                                <div style={{ marginBottom: '15px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', fontSize: '1.2em' }}>
                                            <LabelMagico valor={getLabel('lblEnergiaForca', 'Força')} onChange={(v) => setLabel('lblEnergiaForca', v)} />
                                        </div>
                                        <div className="ficha-poder-pilula" style={{ fontSize: '0.85em', color: '#fff', border: `1px solid ${temaScouter.cor}`, padding: '2px 10px', borderRadius: '4px', background: temaScouter.bgDark, fontWeight: 'bold', boxShadow: `inset 0 0 8px ${temaScouter.cor}80` }}>
                                            Poder: {formatarPoderCosmico(getPoderVerdadeiro('energiaForca', minhaFicha, true, supressao, 1))}
                                        </div>
                                    </div>
                                    <BarraVital atual={Math.floor((minhaFicha.energiaForca?.atual !== undefined && minhaFicha.energiaForca?.atual !== '' ? Number(minhaFicha.energiaForca.atual) : forcaMax) / FATOR_EXIBICAO_VITAIS)} maximo={Math.floor(forcaMax / FATOR_EXIBICAO_VITAIS)} pVit={0} cor="#FFD700" corTexto="#000" onChangeAtual={(v) => salvar('energiaForca.atual', (parseFloat(v) || 0) * FATOR_EXIBICAO_VITAIS)} />
                                </div>
                            </div>

                            {/* 💖 Regeneração + cura passiva por turno de todos os vitais (recolhida; abre com o detalhe de cada fonte) */}
                            <RegeneracaoResumo />

                            <h2 style={{ fontSize: '1.6em', fontStyle: 'italic', fontWeight: 'bold', margin: '20px 0 10px 5px', display: 'flex' }}>
                                <LabelMagico valor={getLabel('tituloPrimordial', '> ENERGIAS PRIMORDIAIS')} onChange={(v) => setLabel('tituloPrimordial', v)} />
                            </h2>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <div style={{ marginBottom: '5px' }}>
                                    <div className="ficha-linha-rotulo">
                                        <LabelMagico valor={getLabel('lblPV', 'Pontos Vitais (PV)')} onChange={(v) => setLabel('lblPV', v)} />
                                        <label className="ficha-mult" title={getLabel('lblMultV', 'Mult. de Vida (PV)')}><span className="ficha-mult-nome">{getLabel('lblMultV', 'Mult. de Vida (PV)')}</span>× <CampoMagico valor={minhaFicha.multiplicadorVida || 1} onChange={(v) => salvar('multiplicadorVida', v)} type="number" isNumber={true} styleExtra={{ width: '3em', textAlign: 'center' }} /></label>
                                    </div>
                                    <BarraVital atual={minhaFicha.pv?.atual !== undefined && minhaFicha.pv?.atual !== '' ? Number(minhaFicha.pv.atual) : pvMax} maximo={pvMax} pVit={0} cor="#ffffff" corTexto="#000" onChangeAtual={(v) => salvar('pv.atual', v)} />
                                </div>
                                <div style={{ marginBottom: '15px' }}>
                                    <div className="ficha-linha-rotulo">
                                        <LabelMagico valor={getLabel('lblPM', 'Pontos Mortais (PM)')} onChange={(v) => setLabel('lblPM', v)} />
                                        <label className="ficha-mult" title={getLabel('lblMultM', 'Mult. de Morte (PM)')}><span className="ficha-mult-nome">{getLabel('lblMultM', 'Mult. de Morte (PM)')}</span>× <CampoMagico valor={minhaFicha.multiplicadorMorte || 1} onChange={(v) => salvar('multiplicadorMorte', v)} type="number" isNumber={true} styleExtra={{ width: '3em', textAlign: 'center' }} /></label>
                                    </div>
                                    <BarraVital atual={minhaFicha.pm?.atual !== undefined && minhaFicha.pm?.atual !== '' ? Number(minhaFicha.pm.atual) : pmMax} maximo={pmMax} pVit={0} cor="#000000" corTexto="#fff" onChangeAtual={(v) => salvar('pm.atual', v)} />
                                </div>
                            </div>

                            <div style={{ marginTop: '30px', border: '2px dashed currentColor', padding: '20px', borderRadius: '10px', position: 'relative' }}>
                                <span style={{ position: 'absolute', top: '-15px', left: '20px', background: noGrimorio ? 'var(--grim-pagina)' : localCorFundo, padding: '0 10px', fontSize: '1.2em', transition: 'background 0.2s ease' }}>
                                    <LabelMagico valor={getLabel('tituloTurno', 'Ações de Turno')} onChange={(v) => setLabel('tituloTurno', v)} />
                                </span>
                                <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', marginTop: '10px' }}>
                                    {TIPOS_ACAO.map(tipo => {
                                        const acao = acoesExibicao[tipo];
                                        const maxValSeguro = acao.max;
                                        return (
                                            <div key={tipo} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                                                <span style={{ fontSize: '1.1em' }}><LabelMagico valor={getLabel(`acao_${tipo}`, tipo.toUpperCase())} onChange={(v) => setLabel(`acao_${tipo}`, v)} /></span>
                                                {/* ➕➖ Ajuste manual: Ações a mais (efeitos de Poderes/Formas/itens já somam sozinhos). Teto de 5. */}
                                                <div className="acoes-ajuste">
                                                    <button type="button" className="acoes-ajuste-botao" onClick={() => ajustarAcaoExtra(tipo, -1)} disabled={getExtraManualAcao(minhaFicha, tipo) <= 0} title={`Tirar 1 ${ROTULO_ACAO[tipo]} dado manualmente`}>-</button>
                                                    <span className="acoes-ajuste-total" title={`Máximo calculado: base 2 + efeitos + ajuste manual (teto ${ACOES_MAXIMO})`}>{acao.atual}/{acao.max}</span>
                                                    <button type="button" className="acoes-ajuste-botao" onClick={() => ajustarAcaoExtra(tipo, 1)} disabled={acao.max >= ACOES_MAXIMO} title={`Dar 1 ${ROTULO_ACAO[tipo]} a mais manualmente`}>+</button>
                                                </div>
                                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                                                    {Array.from({ length: maxValSeguro }).map((_, i) => (
                                                        <div key={i} {...propsDeBotao(() => alternarAcaoDeTurno(tipo, i < acao.atual), `${tipo} ${i + 1}: ${i < acao.atual ? 'disponível' : 'gasta'}`)}
                                                            style={{ width: '25px', height: '25px', border: '2px solid currentColor', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: '1.2em', color: '#ff003c', background: 'rgba(255,255,255,0.2)' }}>
                                                            {i >= acao.atual ? 'X' : ''}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="ficha-acoes-extras">
                                    <SeLivrar />
                                    <SegurarAcao />
                                    <AjudarAliado />
                                    <ConcentrarSentidos />
                                </div>
                            </div>

                            {/* 🔢 Resumo dos Contadores (só o link se não houver nenhum) */}
                            <ContadoresResumo />
                        </div>
                    </>
                )}

                {paginaAtual === 2 && (
                    <>
                        <div style={{ width: '100%', textAlign: 'center', borderBottom: '2px solid currentColor', paddingBottom: '10px', marginBottom: '20px' }}>
                            <h1 style={{ fontSize: '3em', fontStyle: 'italic', fontWeight: 'bold', margin: '0', letterSpacing: '-1px' }}>
                                <LabelMagico valor={getLabel('tituloAnalise', 'Análise de Poder')} onChange={(v) => setLabel('tituloAnalise', v)} />
                            </h1>
                        </div>

                        {/* 📊 Atributos: um radar (Base ou Atual c/ Formas, escolhido nos botões) e uma tabela com Base e Atual lado a lado. */}
                        <div className="analise-painel">
                            <div className="analise-cabecalho">
                                <h2 className="analise-titulo">
                                    {visaoAnalise === 'atual'
                                        ? <LabelMagico valor={getLabel('tituloAnaliseAtual', 'Poder Atual (c/ Formas)')} onChange={(v) => setLabel('tituloAnaliseAtual', v)} />
                                        : <LabelMagico valor={getLabel('tituloAnaliseBase', 'Status (Rank Base)')} onChange={(v) => setLabel('tituloAnaliseBase', v)} />}
                                </h2>
                                <div className="analise-visao" role="group" aria-label="Visão do radar">
                                    <button type="button" aria-pressed={visaoAnalise === 'base'} onClick={() => mudarVisaoAnalise('base')}>Base</button>
                                    <button type="button" aria-pressed={visaoAnalise === 'atual'} onClick={() => mudarVisaoAnalise('atual')}>Atual (c/ Formas)</button>
                                </div>
                            </div>
                            {((minhaFicha.statusPool || 0) > 0 || totalPontosAlocadosStatus > 0) && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '15px' }}>
                                    {(minhaFicha.statusPool || 0) > 0 && (
                                        <div style={{ background: 'rgba(0,255,150,0.15)', border: '1px solid #00ff96', borderRadius: '8px', padding: '6px 14px', fontWeight: 'bold', fontSize: '0.9em' }}>
                                            ⭐ Pontos de Status Disponíveis: {Math.floor(minhaFicha.statusPool)}
                                        </div>
                                    )}
                                    {totalPontosAlocadosStatus > 0 && (
                                        <button type="button" className="btn-devolver-pool" onClick={devolverTodoPool}
                                            title="Devolve todos os pontos já distribuídos nos 8 atributos de volta ao pool, pra refazer a distribuição">↩️ Devolver tudo ao pool ({totalPontosAlocadosStatus})</button>
                                    )}
                                    {Math.floor(minhaFicha.statusPool) >= 8 && (
                                        <button type="button" onClick={distribuirPoolIgualmente}
                                            style={{ background: 'rgba(0,255,150,0.1)', border: '1px solid #00ff96', borderRadius: '8px', padding: '6px 14px', fontWeight: 'bold', fontSize: '0.85em', cursor: 'pointer', color: 'inherit', fontFamily: 'inherit' }}
                                            title="Distribui o pool disponível igualmente entre os 8 atributos, pra uma build equilibrada">⚖️ Distribuir pool igualmente</button>
                                    )}
                                </div>
                            )}
                            <RadarDesenhado key={visaoAnalise} ficha={minhaFicha} isAtual={visaoAnalise === 'atual'} corTinta={noGrimorio ? TINTA_GRIMORIO : localCorTinta} fator={visaoAnalise === 'atual' ? fatorAtributosAtual : fatorAtributosBase} />

                            <div className="analise-tabela">
                                <div className="analise-linha analise-linha--cabecalho" aria-hidden="true">
                                    <span>Atributo · Poder ({visaoAnalise === 'atual' ? 'Atual' : 'Base'})</span><span>Base</span><span>Atual</span>
                                </div>
                                {ATRIBUTOS_ANALISE.map(a => (
                                    <LinhaAtributoCru key={a.attrKey} labelKey={a.labelKey} fallbackLabel={a.rotulo} attrKey={a.attrKey} isAtual={visaoAnalise === 'atual'} ficha={minhaFicha} getLabel={getLabel} setLabel={setLabel} salvar={salvar}
                                        fatorBase={fatorAtributosBase} fatorAtual={fatorAtributosAtual} attrBaseFocado={attrBaseFocado} setAttrBaseFocado={setAttrBaseFocado}
                                        poolDisponivel={minhaFicha.statusPool || 0} onAlocarPool={alocarPontoStatus} poolGastoDisponivel={pontosAlocadosStatus(a.attrKey)} onDevolverPool={devolverPontoStatus} />
                                ))}
                            </div>
                        </div>

                        <div className="ficha-ascensao" style={{ width: '100%', marginTop: '30px', background: 'rgba(0,0,0,0.03)', padding: '20px', borderRadius: '15px', border: '1px dashed currentColor' }}>
                            <h2 style={{ fontSize: '1.8em', fontStyle: 'italic', fontWeight: 'bold', margin: '0 0 20px 0', textAlign: 'center', color: 'inherit' }}>Mecânicas de Ascensão e Divisores</h2>

                            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
                                <div style={{ background: 'rgba(0,0,0,0.8)', color: '#fff', padding: '10px 20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '15px', boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}>
                                    <span style={{ fontWeight: 'bold', fontSize: '1.1em' }}>Ascensão Base (Nível):</span>
                                    {/* 🔒 Ascensão Base só Mestre/Co-Mestre edita — o jogador sobe pelo botão ASCENDER */}
                                    {isMestre ? (
                                        <CampoMagico valor={minhaFicha.ascensaoBase || 1} onChange={(v) => salvar('ascensaoBase', v)} type="number" isNumber={true} styleExtra={{ width: '60px', textAlign: 'center', color: '#fff', borderBottom: '1px dashed #fff', fontSize: '1.2em' }} />
                                    ) : (
                                        <span className="ascensao-base-travada" title="🔒 Só o Mestre/Co-Mestre altera a Ascensão Base. Use o botão ASCENDER quando todas as categorias chegarem a 100.">{parseInt(minhaFicha.ascensaoBase) || 1}</span>
                                    )}
                                    <span style={{ fontSize: '0.85em', opacity: 0.9, fontStyle: 'italic', borderLeft: '1px solid rgba(255,255,255,0.3)', paddingLeft: '12px' }}>
                                        Ascensão Geral Efetiva: <strong style={{ color: '#ffcc00' }}>{Math.floor(ascensaoGeralEfetiva)}</strong>
                                    </span>
                                </div>
                                <div style={{ background: 'rgba(0,0,0,0.8)', color: '#fff', padding: '10px 20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '15px', boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}>
                                    <span style={{ fontWeight: 'bold', fontSize: '1.1em' }}>Mult. Força (Prestígio):</span>
                                    <CampoMagico valor={minhaFicha.multiplicadorForcaPrestigio ?? 1} onChange={(v) => salvar('multiplicadorForcaPrestigio', v)} type="number" isNumber={true} styleExtra={{ width: '60px', textAlign: 'center', color: '#fff', borderBottom: '1px dashed #fff', fontSize: '1.2em' }} />
                                </div>
                                <div style={{ background: 'rgba(0,0,0,0.8)', color: '#fff', padding: '10px 20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '15px', boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}>
                                    <span style={{ fontWeight: 'bold', fontSize: '1.1em' }}>Mult. Força (Ascensão):</span>
                                    <CampoMagico valor={minhaFicha.multiplicadorForcaAscensao ?? 1} onChange={(v) => salvar('multiplicadorForcaAscensao', v)} type="number" isNumber={true} styleExtra={{ width: '60px', textAlign: 'center', color: '#fff', borderBottom: '1px dashed #fff', fontSize: '1.2em' }} />
                                </div>
                                {/* 🎖️ Pontos de Prestígio concedidos pelo Mestre — só Mestre/Co-Mestre edita; o jogador distribui nas categorias abaixo */}
                                <div className="prestigio-pontos-box" title={isMestre ? 'Pontos de Prestígio que este personagem recebeu e ainda pode distribuir.' : '🔒 Só o Mestre/Co-Mestre concede Pontos de Prestígio.'}>
                                    <span className="prestigio-pontos-label">🎖️ Pontos de Prestígio:</span>
                                    {isMestre ? (
                                        <CampoNumeroConfirmavel
                                            valor={getPontosPrestigioDisponiveis(minhaFicha)}
                                            onConfirmar={salvarPontosPrestigioDisponiveis}
                                            styleExtra={{ width: '70px', textAlign: 'center', color: '#ffcc00', borderBottom: '1px dashed #ffcc00', fontSize: '1.2em', fontWeight: 'bold' }}
                                        />
                                    ) : (
                                        <span className="prestigio-pontos-valor">{getPontosPrestigioDisponiveis(minhaFicha).toLocaleString('pt-BR')} 🔒</span>
                                    )}
                                </div>
                            </div>

                            {podeAscender(prestigiosPorCategoria()) && (
                                <div className="prestigio-ascender-wrap">
                                    <button type="button" className="btn-ascender" onClick={ascenderPersonagem}>
                                        ⬆️ ASCENDER (Ascensão Base {(parseInt(minhaFicha.ascensaoBase) || 1) + 1})
                                    </button>
                                    <span className="prestigio-ascender-dica">Todas as categorias chegaram a 100 de Prestígio.</span>
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '15px' }}>
                                {['vida', 'mana', 'aura', 'chakra', 'corpo', 'status'].map(k => {
                                    const displayP = getPontosParaAscensao(minhaFicha, k);
                                    const campoEditavel = displayP;
                                    const divisor = minhaFicha.divisores?.[k] || 1;

                                    let mF = 1;
                                    if (fatorCrescimentoAtual > 1) { mF = getEfetivoMFormas(minhaFicha, k); if(isNaN(mF) || mF < 1) mF = 1; }
                                    const pAtualValor = Math.floor(displayP * mF);

                                    const rankInfo = aplicarMultiplicadorForca(
                                        pAtualValor, minhaFicha.ascensaoBase || 1,
                                        minhaFicha.multiplicadorForcaPrestigio ?? 1, minhaFicha.multiplicadorForcaAscensao ?? 1
                                    );

                                    return (
                                        <div key={k} style={{ background: 'rgba(0,0,0,0.05)', border: '1px solid rgba(0,0,0,0.2)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', boxShadow: 'inset 0 0 10px rgba(0,0,0,0.05)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <span style={{ fontWeight: 'bold', color: 'inherit', fontSize: '1.1em' }}>{k.toUpperCase()}</span>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.9em' }}>
                                                    <span style={{ fontStyle: 'italic', fontWeight: 'bold' }}>Divisor:</span>
                                                    {/* 🔒 Divisor só Mestre/Co-Mestre: baixar o divisor inflaria o Prestígio de graça (e o ASCENDER tornaria isso permanente) */}
                                                    {isMestre ? (
                                                        <CampoMagico valor={divisor} onChange={v => handleTabelaChange(k, 'divisor', v)} type="number" isNumber={true} styleExtra={{ width: '50px', textAlign: 'center', border: '1px solid currentColor', borderRadius: '4px', background: 'rgba(255,255,255,0.5)' }} />
                                                    ) : (
                                                        <span className="prestigio-divisor-travado" title="🔒 Só o Mestre/Co-Mestre altera o divisor.">{divisor}</span>
                                                    )}
                                                </div>
                                            </div>
                                            <div style={{ width: '100%', background: 'rgba(0,0,0,0.85)', borderRadius: '6px', padding: '5px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
                                                {!isMestre ? (
                                                    <div className="prestigio-distribuir">
                                                        <button type="button" className="btn-prestigio-passo" title="Desfazer 1 ponto distribuído"
                                                            disabled={getPontosDistribuidos(minhaFicha, k) <= 0}
                                                            onClick={() => handleTabelaChange(k, 'prestigio', Math.floor(campoEditavel) - 1)}>−</button>
                                                        <CampoNumeroConfirmavel
                                                            valor={campoEditavel}
                                                            onConfirmar={v => handleTabelaChange(k, 'prestigio', v)}
                                                            styleExtra={{ width: '100%', minWidth: 0, textAlign: 'center', color: '#fff', borderBottom: 'none', fontSize: '1.4em', fontWeight: 'bold' }}
                                                        />
                                                        <button type="button" className="btn-prestigio-passo" title="Distribuir 1 Ponto de Prestígio"
                                                            disabled={getPontosPrestigioDisponiveis(minhaFicha) <= 0 || Math.floor(campoEditavel) >= PRESTIGIO_PARA_ASCENDER}
                                                            onClick={() => handleTabelaChange(k, 'prestigio', Math.floor(campoEditavel) + 1)}>+</button>
                                                    </div>
                                                ) : k === 'status' ? (
                                                    <CampoNumeroConfirmavel
                                                        valor={campoEditavel}
                                                        onConfirmar={v => handleTabelaChange(k, 'prestigio', v)}
                                                        styleExtra={{ width: '100%', textAlign: 'center', color: '#fff', borderBottom: 'none', fontSize: '1.4em', fontWeight: 'bold' }}
                                                    />
                                                ) : (
                                                    <CampoMagico
                                                        valor={campoEditavel}
                                                        onChange={v => handleTabelaChange(k, 'prestigio', v)}
                                                        type="number"
                                                        isNumber={true}
                                                        styleExtra={{ width: '100%', textAlign: 'center', color: '#fff', borderBottom: 'none', fontSize: '1.4em', fontWeight: 'bold' }}
                                                    />
                                                )}
                                            </div>
                                            <div style={{ width: '100%', background: 'rgba(0,0,0,0.85)', borderRadius: '6px', padding: '5px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
                                                <span style={{ color: rankInfo.c || '#fff', fontWeight: 'bold', fontSize: '0.9em' }}>Rank {rankInfo.l || 'F'} [A{Math.floor(rankInfo.ascensaoFinal || 1)}]</span>
                                                <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.1em' }}>{Number(Math.floor(rankInfo.prestigioFinal || 0)).toLocaleString('pt-BR')}</span>
                                            </div>
                                            {/* Progresso até o ASCENDER (todas as categorias em PRESTIGIO_PARA_ASCENDER) */}
                                            <div className={`prestigio-progresso${Math.floor(displayP) >= PRESTIGIO_PARA_ASCENDER ? ' prestigio-progresso--cheio' : ''}`} role="progressbar" aria-label={`Prestígio de ${k} até Ascender`}
                                                aria-valuemin={0} aria-valuemax={PRESTIGIO_PARA_ASCENDER} aria-valuenow={Math.min(PRESTIGIO_PARA_ASCENDER, Math.max(0, Math.floor(displayP)))}
                                                style={{ '--progresso': `${Math.min(100, Math.max(0, (Math.floor(displayP) / PRESTIGIO_PARA_ASCENDER) * 100))}%` }}>
                                                <span />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </>
                )}

                {paginaAtual === 3 && ( <DominiosPanel ficha={minhaFicha} updateFicha={updateFicha} callSave={callSave} /> )}
                {paginaAtual === 4 && ( <ClassificacaoPanel /> )}
                {paginaAtual === 5 && ( <RelicarioPanel /> )}
                {paginaAtual === 6 && ( <PactosPanel /> )}
                {paginaAtual === 7 && ( <AjustesPanel /> )}
                {paginaAtual === 8 && ( <CombateFichaPanel /> )}

            </div>

            <div className="grim-numero-pagina" aria-hidden="true">— {PAGINAS_FICHA[paginaAtual - 1]?.numeral} —</div>
        </div>
    );

    // 📖 Em qualquer estilo: Sumário fixo à esquerda (com o painel Aparência), a página no meio e, à direita, a carta, o
    // Poder e os vitais. Fora do Grimório o layout pega as cores do tema (ficha-layout-tema, em styles.css).
    return (
        <div className={`grim-ficha-layout${noGrimorio ? '' : ' ficha-layout-tema'}`}>
            <div className="grim-ficha-esquerda">
                <nav className="grim-sumario-ficha" aria-label="Sumário da ficha">
                    <span className="grim-sumario-ficha-titulo">Sumário</span>
                    {PAGINAS_FICHA.map(p => (
                        <button key={p.pagina} type="button" className={`grim-sumario-ficha-item${paginaAtual === p.pagina ? ' ativa' : ''}`}
                            aria-current={paginaAtual === p.pagina ? 'page' : undefined} onClick={() => mudarPagina(p.pagina)}>
                            <span className="grim-sumario-ficha-numeral">{p.numeral}</span>{p.nome}
                        </button>
                    ))}
                </nav>
                <AparenciaFicha
                    comPaletas={noGrimorio}
                    carta={localCarta}
                    coresBarras={localCoresBarras}
                    onCarta={(v) => handleStyleChange('carta', v)}
                    onBarras={(v) => handleStyleChange('coresBarras', v)}
                    ehCarta={ehMolduraCarta(localMolduraAvatar) && localModoMoldura === 'normal'}
                    onUsarCarta={() => { handleStyleChange('molduraAvatar', URL_CARTA_PRATA); handleStyleChange('modoMoldura', 'normal'); handleStyleChange('fotoNaMoldura', true); }}
                />
            </div>
            <div className="grim-ficha-centro">{paginaFicha}</div>
            <aside className="grim-ficha-lado" aria-label="Carta e vitais">
                <div className="grim-ficha-carta">{blocoRetrato}</div>
                {/* Na página I o Poder e os vitais já aparecem completos: o resumo só entra nas outras páginas. */}
                {paginaAtual !== 1 && (
                    <>
                    <section className="grim-caixa" aria-label="Poder máximo">
                        <div className="grim-caixa-linha"><span className="grim-caixa-rotulo">Poder máximo</span><span className="grim-caixa-miudo">{Number(isNaN(poderGlobal) ? 0 : poderGlobal).toExponential(2).replace('+', '').toUpperCase()}</span></div>
                        <div className="grim-caixa-poder">{formatarPoderCosmico(isNaN(poderGlobal) ? 0 : poderGlobal)}</div>
                        <div className="grim-caixa-linha"><span>Grau vital</span><strong>V{isNaN(vitalidadeGlobal) ? 0 : vitalidadeGlobal}</strong></div>
                        <div className="grim-caixa-linha"><span>Restrição</span><span>{supressao}%</span></div>
                    </section>
                    <section className="grim-caixa" aria-label="Vitais">
                        <div className="grim-caixa-rotulo">Vitais</div>
                        <VitalCompacto nome={getLabel('lblVida', 'Vida (HP)')} vitalKey="vida" ficha={minhaFicha} fator={fatoresVitaisAtual.vida} cor={barraDe('vida').cor} />
                        <VitalCompacto nome={getLabel('lblMana', 'Mana')} vitalKey="mana" ficha={minhaFicha} fator={fatoresVitaisAtual.mana} cor={barraDe('mana').cor} />
                        <VitalCompacto nome={getLabel('lblAura', 'Aura')} vitalKey="aura" ficha={minhaFicha} fator={fatoresVitaisAtual.aura} cor={barraDe('aura').cor} />
                        <VitalCompacto nome={getLabel('lblChakra', 'Chakra')} vitalKey="chakra" ficha={minhaFicha} fator={fatoresVitaisAtual.chakra} cor={barraDe('chakra').cor} />
                        <VitalCompacto nome={getLabel('lblCorpo', 'Corpo')} vitalKey="corpo" ficha={minhaFicha} fator={fatoresVitaisAtual.corpo} cor={barraDe('corpo').cor} />
                    </section>
                    </>
                )}
            </aside>
        </div>
    );
}