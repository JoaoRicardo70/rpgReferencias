import { describe, it, expect, vi, beforeEach } from 'vitest';

const estado = { personagens: undefined, minhaFicha: undefined, meuNome: 'Heroi' };
vi.mock('../stores/useStore.js', () => ({ default: { getState: () => estado } }));

import { motivoBloqueioAlvo, resolverAlvoCombate, chavesDePlanosAbertosDaMesa } from './alvoCombate';

const marca = (chave = 'p1|1') => ({ combate: { planoExpansao: { chave, dono: 'Vilao', nome: 'Alma' } } });
const abre = (chave = 'p1|1') => ({ id: 'p1', categoria: 'expansao', ativa: true, expansaoAtiva: { plano: chave } });
const fj = (extra = {}) => ({ bio: {}, ...extra });
const fnpc = (extra = {}) => ({ bio: {}, isNPC: true, ...extra });
const alvoDe = (ficha) => ({ isPersonagem: true, tipoPersonagem: ficha.isNPC ? 'npc' : 'jogador', ficha });
const pvpOk = { iniciativa: 3 };

function mesa(personagens, minhaFicha) {
    estado.personagens = personagens; estado.minhaFicha = minhaFicha; estado.meuNome = 'Heroi';
}

beforeEach(() => { mesa({ Vilao: fnpc({ poderes: [abre()] }) }, fj()); });

describe('motivoBloqueioAlvo: plano de Expansao Especial', () => {
    it('jogador dentro do plano mirando fora: bloqueado', () => {
        const ator = fj({ ...marca(), ...pvpOk });
        const r = motivoBloqueioAlvo({ fichaAtor: ator, alvo: alvoDe(fnpc()) });
        expect(r).toMatch(/Você está no plano/);
    });
    it('jogador fora mirando alguem dentro: bloqueado', () => {
        const r = motivoBloqueioAlvo({ fichaAtor: fj(), alvo: alvoDe(fnpc(marca())) });
        expect(r).toMatch(/O alvo está no plano/);
    });
    it('mesmo plano: liberado (NPC alvo)', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca()), alvo: alvoDe(fnpc(marca())) })).toBeNull();
    });
    it('NPC ator (Mestre controlando) tambem e barrado entre planos', () => {
        const r = motivoBloqueioAlvo({ fichaAtor: fnpc(marca()), atorEhMestre: true, alvo: alvoDe(fj()) });
        expect(r).toMatch(/Você está no plano/);
        const r2 = motivoBloqueioAlvo({ fichaAtor: fnpc(), atorEhMestre: true, alvo: alvoDe(fj(marca())) });
        expect(r2).toMatch(/O alvo está no plano/);
    });
    it('NPC ator sem ser Mestre tambem e barrado', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fnpc(marca()), alvo: alvoDe(fj()) })).toBeTruthy();
    });
    it('NPC ator e Mestre no mesmo plano: liberado', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fnpc(marca()), atorEhMestre: true, alvo: alvoDe(fj(marca())) })).toBeNull();
    });
    it('Mestre com a PROPRIA ficha (nao NPC) nunca e barrado', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(), atorEhMestre: true, alvo: alvoDe(fnpc(marca())) })).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca()), atorEhMestre: true, alvo: alvoDe(fj()) })).toBeNull();
    });
    it('sem fichaAtor: nao checa', () => {
        expect(motivoBloqueioAlvo({ alvo: alvoDe(fnpc(marca())) })).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: null, atorEhMestre: true, alvo: alvoDe(fnpc(marca())) })).toBeNull();
    });
    it('alvo nao personagem / ausente: null', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca()), alvo: { isPersonagem: false } })).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca()), alvo: null })).toBeNull();
    });
    it('marca velha (Expansao fechada) e ignorada via store', () => {
        mesa({ Vilao: fnpc({ poderes: [] }) }, fj());
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca()), alvo: alvoDe(fnpc()) })).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: fj(), alvo: alvoDe(fnpc(marca())) })).toBeNull();
    });
    it('marca de outra chave que nao esta aberta: ignorada', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca('velha|9')), alvo: alvoDe(fnpc()) })).toBeNull();
    });
    it('plano aberto na MINHA ficha tambem vale', () => {
        mesa({}, fj({ poderes: [abre('p1|1')] }));
        expect(motivoBloqueioAlvo({ fichaAtor: fj(), alvo: alvoDe(fnpc(marca())) })).toMatch(/alvo está no plano/);
    });
    it('sem personagens no store: confia na marca', () => {
        estado.personagens = undefined;
        expect(chavesDePlanosAbertosDaMesa()).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca('x')), alvo: alvoDe(fnpc()) })).toBeTruthy();
    });
});

describe('motivoBloqueioAlvo: regra antiga de PvP continua', () => {
    it('jogador x jogador fora de combate: bloqueado', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(), alvo: alvoDe(fj()) })).toMatch(/Jogadores só podem atacar/);
    });
    it('jogador x jogador os dois com iniciativa: liberado', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj({ iniciativa: 2 }), alvo: alvoDe(fj({ iniciativa: 1 })) })).toBeNull();
    });
    it('Mestre e NPC nunca limitados pelo PvP', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(), atorEhMestre: true, alvo: alvoDe(fj()) })).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: fnpc(), alvo: alvoDe(fj()) })).toBeNull();
        expect(motivoBloqueioAlvo({ fichaAtor: fj(), alvo: alvoDe(fnpc()) })).toBeNull();
    });
    it('plano tem precedencia: jogadores no mesmo plano ainda seguem a regra de iniciativa', () => {
        expect(motivoBloqueioAlvo({ fichaAtor: fj(marca()), alvo: alvoDe(fj(marca())) })).toMatch(/Jogadores só podem atacar/);
    });
});

describe('resolverAlvoCombate com plano', () => {
    it('devolve bloqueado com o texto do plano', () => {
        const personagens = { Chefe: fnpc({ ...marca() }) };
        const r = resolverAlvoCombate('pj:Chefe', { personagens, meuNome: 'Heroi', fichaAtor: fj(), atorEhMestre: false });
        expect(r.bloqueado).toMatch(/O alvo está no plano/);
        expect(r.isPersonagem).toBe(true);
    });
    it('mesmo plano: sem bloqueado', () => {
        const personagens = { Chefe: fnpc({ ...marca() }) };
        const r = resolverAlvoCombate('pj:Chefe', { personagens, meuNome: 'Heroi', fichaAtor: fj(marca()), atorEhMestre: false });
        expect(r.bloqueado).toBeUndefined();
    });
    it('Mestre com ficha propria: sem bloqueado', () => {
        const personagens = { Chefe: fnpc({ ...marca() }) };
        const r = resolverAlvoCombate('pj:Chefe', { personagens, meuNome: 'Mestre', fichaAtor: fj(), atorEhMestre: true });
        expect(r.bloqueado).toBeUndefined();
    });
});
