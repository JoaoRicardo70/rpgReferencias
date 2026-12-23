import { describe, it, expect } from 'vitest';
import {
    normalizarHabilidadesInternas, normalizarPoder, normalizarProposta, linhasDasHabilidadesInternas, resumirProposta, DECLARACOES_CRIACAO,
} from './sextaFeiraCriacao.js';
import { separarHabilidadesDoPoder, migrarListaDePoderes } from './migrarHabilidadesDoPoder.js';
import { habilidadeDoItem } from './usoDireto.js';
import { diferencasProposta } from './revisaoProposta.js';
import { removerDaLista } from './listaFirebase.js';

const congelar = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(congelar); Object.freeze(o); } return o; };
const SHARINGAN = {
    nome: 'Sharingan', categoria: 'ocular', descricao: 'Olho dos Uchiha.',
    efeitosPassivos: [{ nome: 'Reflexo', atributo: 'destreza', propriedade: 'munico', valor: 2 }],
    habilidades: [
        { nome: 'Percepção Cinética', tipo: 'passiva', descricao: 'Lê os movimentos.' },
        { nome: 'Ver Fraquezas', tipo: 'Ação Bônus', efeitoMesa: 'Mestre revela uma fraqueza.' },
        {
            nome: 'Genjutsu', tipo: 'acao', dano: { valor: '2d10', tiposDano: ['psiquico'] },
            estados: [{ id: 'paralisado', teste: { atributo: 'sabedoria', cd: 15 }, duracao: '1d10' }],
            genjutsu: { rank: 4, sentidos: ['visao'] },
        },
        { nome: 'Cópia Perfeita', tipo: 'reacao', efeitoMesa: 'Copia a técnica vista.' },
    ],
};
const um = (extra) => { const avisos = []; const saida = normalizarHabilidadesInternas([{ nome: 'H', ...extra }], avisos); return { h: saida[0], avisos: avisos.join(' | ') }; };

describe('normalizarHabilidadesInternas: Sharingan', () => {
    const { objeto, avisos, valido } = normalizarPoder(congelar(JSON.parse(JSON.stringify(SHARINGAN))));
    const [percepcao, ver, genjutsu, copia] = objeto.habilidades;

    it('mantém as 4 habilidades, sem avisos de habilidade, com ids únicos válidos', () => {
        expect(valido).toBe(true);
        expect(objeto.habilidades.map(h => h.tipo)).toEqual(['passiva', 'bonus', 'acao', 'reacao']);
        expect(avisos.filter(a => /Habilidade|habilidade/.test(a))).toEqual([]);
        const ids = objeto.habilidades.map(h => h.id);
        ids.forEach(id => expect(id).toMatch(/^hb_[a-z0-9]{1,40}$/));
        expect(new Set(ids).size).toBe(4);
    });
    it('Genjutsu guarda dano, estado, teste, duração e ilusão', () => {
        expect(genjutsu.dano).toEqual({ valor: '2d10', tiposDano: ['psiquico'] });
        expect(genjutsu.estados[0]).toMatchObject({ id: 'paralisado', teste: { atributo: 'sabedoria', cd: 15 }, duracao: '1d10' });
        expect(genjutsu.genjutsu).toMatchObject({ rank: 4, sentidos: ['visao'] });
        expect(percepcao.dano).toBeUndefined();
        expect(ver.efeitoMesa).toBe('Mestre revela uma fraqueza.');
        expect(copia.tipo).toBe('reacao');
    });
    it('renormalizar (aprovação de pedido) é idempotente, ids inclusive', () => {
        const de_novo = normalizarProposta('poder', JSON.parse(JSON.stringify(objeto))).objeto;
        expect(de_novo.habilidades).toEqual(objeto.habilidades);
    });
    it('linhas do cartão e resumo', () => {
        const linhas = linhasDasHabilidadesInternas(objeto);
        expect(linhas.map(l => l.nome)).toEqual(['Percepção Cinética', 'Ver Fraquezas', 'Genjutsu', 'Cópia Perfeita']);
        expect(linhas[1].tipo).toBe('Ação Bônus');
        const g = linhas[2].partes.join(' | ');
        expect(g).toMatch(/Dano 2d10 psíquico/);
        expect(g).toMatch(/Paralisado x1 \(teste de Sabedoria CD 15, por 1d10 turnos\)/i);
        expect(g).toMatch(/Genjutsu rank 4 \(.*Visão\)/);
        expect(linhas[0].descricao).toBe('Lê os movimentos.');
        expect(resumirProposta('poder', objeto)).toMatch(/4 habilidade\(s\) dentro/);
        expect(resumirProposta('poder', { ...objeto, habilidades: undefined })).not.toMatch(/dentro/);
        expect(linhasDasHabilidadesInternas(null)).toEqual([]);
    });
    it('separar: Poder sem habilidades + 4 itens ligados a ele, sem mutar a entrada', () => {
        const poder = congelar({ ...objeto, id: 123 });
        const [pai, ...filhos] = separarHabilidadesDoPoder(poder);
        expect(pai.habilidades).toBeUndefined();
        expect(poder.habilidades).toHaveLength(4);
        expect(filhos).toHaveLength(4);
        filhos.forEach(f => {
            expect(f).toMatchObject({ categoria: 'habilidade', uso: 'direto', nasceDe: { id: 123, nome: 'Sharingan' } });
            expect(f.requisitos).toEqual([{ tipo: 'ligado', ref: { tipo: 'poder', id: 123, nome: 'Sharingan' } }]);
        });
        const g = habilidadeDoItem(filhos[2]);
        expect(g.dano.valor).toBe('2d10');
        expect(g.estados[0]).toMatchObject({ id: 'paralisado', duracao: '1d10', teste: { cd: 15 } });
        expect(filhos[2].genjutsu.rank).toBe(4);
        // A migração do carregamento não faz nada por cima (já vem separado).
        expect(migrarListaDePoderes([pai, ...filhos]).mudou).toBe(false);
    });
    it('semPoderLigado não cria requisito; sem habilidades devolve o próprio', () => {
        const [, f] = separarHabilidadesDoPoder({ id: 1, nome: 'P', habilidades: [{ id: 'hb_a', nome: 'X', tipo: 'acao', semPoderLigado: true }] });
        expect(f.requisitos).toBeUndefined();
        const p = { id: 2, nome: 'Q' };
        expect(separarHabilidadesDoPoder(p)).toEqual([p]);
        expect(separarHabilidadesDoPoder(null)).toEqual([]);
    });
});

describe('normalizarHabilidadesInternas: avisos e limites', () => {
    it('vazio não avisa; não lista avisa', () => {
        const avisos = [];
        [undefined, null, '', []].forEach(v => expect(normalizarHabilidadesInternas(v, avisos)).toEqual([]));
        expect(avisos).toEqual([]);
        expect(normalizarHabilidadesInternas({ nome: 'x' }, avisos)).toEqual([]);
        expect(avisos[0]).toMatch(/precisa ser uma lista/);
    });
    it('sem nome e repetida', () => {
        const avisos = [];
        const s = normalizarHabilidadesInternas([null, 'x', { nome: '  ' }, { nome: 'Cópia' }, { nome: 'copia' }], avisos);
        expect(s.map(h => h.nome)).toEqual(['Cópia']);
        expect(avisos.join()).toMatch(/3 habilidade\(s\) sem nome/);
        expect(avisos.join()).toMatch(/"copia" repetida/);
    });
    it('tipo: id, rótulo sem acento e desconhecido', () => {
        expect(um({ tipo: 'acao bonus' }).h.tipo).toBe('bonus');
        expect(um({ tipo: 'Reação' }).h.tipo).toBe('reacao');
        expect(um({}).h.tipo).toBe('acao');
        const r = um({ tipo: 'turbo' });
        expect(r.h.tipo).toBe('acao');
        expect(r.avisos).toMatch(/tipo "turbo" não existe/);
    });
    it('ids: mantém o nosso, troca estranho e repetido', () => {
        const s = normalizarHabilidadesInternas([{ nome: 'a', id: 'hb_abc' }, { nome: 'b', id: 'hb_abc' }, { nome: 'c', id: '../x' }, { nome: 'd', id: 'hb_A' }]);
        expect(s[0].id).toBe('hb_abc');
        s.slice(1).forEach(h => expect(h.id).toMatch(/^hb_[a-z0-9]+$/));
        expect(new Set(s.map(h => h.id)).size).toBe(4);
    });
    it('passiva com dano/estados/suporte avisa e descarta', () => {
        const r = um({ tipo: 'passiva', dano: { valor: '1d6' } });
        expect(r.h.dano).toBeUndefined();
        expect(r.avisos).toMatch(/é passiva/);
    });
    it.each([
        ['dados', { dados: '1d1' }, /dado "1d1" inválido/],
        ['dano', { dano: { valor: '4d10 + Sab' } }, /dano inválido/],
        ['estado', { estados: [{ id: 'nao_existe' }] }, /1 estado\(s\)/],
        ['suporte', { suporte: {} }, /suporte vazio ou inválido/],
        ['custo', { custo: { valor: 'x' } }, /custo inválido/],
        ['usosMax', { usosMax: 500 }, /usos 500 fora do limite/],
        ['recarga', { recargaTurnos: 500 }, /recarga 500 fora do limite/],
        ['descrição', { descricao: 'a'.repeat(2001) }, /descrição cortada em 2000/],
        ['efeitoMesa', { efeitoMesa: 'a'.repeat(301) }, /passou de 300/],
    ])('inválido/estourado: %s', (_, extra, regex) => {
        expect(um(extra).avisos).toMatch(regex);
    });
    it('no limite exato não avisa', () => {
        expect(um({ descricao: 'a'.repeat(2000), efeitoMesa: 'b'.repeat(300), usosMax: 99, recargaTurnos: 99 }).avisos).toBe('');
    });
    it('30 entram; a 31ª fica de fora com aviso', () => {
        const lista = (n) => Array.from({ length: n }, (_, i) => ({ nome: `h${i}` }));
        const a = []; expect(normalizarHabilidadesInternas(lista(30), a)).toHaveLength(30); expect(a).toEqual([]);
        const b = []; expect(normalizarHabilidadesInternas(lista(31), b)).toHaveLength(30); expect(b.join()).toMatch(/Só as 30 primeiras/);
    });
    it('descrição do Poder > 2000 avisa', () => {
        expect(normalizarPoder({ nome: 'P', descricao: 'a'.repeat(2001) }).avisos.join()).toMatch(/A descrição passou de 2000/);
        expect(normalizarPoder({ nome: 'P', descricao: 'a'.repeat(2000) }).avisos.join()).not.toMatch(/passou de 2000/);
    });
});

describe('declarações, diferenças e remoção em lista', () => {
    it('propor_habilidade tem habilidades; o lote não', () => {
        const d = (n) => DECLARACOES_CRIACAO.find(x => x.name === n);
        expect(d('propor_habilidade').parameters.properties.habilidades.type).toBe('ARRAY');
        expect(d('propor_varias_habilidades').parameters.properties.itens.items.properties.habilidades).toBeUndefined();
    });
    it('só o id mudou não é mudança; o texto mudou é', () => {
        const antes = { habilidades: [{ id: 'hb_1', nome: 'X', descricao: 'a' }] };
        expect(diferencasProposta(antes, { habilidades: [{ id: 'hb_2', nome: 'X', descricao: 'a' }] })).toEqual([]);
        const m = diferencasProposta(antes, { habilidades: [{ id: 'hb_2', nome: 'X', descricao: 'b' }] });
        expect(m).toHaveLength(1);
        expect(JSON.stringify(m)).toMatch(/Habilidades de dentro/);
    });
    it('removerDaLista: array de ids, objeto do Firebase e id único', () => {
        const lista = { 0: { id: 1 }, 1: { id: 'hbm_1_a' }, 2: { id: 3 } };
        expect(removerDaLista(lista, ['1', 'hbm_1_a'])).toEqual([{ id: 3 }]);
        expect(removerDaLista(lista, 3)).toHaveLength(2);
        expect(removerDaLista(null, [1])).toEqual([]);
    });
});
