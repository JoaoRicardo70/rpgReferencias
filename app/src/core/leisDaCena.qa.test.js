import { describe, it, expect } from 'vitest';
import {
    normalizarLei, leisDaFicha, leisAtivas, podeDecretar, decretarLei, aprovarLei, revogarLei, potenciaDaLei,
    coletarEfeitosDasLeis, leisNaCena, infoTipoLei, rotuloNivel, LIMITE_LEIS, LIMITE_LEIS_GUARDADAS,
} from './leisDaCena.js';

// QA — Leis da Cena (Vertente Conceitual).

const conceitual = (nivel) => (nivel === 1 ? { poder: true, poderVertente: 'Conceitual' }
    : nivel === 2 ? { infinity: true, infinityVertente: 'Conceitual' }
        : nivel === 3 ? { singularidade: '1', singularidadeVertente: 'Conceitual' } : {});
const lei = (extra = {}) => ({ id: 'l1', texto: 'Ninguém se move', tipo: 'peso', alcance: 'todos', estado: 'ativa', nivel: 2, ...extra });
// Ficha na cena c1 (posição conhecida), com Leis e Hierarquia.
const naC1 = ({ leis = [], h = {}, ...extra } = {}) => ({ posicoes: { c1: { x: 1, y: 1 } }, hierarquia: h, combate: { leis }, ...extra });
const fora = (extra = {}) => ({ ...naC1(extra), posicoes: { c2: { x: 1, y: 1 } } });
const rodar = (alvo, personagens, nome = 'Alvo', cenario = { ativa: 'c1' }) => coletarEfeitosDasLeis({ alvo: { dados: alvo, nome }, personagens, cenario, cenaId: 'c1' });

describe('normalizarLei', () => {
    it('padrões: livre, todos, ativa (antiga), nível 0', () => {
        expect(normalizarLei({ texto: ' x ' }, 3)).toMatchObject({ id: 'l3', texto: 'x', tipo: 'livre', alcance: 'todos', estado: 'ativa', nivel: 0 });
    });
    it('mantém pendente, inimigos; nível limitado a 0..3 e inteiro', () => {
        expect(normalizarLei({ estado: 'pendente', alcance: 'inimigos', nivel: 9, tipo: 'hesitacao' })).toMatchObject({ estado: 'pendente', alcance: 'inimigos', nivel: 3, tipo: 'hesitacao' });
        expect(normalizarLei({ nivel: -2 }).nivel).toBe(0);
        expect(normalizarLei({ nivel: '2.7' }).nivel).toBe(2);
        expect(normalizarLei({ tipo: 'inventada' }).tipo).toBe('livre');
    });
    it('leisDaFicha aceita objeto; leisAtivas filtra', () => {
        const f = { combate: { leis: { a: lei({ id: 'a' }), b: lei({ id: 'b', estado: 'pendente' }), c: null } } };
        expect(leisDaFicha(f).map(l => l.id)).toEqual(['a', 'b']);
        expect(leisAtivas(f).map(l => l.id)).toEqual(['a']);
        expect(leisDaFicha(null)).toEqual([]);
    });
    it('infoTipoLei e rotuloNivel', () => {
        expect(infoTipoLei('fragilidade').atributo).toBe('resistencia');
        expect(infoTipoLei('???').id).toBe('livre');
        expect(rotuloNivel(1)).toBe('Poder');
        expect(rotuloNivel(3)).toBe('Singularidade');
        expect(rotuloNivel(0)).toBe('Mestre');
    });
});

describe('podeDecretar', () => {
    it('sem Vertente Conceitual recusa com motivo', () => {
        const r = podeDecretar({ hierarquia: {} });
        expect(r.ok).toBe(false);
        expect(r.motivo).toMatch(/Vertente Conceitual/);
    });
    it('limite = nível (pendentes contam)', () => {
        const f = { hierarquia: conceitual(1), combate: { leis: [lei({ estado: 'pendente' })] } };
        const r = podeDecretar(f);
        expect(r.ok).toBe(false);
        expect(r.motivo).toBe('Limite de 1 Lei (revogue uma antes).');
        const f2 = { hierarquia: conceitual(2), combate: { leis: [lei()] } };
        expect(podeDecretar(f2).ok).toBe(true);
        f2.combate.leis.push(lei({ id: 'l2' }));
        expect(podeDecretar(f2).motivo).toBe('Limite de 2 Leis (revogue uma antes).');
    });
    it('Mestre sem limite e sem Vertente', () => {
        expect(podeDecretar({}, { isMestre: true })).toEqual({ ok: true, motivo: '' });
    });
});

describe('decretarLei', () => {
    it('jogador: nasce pendente, nível 0, com autor', () => {
        const f = { hierarquia: conceitual(2) };
        const l = decretarLei(f, { texto: 'Tudo pesa', tipo: 'peso', alcance: 'inimigos' }, { autor: 'Ana', agora: 5 });
        expect(l).toMatchObject({ texto: 'Tudo pesa', tipo: 'peso', alcance: 'inimigos', estado: 'pendente', nivel: 0, autor: 'Ana', em: 5 });
        expect(f.combate.leis).toHaveLength(1);
    });
    it('Mestre: já ativa com o nível do dono (0 sem Vertente)', () => {
        const f = { hierarquia: conceitual(3) };
        expect(decretarLei(f, { texto: 'A', tipo: 'lentidao' }, { isMestre: true })).toMatchObject({ estado: 'ativa', nivel: 3 });
        const npc = {};
        expect(decretarLei(npc, { texto: 'B' }, { isMestre: true })).toMatchObject({ estado: 'ativa', nivel: 0, tipo: 'livre', alcance: 'todos' });
    });
    it('recusa sem texto, sem Vertente ou acima do limite', () => {
        expect(decretarLei({ hierarquia: conceitual(1) }, { texto: '   ' })).toBeNull();
        expect(decretarLei({ hierarquia: {} }, { texto: 'x' })).toBeNull();
        const f = { hierarquia: conceitual(1), combate: { leis: [lei()] } };
        expect(decretarLei(f, { texto: 'x' })).toBeNull();
        expect(decretarLei(null, { texto: 'x' }, { isMestre: true })).toBeNull();
    });
    it('Mestre respeita o teto de Leis guardadas e corta o texto em 200', () => {
        const f = { combate: { leis: Array.from({ length: LIMITE_LEIS_GUARDADAS }, (_, i) => lei({ id: `x${i}` })) } };
        expect(decretarLei(f, { texto: 'x' }, { isMestre: true })).toBeNull();
        expect(decretarLei({}, { texto: 'y'.repeat(300) }, { isMestre: true }).texto).toHaveLength(200);
    });
    it('cria combate quando não existe', () => {
        const f = { hierarquia: conceitual(1), combate: null };
        expect(decretarLei(f, { texto: 'x' })).not.toBeNull();
        expect(Array.isArray(f.combate.leis)).toBe(true);
    });
});

describe('aprovarLei e revogarLei', () => {
    it('aprovar grava o nível atual da Vertente', () => {
        const f = { hierarquia: conceitual(2), combate: { leis: [lei({ estado: 'pendente', nivel: 0 })] } };
        expect(aprovarLei(f, 'l1')).toMatchObject({ estado: 'ativa', nivel: 2 });
        expect(f.combate.leis[0]).toMatchObject({ estado: 'ativa', nivel: 2 });
    });
    it('recusa sem Vertente, já ativa ou id inexistente', () => {
        const semV = { hierarquia: {}, combate: { leis: [lei({ estado: 'pendente', nivel: 0 })] } };
        expect(aprovarLei(semV, 'l1')).toBeNull();
        expect(semV.combate.leis[0].estado).toBe('pendente');
        const ativa = { hierarquia: conceitual(1), combate: { leis: [lei()] } };
        expect(aprovarLei(ativa, 'l1')).toBeNull();
        expect(aprovarLei(ativa, 'zz')).toBeNull();
    });
    it('revogar tira a Lei e a devolve', () => {
        const f = { combate: { leis: [lei(), lei({ id: 'l2' })] } };
        expect(revogarLei(f, 'l1').id).toBe('l1');
        expect(f.combate.leis.map(l => l.id)).toEqual(['l2']);
        expect(revogarLei(f, 'l1')).toBeNull();
    });
});

describe('potenciaDaLei', () => {
    it('3/6/10; 0 ou desconhecido => 6', () => {
        expect(potenciaDaLei(1)).toBe(3);
        expect(potenciaDaLei(2)).toBe(6);
        expect(potenciaDaLei(3)).toBe(10);
        expect(potenciaDaLei(0)).toBe(6);
        expect(potenciaDaLei(undefined)).toBe(6);
    });
});

describe('coletarEfeitosDasLeis', () => {
    it('caso básico: −potência no atributo do tipo', () => {
        expect(rodar(naC1(), { Autor: naC1({ leis: [lei()] }) })).toEqual([{ nome: 'Lei da Cena', atributo: 'evasiva', propriedade: 'base', valor: -6 }]);
    });
    it('entradas inválidas => []', () => {
        expect(coletarEfeitosDasLeis({ alvo: null, personagens: {}, cenaId: 'c1' })).toEqual([]);
        expect(coletarEfeitosDasLeis({ alvo: { dados: naC1() }, personagens: { A: naC1({ leis: [lei()] }) }, cenaId: '' })).toEqual([]);
    });
    it('alvo fora da cena => []', () => {
        expect(rodar(fora(), { Autor: naC1({ leis: [lei()] }) })).toEqual([]);
        expect(rodar({ combate: {} }, { Autor: naC1({ leis: [lei()] }) })).toEqual([]); // sem posição
    });
    it('autor fora da cena não conta', () => {
        expect(rodar(naC1(), { Autor: fora({ leis: [lei()] }) })).toEqual([]);
    });
    it('autor é imune à própria Lei (mesma ficha ou mesmo nome sanitizado)', () => {
        const autor = naC1({ leis: [lei()] });
        expect(rodar(autor, { Autor: autor }, 'Autor')).toEqual([]);
        expect(rodar(naC1(), { 'Dr_ X': naC1({ leis: [lei()] }) }, 'Dr. X')).toEqual([]);
    });
    it('Lei pendente não vale', () => {
        expect(rodar(naC1(), { A: naC1({ leis: [lei({ estado: 'pendente' })] }) })).toEqual([]);
    });
    it('alcance inimigos: só hostis', () => {
        const l = lei({ alcance: 'inimigos' });
        expect(rodar(naC1(), { A: naC1({ leis: [l] }) })).toEqual([]); // jogador x jogador: aliados
        expect(rodar(naC1({ isNPC: true }), { A: naC1({ leis: [l] }) })).toHaveLength(1); // NPC é inimigo do jogador
        expect(rodar(naC1({ combate: { equipe: 'neutros' } }), { A: naC1({ leis: [l] }) })).toEqual([]); // neutro
    });
    it('autoridade: nível hierárquico acima do nível da Lei é imune', () => {
        const autor = { A: naC1({ leis: [lei({ nivel: 1 })] }) };
        expect(rodar(naC1({ h: { infinity: true } }), autor)).toEqual([]);
        expect(rodar(naC1({ h: { poder: true } }), autor)).toHaveLength(1); // igual: obedece
        expect(rodar(naC1({ h: {} }), autor)[0].valor).toBe(-3);
        // Singularidade Grau 1 (sem Autoridade de Realidade própria) obedece a uma Lei de nível 3; a Grau 0 tem a Autoridade da Singularidade (core/realidade.js).
        expect(rodar(naC1({ h: { singularidade: '1' } }), { A: naC1({ leis: [lei({ nivel: 3 })] }) })[0].valor).toBe(-10);
    });
    it('Lei de nível 0 (Mestre) vale para todos, até Singularidade', () => {
        const r = rodar(naC1({ h: { singularidade: '0' } }), { NPC: naC1({ leis: [lei({ nivel: 0 })] }) });
        expect(r).toEqual([{ nome: 'Lei da Cena', atributo: 'evasiva', propriedade: 'base', valor: -6 }]);
    });
    it('mesmo atributo não soma: vale a mais forte; atributos diferentes coexistem', () => {
        const r = rodar(naC1(), {
            A: naC1({ leis: [lei({ id: 'a', nivel: 1 }), lei({ id: 'b', tipo: 'hesitacao', nivel: 1 })] }),
            B: naC1({ leis: [lei({ id: 'c', nivel: 3 }), lei({ id: 'd', nivel: 2 })] }),
        });
        expect(r).toHaveLength(2);
        expect(r.find(e => e.atributo === 'evasiva').valor).toBe(-10);
        expect(r.find(e => e.atributo === 'acerto').valor).toBe(-3);
    });
    it('Lei livre não tem efeito', () => {
        expect(rodar(naC1(), { A: naC1({ leis: [lei({ tipo: 'livre' })] }) })).toEqual([]);
    });
    it('teto: nunca abaixo de −LIMITE_LEIS', () => {
        const r = rodar(naC1(), { A: naC1({ leis: [lei({ nivel: 3 })] }) });
        r.forEach(e => expect(e.valor).toBeGreaterThanOrEqual(-LIMITE_LEIS));
        expect(LIMITE_LEIS).toBe(20);
    });
    it('ignora personagens inválidos', () => {
        expect(rodar(naC1(), { A: null, B: 'x', C: naC1({ leis: [lei({ tipo: 'fragilidade' })] }) })).toEqual([{ nome: 'Lei da Cena', atributo: 'resistencia', propriedade: 'base', valor: -6 }]);
        expect(rodar(naC1(), null)).toEqual([]);
    });
});

describe('leisNaCena', () => {
    it('Leis ativas de quem está na cena, com autor', () => {
        const r = leisNaCena({
            A: naC1({ leis: [lei({ id: 'a' }), lei({ id: 'p', estado: 'pendente' })] }),
            B: fora({ leis: [lei({ id: 'b' })] }),
            C: null,
            D: naC1({ leis: [lei({ id: 'd', tipo: 'livre' })] }),
        }, 'c1');
        expect(r.map(x => [x.autor, x.lei.id])).toEqual([['A', 'a'], ['D', 'd']]);
    });
    it('sem personagens => []', () => {
        expect(leisNaCena(null, 'c1')).toEqual([]);
        expect(leisNaCena({}, 'c1')).toEqual([]);
    });
});
