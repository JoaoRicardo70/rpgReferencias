import { describe, it, expect } from 'vitest';
import { normalizarGatilhos, normalizarAcaoGatilho, normalizarCondicaoGatilho, descreverGatilho, descreverAcaoGatilho } from './gatilhos';
import { aplicarDanoNaVida } from './danoVida';
import { aplicarAcoesNoRascunho } from './gatilhosAplicar';
import { alvoDaCategoria } from './alvoDano';
import { ELEMENTOS_SISTEMA } from './elementos';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS as F } from './vitals';

const vital = (atual = 0) => ({ base: 100000000, atual });
const acao = (extra = {}) => ({ tipo: 'restaurarEnergia', energia: 'mana', modo: 'fixo', valor: 50, ...extra });
const gat = (condicoes = [], extra = {}) => ({ id: 'g', nome: 'Absorver', evento: { tipo: 'atingido' }, condicoes, acoes: [acao()], ...extra });
const ficha = (gatilhos = [gat()]) => ({
    vida: { base: 100000000, atual: 100000 * F }, mana: vital(), aura: vital(), chakra: vital(), corpo: vital(),
    poderes: [{ id: 1, nome: 'P', ativa: true, gatilhos: normalizarGatilhos(gatilhos).gatilhos }], combate: {},
});
const bater = (f, golpe, dano = 100) => aplicarDanoNaVida(f, dano, { nome: 'Heroi', fatorVida: 1, golpe });
const aplicar = (f, a, ctx = {}) => aplicarAcoesNoRascunho(f, [{ ...a, chave: 'c', fonteNome: 'P' }], { nome: 'Heroi', ...ctx });

describe('acao restaurarEnergia', () => {
    it.each([['fixo', 50], ['percMax', 10], ['percDanoRecebido', 200]])('normaliza o modo %s', (modo, valor) => {
        expect(normalizarAcaoGatilho(acao({ modo, valor }))).toEqual({ tipo: 'restaurarEnergia', energia: 'mana', modo, valor });
    });
    it('limita e usa fixo para modo desconhecido', () => {
        expect(normalizarAcaoGatilho(acao({ modo: 'percMax', valor: 500 })).valor).toBe(100);
        expect(normalizarAcaoGatilho(acao({ modo: 'percDanoRecebido', valor: 5000 })).valor).toBe(1000);
        expect(normalizarAcaoGatilho(acao({ modo: 'zzz' })).modo).toBe('fixo');
    });
    it.each([[{ valor: 0 }], [{ valor: -1 }], [{ valor: 'x' }], [{ valor: '' }], [{ energia: 'vida' }], [{ energia: '' }], [{ energia: undefined }]])('invalido %o => null', (extra) => {
        expect(normalizarAcaoGatilho(acao(extra))).toBeNull();
    });
    it('fixo: pontos da tela na escala gravada', () => {
        const f = ficha();
        const r = aplicar(f, acao());
        expect(f.mana.atual).toBe(50 * F);
        expect(r.textos[0]).toContain('recuperou 50 de mana');
        expect([...r.caminhos]).toContain('mana/atual');
    });
    it('percMax', () => {
        const f = ficha();
        aplicar(f, acao({ modo: 'percMax', valor: 10 }));
        expect(f.mana.atual).toBeCloseTo(getTetoExibidoComFator('mana', f) * 0.1, 3);
    });
    it('percDanoRecebido; sem dano conhecido nao faz nada', () => {
        const f = ficha();
        aplicar(f, acao({ modo: 'percDanoRecebido', valor: 50 }), { danoRecebido: 80 });
        expect(f.mana.atual).toBe(40 * F);
        const g = ficha();
        const r = aplicar(g, acao({ modo: 'percDanoRecebido', valor: 50 }));
        expect(g.mana.atual).toBe(0);
        expect(r.textos).toEqual([]);
    });
    it('todas: as 4 energias, sem tocar na Vida', () => {
        const f = ficha();
        const vida = f.vida.atual;
        aplicar(f, acao({ energia: 'todas' }));
        ['mana', 'aura', 'chakra', 'corpo'].forEach(k => expect(f[k].atual).toBe(50 * F));
        expect(f.vida.atual).toBe(vida);
    });
    it('teto: para no maximo e quem esta acima nao perde', () => {
        const f = ficha();
        const t = getTetoExibidoComFator('mana', f);
        f.mana.atual = t - 1;
        aplicar(f, acao());
        expect(f.mana.atual).toBe(t);
        f.aura.atual = getTetoExibidoComFator('aura', f) * 2;
        const acima = f.aura.atual;
        aplicar(f, acao({ energia: 'aura' }));
        expect(f.aura.atual).toBe(acima);
    });
    it('energia ausente na ficha e ignorada', () => {
        const f = ficha();
        delete f.chakra;
        expect(() => aplicar(f, acao({ energia: 'chakra' }))).not.toThrow();
        expect(f.chakra).toBeUndefined();
    });
    it('descricao', () => {
        expect(descreverAcaoGatilho(acao({ energia: 'todas', modo: 'percDanoRecebido', valor: 30 }))).toBe('recuperar 30% do dano recebido de todas as energias');
        expect(descreverAcaoGatilho(acao({ modo: 'percMax', valor: 10 }))).toBe('recuperar 10% do máximo de mana');
    });
});

describe('condicao golpe_recebido', () => {
    it('polaridade: golpe sem elemento polarizado nao vale', () => {
        const f = ficha([gat(['golpe_recebido:pol:yin'])]);
        bater(f, { nivel: 'normal' });
        expect(f.mana.atual).toBe(0);
    });
    it.each(['golpe_recebido:raio', 'golpe_recebido:fogo', 'golpe_recebido:tipo:golpe', 'golpe_recebido:pol:yin'])('%s e aceita', (c) => {
        expect(normalizarCondicaoGatilho(c)).toBe(c);
    });
    it('canoniza e recusa o que nao existe', () => {
        expect(normalizarCondicaoGatilho('GOLPE_RECEBIDO : Fogo')).toBe('golpe_recebido:fogo');
        expect(normalizarCondicaoGatilho('golpe_recebido:banana')).toBeNull();
        expect(normalizarGatilhos([gat(['golpe_recebido:banana'])]).gatilhos).toEqual([]);
    });
    it('descricao usa o rotulo', () => {
        expect(descreverGatilho(normalizarGatilhos([gat(['golpe_recebido:fogo'])]).gatilhos[0])).toContain('o golpe for de Fogo');
    });
    const caso = (cond, golpe, ativa) => {
        const f = ficha([gat([cond])]);
        bater(f, { nivel: 'normal', ...golpe });
        expect(f.mana.atual).toBe(ativa ? 50 * F : 0);
    };
    it('elemento', () => {
        caso('golpe_recebido:fogo', { elemento: 'fogo' }, true);
        caso('golpe_recebido:fogo', { elemento: 'Fogo' }, true);
        caso('golpe_recebido:fogo', { elemento: 'raio' }, false);
        caso('golpe_recebido:fogo', {}, false);
    });
    it('categoria inteira de elementos', () => {
        const de = (id) => alvoDaCategoria(ELEMENTOS_SISTEMA.find(e => e.id === id).categoria);
        caso(`golpe_recebido:${de('fogo')}`, { elemento: 'fogo' }, true);
        caso(`golpe_recebido:${de('fogo')}`, {}, false);
    });
    it('dano:', () => {
        caso('golpe_recebido:dano:energetico', { tiposDano: ['energetico'] }, true);
        caso('golpe_recebido:dano:energetico', { tiposDano: [] }, false);
        caso('golpe_recebido:dano:energetico', {}, false);
    });
    it('tipo:', () => {
        caso('golpe_recebido:tipo:golpe', { tipoGolpe: 'golpe' }, true);
        caso('golpe_recebido:tipo:projetil', { tipoGolpe: 'projetil' }, true);
        caso('golpe_recebido:tipo:golpe', { tipoGolpe: 'projetil' }, false);
        caso('golpe_recebido:tipo:projetil', { tipoGolpe: '' }, false);
    });
    it('dano sem golpe nao vale em danoQueZeraria; com golpe vale', () => {
        const g = { id: 'z', evento: { tipo: 'danoQueZeraria' }, condicoes: ['golpe_recebido:fogo'], acoes: [{ tipo: 'definirVida', valor: 1 }] };
        const sem = ficha([g]);
        bater(sem, undefined, 1e9);
        expect(sem.vida.atual).toBe(0);
        const com = ficha([g]);
        bater(com, { nivel: 'normal', elemento: 'fogo' }, 1e9);
        expect(com.vida.atual).toBe(F);
    });
    it('percDanoRecebido em golpe real', () => {
        const f = ficha([{ ...gat(['golpe_recebido:fogo']), acoes: [acao({ modo: 'percDanoRecebido', valor: 50 })] }]);
        bater(f, { nivel: 'normal', elemento: 'fogo' }, 100);
        expect(f.mana.atual).toBe(50 * F);
    });
});
