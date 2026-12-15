import { describe, it, expect } from 'vitest';
import { idMigrado, temHabilidadesAntigas, itemDaHabilidade, migrarHabilidadesDosPoderes, migrarListaDePoderes } from './migrarHabilidadesDoPoder';
import { chaveDaHabilidade } from './habilidadesPoder';
import { ehUsoDireto, habilidadeDoItem } from './usoDireto';

const hab = (extra = {}) => ({ id: 'h1', nome: 'Limbo', descricao: 'texto', tipo: 'acao', ...extra });
const poder = (habs, extra = {}) => ({ id: 7, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, ...(habs ? { habilidades: habs } : {}), ...extra });
const ficha = (poderes, combate = {}) => ({ poderes, combate });
const clone = (x) => JSON.parse(JSON.stringify(x));

describe('idMigrado', () => {
    it('e deterministico e prefixado', () => {
        expect(idMigrado(7, 'h1')).toBe('hbm_7_h1');
        expect(idMigrado(7, 'h1')).toBe(idMigrado('7', 'h1'));
    });
    it('troca caracteres que o servidor recusa', () => {
        const id = idMigrado('a.b#c', 'd$e[f]g/h');
        expect(id).not.toMatch(/[.#$[\]/]/);
        expect(id).toBe('hbm_a-b-c_d-e-f-g-h');
    });
});

describe('temHabilidadesAntigas', () => {
    it('falso para entradas invalidas e vazias', () => {
        expect(temHabilidadesAntigas(null)).toBe(false);
        expect(temHabilidadesAntigas({})).toBe(false);
        expect(temHabilidadesAntigas({ poderes: 'x' })).toBe(false);
        expect(temHabilidadesAntigas(ficha([null, poder(null), poder([]), poder({})]))).toBe(false);
    });
    it('verdadeiro com array ou objeto (formato do Firebase)', () => {
        expect(temHabilidadesAntigas(ficha([poder([hab()])]))).toBe(true);
        expect(temHabilidadesAntigas(ficha([poder({ 0: hab() })]))).toBe(true);
    });
});

describe('itemDaHabilidade', () => {
    it('monta item de uso direto com origem e requisito "ligado"', () => {
        const p = poder(null, { pasta: 'Olhos' });
        const it = itemDaHabilidade(hab({ tipo: 'bonus', dados: '1d6', dano: { valor: '300' }, alvo: 'um' }), p);
        expect(it).toMatchObject({
            id: 'hbm_7_h1', nome: 'Limbo', descricao: 'texto', categoria: 'habilidade', uso: 'direto', ativa: false,
            tipoAcao: 'bonus', pasta: 'Olhos', nasceDe: { tipo: 'poder', id: 7, nome: 'Olho Rubro' },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 7, nome: 'Olho Rubro' } }],
        });
        expect(it.direto).toMatchObject({ dados: '1d6', dano: { valor: '300' }, alvo: 'um' });
        expect(ehUsoDireto(it)).toBe(true);
    });
    it('semPoderLigado: sem requisito', () => {
        const it = itemDaHabilidade(hab({ semPoderLigado: true }), poder(null));
        expect(it).not.toHaveProperty('requisitos');
        expect(it.nasceDe.id).toBe(7);
    });
    it('passiva: tipoAcao vazio e direto.passiva', () => {
        const it = itemDaHabilidade(hab({ tipo: 'passiva', efeitoMesa: 'vale' }), poder(null));
        expect(it.tipoAcao).toBe('');
        expect(it.direto).toEqual({ passiva: true, efeitoMesa: 'vale' });
        expect(habilidadeDoItem(it).tipo).toBe('passiva');
    });
    it('custo unico vira lista; lista fica lista; sem custo nao tem campo', () => {
        const c = { valor: 5, modo: 'fixo', energia: 'mana' };
        expect(itemDaHabilidade(hab({ custo: c }), poder(null)).custoPorTurno).toEqual([c]);
        expect(itemDaHabilidade(hab({ custo: [c, c] }), poder(null)).custoPorTurno).toEqual([c, c]);
        expect(itemDaHabilidade(hab(), poder(null))).not.toHaveProperty('custoPorTurno');
    });
    it('usos, recarga e genjutsu vao para o item; usosPor padrao descanso', () => {
        const it = itemDaHabilidade(hab({ usosMax: 2, recargaTurnos: 3, genjutsu: { rank: 2 } }), poder(null));
        expect(it).toMatchObject({ usosMax: 2, usosPor: 'descanso', recargaTurnos: 3, genjutsu: { rank: 2 } });
        expect(itemDaHabilidade(hab({ usosMax: 2, usosPor: 'cena' }), poder(null)).usosPor).toBe('cena');
    });
    it('sem pasta no Poder, sem pasta no item; nome do Poder cortado em 60', () => {
        const it = itemDaHabilidade(hab(), poder(null, { nome: 'N'.repeat(100) }));
        expect(it).not.toHaveProperty('pasta');
        expect(it.nasceDe.nome.length).toBe(60);
    });
    it('nunca produz undefined', () => {
        const it = itemDaHabilidade(hab({ dano: { valor: '5' } }), poder(null));
        expect(JSON.stringify(it)).not.toContain('undefined');
        expect(Object.values(it).every(v => v !== undefined)).toBe(true);
    });
});

describe('migrarHabilidadesDosPoderes', () => {
    it('entradas invalidas retornam 0 sem lancar', () => {
        expect(migrarHabilidadesDosPoderes(null)).toBe(0);
        expect(migrarHabilidadesDosPoderes({})).toBe(0);
        expect(migrarHabilidadesDosPoderes({ poderes: {} })).toBe(0);
    });
    it('cria itens no FIM, remove poder.habilidades e mantem os indices dos poderes existentes', () => {
        const f = ficha([poder([hab(), hab({ id: 'h2', nome: 'Eco' })]), { id: 8, nome: 'Outro' }]);
        expect(migrarHabilidadesDosPoderes(f)).toBe(2);
        expect(f.poderes).toHaveLength(4);
        expect(f.poderes[0].id).toBe(7);
        expect(f.poderes[1].id).toBe(8);
        expect(f.poderes[0]).not.toHaveProperty('habilidades');
        expect(f.poderes.slice(2).map(p => p.id)).toEqual(['hbm_7_h1', 'hbm_7_h2']);
    });
    it('aceita habilidades no formato de objeto do Firebase', () => {
        const f = ficha([poder({ a: hab(), b: hab({ id: 'h2', nome: 'Eco' }) })]);
        expect(migrarHabilidadesDosPoderes(f)).toBe(2);
    });
    it('ignora habilidades sem nome ou sem id e poderes nulos', () => {
        const f = ficha([null, poder([hab({ nome: '  ' }), { nome: 'sem id' }, hab()])]);
        expect(migrarHabilidadesDosPoderes(f)).toBe(1);
        expect(f.poderes[1]).not.toHaveProperty('habilidades');
    });
    it('idempotente: rodar duas vezes nao adiciona nada', () => {
        const f = ficha([poder([hab(), hab({ id: 'h2', nome: 'Eco' })])]);
        expect(migrarHabilidadesDosPoderes(f)).toBe(2);
        const depois = clone(f);
        expect(migrarHabilidadesDosPoderes(f)).toBe(0);
        expect(f).toEqual(depois);
        expect(temHabilidadesAntigas(f)).toBe(false);
    });
    it('ficha ja migrada (itens com mesmo id) e recriada a partir do legado sem duplicar', () => {
        const f = ficha([poder([hab()])]);
        migrarHabilidadesDosPoderes(f);
        // dois aparelhos: o legado volta a aparecer numa ficha que ja tem o item
        f.poderes[0].habilidades = [hab()];
        expect(migrarHabilidadesDosPoderes(f)).toBe(0);
        expect(f.poderes.filter(p => p.id === 'hbm_7_h1')).toHaveLength(1);
        expect(f.poderes[0]).not.toHaveProperty('habilidades');
    });
    it('habilidades duplicadas (mesmo id) no mesmo Poder viram um so item', () => {
        const f = ficha([poder([hab(), hab({ nome: 'Copia' })])]);
        expect(migrarHabilidadesDosPoderes(f)).toBe(1);
    });
    it('move os contadores de usos para a chave nova e apaga a antiga', () => {
        const f = ficha([poder([hab({ usosMax: 2 })])], { usosPoderes: { [chaveDaHabilidade(7, 'h1')]: { n: 1, cena: 'c1' }, outro: { n: 1, cena: 'c1' } } });
        migrarHabilidadesDosPoderes(f);
        expect(f.combate.usosPoderes).toEqual({ hbm_7_h1: { n: 1, cena: 'c1' }, outro: { n: 1, cena: 'c1' } });
    });
    it('move a recarga em andamento para recargaRestante e limpa recargasHab vazio', () => {
        const f = ficha([poder([hab({ recargaTurnos: 3 })])], { recargasHab: { [chaveDaHabilidade(7, 'h1')]: 2 } });
        migrarHabilidadesDosPoderes(f);
        expect(f.poderes[1].recargaRestante).toBe(2);
        expect(f.combate).not.toHaveProperty('recargasHab');
    });
    it('recarga de outra habilidade nao migrada permanece em recargasHab', () => {
        const f = ficha([poder([hab()])], { recargasHab: { [chaveDaHabilidade(7, 'h1')]: 1, hab_99_zz: 4 } });
        migrarHabilidadesDosPoderes(f);
        expect(f.combate.recargasHab).toEqual({ hab_99_zz: 4 });
        expect(f.poderes[1].recargaRestante).toBe(1);
    });
    it('recarga zero ou invalida nao vira recargaRestante', () => {
        const f = ficha([poder([hab()])], { recargasHab: { [chaveDaHabilidade(7, 'h1')]: 0 } });
        migrarHabilidadesDosPoderes(f);
        expect(f.poderes[1]).not.toHaveProperty('recargaRestante');
    });
    it('contadores ja do item migrado nao sao sobrescritos (segundo aparelho)', () => {
        const f = ficha([poder([hab()])], { usosPoderes: { [chaveDaHabilidade(7, 'h1')]: { n: 1, cena: 'a' }, hbm_7_h1: { n: 5, cena: 'a' } }, recargasHab: { [chaveDaHabilidade(7, 'h1')]: 3 } });
        f.poderes.push({ id: 'hbm_7_h1', nome: 'Limbo', uso: 'direto' });
        expect(migrarHabilidadesDosPoderes(f)).toBe(0);
        expect(f.combate.usosPoderes.hbm_7_h1.n).toBe(5);
        expect(f.poderes[1]).not.toHaveProperty('recargaRestante');
        expect(f.combate.usosPoderes).not.toHaveProperty(chaveDaHabilidade(7, 'h1'));
    });
    it('sem combate na ficha nao quebra', () => {
        const f = { poderes: [poder([hab()])] };
        expect(migrarHabilidadesDosPoderes(f)).toBe(1);
    });
    it('passivas ficam como item passivo, sem botao', () => {
        const f = ficha([poder([hab({ tipo: 'passiva', nome: 'Aura Fixa', id: 'p1' })])]);
        migrarHabilidadesDosPoderes(f);
        const it = f.poderes[1];
        expect(it.direto.passiva).toBe(true);
        expect(it.tipoAcao).toBe('');
        expect(it.uso).toBe('direto');
    });
    it('semPoderLigado: sem requisito no item migrado', () => {
        const f = ficha([poder([hab({ semPoderLigado: true })])]);
        migrarHabilidadesDosPoderes(f);
        expect(f.poderes[1]).not.toHaveProperty('requisitos');
    });
    it('varios Poderes com habilidades de mesmo id nao colidem', () => {
        const f = ficha([poder([hab()]), poder([hab()], { id: 9, nome: 'Outro' })]);
        expect(migrarHabilidadesDosPoderes(f)).toBe(2);
        expect(f.poderes.slice(2).map(p => p.id)).toEqual(['hbm_7_h1', 'hbm_9_h1']);
    });
});

describe('migrarListaDePoderes', () => {
    it('sem legado devolve a mesma lista e mudou=false', () => {
        const lista = [poder(null)];
        const r = migrarListaDePoderes(lista);
        expect(r.mudou).toBe(false);
        expect(r.poderes).toBe(lista);
    });
    it('entrada nao-array devolve como veio', () => {
        expect(migrarListaDePoderes(null)).toEqual({ poderes: null, mudou: false });
        expect(migrarListaDePoderes(undefined).mudou).toBe(false);
    });
    it('migra numa copia e nao muta a lista recebida', () => {
        const lista = [poder([hab()])];
        const antes = clone(lista);
        const r = migrarListaDePoderes(lista);
        expect(r.mudou).toBe(true);
        expect(r.poderes).toHaveLength(2);
        expect(r.poderes[0]).not.toHaveProperty('habilidades');
        expect(lista).toEqual(antes);
        expect(r.poderes).not.toBe(lista);
        expect(r.poderes[0]).not.toBe(lista[0]);
    });
    it('rodar na lista ja migrada nao muda mais nada', () => {
        const r1 = migrarListaDePoderes([poder([hab()])]);
        const r2 = migrarListaDePoderes(r1.poderes);
        expect(r2.mudou).toBe(false);
        expect(r2.poderes).toEqual(r1.poderes);
    });
});
