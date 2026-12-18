import { describe, it, expect } from 'vitest';
import { TAMANHOS_MAPA, TAMANHO_CENARIO, tamanhoValido, tamanhoDaCena, normalizarFundo, fundoGeradoDaCena, descreverCenario, chaveDoFundo } from './cenariosGerados';
import { obstaculosAutomaticos, pintarCasa, calcularArremesso, marcasDaRespostaIA } from './obstaculos';

const cena = (extra = {}) => ({ nome: 'C', img: '', fundo: { bioma: 'floresta', semente: 42, detalhe: 'simples' }, ...extra });

describe('🗺️ tamanho do mapa por cena', () => {
    it('tamanhos válidos; o resto (e cenas antigas) fica 30', () => {
        expect(TAMANHOS_MAPA).toEqual([30, 45, 60]);
        expect(tamanhoValido(60)).toBe(60);
        expect(tamanhoValido('45')).toBe(45);
        expect(tamanhoValido(31)).toBe(30);
        expect(tamanhoValido(undefined)).toBe(30);
        expect(tamanhoDaCena(null)).toBe(30);
        expect(tamanhoDaCena({ tamanho: 60 })).toBe(60);
    });
    it('cena de 30 gera EXATAMENTE o mesmo cenário de antes (mesma chave, mesmos objetos)', () => {
        const antigo = descreverCenario({ bioma: 'floresta', semente: 42, detalhe: 'simples' });
        const agora = descreverCenario(fundoGeradoDaCena(cena()));
        expect(agora.objetos).toEqual(antigo.objetos);
        expect(chaveDoFundo(fundoGeradoDaCena(cena()))).toBe('floresta|42|simples');
    });
    it('o tamanho vem da cena, não do fundo guardado', () => {
        expect(fundoGeradoDaCena(cena({ tamanho: 60 })).tamanho).toBe(60);
        expect(fundoGeradoDaCena({ ...cena(), fundo: { bioma: 'floresta', semente: 42, tamanho: 60 } }).tamanho).toBe(30);
        expect(chaveDoFundo(fundoGeradoDaCena(cena({ tamanho: 60 })))).toBe('floresta|42|simples|60');
    });
    it('cena de 60: objetos pelo mapa inteiro, ~2x mais em 4x a área (mais aberto), dentro dos limites', () => {
        const d30 = descreverCenario(fundoGeradoDaCena(cena()));
        const d60 = descreverCenario(fundoGeradoDaCena(cena({ tamanho: 60 })));
        expect(d60.tamanho).toBe(60);
        expect(d60.objetos.length).toBeGreaterThan(d30.objetos.length * 1.5);
        expect(d60.objetos.length).toBeLessThan(d30.objetos.length * 2.6);
        expect(d60.objetos.some(o => o.x > 40 && o.y > 40)).toBe(true);
        expect(d60.objetos.every(o => o.x >= 0 && o.y >= 0 && o.x < 60 && o.y < 60)).toBe(true);
    });
    it('obstáculos automáticos chegam além da casa 30 no mapa de 60 (e não no de 30)', () => {
        const chaves30 = [...obstaculosAutomaticos(cena()).keys()].map(k => k.split('_').map(Number));
        const chaves60 = [...obstaculosAutomaticos(cena({ tamanho: 60 })).keys()].map(k => k.split('_').map(Number));
        expect(chaves30.every(([x, y]) => x < 30 && y < 30)).toBe(true);
        expect(chaves60.some(([x, y]) => x >= 30 || y >= 30)).toBe(true);
        expect(chaves60.every(([x, y]) => x < 60 && y < 60)).toBe(true);
    });
    it('pintar casa respeita o tamanho da cena', () => {
        expect(Object.keys(pintarCasa({}, cena(), 40, 40, 'medio', 3))).toHaveLength(0);
        expect(Object.keys(pintarCasa({}, cena({ tamanho: 60 }), 40, 40, 'medio', 3))).toEqual(['40_40']);
    });
    it('a borda do mapa para o voo pelo lado da cena', () => {
        const de = { x: 25, y: 5, z: 0 }; const para = { x: 45, y: 5, z: 0 };
        const r30 = calcularArremesso({ de, para, obstaculos: new Map() });
        const r60 = calcularArremesso({ de, para, obstaculos: new Map(), lado: 60 });
        expect(r30.destino.x).toBeLessThan(30);
        expect(r60.destino.x).toBe(45);
    });
    it('marcas da IA proporcionais ao lado do mapa', () => {
        const texto = JSON.stringify({ obstaculos: [{ tipo: 'medio', caixa: [500, 500, 520, 520] }] });
        expect(Object.keys(marcasDaRespostaIA(texto))).toContain('15_15');
        expect(Object.keys(marcasDaRespostaIA(texto, 60))).toContain('30_30');
    });
    it('normalizarFundo guarda o tamanho válido', () => {
        expect(normalizarFundo({ bioma: 'neve', tamanho: 45 }).tamanho).toBe(45);
        expect(normalizarFundo({ bioma: 'neve', tamanho: 999 }).tamanho).toBe(TAMANHO_CENARIO);
    });
});
