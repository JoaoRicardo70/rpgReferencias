import { describe, it, expect } from 'vitest';
import { normalizarPoder, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';
import { prepararItemImportado, montarPromptImportacao } from './importadorIA';
import { diferencasProposta } from './revisaoProposta';

const aviso = (avisos) => avisos.filter(a => /Aura por turno/.test(a));

describe('sextaFeiraCriacao.normalizarPoder: auraTurno', () => {
    it('dano e estados soltos viram `efeitos`', () => {
        const { objeto, avisos } = normalizarPoder({ nome: 'Aura Relampago', auraTurno: { raio: 4, alvos: 'todos', dano: { valor: '7d10+20', elemento: 'Raio' }, estados: [{ id: 'lento', stacks: 2 }] } });
        expect(aviso(avisos)).toEqual([]);
        expect(objeto.auraTurno.raio).toBe(4);
        expect(objeto.auraTurno.alvos).toBe('todos');
        expect(objeto.auraTurno.efeitos.dano).toMatchObject({ elemento: 'Raio' });
        expect(objeto.auraTurno.efeitos.dano.valor).toMatch(/7d10/);
        expect(objeto.auraTurno.efeitos.estados).toEqual([expect.objectContaining({ id: 'lento', stacks: 2 })]);
        expect(objeto.auraTurno).not.toHaveProperty('dano');
        expect(objeto.auraTurno).not.toHaveProperty('estados');
    });
    it('so dreno (sem dano nem estados) basta', () => {
        const { objeto, avisos } = normalizarPoder({ nome: 'Sugador', auraTurno: { raio: 2, dreno: { energia: 'mana', pct: 10, roubar: true } } });
        expect(aviso(avisos)).toEqual([]);
        expect(objeto.auraTurno).toEqual({ raio: 2, alvos: 'inimigos', dreno: { energia: 'mana', pct: 10, roubar: true } });
    });
    it('raio ausente cai no padrao 3 e raio enorme em 30', () => {
        expect(normalizarPoder({ nome: 'A', auraTurno: { dano: { valor: '10' } } }).objeto.auraTurno.raio).toBe(3);
        expect(normalizarPoder({ nome: 'A', auraTurno: { raio: 500, dano: { valor: '10' } } }).objeto.auraTurno.raio).toBe(30);
    });
    it('aura invalida e ignorada com aviso e o poder continua valido', () => {
        const { objeto, avisos, valido } = normalizarPoder({ nome: 'Vazia', auraTurno: { raio: 5 } });
        expect(objeto).not.toHaveProperty('auraTurno');
        expect(aviso(avisos)).toEqual(['Aura por turno ignorada: precisa de dano, estados ou dreno.']);
        expect(valido).not.toBe(false);
    });
    it.each([
        [{ raio: 3, dano: { valor: 'abc' } }],
        [{ raio: 3, estados: [{ id: 'nao_existe' }] }],
        [{ raio: 3, dreno: { energia: 'vida', pct: 10 } }],
        [{ raio: 3, dreno: { energia: 'mana', pct: 0 } }],
        [{}],
    ])('%j -> sem aura e com aviso', (aura) => {
        const { objeto, avisos } = normalizarPoder({ nome: 'X', auraTurno: aura });
        expect(objeto).not.toHaveProperty('auraTurno');
        expect(aviso(avisos)).toHaveLength(1);
    });
    it.each([[undefined], [null], ['texto'], [5], [false], [0], ['']])('auraTurno %j nao e objeto: ignorada em silencio (sem aviso)', (v) => {
        const { objeto, avisos } = normalizarPoder({ nome: 'X', auraTurno: v });
        expect(objeto).not.toHaveProperty('auraTurno');
        expect(aviso(avisos)).toEqual([]);
    });
    it('efeitos proibidos mandados soltos (empurrao, anula, invoca) sao descartados', () => {
        const { objeto } = normalizarPoder({ nome: 'X', auraTurno: { raio: 3, dano: { valor: '10' }, empurrao: 5, anula: { habilidade: true }, invoca: { quantidade: 2 } } });
        expect(Object.keys(objeto.auraTurno.efeitos)).toEqual(['dano']);
        expect(objeto.auraTurno).not.toHaveProperty('empurrao');
    });
    it('sem auraTurno, o poder nao ganha a chave', () => {
        expect(normalizarPoder({ nome: 'X', descricao: 'd' }).objeto).not.toHaveProperty('auraTurno');
    });
    it('alvos invalido vira inimigos', () => {
        expect(normalizarPoder({ nome: 'X', auraTurno: { alvos: 'amigos', dano: { valor: '10' } } }).objeto.auraTurno.alvos).toBe('inimigos');
    });
    it('a aura nao liga o poder: continua ativa=false', () => {
        expect(normalizarPoder({ nome: 'X', auraTurno: { dano: { valor: '10' } } }).objeto.ativa).toBe(false);
    });
    it('declaracao da ferramenta de criacao descreve auraTurno com enums de alvos e energias', () => {
        const props = DECLARACOES_CRIACAO.flatMap(d => JSON.stringify(d).includes('"auraTurno"') ? [d] : []);
        expect(props.length).toBeGreaterThan(0);
        const texto = JSON.stringify(props[0]);
        expect(texto).toContain('inimigos');
        expect(texto).toContain('corpo');
    });
});

describe('importadorIA: auraTurno', () => {
    it('o prompt ensina o formato da aura (raio, alvos, dano, estados, dreno)', () => {
        const p = montarPromptImportacao('Aura relampago: 7d10 por turno', 'habilidade');
        const linha = p.split('\n').find(l => l.startsWith('- "auraTurno"'));
        expect(linha).toBeTruthy();
        ['"raio"', '"alvos"', '"dano"', '"estados"', '"dreno"', '"roubar"', 'inimigos', 'aliados', 'todos', 'mana', 'chakra'].forEach(t => expect(linha).toContain(t));
        expect(linha).toContain('começa o turno');
    });
    it('o prompt leva a aura em qualquer categoria', () => {
        ['habilidade', 'forma', 'poder'].forEach(c => expect(montarPromptImportacao('x', c)).toContain('"auraTurno"'));
    });
    it('item importado com auraTurno sai normalizado (efeitos, sem dano/estados soltos)', () => {
        const { objeto } = prepararItemImportado({ nome: 'Aura', categoria: 'habilidade', auraTurno: { raio: 2, alvos: 'inimigos', dano: { valor: '7d10+20' }, dreno: { energia: 'mana', pct: 10, roubar: true } } });
        expect(objeto.auraTurno.raio).toBe(2);
        expect(objeto.auraTurno.efeitos.dano.valor).toMatch(/7d10/);
        expect(objeto.auraTurno.dreno).toEqual({ energia: 'mana', pct: 10, roubar: true });
    });
    it('item importado com aura invalida segue sem a aura', () => {
        const r = prepararItemImportado({ nome: 'Aura', categoria: 'habilidade', auraTurno: { raio: 2 } });
        expect(r.objeto).not.toHaveProperty('auraTurno');
    });
});

describe('revisaoProposta: rotulo da aura', () => {
    it('a diferenca de auraTurno aparece como "Aura por turno"', () => {
        const dif = diferencasProposta({ nome: 'A' }, { nome: 'A', auraTurno: { raio: 3, alvos: 'inimigos', efeitos: { dano: { valor: '10' } } } });
        expect(JSON.stringify(dif)).toContain('Aura por turno');
    });
});
