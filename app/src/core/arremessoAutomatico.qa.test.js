import { describe, it, expect, vi } from 'vitest';
import {
    vantagemDePoder, motivoDoArremesso, casasDoArremesso, forcaDoArremesso, arremessoAutomaticoLigado,
    dadosDoGolpe, resolverTesteDeArremesso, trajetoriaAutomatica,
    PCT_VIDA_QUE_ARREMESSA, CASAS_MINIMAS, PODER_AUTOMATICO, PODER_COM_SURPRESA,
} from './arremessoAutomatico';
import { getVidaMaxExibidaFicha } from './danoProporcional';
import { FATOR_EXIBICAO_VITAIS } from './vitals';
import { ALTURA_MAXIMA } from './obstaculos';

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (extra = {}) => ({
    vida: barra(5000000), forca: { base: 1000000 }, constituicao: { base: 1000000 }, divisores: {}, poderes: [], inventario: [], passivas: [], combate: {}, ...extra,
});
const com = (...ids) => ficha({ condicoes: ids.map(id => ({ id, stacks: 1 })) });
const dados = (...valores) => { const fila = [...valores]; return vi.fn(() => fila.shift()); };

describe('constantes', () => {
    it('limiares acordados', () => {
        expect([PCT_VIDA_QUE_ARREMESSA, CASAS_MINIMAS, PODER_AUTOMATICO, PODER_COM_SURPRESA]).toEqual([25, 2, 2, 1.5]);
    });
});

describe('vantagemDePoder', () => {
    it.each([
        [200, 100, 2], [199.99, 100, 1], [150, 100, 1], [149.99, 100, 0], [100, 100, 0], [50, 100, 0],
        [1e30, 1, 2], [10, 0, 2], ['200', '100', 2],
    ])('atacante %s x alvo %s = %i', (a, d, esperado) => expect(vantagemDePoder(a, d)).toBe(esperado));
    it.each([
        [null, 100], [100, null], [undefined, 100], [100, undefined], ['', 100], [100, ''], ['abc', 1], [1, NaN], [Infinity, 1], [0, 0], [0, 100], [-5, -10],
    ])('sem Poder para comparar (%s, %s) = 0', (a, d) => expect(vantagemDePoder(a, d)).toBe(0));
});

describe('motivoDoArremesso', () => {
    it.each([
        [{ empurrao: 3 }, 'empurra'],
        [{ empurrao: 3, pctVida: 90, vantagem: 2, dano: 1 }, 'empurra'],
        [{ pctVida: 25 }, 'golpe'],
        [{ pctVida: 24.99 }, null],
        [{ pctVida: 80, vantagem: 2, dano: 1 }, 'golpe'],
        [{ vantagem: 2, dano: 1 }, 'poder'],
        [{ vantagem: 2, dano: 0 }, null],
        [{ vantagem: 1, dano: 100 }, null],
        [{ empurrao: -2, pctVida: 0 }, null],
        [{ empurrao: 'abc' }, null],
        [{}, null],
    ])('%j -> %s', (g, esperado) => expect(motivoDoArremesso(g)).toBe(esperado));
    it('sem argumento não lança', () => expect(motivoDoArremesso()).toBeNull());
});

describe('casasDoArremesso', () => {
    it.each([
        [0, 2], [1, 2], [4.9, 2], [5, 2], [9.99, 2], [10, 4], [25, 10], [27.5, 10], [50, 20], [74.9, 28], [75, 30], [80, 30], [100, 30], [-10, 2], [NaN, 2],
    ])('%s%% da Vida -> %i casas', (pctVida, casas) => expect(casasDoArremesso({ pctVida })).toBe(casas));
    it('Empurra usa o número da técnica, com teto de 30', () => {
        expect(casasDoArremesso({ empurrao: 1, pctVida: 100 })).toBe(1);
        expect(casasDoArremesso({ empurrao: 99 })).toBe(30);
    });
    it('sem argumento devolve o mínimo', () => expect(casasDoArremesso()).toBe(2));
});

describe('forcaDoArremesso', () => {
    it.each([
        [0, 0, 0], [4.9, 0, 0], [5, 0, 1], [15, 0, 3], [25, 0, 5], [50, 0, 10], [0, 1, 3], [0, 2, 6], [25, 2, 11], [undefined, undefined, 0],
    ])('pct %s, vantagem %s -> %i', (pctVida, vantagem, f) => expect(forcaDoArremesso({ pctVida, vantagem })).toBe(f));
    it('sem argumento = 0', () => expect(forcaDoArremesso()).toBe(0));
});

describe('arremessoAutomaticoLigado', () => {
    it('ligado por padrão; só arremessoManual === true desliga', () => {
        expect(arremessoAutomaticoLigado(undefined)).toBe(true);
        expect(arremessoAutomaticoLigado({})).toBe(true);
        expect(arremessoAutomaticoLigado({ arremessoManual: null })).toBe(true);
        expect(arremessoAutomaticoLigado({ arremessoManual: true })).toBe(false);
    });
});

describe('dadosDoGolpe', () => {
    const f = ficha();
    const max = getVidaMaxExibidaFicha(f) * FATOR_EXIBICAO_VITAIS;
    it('percentual sobre a Vida máxima gravada', () => {
        const r = dadosDoGolpe({ ficha: f, dano: 10, vidaAntes: max, vidaDepois: max * 0.7 });
        expect(r.pct).toBeCloseTo(30, 6);
        expect(r).toMatchObject({ vantagem: 0, dano: 10, anulado: false });
    });
    it('cura ou valores ausentes dão 0; overkill para em 100', () => {
        expect(dadosDoGolpe({ ficha: f, dano: -5, vidaAntes: 10, vidaDepois: 100 })).toMatchObject({ pct: 0, dano: 0 });
        expect(dadosDoGolpe({ ficha: f }).pct).toBe(0);
        expect(dadosDoGolpe({ ficha: f, vidaAntes: max * 3, vidaDepois: 0 }).pct).toBe(100);
    });
    it('Vida máxima desconhecida não divide por zero', () => {
        expect(dadosDoGolpe({ ficha: null, vidaAntes: 100, vidaDepois: 0 }).pct).toBe(0);
    });
    it('Disputa de Poder: vantagem e anulado', () => {
        expect(dadosDoGolpe({ ficha: f, disputa: { ativa: true, poderAtacante: 200, poderDefensor: 100, fator: 2 } })).toMatchObject({ vantagem: 2, anulado: false });
        expect(dadosDoGolpe({ ficha: f, disputa: { ativa: true, poderAtacante: 1, poderDefensor: 100, fator: 0 } }).anulado).toBe(true);
        expect(dadosDoGolpe({ ficha: f, disputa: { ativa: false, poderAtacante: 200, poderDefensor: 100, fator: 0 } })).toMatchObject({ vantagem: 0, anulado: false });
    });
    it('não expõe o Poder de ninguém', () => {
        const r = dadosDoGolpe({ ficha: f, disputa: { ativa: true, poderAtacante: 987654, poderDefensor: 100, fator: 1 } });
        expect(Object.keys(r).sort()).toEqual(['anulado', 'dano', 'pct', 'vantagem']);
    });
});

describe('resolverTesteDeArremesso', () => {
    it.each([['paralisado', 'Paralisado'], ['inconsciente', 'Inconsciente']])('%s falha sem rolar', (id, nome) => {
        const rolar = dados();
        expect(resolverTesteDeArremesso({ fichaAlvo: com(id), rolar })).toEqual({ resistiu: false, automatico: nome, desvantagem: false });
        expect(rolar).not.toHaveBeenCalled();
    });
    it('vantagem 2 falha sem rolar', () => {
        const rolar = dados();
        expect(resolverTesteDeArremesso({ fichaAlvo: ficha(), vantagem: 2, rolar }).automatico).toBe('Poder muito superior');
        expect(rolar).not.toHaveBeenCalled();
    });
    it.each([['surpreso', 'Surpreso'], ['cego', 'Cego'], ['cegosurdo', 'Cego']])('%s com atacante 1,5x falha sem teste', (id, nome) => {
        const r = resolverTesteDeArremesso({ fichaAlvo: com(id), vantagem: 1, rolar: dados() });
        expect(r).toMatchObject({ resistiu: false, automatico: `${nome} e atacante bem mais forte` });
    });
    it.each([['surpreso'], ['cego'], ['cegosurdo']])('%s sem vantagem testa com desvantagem (menor de 2 dados)', (id) => {
        const r = resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: com(id), rolar: dados(10, 19, 3) });
        expect(r).toMatchObject({ desvantagem: true, automatico: null, resistiu: false });
        expect(r.alvo.dado).toBe(3);
    });
    it('1,5x sem condição: ainda há teste, sem desvantagem', () => {
        const rolar = dados(5, 18);
        const r = resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha(), vantagem: 1, rolar });
        expect(r).toMatchObject({ resistiu: true, desvantagem: false, automatico: null });
        expect(rolar).toHaveBeenCalledTimes(2);
    });
    it('empate: o alvo se segura; 1 abaixo: voa', () => {
        const a = resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha(), rolar: dados(12, 12) });
        expect(a.atacante.total).toBe(a.alvo.total);
        expect(a.resistiu).toBe(true);
        expect(resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha(), rolar: dados(12, 11) }).resistiu).toBe(false);
    });
    it('alvo usa o melhor entre Força e Constituição', () => {
        const r = resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha({ forca: { base: 1000000 }, constituicao: { base: 9000000 } }), rolar: dados(1, 1) });
        expect(r.alvo).toMatchObject({ atributo: 'Constituição', mod: 90 });
        const s = resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha({ forca: { base: 9000000 } }), rolar: dados(1, 1) });
        expect(s.alvo).toMatchObject({ atributo: 'Força', mod: 90 });
    });
    it('atacante sem ficha rola com modificador 0', () => {
        const r = resolverTesteDeArremesso({ fichaAtacante: undefined, fichaAlvo: ficha(), rolar: dados(20, 1) });
        expect(r.atacante).toEqual({ dado: 20, mod: 0, total: 20, atributo: 'Força' });
    });
    it('rolador padrão fica entre 1 e 20', () => {
        for (let i = 0; i < 100; i++) {
            const r = resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha() });
            expect(r.atacante.dado).toBeGreaterThanOrEqual(1);
            expect(r.alvo.dado).toBeLessThanOrEqual(20);
        }
    });
});

describe('trajetoriaAutomatica', () => {
    const p = (x, y, z = 0) => ({ x, y, z });
    it('na linha do atacante até o alvo', () => {
        expect(trajetoriaAutomatica(p(0, 0), p(2, 0), 4)).toEqual({ x: 6, y: 0, z: 0 });
        expect(trajetoriaAutomatica(p(5, 5), p(5, 4), 3)).toEqual({ x: 5, y: 1, z: 0 });
        expect(trajetoriaAutomatica(p(0, 0), p(3, 4), 5)).toEqual({ x: 6, y: 8, z: 0 });
    });
    it('golpe de cima joga para baixo; de baixo joga para cima', () => {
        expect(trajetoriaAutomatica(p(0, 0, 6), p(2, 0, 0), 4)).toEqual({ x: 6, y: 0, z: -12 });
        expect(trajetoriaAutomatica(p(0, 0, 0), p(2, 0, 6), 4)).toEqual({ x: 6, y: 0, z: 18 });
    });
    it('mesma casa na vertical usa a escala', () => {
        expect(trajetoriaAutomatica(p(3, 3, 10), p(3, 3, 0), 4, 2)).toEqual({ x: 3, y: 3, z: -8 });
        expect(trajetoriaAutomatica(p(3, 3, 0), p(3, 3, 5), 4)).toEqual({ x: 3, y: 3, z: 11 });
        expect(trajetoriaAutomatica(p(3, 3, 1), p(3, 3, 0), 4, 'abc')).toEqual({ x: 3, y: 3, z: -6 });
    });
    it('sem direção = null', () => {
        expect(trajetoriaAutomatica(p(1, 1, 2), p(1, 1, 2), 4)).toBeNull();
        expect(trajetoriaAutomatica(null, p(1, 1), 4)).toBeNull();
        expect(trajetoriaAutomatica(p(1, 1), null, 4)).toBeNull();
        expect(trajetoriaAutomatica(p(0, 0), p(1, 1), 0)).toBeNull();
    });
    it('altura limitada', () => {
        expect(trajetoriaAutomatica(p(0, 0, -5000), p(1, 0, 0), 30).z).toBe(ALTURA_MAXIMA);
        expect(trajetoriaAutomatica(p(0, 0, 5000), p(1, 0, 0), 30).z).toBe(-ALTURA_MAXIMA);
    });
});
