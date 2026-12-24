import { describe, it, expect } from 'vitest';
import { fatorPoderDoGolpe, ATRIBUTO_PODER_DO_GOLPE, LIMITE_PODER_DO_GOLPE } from './poderDoGolpe';
import { getPoderParaDisputa } from './disputaPoder';
import { normalizarQuando, passaQuando, montarContextoDeCombate, condicoesDoGolpe, desvantagemImpostaAoAtacante } from './efeitosCondicionais';
import { calcularAcerto } from './engine';

const stat = (atual, base = 1000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const ef = (valor, quando, atributo = ATRIBUTO_PODER_DO_GOLPE) => ({ atributo, propriedade: 'base', valor, ...(quando ? { quando } : {}) });
const ficha = (efeitos = [], extra = {}) => ({
    vida: stat(1000000), mana: stat(100000), aura: stat(100000), chakra: stat(100000), corpo: stat(100000),
    forca: stat(100), destreza: stat(100),
    poderes: efeitos.length ? [{ id: 'pg', nome: 'P', ativa: true, efeitos }] : [], inventario: [], passivas: [], ataquesElementais: [], ...extra,
});
const espada = { id: 'a1', tipo: 'arma', equipado: true, armaTipo: 'espada', nome: 'E' };
const arco = { id: 'a2', tipo: 'arma', equipado: true, armaTipo: 'arco', nome: 'A' };
const tecAura = { id: 't1', nome: 'T', equipado: true, custoValor: 10, energiaCombustao: 'aura' };

describe('fatorPoderDoGolpe', () => {
    it('sem o efeito, sem ficha ou sem golpe: 1', () => {
        expect(fatorPoderDoGolpe(ficha(), {})).toBe(1);
        expect(fatorPoderDoGolpe(null, {})).toBe(1);
        expect(fatorPoderDoGolpe(ficha([ef(50)]), null)).toBe(1);
        expect(fatorPoderDoGolpe(ficha([ef(50)]), undefined)).toBe(1);
    });
    it('soma varios efeitos (e valores em texto)', () => {
        expect(fatorPoderDoGolpe(ficha([ef(50), ef('25')]), {})).toBeCloseTo(1.75);
    });
    it('valores invalidos contam 0; limite superior; nunca negativo', () => {
        expect(fatorPoderDoGolpe(ficha([ef('abc'), ef(null)]), {})).toBe(1);
        expect(fatorPoderDoGolpe(ficha([ef(1e9)]), {})).toBe(1 + LIMITE_PODER_DO_GOLPE / 100);
        expect(fatorPoderDoGolpe(ficha([ef(-500)]), {})).toBe(0);
    });
    it('golpe_energia:aura com energias informadas e declaradas', () => {
        const f = ficha([ef(50, 'golpe_energia:aura')]);
        expect(fatorPoderDoGolpe(f, { energias: ['aura'] })).toBeCloseTo(1.5);
        expect(fatorPoderDoGolpe(f, { energias: ['mana'] })).toBe(1);
        expect(fatorPoderDoGolpe(f, {})).toBe(1);
        expect(fatorPoderDoGolpe({ ...f, ataquesElementais: [tecAura] }, {})).toBeCloseTo(1.5);
    });
    it('corpo a corpo x distancia pela arma', () => {
        const efs = [ef(100, 'golpe_corpo_a_corpo'), ef(10, 'golpe_a_distancia')];
        expect(fatorPoderDoGolpe(ficha(efs, { inventario: [espada] }), {})).toBeCloseTo(2);
        expect(fatorPoderDoGolpe(ficha(efs, { inventario: [arco] }), {})).toBeCloseTo(1.1);
    });
    it('ataque_com_vantagem usa vantagemLiquida', () => {
        const f = ficha([ef(30, 'ataque_com_vantagem')]);
        expect(fatorPoderDoGolpe(f, { vantagemLiquida: 1 })).toBeCloseTo(1.3);
        expect(fatorPoderDoGolpe(f, { vantagemLiquida: 0 })).toBe(1);
        expect(fatorPoderDoGolpe(f, { vantagemLiquida: -1 })).toBe(1);
    });
});

describe('getPoderParaDisputa com poder_do_golpe', () => {
    it('sem o efeito nada muda com ou sem golpe', () => {
        const f = ficha();
        expect(getPoderParaDisputa(f, 1, {})).toBeCloseTo(getPoderParaDisputa(f, 1));
    });
    it('com o efeito multiplica so quando ha golpe', () => {
        const f = ficha([ef(50)]);
        const sem = getPoderParaDisputa(f, 1);
        expect(sem).toBeGreaterThan(0);
        expect(getPoderParaDisputa(f, 1, {}) / sem).toBeCloseTo(1.5);
    });
});

describe('condicoes golpe_*', () => {
    it('normalizarQuando', () => {
        expect(normalizarQuando('golpe_energia:aura')).toBe('golpe_energia:aura');
        expect(normalizarQuando('GOLPE_ENERGIA:Aura')).toBe('golpe_energia:aura');
        expect(normalizarQuando('golpe_corpo_a_corpo')).toBe('golpe_corpo_a_corpo');
        expect(normalizarQuando('golpe_a_distancia')).toBe('golpe_a_distancia');
        expect(normalizarQuando('golpe_energia')).toBeNull();
        expect(normalizarQuando('golpe_energia:fogo')).toBeNull();
    });
    it('passaQuando falha fechada sem contexto', () => {
        ['golpe_energia:aura', 'golpe_corpo_a_corpo', 'golpe_a_distancia'].forEach(q => {
            expect(passaQuando({ quando: q }, {})).toBe(false);
            expect(passaQuando({ quando: q }, montarContextoDeCombate(ficha([], { inventario: [espada], ataquesElementais: [tecAura] })))).toBe(false);
        });
    });
    it('condicoesDoGolpe, inclusive nulos', () => {
        expect(condicoesDoGolpe(ficha([], { inventario: [arco], ataquesElementais: [tecAura] }))).toEqual({ golpeEnergias: ['aura'], golpeTipo: 'projetil' });
        expect(condicoesDoGolpe(null)).toEqual({ golpeEnergias: [], golpeTipo: '' });
        expect(condicoesDoGolpe(ficha([], { inventario: null, ataquesElementais: null, poderes: null }))).toEqual({ golpeEnergias: [], golpeTipo: 'golpe' });
    });
    it('desvantagem_atacante com golpe_a_distancia olha a arma do ATACANTE', () => {
        const def = ficha([ef(1, 'golpe_a_distancia', 'desvantagem_atacante')], { inventario: [espada] });
        expect(desvantagemImpostaAoAtacante(def, ficha([], { inventario: [arco] }))).toBe(1);
        expect(desvantagemImpostaAoAtacante(def, ficha([], { inventario: [espada] }))).toBe(0);
        const defArqueiro = ficha([ef(1, 'golpe_a_distancia', 'desvantagem_atacante')], { inventario: [arco] });
        expect(desvantagemImpostaAoAtacante(defArqueiro, ficha([], { inventario: [espada] }))).toBe(0);
        expect(desvantagemImpostaAoAtacante(defArqueiro, null)).toBe(0);
    });
    it('calcularAcerto: vantagem so no corpo a corpo', () => {
        const rolar = (inv) => {
            const f = ficha([ef(1, 'golpe_corpo_a_corpo', 'vantagem')], { inventario: inv });
            return calcularAcerto({ qD: 1, fD: 20, prof: 0, usarProf: false, bonus: 0, sels: ['destreza'], minhaFicha: f, itensEquipados: inv });
        };
        expect(rolar([espada]).vantagemLiquida).toBe(1);
        expect(rolar([]).vantagemLiquida).toBe(1);
        expect(rolar([arco]).vantagemLiquida).toBeUndefined();
    });
    it('calcularAcerto: vantagem condicionada a golpe de aura', () => {
        const f = ficha([ef(1, 'golpe_energia:aura', 'vantagem')], { ataquesElementais: [tecAura] });
        const r = calcularAcerto({ qD: 1, fD: 20, prof: 0, usarProf: false, bonus: 0, sels: ['destreza'], minhaFicha: f, itensEquipados: [] });
        expect(r.vantagemLiquida).toBe(1);
    });
});
