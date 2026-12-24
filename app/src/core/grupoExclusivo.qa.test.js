import { describe, it, expect } from 'vitest';
import {
    LIMITE_GRUPO_EXCLUSIVO, normalizarGrupoExclusivo, ligadosDoMesmoGrupo, gruposDaFicha, companheirosDeGrupo,
} from './grupoExclusivo';
import { ligarPoderNoRascunho, desligarOutrosDoGrupo, acertarDependentes, cobrarContrato } from './custoPorTurno';
import { getTetoExibidoComFator } from './vitals';

const F = 1000;
const vital = (base, atual) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const lig = (ref) => ({ tipo: 'ligado', ref: { tipo: 'poder', ...ref } });
const tec = (ref) => ({ tipo: 'ligado', ref: { tipo: 'tecnica', ...ref } });
const P = (id, extra = {}) => ({ id, nome: `Poder ${id}`, ativa: false, grupoExclusivo: 'Espíritos', ...extra });
const ficha = (poderes, extra = {}) => ({
    iniciativa: 0, vida: vital(1000000, 500 * F), mana: vital(100000000, 100 * F), aura: vital(100000000, 100 * F),
    chakra: vital(100000000, 100 * F), corpo: vital(100000000, 100 * F), poderes, inventario: [], ataquesElementais: [], ...extra,
});
const ativos = (f) => f.poderes.filter(p => p.ativa).map(p => String(p.id));

describe('normalizarGrupoExclusivo', () => {
    it('limpa espaços, corta no limite e recusa o que não é texto', () => {
        expect(normalizarGrupoExclusivo('  Meus   Espíritos ')).toBe('Meus Espíritos');
        expect(normalizarGrupoExclusivo('x'.repeat(100))).toHaveLength(LIMITE_GRUPO_EXCLUSIVO);
        [undefined, null, 5, {}, [], '   '].forEach(v => expect(normalizarGrupoExclusivo(v)).toBe(''));
    });
});

describe('ligadosDoMesmoGrupo e listas', () => {
    it('ignora acento e caixa; não inclui o próprio, os desligados nem outros grupos', () => {
        const f = ficha([P(1), P(2, { ativa: true, grupoExclusivo: 'ESPIRITOS' }), P(3, { ativa: false }), P(4, { ativa: true, grupoExclusivo: 'Posturas' }), P(5, { ativa: true, grupoExclusivo: '' })]);
        expect(ligadosDoMesmoGrupo(f, f.poderes[0]).map(p => p.id)).toEqual([2]);
    });
    it('sem grupo não troca nada, mesmo com outros sem grupo ligados', () => {
        const f = ficha([P(1, { grupoExclusivo: '' }), P(2, { ativa: true, grupoExclusivo: undefined })]);
        expect(ligadosDoMesmoGrupo(f, f.poderes[0])).toEqual([]);
    });
    it('ficha sem poderes, nula ou com buracos não quebra', () => {
        expect(ligadosDoMesmoGrupo(null, P(1))).toEqual([]);
        expect(gruposDaFicha({})).toEqual([]);
        expect(ligadosDoMesmoGrupo({ poderes: [null, 'x', P(2, { ativa: true })] }, P(1)).map(p => p.id)).toEqual([2]);
    });
    it('gruposDaFicha sem repetir (acento/caixa), em ordem; companheiros por nome', () => {
        const f = ficha([P(1), P(2, { grupoExclusivo: 'espiritos' }), P(3, { grupoExclusivo: 'Armas' }), P(4, { grupoExclusivo: 'Espíritos', nome: '' })]);
        expect(gruposDaFicha(f)).toEqual(['Armas', 'Espíritos']);
        expect(companheirosDeGrupo(f, f.poderes[0])).toEqual(['Poder 2', 'Sem nome']);
    });
});

describe('o exigido não é desligado', () => {
    it('requisito direto por id', () => {
        const f = ficha([P(1, { requisitos: [lig({ id: '2' })] }), P(2, { ativa: true }), P(3, { ativa: true })]);
        const r = ligarPoderNoRascunho(f, 1);
        expect(r.ok).toBe(true);
        expect(r.trocados.map(t => t.id)).toEqual(['3']);
        expect(ativos(f)).toEqual(['1', '2']);
    });
    it('requisito só por nome (cópia)', () => {
        const f = ficha([P(1, { requisitos: [lig({ nome: 'poder 2' })] }), P(2, { ativa: true })]);
        ligarPoderNoRascunho(f, 1);
        expect(ativos(f)).toEqual(['1', '2']);
    });
    it('requisito em cadeia: A exige C (fora do grupo), que exige B (no grupo)', () => {
        const f = ficha([
            P(1, { requisitos: [lig({ id: '3' })] }),
            P(2, { ativa: true }),
            P(3, { ativa: true, grupoExclusivo: '', requisitos: [lig({ id: '2' })] }),
        ]);
        ligarPoderNoRascunho(f, 1);
        expect(ativos(f)).toEqual(['1', '2', '3']);
    });
    it('cadeia que passa por uma Técnica equipada: A exige a Técnica T, que exige B (no grupo); ligar A não derruba B nem A', () => {
        const f = ficha([P(1, { requisitos: [tec({ id: 't' })] }), P(2, { ativa: true })], {
            ataquesElementais: [{ id: 't', nome: 'Tecnica', equipado: true, requisitos: [lig({ id: '2' })] }],
        });
        const r = ligarPoderNoRascunho(f, 1);
        expect(r.ok).toBe(true);
        expect(ativos(f)).toEqual(['1', '2']);
    });
    it('ciclo de requisitos não trava', () => {
        const f = ficha([P(1, { requisitos: [lig({ id: '2' })] }), P(2, { ativa: true, requisitos: [lig({ id: '1' })] }), P(3, { ativa: true })]);
        expect(ligadosDoMesmoGrupo(f, f.poderes[0]).map(p => p.id)).toEqual([3]);
    });
});

describe('ligarPoderNoRascunho: troca', () => {
    it('devolve trocados só quando há troca e desliga a cascata do que saiu', () => {
        const f = ficha([P(1), P(2, { ativa: true }), P(3, { ativa: true, grupoExclusivo: '', requisitos: [lig({ id: '2' })] })]);
        const r = ligarPoderNoRascunho(f, 1);
        expect(r.trocados).toEqual([{ id: '2', nome: 'Poder 2' }]);
        expect(ativos(f)).toEqual(['1']);
        const semTroca = ligarPoderNoRascunho(ficha([P(1)]), 1);
        expect('trocados' in semTroca).toBe(false);
    });
    it('marca secreta para Poder secreto e para Genjutsu', () => {
        const f = ficha([P(1), P(2, { ativa: true, secreta: true }), P(3, { ativa: true, genjutsu: { teste: 'vontade', cd: 10 } })]);
        const r = ligarPoderNoRascunho(f, 1);
        expect(r.trocados.map(t => t.secreta)).toEqual([true, true]);
    });
    it('falha por falta de energia não desliga ninguém', () => {
        const f = ficha([P(1, { cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 500, energia: 'mana' } }), P(2, { ativa: true })]);
        expect(ligarPoderNoRascunho(f, 1).ok).toBe(false);
        expect(ativos(f)).toEqual(['2']);
    });
    it('falha por falta de uso não desliga ninguém', () => {
        const f = ficha([P(1, { usosMax: 1, usosPor: 'cena' }), P(2, { ativa: true })], { combate: { usosPoderes: { 1: { n: 1, cena: 'default' } } } });
        expect(ligarPoderNoRascunho(f, 1).motivo).toBe('sem usos restantes');
        expect(ativos(f)).toEqual(['2']);
    });
    it('falha por requisito, recarga ou uso direto não desliga ninguém', () => {
        [{ requisitos: [lig({ id: '99' })] }, { recargaRestante: 2 }, { uso: 'direto' }].forEach((extra) => {
            const f = ficha([P(1, extra), P(2, { ativa: true })]);
            expect(ligarPoderNoRascunho(f, 1).ok).toBe(false);
            expect(ativos(f)).toEqual(['2']);
        });
    });
    it('vaga de escudo aberta pela troca é usada', () => {
        const cheios = Array.from({ length: 11 }, (_, i) => ({ id: `m${i}`, nome: `E${i}`, valor: 1, valorMax: 1, tipo: 'escudo' }));
        const f = ficha([P(1, { escudoAoLigar: { nome: 'Novo', valor: 50, tipo: 'escudo' } }), P(2, { ativa: true })],
            { escudos: [...cheios, { id: 'v', nome: 'Velho', valor: 5, valorMax: 5, tipo: 'escudo', poderId: 2 }] });
        const r = ligarPoderNoRascunho(f, 1);
        expect(r.semEspacoEscudo).toBe(false);
        expect(f.escudos.map(e => e.nome)).toContain('Novo');
        expect(f.escudos.map(e => e.nome)).not.toContain('Velho');
        expect(f.escudos).toHaveLength(12);
    });
    it('sem vaga mesmo depois da troca continua avisando', () => {
        const cheios = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, nome: `E${i}`, valor: 1, valorMax: 1, tipo: 'escudo' }));
        const f = ficha([P(1, { escudoAoLigar: { nome: 'Novo', valor: 50, tipo: 'escudo' } }), P(2, { ativa: true })], { escudos: cheios });
        expect(ligarPoderNoRascunho(f, 1).semEspacoEscudo).toBe(true);
    });
    it('vitais seguem a regra de sempre: a troca não drena a energia e nunca passa do novo teto', () => {
        const mult = (v) => [{ atributo: 'mana', propriedade: 'mformas', valor: v }];
        const montar = (deA, deB) => ficha([P(1, { efeitos: mult(deA) }), P(2, { ativa: true, efeitos: mult(deB) })]);
        const sobe = montar(4, 2);
        const atual = getTetoExibidoComFator('mana', sobe) * 0.5;
        sobe.mana.atual = atual;
        ligarPoderNoRascunho(sobe, 1);
        expect(sobe.mana.atual).toBeCloseTo(atual, 3);
        const desce = montar(2, 4);
        desce.mana.atual = getTetoExibidoComFator('mana', desce);
        ligarPoderNoRascunho(desce, 1);
        expect(desce.mana.atual).toBeLessThanOrEqual(getTetoExibidoComFator('mana', desce));
    });
    it('bloqueio pós-uso do que saiu é cobrado; desligarOutrosDoGrupo com semBloqueio não cobra', () => {
        const bloq = { turnos: 2, energias: ['mana'] };
        const f = ficha([P(1), P(2, { ativa: true, bloqueioDepois: bloq })]);
        ligarPoderNoRascunho(f, 1);
        expect(f.combate.bloqueios).toHaveLength(1);
        const g = ficha([P(1, { ativa: true }), P(2, { ativa: true, bloqueioDepois: bloq })]);
        expect(desligarOutrosDoGrupo(g, g.poderes[0], { semBloqueio: true }).map(t => t.id)).toEqual(['2']);
        expect(g.combate?.bloqueios).toBeUndefined();
    });
});

describe('acertarDependentes / cobrarContrato', () => {
    const base = () => ficha([
        { id: 'conv', nome: 'Conversao', ativa: false, efeitos: [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }] },
        { id: 'esp', nome: 'Golpe de Espada', ativa: true, requisitos: [{ tipo: 'arma', id: '1' }] },
    ], {
        armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true },
        inventario: [{ id: 1, tipo: 'arma', nome: 'Espada comum', equipado: true }],
    });
    it('guarda a arma e desliga o que dependia dela', () => {
        const f = base();
        const r = acertarDependentes(f);
        expect(r.guardadas).toEqual(['Espada comum']);
        expect(r.nomes).toEqual(['Golpe de Espada']);
        expect(f.poderes[1].ativa).toBe(false);
    });
    it('cobrarContrato devolve as armas e aplica a cascata; na segunda vez nada muda', () => {
        const f = base();
        expect(cobrarContrato(f)).toEqual(['Espada comum']);
        expect(f.poderes[1].ativa).toBe(false);
        expect(cobrarContrato(f)).toEqual([]);
    });
    it('o Poder que ignora exige outro que sai na cascata: o contrato volta', () => {
        const f = base();
        f.poderes[1].requisitos = undefined;
        f.poderes[0].ativa = true;
        f.poderes[0].requisitos = [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'base' } }];
        const r = acertarDependentes(f);
        expect(r.nomes).toContain('Conversao');
        expect(r.guardadas).toEqual(['Espada comum']);
    });
});
