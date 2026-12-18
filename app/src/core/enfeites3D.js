// ==========================================
// 🌲 ENFEITES EM VOLTA DO TABULEIRO 3D — regras puras.
// Fora das casas não há jogo, mas o mundo não acaba na borda: o mesmo bioma continua com prédios, árvores, rochas... de
// verdade em 3D, espalhados pelo mesmo plano do cenário (core/cenariosGerados.js) sobre o mesmo terreno (que continua para
// fora), cada vez mais raros com a distância até sumirem na névoa. Só visual: não são obstáculos, ninguém anda nem voa lá.
// ==========================================
import { terrenoEm, normalizarFundo, planoDoBioma, criarRng, TAMANHO_CENARIO } from './cenariosGerados';
import { casasDoObjeto } from './obstaculos';
import { formaDoObstaculo, metrosEmCasas } from './relevo3D';

export const ALCANCE_DOS_ENFEITES = 0.8; // em "tabuleiros": até onde vão os enfeites para cada lado
export const DENSIDADE_NA_BORDA = 1; // perto da borda, a mesma densidade do cenário
export const DENSIDADE_NO_FIM = 0.25; // no fim do alcance, um quarto
export const FOLGA_DA_BORDA = 0.6; // casas: nenhum enfeite encosta na borda do tabuleiro
export const ALTURA_NA_BORDA = 2.5; // casas: perto do tabuleiro os enfeites são baixos (não tapam a vista de quem olha de fora)
export const SUBIDA_POR_CASA = 0.7; // casas de altura a mais por casa de distância da borda (a "arquibancada" cresce para fora)
const TENTATIVAS_POR_OBJETO = 12;

// Altura máxima de um enfeite a esta distância (casas) da borda do tabuleiro.
export function alturaMaximaNaDistancia(d) {
    return ALTURA_NA_BORDA + Math.max(0, Number(d) || 0) * SUBIDA_POR_CASA;
}
const TAMANHO_DO_BALDE = 4; // casas: grade para checar a distância mínima sem comparar com todos

// Distância (em casas) de um ponto até o retângulo do tabuleiro [0, lado] × [0, lado]; 0 dentro dele.
export function distanciaAteOTabuleiro(x, y, lado) {
    const dx = Math.max(0 - x, 0, x - lado);
    const dy = Math.max(0 - y, 0, y - lado);
    return Math.hypot(dx, dy);
}

// Chance de manter um enfeite a esta distância da borda (cai em linha reta até DENSIDADE_NO_FIM no fim do alcance).
export function densidadeNaDistancia(d, alcance) {
    if (!(alcance > 0)) return 0;
    const t = Math.min(1, Math.max(0, d / alcance));
    return DENSIDADE_NA_BORDA + (DENSIDADE_NO_FIM - DENSIDADE_NA_BORDA) * t;
}

// Os objetos espalhados em volta: [{ tipo, x, y, tamanho, variante, ... }] com x, y em casas (fora do tabuleiro). Mesmo
// fundo e mesmo tamanho de mapa => mesma lista para todo mundo (sorteio pela semente).
export function enfeitesEmVolta(fundoBruto, mapSize) {
    const fundo = normalizarFundo(fundoBruto);
    const lado = Number(mapSize);
    if (!fundo || !(lado > 0)) return [];
    const realista = fundo.detalhe === 'elaborado';
    const alcance = Math.round(lado * ALCANCE_DOS_ENFEITES);
    const rng = criarRng(fundo.semente * 104729 + 3);
    const total = (lado + 2 * alcance) ** 2 - lado ** 2; // área do anel em volta
    const lista = [];
    const baldes = new Map();
    const balde = (x, y) => `${Math.floor(x / TAMANHO_DO_BALDE)}_${Math.floor(y / TAMANHO_DO_BALDE)}`;
    const vizinhos = (x, y) => {
        const bx = Math.floor(x / TAMANHO_DO_BALDE); const by = Math.floor(y / TAMANHO_DO_BALDE);
        const achados = [];
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) achados.push(...(baldes.get(`${bx + i}_${by + j}`) || []));
        return achados;
    };
    planoDoBioma(fundo.bioma, realista).forEach((plano) => {
        const tamanhoMedio = (plano.tamanho?.[0] ?? 1) + ((plano.tamanho?.[1] ?? 1) - (plano.tamanho?.[0] ?? 1)) / 2;
        // Só o que tem forma 3D (o resto é desenho no chão: flores, tufos...).
        if (!casasDoObjeto({ tipo: plano.tipo, x: 0, y: 0, tamanho: Math.max(tamanhoMedio, 1) })) return;
        // Mesma densidade do tabuleiro da cena: no de 30 como sempre; maior, mais aberto (objetos crescem com o lado).
        const densidade = (plano.quantidade / (TAMANHO_CENARIO * TAMANHO_CENARIO)) * Math.min(1, TAMANHO_CENARIO / lado);
        const alvo = Math.round(densidade * total);
        const distMin = plano.distMin ?? 1.4;
        let colocados = 0; let tentativas = 0;
        while (colocados < alvo && tentativas < alvo * TENTATIVAS_POR_OBJETO) {
            tentativas++;
            const x = -alcance + rng() * (lado + 2 * alcance);
            const y = -alcance + rng() * (lado + 2 * alcance);
            const tam = (plano.tamanho?.[0] ?? 1) + rng() * ((plano.tamanho?.[1] ?? 1) - (plano.tamanho?.[0] ?? 1));
            const sorteioDensidade = rng(); const sorteioVariante = rng(); const extra = plano.extra ? plano.extra(rng) : {};
            if (!casasDoObjeto({ tipo: plano.tipo, x, y, tamanho: tam })) continue; // pequeno demais para ser 3D (pedrinha): não ocupa lugar
            const d = distanciaAteOTabuleiro(x, y, lado);
            if (d < tam * 0.6 + FOLGA_DA_BORDA) continue; // não encosta no tabuleiro
            if (sorteioDensidade > densidadeNaDistancia(d, alcance)) { colocados++; continue; } // mais raro longe (conta como "lugar já pensado")
            const terreno = terrenoEm(fundo.bioma, x, y, fundo.semente, true, realista);
            if (plano.em === 'rua' ? terreno.solo !== 'rua' : !terreno.solido) continue;
            if (vizinhos(x, y).some(o => Math.hypot(o.x - x, o.y - y) < Math.max(distMin, (o.tamanho + 0.5) * 0.9))) continue;
            const objeto = { tipo: plano.tipo, x, y, tamanho: Math.round(tam * 100) / 100, variante: Math.floor(sorteioVariante * (plano.variantes || 1)), ...extra };
            lista.push(objeto);
            const k = balde(x, y);
            if (!baldes.has(k)) baldes.set(k, []);
            baldes.get(k).push(objeto);
            colocados++;
        }
    });
    return lista;
}

const cache = new Map();
// Os enfeites como colunas de relevo (o mesmo formato de relevoDaCena, para Relevo3D desenhar): só casas FORA do tabuleiro.
export function blocosEmVolta(fundoBruto, mapSize, escala) {
    const fundo = normalizarFundo(fundoBruto);
    if (!fundo || !(mapSize > 0)) return [];
    const chave = `${fundo.bioma}|${fundo.semente}|${fundo.detalhe}|${mapSize}|${escala}`;
    if (cache.has(chave)) return cache.get(chave);
    const porCasa = new Map();
    enfeitesEmVolta(fundo, mapSize).forEach((o) => {
        const ocupa = casasDoObjeto(o);
        if (!ocupa) return;
        ocupa.casas.forEach(([x, y]) => {
            if (x >= 0 && y >= 0 && x < mapSize && y < mapSize) return; // dentro do tabuleiro só valem as regras
            const k = `${x}_${y}`;
            const atual = porCasa.get(k);
            if (!atual || atual.obstaculo.altura < ocupa.obstaculo.altura) porCasa.set(k, { x, y, obstaculo: ocupa.obstaculo });
        });
    });
    const blocos = [];
    porCasa.forEach(({ x, y, obstaculo }) => {
        const distancia = distanciaAteOTabuleiro(x + 0.5, y + 0.5, mapSize);
        const altura = Math.min(metrosEmCasas(obstaculo.altura, escala), alturaMaximaNaDistancia(distancia));
        if (!(altura > 0)) return;
        blocos.push({
            x, y, altura, metros: obstaculo.altura, tipo: 'enfeite', forma: formaDoObstaculo(obstaculo),
            variante: Number.isInteger(obstaculo.variante) && obstaculo.variante > 0 ? obstaculo.variante : 0, nome: obstaculo.nome,
        });
    });
    if (cache.size > 6) cache.clear();
    cache.set(chave, blocos);
    return blocos;
}
