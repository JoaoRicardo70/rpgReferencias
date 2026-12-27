import { describe, it, expect } from 'vitest';
import {
    PACOTES_TECNICAS, tecnicasDoPacote, tecnicasForaDosModelos, itemParaModelo, tecnicasForaDaFicha, adicionarPacoteNaFicha,
} from './pacotesTecnicas';
import { montarModelo, listarModelos, LIMITE_MODELOS, LIMITE_DESCRICAO_MODELO } from './modelosCapacidade';
import { custoPadraoDaTecnica } from './custoPadrao';
import { normalizarAplicaEstados } from './estadosGolpe';

const tecnicas = tecnicasDoPacote(PACOTES_TECNICAS[0]);
const achar = (nome) => tecnicas.find(t => t.nome === nome);
const modelo = (id, tipo, nome) => ({ id, tipo, item: { nome, categoria: 'habilidade' } });

describe('tecnicasDoPacote', () => {
    it('devolve as 108 técnicas válidas, sem id nem naoAplicado, no formato da ficha', () => {
        expect(tecnicas).toHaveLength(108);
        for (const t of tecnicas) {
            expect(t).not.toHaveProperty('id');
            expect(t).not.toHaveProperty('naoAplicado');
            expect(t.nome.trim()).not.toBe('');
            expect(t.elemento).toBeTruthy();
            expect(t.equipado).toBe(false);
            for (const k of ['dadosExtraQtd', 'dadosExtraFaces', 'custoValor', 'custoValorMax', 'alcanceQuad', 'areaQuad', 'duracaoZona']) {
                expect(Number.isFinite(t[k])).toBe(true);
            }
        }
    });
    it('não troca o elemento de nenhuma técnica', () => {
        const brutos = PACOTES_TECNICAS[0].bruto.map(t => `${t.elemento}|${t.nome}`);
        expect(tecnicas.map(t => `${t.elemento}|${t.nome}`)).toEqual(brutos);
    });
    it('aplica o custo padrão: Akatsuki (Fogo Verdadeiro, 7d10 = 70 na faixa 50–150) = 12%', () => {
        expect(achar('Akatsuki')).toMatchObject({ elemento: 'Fogo Verdadeiro', dadosExtraQtd: 7, dadosExtraFaces: 10, custoValor: 12 });
    });
    it('toda técnica de elemento com faixa (e não Livre) tem o custo padrão', () => {
        for (const t of tecnicas) {
            const p = t.energiaCombustao === 'livre' || t.custoManual ? null : custoPadraoDaTecnica(t); // vários golpes: custo manual pelo total
            if (p) expect([t.nome, t.custoValor]).toEqual([t.nome, p.custo]);
        }
    });
    it('vários golpes: custo pelo total e marcado como manual', () => {
        const espadas = achar('Espadas da convicção');
        expect(espadas).toMatchObject({ dadosExtraQtd: 10, dadosExtraFaces: 6, custoManual: true });
        expect(espadas.custoValor).toBe(custoPadraoDaTecnica({ ...espadas, custoManual: false, dadosExtraQtd: 100 }).custo);
        expect(espadas.notasIA).toMatch(/total dos golpes \(10x\)/);
        expect(achar('Akatsuki').custoManual).toBeFalsy();
    });
    it('suporte não é escalado: Jardim de Avalon segue 7d10', () => {
        expect(achar('Jardim de Avalon')).toMatchObject({ dadosExtraQtd: 7, dadosExtraFaces: 10 });
    });
    it('estados chegam normalizados', () => {
        const comEstados = tecnicas.filter(t => t.aplicaEstados);
        expect(comEstados.length).toBeGreaterThan(0);
        for (const t of comEstados) expect(t.aplicaEstados).toEqual(normalizarAplicaEstados(t.aplicaEstados));
        expect(achar('Prisão em lamaçal').aplicaEstados).toEqual([{ id: 'imobilizado', stacks: 1, duracao: '1d12+1' }]);
    });
    it('não altera o pacote e devolve cópias novas a cada chamada', () => {
        const antes = JSON.stringify(PACOTES_TECNICAS[0].bruto);
        const a = tecnicasDoPacote(PACOTES_TECNICAS[0]);
        a[0].nome = 'x';
        expect(tecnicasDoPacote(PACOTES_TECNICAS[0])[0].nome).not.toBe('x');
        expect(JSON.stringify(PACOTES_TECNICAS[0].bruto)).toBe(antes);
    });
    it('entradas ruins não quebram', () => {
        for (const p of [null, undefined, {}, { bruto: 'x' }, { bruto: [null, {}, { nome: '  ' }] }]) expect(tecnicasDoPacote(p)).toEqual([]);
    });
});

describe('tecnicasForaDosModelos', () => {
    const lista = [{ nome: 'Akatsuki' }, { nome: 'Flecha de fogo' }];
    it('pula nome já existente como modelo de técnica, sem diferenciar maiúsculas', () => {
        expect(tecnicasForaDosModelos(lista, { mod_1: modelo('mod_1', 'tecnica', '  AKATSUKI ') })).toEqual([lista[1]]);
    });
    it('ignora modelo de poder com o mesmo nome', () => {
        expect(tecnicasForaDosModelos(lista, { mod_1: modelo('mod_1', 'poder', 'Akatsuki') })).toEqual(lista);
    });
    it('modelos/tecnicas vazios ou inválidos', () => {
        expect(tecnicasForaDosModelos(lista, null)).toEqual(lista);
        expect(tecnicasForaDosModelos(lista, { a: null, b: 'x' })).toEqual(lista);
        expect(tecnicasForaDosModelos(null, {})).toEqual([]);
    });
});

describe('itemParaModelo', () => {
    it('acrescenta notasIA à descricao uma única vez (idempotente) e não muta o original', () => {
        const original = { nome: 'A', descricao: 'Base.', notasIA: 'Soma Força ao dano.' };
        const um = itemParaModelo(original);
        const dois = itemParaModelo(um);
        expect(um.descricao).toBe('Base.\n\n📝 Soma Força ao dano.');
        expect(dois.descricao).toBe(um.descricao);
        expect(original.descricao).toBe('Base.');
    });
    it('sem notas, ou nota já contida, não muda a descricao', () => {
        expect(itemParaModelo({ descricao: 'Base.', notasIA: '  ' }).descricao).toBe('Base.');
        expect(itemParaModelo({ descricao: 'Soma Força.', notasIA: 'Soma Força.' }).descricao).toBe('Soma Força.');
        expect(itemParaModelo(null)).toEqual({});
    });
    it('respeita LIMITE_DESCRICAO_MODELO, também ao repetir', () => {
        const um = itemParaModelo({ descricao: 'a'.repeat(LIMITE_DESCRICAO_MODELO - 10), notasIA: 'n'.repeat(100) });
        expect(um.descricao).toHaveLength(LIMITE_DESCRICAO_MODELO);
        expect(itemParaModelo(um).descricao).toBe(um.descricao);
    });
    it('no pacote inteiro a descricao cabe no limite e nenhuma nota é cortada', () => {
        for (const t of tecnicas) {
            const d = itemParaModelo(t).descricao;
            expect(d.length).toBeLessThanOrEqual(LIMITE_DESCRICAO_MODELO);
            if (t.notasIA) expect(d).toContain(t.notasIA.trim());
        }
    });
});

describe('tecnicasForaDaFicha / adicionarPacoteNaFicha', () => {
    const lista = [{ nome: 'Prisão', elemento: 'Água' }, { nome: 'Prisão', elemento: 'Terra' }];
    it('pula mesmo nome no mesmo elemento (sem acento/maiúscula) e mantém o nome em outro elemento', () => {
        const ficha = { ataquesElementais: [null, { nome: ' PRISAO ', elemento: 'agua' }] };
        expect(tecnicasForaDaFicha(ficha, lista)).toEqual([lista[1]]);
    });
    it('ficha sem lista ou nula', () => {
        expect(tecnicasForaDaFicha(null, lista)).toEqual(lista);
        expect(adicionarPacoteNaFicha(null, lista)).toBe(0);
        const f = {};
        expect(adicionarPacoteNaFicha(f, lista, 'p')).toBe(2);
        expect(f.ataquesElementais.map(t => t.id)).toEqual(['p_0', 'p_1']);
    });
    it('adiciona com prefixo e equipado:false, preserva as antigas, e repetir adiciona 0', () => {
        const antiga = { id: 'v', nome: 'Velha', elemento: 'Fogo', equipado: true };
        const ficha = { ataquesElementais: [antiga] };
        expect(adicionarPacoteNaFicha(ficha, tecnicas)).toBe(108);
        expect(ficha.ataquesElementais[0]).toEqual(antiga);
        const novas = ficha.ataquesElementais.slice(1);
        expect(novas.every(t => t.equipado === false && /^pac_\d+_\d+$/.test(t.id))).toBe(true);
        expect(new Set(novas.map(t => t.id)).size).toBe(108);
        expect(adicionarPacoteNaFicha(ficha, tecnicas)).toBe(0);
        expect(ficha.ataquesElementais).toHaveLength(109);
    });
});

describe('gravação como modelos', () => {
    it('as 108 passam por montarModelo em sequência, depois não falta nenhuma', () => {
        expect(LIMITE_MODELOS).toBe(400);
        let mapa = {};
        tecnicas.forEach((t, i) => {
            const m = montarModelo({ item: itemParaModelo(t), tipo: 'tecnica', modelos: mapa, agora: 1000 + i });
            expect([t.nome, m.erro]).toEqual([t.nome, undefined]);
            expect(m.modelo.item).not.toHaveProperty('notasIA');
            mapa = { ...mapa, [m.modelo.id]: m.modelo };
        });
        expect(listarModelos(mapa)).toHaveLength(108);
        expect(tecnicasForaDosModelos(tecnicas, mapa)).toEqual([]);
    });
});
