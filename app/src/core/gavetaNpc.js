// ==========================================
// 📦 GAVETA DE TOKENS — os NPCs da mesa (fichas com isNPC / bio.mesa 'npc', os mesmos do
// "Visor de Entidades > NPCs" da aba Mestre) entram no Mapa como personagens com um clique
// (a própria ficha ou uma cópia dela).
// ==========================================
import { getTetoVida, getVitalMax, getVitalMaxEstavel } from './vitals.js';
import { calcularFatorMultiplicadorForca } from './poder.js';
import { ehNpc } from './tipoPersonagem.js';

export const FAMILIA_SEM_CLA = 'Sem Clã / Bestas Soltas';

// A regra de "quem é NPC" vive em core/tipoPersonagem.js (re-exportada aqui pra quem já importava daqui).
export { ehNpc };

// Mesma regra do Visor de Entidades (MestreSubComponents.jsx): afiliação da Bio ou o "Clã de
// Origem" escrito no poder "📖 Linhagem & Lore".
export function getFamiliaNpc(ficha) {
    let familia = ficha?.bio?.afiliacao;
    if (!familia || String(familia).trim() === '') {
        const lorePoder = (ficha?.poderes || []).find(p => p && p.nome === '📖 Linhagem & Lore');
        if (lorePoder && lorePoder.descricao) {
            const match = String(lorePoder.descricao).match(/Clã de Origem:\s*(.*)/);
            if (match && match[1]) familia = match[1].trim();
        }
    }
    if (!familia || familia === 'Nenhum' || String(familia).trim() === '') return FAMILIA_SEM_CLA;
    return String(familia).trim();
}

// { familia: [{ nome, ficha }] } com os NPCs de `personagens`, em ordem alfabética.
export function agruparNpcsPorFamilia(personagens, busca = '') {
    const termo = String(busca || '').trim().toLowerCase();
    const grupos = {};
    Object.entries(personagens || {}).forEach(([nome, ficha]) => {
        if (!ehNpc(ficha)) return;
        if (termo && !String(nome).toLowerCase().includes(termo)) return;
        const familia = getFamiliaNpc(ficha);
        (grupos[familia] = grupos[familia] || []).push({ nome, ficha });
    });
    Object.values(grupos).forEach(l => l.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')));
    return grupos;
}

// Vida máxima BRUTA do NPC (mesma conta do card do Mestre e da Ficha: teto com o Multiplicador de
// Força da Vida) — é a unidade de hpMax/hpAtual dos alvos do combate.
export function getVidaMaxBrutaNpc(ficha) {
    if (!ficha) return 0;
    try {
        const fator = calcularFatorMultiplicadorForca(ficha, 'vida');
        const v = getTetoVida(getVitalMax('vida', ficha) * fator, 'vida', getVitalMaxEstavel('vida', ficha) * fator);
        return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (e) {
        return 0;
    }
}

// Próximas `quantidade` casas livres do Mapa (varre linha a linha a partir de [0,0]), pra os tokens
// novos não nascerem empilhados em cima de quem já está na cena.
export function posicoesLivres(ocupadas, quantidade, tamanho = 30) {
    const usadas = new Set((ocupadas || []).filter(p => p && p.x !== undefined).map(p => `${p.x},${p.y}`));
    const livres = [];
    for (let y = 0; y < tamanho && livres.length < quantidade; y++) {
        for (let x = 0; x < tamanho && livres.length < quantidade; x++) {
            if (!usadas.has(`${x},${y}`)) livres.push({ x, y });
        }
    }
    while (livres.length < quantidade) livres.push({ x: 0, y: 0 });
    return livres;
}

// Esconder tokens de entidade: o Mapa lê a invisibilidade de cenario.tokensOcultos (ver MapaGrelha.jsx/MapaCombate.jsx).
// Devolve um cenário NOVO (o original não é alterado), pronto pra salvarCenarioCompleto.
export function cenarioComTokensOcultos(cenario, ids) {
    const novo = JSON.parse(JSON.stringify(cenario || {}));
    const lista = Array.isArray(novo.tokensOcultos) ? novo.tokensOcultos : [];
    (ids || []).forEach(id => { if (id && !lista.includes(id)) lista.push(id); });
    novo.tokensOcultos = lista;
    return novo;
}

// 🧍 FICHA VIVA NO MAPA — a PRÓPRIA ficha do NPC entra na cena como um personagem
// qualquer: Vida, Poder, Combos, Reações e ataques salvos são os da ficha (o Mestre usa "Controlar" pra agir como ele).
// Campos a gravar na ficha (caminhos de salvarCamposPersonagem) pra ela aparecer na casa `pos` da cena `cenaId`.
export function camposPosicaoNaCena(cenaId, pos) {
    const cena = String(cenaId || 'default');
    const x = Math.trunc(Number(pos && pos.x)) || 0;
    const y = Math.trunc(Number(pos && pos.y)) || 0;
    const z = Math.trunc(Number(pos && pos.z)) || 0;
    const p = { x, y, z, cenaId: cena };
    return { [`posicoes/${cena}`]: p, posicao: { ...p } };
}

// 👥 CÓPIA DE FICHA — vários NPCs iguais na cena (4 capangas) sem token-boneco: cada cópia é uma ficha de NPC nova ("Rappa (2)"),
// igual à original (Poderes, Combos, Reações, ataques salvos). O nome NÃO usa "#": a chave do Firebase troca "#" por "_" (sanitizarNome)
// e a cópia colidiria com ela mesma.
const chaveDoNome = (n) => String(n).replace(/[.#$[\]/]/g, '_').trim();
export function nomeDaCopia(nome, nomesExistentes = []) {
    const usados = new Set((nomesExistentes || []).map(chaveDoNome));
    const base = String(nome || '').replace(/\s*(\(\d+\)|[#_]\d+)$/, '').trim() || 'NPC';
    for (let n = 2; n < 1000; n++) {
        const candidato = `${base} (${n})`;
        if (!usados.has(chaveDoNome(candidato))) return candidato;
    }
    return `${base} (${Date.now()})`;
}
// A cópia já nasce com a posição na cena (campos de camposPosicaoNaCena), sem esperar uma segunda gravação.
// A cópia nasce FORA da luta do original: sem iniciativa (a não ser que venha em `camposPosicao.iniciativa`), sem as Condições dele
// e sem os contadores da luta (Adaptação por tipo/Infinita, análise) — o resto da ficha (Vida, Poderes, Combos...) vem igual.
export function fichaCopiaDeNpc(ficha, camposPosicao = null) {
    const copia = JSON.parse(JSON.stringify(ficha || {}));
    delete copia.posicoes; delete copia.posicao;
    delete copia.iniciativa; delete copia.condicoes;
    if (copia.combate && typeof copia.combate === 'object') { delete copia.combate.adaptacaoTipos; delete copia.combate.adaptacaoInfinita; delete copia.combate.adaptacaoAnalise; }
    copia.isNPC = true;
    Object.keys(camposPosicao || {}).forEach((caminho) => {
        if (caminho.startsWith('posicoes/')) { copia.posicoes = { ...(copia.posicoes || {}), [caminho.slice(9)]: camposPosicao[caminho] }; }
        else copia[caminho] = camposPosicao[caminho];
    });
    return copia;
}
