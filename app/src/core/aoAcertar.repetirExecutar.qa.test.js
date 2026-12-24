import { describe, it, expect } from 'vitest';
import { normalizarAoAcertar, resolverAoAcertarNoAlvo, execucaoDoGolpe, TIPOS_NO_ALVO } from './aoAcertar';
import { danosAdiados, somarDanoAdiado, cobrarDanosAdiados, CAMINHO_DANOS_ADIADOS, LIMITE_DANOS_ADIADOS } from './danoAdiado';
import { dispararEventoNaFicha } from './gatilhosAplicar';

const rep = (valor, o = {}) => ({ tipo: 'repetirDanoAlvo', valor, ...o });
const exe = (valor, o = {}) => ({ tipo: 'executarAlvo', valor, ...o });

describe('normalizarAoAcertar: novos tipos', () => {
    it('sao tipos do alvo; valor e sempre % ate 100', () => {
        expect(TIPOS_NO_ALVO).toEqual(expect.arrayContaining(['repetirDanoAlvo', 'executarAlvo']));
        expect(normalizarAoAcertar([rep(250, { modo: 'percMax' }), exe('12,5', { apenasCritico: true })])).toEqual([
            { tipo: 'repetirDanoAlvo', modo: 'fixo', valor: 100 }, { tipo: 'executarAlvo', modo: 'fixo', valor: 12.5, apenasCritico: true },
        ]);
    });
    it('invalidos saem', () => expect(normalizarAoAcertar([rep(0), rep(-1), exe('x'), exe(''), null])).toEqual([]));
});

describe('execucaoDoGolpe', () => {
    it('a maior %, respeitando apenasCritico', () => {
        const l = [exe(10), exe(30, { apenasCritico: true }), rep(50)];
        expect(execucaoDoGolpe(l, false).valor).toBe(10);
        expect(execucaoDoGolpe(l, true).valor).toBe(30);
    });
    it('nada: null', () => { expect(execucaoDoGolpe([], true)).toBeNull(); expect(execucaoDoGolpe(null)).toBeNull(); expect(execucaoDoGolpe(undefined)).toBeNull(); });
});

describe('resolverAoAcertarNoAlvo: repetirDanoAlvo', () => {
    const alvo = (o = {}) => ({ iniciativa: 12, combate: {}, ...o });
    it('grava a parte do dano (piso)', () => {
        const r = resolverAoAcertarNoAlvo([rep(50, { origem: 'Raio' })], alvo(), { dano: 101 });
        expect(r.campos[CAMINHO_DANOS_ADIADOS]).toEqual([{ valor: 50, origem: 'Raio' }]);
        expect(r.textos).toHaveLength(1);
    });
    it('soma ao que ja havia e a outra entrada do mesmo golpe', () => {
        const r = resolverAoAcertarNoAlvo([rep(50, { origem: 'A' }), rep(10, { origem: 'B' })], alvo({ combate: { danosAdiados: [{ valor: 7, origem: 'x' }] } }), { dano: 100 });
        expect(r.campos[CAMINHO_DANOS_ADIADOS].map(d => d.valor)).toEqual([7, 50, 10]);
    });
    it('sem dano, parte < 1, fora da ordem de turno, apenasCritico sem critico: nada', () => {
        expect(resolverAoAcertarNoAlvo([rep(50)], alvo()).campos).toEqual({});
        expect(resolverAoAcertarNoAlvo([rep(1)], alvo(), { dano: 50 }).campos).toEqual({});
        expect(resolverAoAcertarNoAlvo([rep(50)], alvo({ iniciativa: 0 }), { dano: 50 }).campos).toEqual({});
        expect(resolverAoAcertarNoAlvo([rep(50, { apenasCritico: true })], alvo(), { dano: 50 }).campos).toEqual({});
    });
    it('usa nome do atacante sem origem', () => expect(resolverAoAcertarNoAlvo([rep(100)], alvo(), { dano: 3, nomeAtacante: 'Heroi' }).campos[CAMINHO_DANOS_ADIADOS]).toEqual([{ valor: 3, origem: 'Heroi' }]));
});

describe('danoAdiado', () => {
    it('le lista, objeto do Firebase, null e lixo', () => {
        expect(danosAdiados(null)).toEqual([]);
        expect(danosAdiados({ combate: { danosAdiados: null } })).toEqual([]);
        expect(danosAdiados({ combate: { danosAdiados: 'abc' } })).toEqual([]);
        expect(danosAdiados({ combate: { danosAdiados: { 2: { valor: '5.9' }, 4: null, 5: { valor: -1 } } } })).toEqual([{ valor: 5, origem: '' }]);
    });
    it('somar ignora invalido e limita a lista', () => {
        expect(somarDanoAdiado({}, 0)).toEqual([]);
        expect(somarDanoAdiado({}, 'x')).toEqual([]);
        const cheia = { combate: { danosAdiados: Array.from({ length: LIMITE_DANOS_ADIADOS }, (_, i) => ({ valor: i + 1 })) } };
        const l = somarDanoAdiado(cheia, 999);
        expect(l).toHaveLength(LIMITE_DANOS_ADIADOS); expect(l[0].valor).toBe(2); expect(l.at(-1).valor).toBe(999);
    });
    it('cobrar uma vez so', () => {
        const f = { combate: { danosAdiados: [{ valor: 1000, origem: 'Raio' }, { valor: 5, origem: 'Raio' }] } };
        const r = cobrarDanosAdiados(f);
        expect(r.total).toBe(1005); expect(r.texto).toContain('Raio'); expect(r.texto).toContain('1.005');
        expect(f.combate.danosAdiados).toBeNull();
        expect(cobrarDanosAdiados(f)).toEqual({ total: 0, texto: '' });
        expect(cobrarDanosAdiados({})).toEqual({ total: 0, texto: '' });
        expect(cobrarDanosAdiados(null)).toEqual({ total: 0, texto: '' });
    });
    it('fim de luta limpa e informa o caminho', () => {
        const f = { combate: { danosAdiados: [{ valor: 3 }] }, poderes: [] };
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, {});
        expect(f.combate.danosAdiados).toBeNull();
        expect(r.caminhos).toContain(CAMINHO_DANOS_ADIADOS);
        const r2 = dispararEventoNaFicha({ combate: {}, poderes: [] }, { tipo: 'fimDeLuta' }, {});
        expect(r2.caminhos).not.toContain(CAMINHO_DANOS_ADIADOS);
    });
});
