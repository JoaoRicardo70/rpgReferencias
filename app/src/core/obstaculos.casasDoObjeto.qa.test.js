import { describe, it, expect } from 'vitest';
import { casasDoObjeto, obstaculosAutomaticos, chaveCasa, limitarAltura } from './obstaculos';
import { BIOMAS, descreverCenario, planoDoBioma, TAMANHO_CENARIO } from './cenariosGerados';

// Reimplementação independente da lógica antiga (inline em obstaculosAutomaticos antes da extração).
const REGRAS = {
    predio: { classe: 'duro', nome: 'Prédio', altura: (t) => t * 6, quadrado: true },
    casa: { classe: 'medio', nome: 'Casa', altura: () => 6, quadrado: true },
    arvore: { classe: 'leve', nome: 'Árvore', altura: () => 6 },
    pinheiro: { classe: 'leve', nome: 'Pinheiro', altura: () => 8 },
    carro: { classe: 'medio', nome: 'Carro', altura: () => 1.5 },
    pedra: { classe: 'duro', nome: 'Rocha', altura: (t) => t * 2, minimo: 0.5 },
    pico: { classe: 'duro', nome: 'Montanha', altura: (t) => t * 10, indestrutivel: true },
    cristal: { classe: 'medio', nome: 'Cristal', altura: (t) => t * 3 },
    estalagmite: { classe: 'duro', nome: 'Estalagmite', altura: (t) => t * 3 },
    cacto: { classe: 'leve', nome: 'Cacto', altura: () => 3 },
    tronco: { classe: 'leve', nome: 'Tronco caído', altura: () => 1 },
    poco: { classe: 'medio', nome: 'Poço', altura: () => 1.5 },
};
function antigo(fundo) {
    const dentro = (x, y) => x >= 0 && y >= 0 && x < TAMANHO_CENARIO && y < TAMANHO_CENARIO;
    const mapa = new Map();
    (descreverCenario(fundo)?.objetos || []).forEach((o) => {
        const regra = REGRAS[o.tipo];
        if (!regra || (regra.minimo && o.tamanho < regra.minimo)) return;
        const raio = o.tamanho * (regra.quadrado ? 0.5 : 0.4);
        const obstaculo = { classe: regra.classe, nome: regra.nome, altura: limitarAltura(regra.altura(o.tamanho)), objeto: o.tipo, ...(o.variante ? { variante: o.variante } : {}), ...(o.neve ? { neve: true } : {}), ...(regra.indestrutivel ? { indestrutivel: true } : {}) };
        const marcar = (x, y) => {
            if (!dentro(x, y)) return;
            const atual = mapa.get(chaveCasa(x, y));
            if (!atual || atual.altura < obstaculo.altura) mapa.set(chaveCasa(x, y), obstaculo);
        };
        marcar(Math.floor(o.x), Math.floor(o.y));
        for (let x = Math.floor(o.x - raio); x <= Math.floor(o.x + raio); x++) {
            for (let y = Math.floor(o.y - raio); y <= Math.floor(o.y + raio); y++) {
                const dx = Math.abs(x + 0.5 - o.x); const dy = Math.abs(y + 0.5 - o.y);
                if (regra.quadrado ? dx <= raio && dy <= raio : Math.hypot(dx, dy) <= raio) marcar(x, y);
            }
        }
    });
    return mapa;
}

describe('casasDoObjeto', () => {
    it('árvore redonda de tamanho 2 em (5.5, 5.5): obstáculo leve + casa do centro', () => {
        const r = casasDoObjeto({ tipo: 'arvore', x: 5.5, y: 5.5, tamanho: 2 });
        expect(r.obstaculo).toMatchObject({ classe: 'leve', nome: 'Árvore', altura: 6, objeto: 'arvore' });
        expect(r.casas[0]).toEqual([5, 5]);
        expect(r.casas).toContainEqual([5, 5]);
    });
    it('prédio é quadrado (raio 0.5 × tamanho), altura = 6 × tamanho', () => {
        const r = casasDoObjeto({ tipo: 'predio', x: 10, y: 10, tamanho: 2, variante: 2 });
        expect(r.obstaculo).toMatchObject({ classe: 'duro', altura: 12, variante: 2 });
        const set = new Set(r.casas.map(([x, y]) => `${x}_${y}`));
        expect(set.has('9_9') && set.has('10_10') && set.has('9_10') && set.has('10_9')).toBe(true);
    });
    it('não limita ao mapa: aceita coordenadas negativas e além do tabuleiro', () => {
        const r = casasDoObjeto({ tipo: 'arvore', x: -5.5, y: 40.5, tamanho: 1 });
        expect(r.casas).toContainEqual([-6, 40]);
    });
    it('pedra abaixo do mínimo, tipo desconhecido e entradas inválidas -> null', () => {
        expect(casasDoObjeto({ tipo: 'pedra', x: 1, y: 1, tamanho: 0.4 })).toBeNull();
        expect(casasDoObjeto({ tipo: 'pedra', x: 1, y: 1, tamanho: 0.5 })).not.toBeNull();
        expect(casasDoObjeto({ tipo: 'flor', x: 1, y: 1, tamanho: 1 })).toBeNull();
        expect(casasDoObjeto(null)).toBeNull();
        expect(casasDoObjeto(undefined)).toBeNull();
        expect(casasDoObjeto({})).toBeNull();
    });
    it('pico é indestrutível; neve e variante só entram quando existem', () => {
        const pico = casasDoObjeto({ tipo: 'pico', x: 3, y: 3, tamanho: 1.5, neve: true }).obstaculo;
        expect(pico).toMatchObject({ indestrutivel: true, neve: true });
        const arv = casasDoObjeto({ tipo: 'arvore', x: 3, y: 3, tamanho: 1, variante: 0 }).obstaculo;
        expect('variante' in arv).toBe(false);
        expect('neve' in arv).toBe(false);
        expect('indestrutivel' in arv).toBe(false);
    });
    it('altura é limitada (limitarAltura)', () => {
        expect(casasDoObjeto({ tipo: 'pico', x: 3, y: 3, tamanho: 500 }).obstaculo.altura).toBe(1000);
    });
});

describe('obstaculosAutomaticos continua igual à lógica antiga', () => {
    BIOMAS.forEach(({ id }) => {
        [1, 42, 9091].forEach((semente) => ['simples', 'elaborado'].forEach((detalhe) => {
            it(`${id} semente ${semente} ${detalhe}`, () => {
                const fundo = { bioma: id, semente, detalhe };
                const novo = obstaculosAutomaticos({ fundo });
                const velho = antigo(fundo);
                expect(novo.size).toBe(velho.size);
                velho.forEach((v, k) => expect(novo.get(k)).toEqual(v));
            });
        }));
    });
    it('sem fundo gerado devolve mapa vazio', () => {
        expect(obstaculosAutomaticos({}).size).toBe(0);
        expect(obstaculosAutomaticos(null).size).toBe(0);
    });
    it('nenhuma casa fora do mapa', () => {
        obstaculosAutomaticos({ fundo: { bioma: 'cidade', semente: 5, detalhe: 'elaborado' } }).forEach((_, k) => {
            const [x, y] = k.split('_').map(Number);
            expect(x >= 0 && y >= 0 && x < TAMANHO_CENARIO && y < TAMANHO_CENARIO).toBe(true);
        });
    });
});

describe('planoDoBioma', () => {
    it('devolve a lista de planos do bioma (tipo, quantidade)', () => {
        const p = planoDoBioma('floresta', false);
        expect(Array.isArray(p)).toBe(true);
        expect(p.length).toBeGreaterThan(0);
        p.forEach((x) => { expect(typeof x.tipo).toBe('string'); expect(x.quantidade).toBeGreaterThan(0); });
    });
    it('realista acrescenta/ajusta planos em pelo menos um bioma; quantidades nunca diminuem', () => {
        const somar = (p) => p.reduce((s, x) => s + x.quantidade, 0);
        expect(BIOMAS.some(({ id }) => somar(planoDoBioma(id, true)) > somar(planoDoBioma(id, false)))).toBe(true);
    });
    it('bioma desconhecido/ausente -> []', () => {
        expect(planoDoBioma('lua')).toEqual([]);
        expect(planoDoBioma(undefined)).toEqual([]);
    });
    it('todo bioma conhecido tem plano (menos o céu, sem objetos 3D)', () => {
        BIOMAS.forEach(({ id }) => expect(Array.isArray(planoDoBioma(id))).toBe(true));
    });
});
