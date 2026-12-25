import { describe, it, expect } from 'vitest';
import {
    normalizarAcesso, acessoDaSingularidade, acessoEfetivo, despertaresTotais, resumoDespertares, proximoDegrau,
    motivoMarco, divisorIndividualDaFicha, ligarReducaoAutomatica, desligarReducaoAutomatica, ehASingularidade,
    itensDesbloqueados, ACESSO_EFETIVO_MAX, MARCOS_SINGULARIDADE,
} from './singularidadeAcesso.js';

const grau0 = (extra = {}, raiz = {}) => ({ hierarquia: { singularidade: '0', ...extra }, ...raiz });

describe('normalizarAcesso', () => {
    it('arredonda para baixo em degraus de 5', () => {
        expect(normalizarAcesso(10)).toBe(10);
        expect(normalizarAcesso(14)).toBe(10);
        expect(normalizarAcesso(14.99)).toBe(10);
        expect(normalizarAcesso('15')).toBe(15);
        expect(normalizarAcesso(4)).toBe(0);
    });
    it('limita a 100', () => {
        expect(normalizarAcesso(100)).toBe(100);
        expect(normalizarAcesso(250)).toBe(100);
        expect(normalizarAcesso(Infinity)).toBe(0);
    });
    it('inválidos e negativos viram 0', () => {
        [undefined, null, '', 'abc', NaN, -5, -100, {}, [], '10%'].forEach(v => expect(normalizarAcesso(v)).toBe(0));
    });
});

describe('acessoDaSingularidade', () => {
    it('usa o campo singularidadeAcesso', () => {
        expect(acessoDaSingularidade(grau0({ singularidadeAcesso: 35 }))).toBe(35);
        expect(acessoDaSingularidade(grau0({ singularidadeAcesso: '52' }))).toBe(50);
    });
    it('o campo tem prioridade sobre a descrição', () => {
        expect(acessoDaSingularidade(grau0({ singularidadeAcesso: 20, singularidadeDesc: '10%' }))).toBe(20);
        expect(acessoDaSingularidade(grau0({ singularidadeAcesso: 0, singularidadeDesc: '10%' }))).toBe(0);
    });
    it('sem o campo, aceita uma descrição que seja só "10%"', () => {
        expect(acessoDaSingularidade(grau0({ singularidadeDesc: '10%' }))).toBe(10);
        expect(acessoDaSingularidade(grau0({ singularidadeDesc: '  10 % ' }))).toBe(10);
        expect(acessoDaSingularidade(grau0({ singularidadeAcesso: '', singularidadeDesc: '12,5%' }))).toBe(10);
        expect(acessoDaSingularidade(grau0({ singularidadeAcesso: null, singularidadeDesc: '45%' }))).toBe(45);
    });
    it('descrição com mais texto não vale', () => {
        expect(acessoDaSingularidade(grau0({ singularidadeDesc: 'Tenho 10% do acesso' }))).toBe(0);
        expect(acessoDaSingularidade(grau0({ singularidadeDesc: '10' }))).toBe(0);
        expect(acessoDaSingularidade(grau0({ singularidadeDesc: '10% de tudo' }))).toBe(0);
    });
    it('ficha vazia/ausente → 0', () => {
        expect(acessoDaSingularidade(undefined)).toBe(0);
        expect(acessoDaSingularidade({})).toBe(0);
        expect(acessoDaSingularidade({ hierarquia: null })).toBe(0);
    });
});

describe('acessoEfetivo e despertaresTotais', () => {
    it('até 75 é igual; depois cada 5% vale 25%', () => {
        expect(acessoEfetivo(0)).toBe(0);
        expect(acessoEfetivo(10)).toBe(10);
        expect(acessoEfetivo(75)).toBe(75);
        expect(acessoEfetivo(80)).toBe(100);
        expect(acessoEfetivo(85)).toBe(125);
        expect(acessoEfetivo(100)).toBe(200);
        expect(acessoEfetivo(100)).toBe(ACESSO_EFETIVO_MAX);
        expect(acessoEfetivo(999)).toBe(200);
        expect(acessoEfetivo(-1)).toBe(0);
    });
    it('Despertares = efetivo / 5', () => {
        expect(despertaresTotais(0)).toBe(0);
        expect(despertaresTotais(10)).toBe(2);
        expect(despertaresTotais(50)).toBe(10);
        expect(despertaresTotais(75)).toBe(15);
        expect(despertaresTotais(80)).toBe(20);
        expect(despertaresTotais(100)).toBe(40);
        expect(despertaresTotais('lixo')).toBe(0);
    });
});

describe('resumoDespertares / itensDesbloqueados', () => {
    const marca = { despertarSingularidade: { entradaId: 'x', em: 1 } };
    it('conta itens com despertarSingularidade em poderes e ataquesElementais', () => {
        const f = grau0({ singularidadeAcesso: 10 }, {
            poderes: [{ nome: 'A', ...marca }, { nome: 'B' }],
            ataquesElementais: [{ nome: 'C', ...marca }],
        });
        expect(resumoDespertares(f)).toEqual({ acesso: 10, efetivo: 10, total: 2, usados: 2, livres: 0 });
    });
    it('aceita listas como objeto (Firebase)', () => {
        const f = grau0({ singularidadeAcesso: 20 }, {
            poderes: { a: { nome: 'A', ...marca }, b: null },
            ataquesElementais: { z: { nome: 'C', ...marca }, y: { nome: 'D' } },
        });
        expect(itensDesbloqueados(f)).toHaveLength(2);
        expect(resumoDespertares(f).livres).toBe(2);
    });
    it('marca que não é objeto não conta', () => {
        const f = grau0({ singularidadeAcesso: 10 }, { poderes: [{ nome: 'A', despertarSingularidade: true }, { nome: 'B', despertarSingularidade: 'x' }] });
        expect(resumoDespertares(f).usados).toBe(0);
    });
    it('livres nunca negativo', () => {
        const f = grau0({ singularidadeAcesso: 5 }, { poderes: [{ ...marca }, { ...marca }, { ...marca }] });
        expect(resumoDespertares(f)).toMatchObject({ total: 1, usados: 3, livres: 0 });
    });
    it('ficha sem nada', () => {
        expect(resumoDespertares(undefined)).toEqual({ acesso: 0, efetivo: 0, total: 0, usados: 0, livres: 0 });
    });
});

describe('proximoDegrau', () => {
    it('sobe 5% e diz quantos Despertares ganha', () => {
        expect(proximoDegrau(10)).toEqual({ acesso: 15, despertares: 1, marco: '' });
        expect(proximoDegrau(75)).toEqual({ acesso: 80, despertares: 5, marco: '' });
        expect(proximoDegrau(95)).toEqual({ acesso: 100, despertares: 5, marco: '' });
    });
    it('anuncia os marcos', () => {
        expect(proximoDegrau(45).marco).toBe('Infinities');
        expect(proximoDegrau(70).marco).toMatch(/Singularidades/);
    });
    it('em 100% não há próximo', () => {
        expect(proximoDegrau(100)).toBeNull();
        expect(proximoDegrau(150)).toBeNull();
    });
    it('valor inválido começa do 0', () => {
        expect(proximoDegrau('x')).toEqual({ acesso: 5, despertares: 1, marco: '' });
    });
    it('MARCOS_SINGULARIDADE lista 50, 75 e 80', () => {
        expect(MARCOS_SINGULARIDADE.map(m => m.acesso)).toEqual([50, 75, 80]);
    });
});

describe('motivoMarco', () => {
    it('Infinity abaixo de 50 barra; em 50 libera', () => {
        expect(motivoMarco('infinity', 45)).toMatch(/50%/);
        expect(motivoMarco('Infinities', 10)).toMatch(/Infinities/);
        expect(motivoMarco('infinity', 50)).toBe('');
    });
    it('Singularidade abaixo de 75 barra', () => {
        expect(motivoMarco('singularidade', 70)).toMatch(/75%/);
        expect(motivoMarco('singularidade', 75)).toBe('');
    });
    it('extrauniversal abaixo de 75 barra, mesmo sendo Habilidade', () => {
        expect(motivoMarco('habilidade', 70, { extrauniversal: true })).toMatch(/extrauniversais/);
        expect(motivoMarco('habilidade', 75, { extrauniversal: true })).toBe('');
    });
    it('técnica, Habilidade, Forma, Poder e categoria desconhecida são livres', () => {
        ['tecnica', 'habilidade', 'forma', 'poder', 'ocular', 'qualquer', '', undefined].forEach(c => expect(motivoMarco(c, 0)).toBe(''));
    });
});

describe('divisorIndividualDaFicha', () => {
    const natsu = (acesso, reducao) => ({
        divisorPoder: '3000000',
        hierarquia: { singularidade: '0', singularidadeDesc: '10%', ...(acesso == null ? {} : { singularidadeAcesso: acesso }), ...(reducao ? { singularidadeReducao: reducao } : {}) },
    });
    const ref = { ligada: true, acessoRef: 10, divisorRef: 3000000 };

    it('sem redução ligada devolve o divisorPoder manual', () => {
        expect(divisorIndividualDaFicha(natsu(null), 10)).toBe(3000000);
        expect(divisorIndividualDaFicha(natsu(50, { ...ref, ligada: false }), 10)).toBe(3000000);
        expect(divisorIndividualDaFicha(natsu(50, { ...ref, ligada: 'true' }), 10)).toBe(3000000);
        expect(Number.isNaN(divisorIndividualDaFicha({}, 10))).toBe(true);
    });
    it('só vale com Grau 0', () => {
        const f = natsu(50, ref);
        f.hierarquia.singularidade = '1';
        expect(divisorIndividualDaFicha(f, 10)).toBe(3000000);
        f.hierarquia.singularidade = 0; // número 0 também conta como Grau 0
        expect(divisorIndividualDaFicha(f, 10)).not.toBe(3000000);
    });
    it('divisorRef inválido → manual', () => {
        [0, -1, 'x', null, undefined, NaN].forEach(d => {
            expect(divisorIndividualDaFicha(natsu(50, { ...ref, divisorRef: d }), 10)).toBe(3000000);
        });
    });
    it('caso real (Natsu): 10% = 3.000.000; 50% ≈ 129.872; 100% = divisor da mesa', () => {
        expect(divisorIndividualDaFicha(natsu(null, ref), 1)).toBeCloseTo(3000000, 3);
        expect(divisorIndividualDaFicha(natsu(10, ref), 1)).toBeCloseTo(3000000, 3);
        const d50 = divisorIndividualDaFicha(natsu(50, ref), 1);
        expect(Math.round(d50)).toBeGreaterThanOrEqual(129800);
        expect(Math.round(d50)).toBeLessThanOrEqual(129950);
        expect(divisorIndividualDaFicha(natsu(100, ref), 1)).toBeCloseTo(1, 6);
        expect(divisorIndividualDaFicha(natsu(100, ref), 1000)).toBeCloseTo(1000, 4);
        expect(divisorIndividualDaFicha(natsu(100, ref), '250')).toBeCloseTo(250, 4);
    });
    it('mesa inválida usa 1 no fim', () => {
        [undefined, 0, -3, 'x'].forEach(m => expect(divisorIndividualDaFicha(natsu(100, ref), m)).toBeCloseTo(1, 6));
    });
    it('é monótono: mais acesso, divisor menor', () => {
        let antes = Infinity;
        for (let a = 10; a <= 100; a += 5) {
            const d = divisorIndividualDaFicha(natsu(a, ref), 1);
            expect(d).toBeLessThan(antes);
            antes = d;
        }
    });
    it('abaixo do ponto calibrado fica no divisorRef (sem extrapolar)', () => {
        expect(divisorIndividualDaFicha(natsu(0, { ...ref, acessoRef: 30 }), 1)).toBeCloseTo(3000000, 3);
        expect(divisorIndividualDaFicha(natsu(5, ref), 1)).toBeCloseTo(3000000, 3);
    });
    it('calibrado já em 100% devolve o divisorRef', () => {
        expect(divisorIndividualDaFicha(natsu(100, { ...ref, acessoRef: 100 }), 1)).toBe(3000000);
    });
});

describe('ligarReducaoAutomatica / desligarReducaoAutomatica', () => {
    it('primeira vez: calibra com o divisor e o acesso atuais (Poder não muda)', () => {
        const f = { divisorPoder: '3000000', hierarquia: { singularidade: '0', singularidadeDesc: '10%' } };
        expect(ligarReducaoAutomatica(f, 1)).toBe(true);
        expect(f.hierarquia.singularidadeAcesso).toBe(10);
        expect(f.hierarquia.singularidadeReducao).toEqual({ ligada: true, acessoRef: 10, divisorRef: 3000000 });
        expect(divisorIndividualDaFicha(f, 1)).toBeCloseTo(3000000, 3);
    });
    it('sem divisor manual usa o da mesa; sem os dois, 1', () => {
        const a = { hierarquia: { singularidade: '0', singularidadeAcesso: 20 } };
        ligarReducaoAutomatica(a, '500');
        expect(a.hierarquia.singularidadeReducao.divisorRef).toBe(500);
        const b = { divisorPoder: 'x', hierarquia: { singularidade: '0' } };
        ligarReducaoAutomatica(b, 0);
        expect(b.hierarquia.singularidadeReducao).toEqual({ ligada: true, acessoRef: 0, divisorRef: 1 });
    });
    it('religar reaproveita a calibração anterior', () => {
        const f = { divisorPoder: '3000000', hierarquia: { singularidade: '0', singularidadeAcesso: 10 } };
        ligarReducaoAutomatica(f, 1);
        expect(desligarReducaoAutomatica(f)).toBe(true);
        expect(f.hierarquia.singularidadeReducao).toEqual({ ligada: false, acessoRef: 10, divisorRef: 3000000 });
        f.hierarquia.singularidadeAcesso = 50;
        f.divisorPoder = '7';
        expect(ligarReducaoAutomatica(f, 1)).toBe(true);
        expect(f.hierarquia.singularidadeReducao).toEqual({ ligada: true, acessoRef: 10, divisorRef: 3000000 });
    });
    it('não liga fora do Grau 0 nem sem ficha', () => {
        const f = { divisorPoder: '10', hierarquia: { singularidade: '2' } };
        expect(ligarReducaoAutomatica(f, 1)).toBe(false);
        expect(f.hierarquia.singularidadeReducao).toBeUndefined();
        expect(ligarReducaoAutomatica(null, 1)).toBe(false);
        expect(ligarReducaoAutomatica({}, 1)).toBe(false);
    });
    it('desligar sem redução → false', () => {
        expect(desligarReducaoAutomatica({})).toBe(false);
        expect(desligarReducaoAutomatica(null)).toBe(false);
        expect(desligarReducaoAutomatica({ hierarquia: {} })).toBe(false);
    });
    it('ehASingularidade', () => {
        expect(ehASingularidade({ hierarquia: { singularidade: '0' } })).toBe(true);
        expect(ehASingularidade({ hierarquia: { singularidade: 0 } })).toBe(true);
        expect(ehASingularidade({ hierarquia: { singularidade: '' } })).toBe(false);
        expect(ehASingularidade({ hierarquia: { singularidade: '3' } })).toBe(false);
        expect(ehASingularidade(null)).toBe(false);
    });
});
