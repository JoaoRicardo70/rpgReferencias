import { describe, it, expect } from 'vitest';
import {
    ehNpcFicha, listarFormas, maximoDeEstagios, apararCapacidade, liberacaoNecessaria, comLiberacao,
    motivoSemAcessoDeRaca, montarItemConcedido,
} from './concessaoCapacidades';

const formas = () => [
    { id: 'f1', nome: 'Base', configs: [{ id: 'c1', nome: 'A' }, { id: 'c2', nome: 'B' }] },
    { id: 'f2', nome: '', configs: [{ id: 'c3' }] },
    { id: 'f3', nome: 'Sem Modos' },
];
const poder = (extra = {}) => ({ id: 1, nome: 'Chama', categoria: 'habilidade', ...extra });
const cenario = { racas: [{ id: 'dragao', nome: 'Dragao' }] };
const racial = poder({ nome: 'Sopro', categoria: 'habilidadeRaca', racasAcesso: ['dragao'] });
const dar = (extra) => montarItemConcedido({ item: poder(), tipo: 'poder', dono: 'Heroi', fichaDono: { poderes: [] }, ficha: { poderes: [] }, nivel: 40, id: 77, agora: 123, ...extra });

describe('listarFormas / maximoDeEstagios / ehNpcFicha', () => {
    it('nomeia formas e modos sem nome e aceita lista em formato de objeto', () => {
        const r = listarFormas({ formas: { 0: formas()[0], 5: formas()[1] } });
        expect(r.map(f => f.nome)).toEqual(['Base', 'Forma 2']);
        expect(r[1].modos).toEqual([{ indice: 0, nome: 'Modo 1' }]);
    });
    it('item vazio ou nulo não tem formas', () => {
        expect(listarFormas(null)).toEqual([]);
        expect(listarFormas({})).toEqual([]);
    });
    it('estágios: null sem estágios, 0 sem limite', () => {
        expect(maximoDeEstagios(poder())).toBeNull();
        expect(maximoDeEstagios(poder({ estagios: { habilitado: true, maximo: 0 } }))).toBe(0);
        expect(maximoDeEstagios(poder({ estagios: { habilitado: true, maximo: 4 } }))).toBe(4);
    });
    it('reconhece NPC pelas duas marcas', () => {
        expect(ehNpcFicha({ isNPC: true })).toBe(true);
        expect(ehNpcFicha({ bio: { mesa: 'npc' } })).toBe(true);
        expect(ehNpcFicha({ bio: {} })).toBe(false);
        expect(ehNpcFicha(undefined)).toBe(false);
    });
});

describe('apararCapacidade', () => {
    it('sem escolha de formas leva todas e não altera o original', () => {
        const original = poder({ formas: formas() });
        const r = apararCapacidade(original, 'poder');
        expect(r.formas).toHaveLength(3);
        r.formas[0].nome = 'mudou';
        expect(original.formas[0].nome).toBe('Base');
    });
    it('leva só as formas e modos marcados', () => {
        const r = apararCapacidade(poder({ formas: formas() }), 'poder', { formas: { 0: [1], 2: true } });
        expect(r.formas.map(f => f.id)).toEqual(['f1', 'f3']);
        expect(r.formas[0].configs.map(c => c.id)).toEqual(['c2']);
    });
    it('forma com todos os modos desmarcados não vai; nada marcado = []', () => {
        expect(apararCapacidade(poder({ formas: formas() }), 'poder', { formas: { 0: [] } }).formas).toEqual([]);
        expect(apararCapacidade(poder({ formas: formas() }), 'poder', { formas: {} }).formas).toEqual([]);
    });
    it('corta marcos e nomes no estágio máximo escolhido', () => {
        const item = poder({ estagios: { habilitado: true, maximo: 5, nomes: ['a', 'b', 'c', 'd', 'e'], marcos: [{ estagio: 2 }, { estagio: 4 }] } });
        const r = apararCapacidade(item, 'poder', { estagioMaximo: '3' });
        expect(r.estagios.maximo).toBe(3);
        expect(r.estagios.nomes).toEqual(['a', 'b', 'c']);
        expect(r.estagios.marcos.map(m => m.estagio)).toEqual([2]);
    });
    it('limita técnica sem teto (máximo 0)', () => {
        expect(apararCapacidade(poder({ estagios: { habilitado: true, maximo: 0 } }), 'poder', { estagioMaximo: 2 }).estagios.maximo).toBe(2);
    });
    it.each([['', 5], ['abc', 5], [0, 5], [-2, 5], [99, 5], [2.9, 2]])('estágio máximo %j resulta em %j', (v, esperado) => {
        expect(apararCapacidade(poder({ estagios: { habilitado: true, maximo: 5 } }), 'poder', { estagioMaximo: v }).estagios.maximo).toBe(esperado);
    });
    it('poder antigo sem categoria ganha categoria; técnica fica intacta', () => {
        expect(apararCapacidade({ nome: 'Velho' }, 'poder').categoria).toBe('poder');
        expect(apararCapacidade({ nome: 'Raio' }, 'tecnica')).toEqual({ nome: 'Raio' });
    });
});

describe('liberação', () => {
    it.each(['infinity', 'ocular'])('%s exige liberação só quando falta', (cat) => {
        expect(liberacaoNecessaria(poder({ categoria: cat }), 'poder', {}).campo).toBe(cat);
        expect(liberacaoNecessaria(poder({ categoria: cat }), 'poder', { hierarquia: { [cat]: true } })).toBeNull();
    });
    it('Singularidade, categorias comuns e técnicas não são liberáveis', () => {
        expect(liberacaoNecessaria(poder({ categoria: 'singularidade' }), 'poder', {})).toBeNull();
        expect(liberacaoNecessaria(poder(), 'poder', {})).toBeNull();
        expect(liberacaoNecessaria(poder({ categoria: 'infinity' }), 'tecnica', {})).toBeNull();
    });
    it('comLiberacao não altera a ficha original', () => {
        const f = { hierarquia: { ocular: true } };
        expect(comLiberacao(f, { campo: 'infinity' }).hierarquia).toEqual({ ocular: true, infinity: true });
        expect(f.hierarquia).toEqual({ ocular: true });
    });
});

describe('montarItemConcedido', () => {
    it('monta a cópia com id, maestria, origem e marca concedidoEm, sem estado do dono', () => {
        const r = dar({ item: poder({ maestria: 100, ativa: true, estagioAtual: 3, notasIA: 'Nota.' }) });
        expect(r.ok).toBe(true);
        expect(r.item).toMatchObject({ id: 77, maestria: 40, ativa: false, concedidoEm: 123, ensinadoPor: 'Heroi', notasIA: 'Concedido pelo Mestre (de Heroi). Nota.' });
        expect(r.item.estagioAtual).toBeUndefined();
    });
    it.each([[250, 100], [-5, 0], ['abc', 0]])('maestria inicial %j vira %j', (n, esperado) => {
        expect(dar({ nivel: n }).item.maestria).toBe(esperado);
    });
    it('NPC doador não aparece em nenhum campo da cópia', () => {
        const r = dar({ dono: 'Vilao', fichaDono: { isNPC: true, poderes: [] } });
        expect(r.item.ensinadoPor).toBe('Mestre');
        expect(JSON.stringify(r.item)).not.toContain('Vilao');
    });
    it('Singularidade é impossível, mesmo com exceção confirmada e hierarquia', () => {
        const r = dar({ item: poder({ categoria: 'Singularidades' }), excecaoConfirmada: true, ficha: { hierarquia: { singularidade: '3' } } });
        expect(r.ok).toBe(false);
        expect(r.erro).toMatch(/Singularidade/);
    });
    it('Infinity sem liberação monta sem alterar a ficha', () => {
        const ficha = { poderes: [] };
        expect(dar({ item: poder({ categoria: 'infinity' }), ficha }).ok).toBe(true);
        expect(ficha).toEqual({ poderes: [] });
    });
    it('Habilidade de Raça sem acesso: recusada sem confirmação, exceção com confirmação', () => {
        const base = { item: racial, fichaDono: { poderes: [racial] }, cenario, ficha: { bio: { raca: 'Humano' } } };
        expect(dar(base)).toMatchObject({ ok: false, precisaExcecao: true });
        const r = dar({ ...base, excecaoConfirmada: true });
        expect(r.item.racaExcecao).toBe(true);
        expect(motivoSemAcessoDeRaca({ ...base, tipo: 'poder', dono: 'Heroi' })).not.toBe('');
    });
    it('Habilidade de Raça com acesso não grava exceção, mesmo se confirmada', () => {
        const r = dar({ item: racial, fichaDono: { poderes: [racial] }, cenario, ficha: { bio: { raca: 'Dragao' } }, excecaoConfirmada: true });
        expect(r.item.racaExcecao).toBeUndefined();
    });
    it('exceção, bloqueio e marca antiga do dono não viajam', () => {
        const r = dar({ item: poder({ racaExcecao: true, concedidoEm: 1, bloqueio: { ativo: true } }) });
        expect(r.item.racaExcecao).toBeUndefined();
        expect(r.item.bloqueio).toBeUndefined();
        expect(r.item.concedidoEm).toBe(123);
    });
    it('erros: sem ficha, item sem nome, tipo inválido, chave inválida', () => {
        expect(dar({ ficha: null }).ok).toBe(false);
        expect(dar({ item: { nome: '  ' } }).ok).toBe(false);
        expect(dar({ tipo: 'outro' }).ok).toBe(false);
        expect(dar({ item: poder({ 'a.b': 1 }) }).ok).toBe(false);
    });
    it('nome unicode e muito longo é preservado', () => {
        const nome = '炎の剣 ⚔️ '.repeat(500).trim();
        expect(dar({ item: poder({ nome }) }).item.nome).toBe(nome);
    });
    it('técnica dada: registra o Nível de aprendizado escolhido pelo Mestre', () => {
        const r = dar({ item: { nome: 'Bola de Fogo' }, tipo: 'tecnica', nivel: 30 });
        expect(r.ok).toBe(true);
        expect(r.item.notasIA).toContain('30%');
    });
});
