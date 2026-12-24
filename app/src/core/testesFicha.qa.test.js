import { describe, it, expect } from 'vitest';
import { preparoDoTeste, rolarTeste } from './testesFicha';
import { testePorId, ehTesteValido, rotuloDoTeste, IDS_DE_TESTE, SAVES, SKILLS } from './listaDeTestes';

const stat = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const ficha = (extra = {}) => ({ forca: stat(35), sabedoria: stat(52), destreza: stat(18), poderes: [], passivas: [], inventario: [], combate: {}, ...extra });
const efeito = (atributo, valor, escopo) => ({ nome: 'e', atributo, propriedade: 'base', valor, ...(escopo ? { escopo } : {}) });
const comPassiva = (...efeitos) => ficha({ passivas: [{ id: 'x', nome: 'Passiva', efeitos }] });
// rolar determinístico que devolve os valores em sequência (e conta chamadas)
const sequencia = (...vals) => { const f = () => { f.n++; return vals[Math.min(f.n - 1, vals.length - 1)]; }; f.n = 0; return f; };

describe('listaDeTestes', () => {
    it('ids únicos, válidos e rótulos', () => {
        expect(new Set(IDS_DE_TESTE).size).toBe(SAVES.length + SKILLS.length);
        expect(ehTesteValido('forca')).toBe(true);
        expect(ehTesteValido('atletismo')).toBe(true);
        expect(ehTesteValido('naoExiste')).toBe(false);
        expect(ehTesteValido(undefined)).toBe(false);
        expect(ehTesteValido(5)).toBe(false);
        expect(ehTesteValido('constructor')).toBe(false);
        expect(ehTesteValido('__proto__')).toBe(false);
        expect(rotuloDoTeste('atletismo')).toBe('Atletismo');
        expect(rotuloDoTeste('xx')).toBe('xx');
        expect(rotuloDoTeste(undefined)).toBe('');
        expect(testePorId('atletismo').attr).toBe('forca');
    });
});

describe('preparoDoTeste', () => {
    it('id inválido ou ficha nula devolve null', () => {
        expect(preparoDoTeste(ficha(), 'nada')).toBeNull();
        expect(preparoDoTeste(null, 'forca')).toBeNull();
        expect(preparoDoTeste(undefined, 'forca')).toBeNull();
        expect(preparoDoTeste(ficha(), undefined)).toBeNull();
        expect(preparoDoTeste(ficha(), 'toString')).toBeNull();
    });
    it('atributo puro: dois primeiros dígitos do atributo, sem proficiência', () => {
        const p = preparoDoTeste(ficha(), 'forca');
        expect(p).toEqual({ mod: 35, prof: 0, vant: 0, desv: 0, piso: 0 });
    });
    it('perícia usa o atributo ligado (atletismo = forca)', () => {
        expect(preparoDoTeste(ficha(), 'atletismo').mod).toBe(35);
        expect(preparoDoTeste(ficha(), 'percepcao').mod).toBe(52);
    });
    it('proficiência nível 1 e 2 multiplicam a proficienciaBase', () => {
        expect(preparoDoTeste(ficha({ proficienciaBase: 4, proficiencias: { atletismo: 1 } }), 'atletismo').prof).toBe(4);
        expect(preparoDoTeste(ficha({ proficienciaBase: 4, proficiencias: { atletismo: 2 } }), 'atletismo').prof).toBe(8);
        expect(preparoDoTeste(ficha({ proficienciaBase: 4, proficiencias: { atletismo: 0 } }), 'atletismo').prof).toBe(0);
        expect(preparoDoTeste(ficha({ proficienciaBase: 4, proficiencias: { acrobacia: 2 } }), 'atletismo').prof).toBe(0);
        expect(preparoDoTeste(ficha({ proficiencias: { atletismo: 2 } }), 'atletismo').prof).toBe(0);
        expect(preparoDoTeste(ficha({ proficienciaBase: 'abc', proficiencias: { atletismo: 2 } }), 'atletismo').prof).toBe(0);
    });
    it('vantagem com escopo teste:<perícia> vale só naquela perícia e no atributo dela? (perícia certa)', () => {
        const f = comPassiva(efeito('vantagem', 2, 'teste:atletismo'));
        expect(preparoDoTeste(f, 'atletismo').vant).toBe(2);
        expect(preparoDoTeste(f, 'acrobacia').vant).toBe(0);
    });
    it('escopo teste:<atributo> vale para o atributo e suas perícias', () => {
        const f = comPassiva(efeito('vantagem', 1, 'teste:forca'));
        expect(preparoDoTeste(f, 'forca').vant).toBe(1);
        expect(preparoDoTeste(f, 'atletismo').vant).toBe(1);
        expect(preparoDoTeste(f, 'destreza').vant).toBe(0);
    });
    it('escopo "teste" vale em qualquer teste; sem escopo vantagem é de ataque e não entra', () => {
        expect(preparoDoTeste(comPassiva(efeito('vantagem', 1, 'teste')), 'percepcao').vant).toBe(1);
        expect(preparoDoTeste(comPassiva(efeito('vantagem', 1, 'tudo')), 'percepcao').vant).toBe(1);
        expect(preparoDoTeste(comPassiva(efeito('vantagem', 1)), 'percepcao').vant).toBe(0);
    });
    it('desvantagem por efeito com e sem escopo', () => {
        expect(preparoDoTeste(comPassiva(efeito('desvantagem', 1, 'teste:atletismo')), 'atletismo').desv).toBe(1);
        expect(preparoDoTeste(comPassiva(efeito('desvantagem', 1, 'teste:atletismo')), 'forca').desv).toBe(0);
        expect(preparoDoTeste(comPassiva(efeito('desvantagem', 1)), 'atletismo').desv).toBe(0);
    });
    it('vantagem negativa ou fracionária é limitada a inteiro >= 0', () => {
        expect(preparoDoTeste(comPassiva(efeito('vantagem', -3, 'teste')), 'forca').vant).toBe(0);
        expect(preparoDoTeste(comPassiva(efeito('vantagem', 1.9, 'teste')), 'forca').vant).toBe(1);
    });
    it('estado que dá desvantagem em testes (exaustão 1) entra em todos os testes', () => {
        const f = ficha({ condicoes: [{ id: 'exausto', stacks: 1 }] });
        expect(preparoDoTeste(f, 'forca').desv).toBe(1);
        expect(preparoDoTeste(f, 'percepcao').desv).toBe(1);
    });
    it('estado Imobilizado dá desvantagem só em Força/Destreza (e perícias deles)', () => {
        const f = ficha({ condicoes: [{ id: 'imobilizado', stacks: 1 }] });
        expect(preparoDoTeste(f, 'forca').desv).toBeGreaterThanOrEqual(1);
        expect(preparoDoTeste(f, 'acrobacia').desv).toBeGreaterThanOrEqual(1);
        expect(preparoDoTeste(f, 'sabedoria').desv).toBe(0);
    });
    it('piso do d20: usa o maior; sem escopo vale no teste; negativo vira 0', () => {
        expect(preparoDoTeste(comPassiva(efeito('piso_d20', 10)), 'forca').piso).toBe(10);
        expect(preparoDoTeste(comPassiva(efeito('piso_d20', 10), efeito('piso_d20', 14)), 'forca').piso).toBe(14);
        expect(preparoDoTeste(comPassiva(efeito('piso_d20', -5)), 'forca').piso).toBe(0);
        expect(preparoDoTeste(comPassiva(efeito('piso_d20', 10, 'teste:atletismo')), 'acrobacia').piso).toBe(0);
        expect(preparoDoTeste(comPassiva(efeito('piso_d20', 10, 'teste:atletismo')), 'atletismo').piso).toBe(10);
    });
    it('ficha sem campos (objeto vazio) não quebra', () => {
        expect(preparoDoTeste({}, 'forca')).toEqual({ mod: 0, prof: 0, vant: 0, desv: 0, piso: 0 });
    });
});

describe('rolarTeste', () => {
    it('id inválido ou ficha nula devolve null e não rola', () => {
        const r = sequencia(10);
        expect(rolarTeste(ficha(), 'nada', { rolar: r })).toBeNull();
        expect(rolarTeste(null, 'forca', { rolar: r })).toBeNull();
        expect(r.n).toBe(0);
    });
    it('sem vantagem rola 1 dado: total = dado + dezena + proficiência', () => {
        const r = sequencia(12);
        const out = rolarTeste(ficha({ proficienciaBase: 4, proficiencias: { atletismo: 2 } }), 'atletismo', { rolar: r });
        expect(r.n).toBe(1);
        expect(out).toEqual({ dado: 12, total: 12 + 35 + 8, rotulo: 'Atletismo' });
    });
    it('vantagem pedida por quem chama rola 2 e fica com o maior', () => {
        const r = sequencia(5, 17);
        const out = rolarTeste(ficha(), 'forca', { rolar: r, vantagem: 1 });
        expect(r.n).toBe(2);
        expect(out.dado).toBe(17);
    });
    it('vantagem da ficha e desvantagem do estado se anulam (1 dado)', () => {
        const f = comPassiva(efeito('vantagem', 1, 'teste'));
        f.condicoes = [{ id: 'exausto', stacks: 1 }];
        const r = sequencia(5, 17);
        const out = rolarTeste(f, 'forca', { rolar: r });
        expect(r.n).toBe(1);
        expect(out.dado).toBe(5);
    });
    it('desvantagem rola 2 e fica com o menor', () => {
        const f = ficha({ condicoes: [{ id: 'exausto', stacks: 1 }] });
        const r = sequencia(5, 17);
        expect(rolarTeste(f, 'forca', { rolar: r }).dado).toBe(5);
        expect(r.n).toBe(2);
    });
    it('piso sobe o dado baixo; não reduz dado alto', () => {
        const f = comPassiva(efeito('piso_d20', 10));
        expect(rolarTeste(f, 'forca', { rolar: sequencia(3) }).dado).toBe(10);
        expect(rolarTeste(f, 'forca', { rolar: sequencia(15) }).dado).toBe(15);
    });
    it('liquido de vantagens é limitado a 20 (21 dados no máximo)', () => {
        const f = comPassiva(efeito('vantagem', 500, 'teste'));
        const r = sequencia(7);
        rolarTeste(f, 'forca', { rolar: r });
        expect(r.n).toBe(21);
    });
    it('rolar padrão (Math.random) devolve d20 entre 1 e 20', () => {
        for (let i = 0; i < 50; i++) {
            const out = rolarTeste(ficha(), 'forca');
            expect(out.dado).toBeGreaterThanOrEqual(1);
            expect(out.dado).toBeLessThanOrEqual(20);
        }
    });
    it('não muta a ficha', () => {
        const f = ficha({ proficienciaBase: 3, proficiencias: { atletismo: 1 } });
        const antes = JSON.stringify(f);
        rolarTeste(f, 'atletismo', { rolar: sequencia(9) });
        expect(JSON.stringify(f)).toBe(antes);
    });
});
