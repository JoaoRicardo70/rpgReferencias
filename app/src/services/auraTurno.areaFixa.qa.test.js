import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));
vi.mock('./empurrao', async (original) => ({ ...(await original()), pedirEmpurrao: vi.fn(() => []) }));

import useStore, { sanitizarNome } from '../stores/useStore';
import * as sync from './firebase-sync';
import { aplicarAuraAoAbrir, aplicarAurasNoTurno, detonarAura } from './auraTurno';
import { FATOR_EXIBICAO_VITAIS as F } from '../core/vitals';

const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const pos = (x = 0, y = 0) => ({ x, y, z: 0, cenaId: 'c1' });
const nova = (extra = {}) => ({
    vida: stat(5000 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: [], inventario: [], passivas: [], combate: {}, posicao: pos(), iniciativa: 0, ...extra,
});
const npc = (extra = {}) => nova({ isNPC: true, ...extra });
const acoes = (p = 1, b = 1) => ({ padrao: { max: 2, atual: p, extra: 0 }, bonus: { max: 2, atual: b, extra: 0 }, reacao: { max: 2, atual: 1, extra: 0 } });
const mina = (aura = {}, extra = {}) => ({
    id: 'a1', nome: 'Mina', ativa: true,
    auraTurno: { raio: 3, alvos: 'inimigos', fixa: true, age: 'detonar', efeitos: { dano: { valor: '100' } }, ...aura },
    auraNoChao: { cenaId: 'c1', x: 0, y: 0, z: 0, em: 1, rodada: 1 }, ...extra,
});
const cenarioBase = { ativa: 'c1', lista: { c1: { escala: 1.5 } } };
function montar({ minha = nova(), personagens = {}, cenario = cenarioBase } = {}) {
    useStore.setState({ meuNome: 'Heroi', isMestre: false, minhaFicha: minha, personagens: { [sanitizarNome('Heroi')]: minha, ...personagens }, cenario, divisorPoderMesa: undefined });
}
const eu = () => useStore.getState().minhaFicha;
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0]);
const publico = () => feed().filter(f => !f.privado).map(f => f.texto).join('\n');
const danos = (nome) => sync.aplicarDanoDireto.mock.calls.filter(c => c[0] === nome);

beforeEach(() => { vi.clearAllMocks(); });

describe('aplicarAuraAoAbrir', () => {
    const abrir = (extra) => mina({ age: undefined, aoAbrir: true }, extra);
    it('age uma vez em quem esta dentro e usa a palavra area', () => {
        const item = abrir();
        montar({ minha: nova({ poderes: [item] }), personagens: { Goblin: npc(), Longe: npc({ posicao: pos(20, 20) }) } });
        expect(aplicarAuraAoAbrir('Heroi', item)).toEqual(['Goblin']);
        expect(danos('Goblin')).toHaveLength(1);
        expect(danos('Longe')).toHaveLength(0);
        expect(publico()).toContain('Goblin é pego por Mina, a área de Heroi');
    });
    it('sem aoAbrir nao faz nada', () => {
        const item = mina({ age: undefined });
        montar({ minha: nova({ poderes: [item] }), personagens: { Goblin: npc() } });
        expect(aplicarAuraAoAbrir('Heroi', item)).toEqual([]);
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
        expect(aplicarAuraAoAbrir('Heroi', null)).toEqual([]);
    });
});

describe('aura comum por turno continua igual', () => {
    it('frase "comeca o turno dentro de ... a aura de"', () => {
        const item = { id: 'a1', nome: 'Raios', ativa: true, auraTurno: { raio: 3, alvos: 'inimigos', efeitos: { dano: { valor: '10' } } } };
        montar({ minha: nova({ poderes: [item] }), personagens: { Goblin: npc() } });
        aplicarAurasNoTurno('Goblin', 'c1');
        expect(publico()).toContain('Goblin começa o turno dentro de Raios, a aura de Heroi');
        expect(feed()[0]).not.toHaveProperty('privado');
    });
});

describe('detonarAura', () => {
    it('causa dano, desliga, limpa o lugar e o alvo, e anuncia', () => {
        montar({ minha: nova({ poderes: [mina({}, { auraAlvo: 'Goblin' })] }), personagens: { Goblin: npc() } });
        const r = detonarAura('a1');
        expect(r).toEqual({ ok: true, alvos: ['Goblin'] });
        expect(danos('Goblin')).toHaveLength(1);
        const p = eu().poderes[0];
        expect(p.ativa).toBe(false);
        expect(p).not.toHaveProperty('auraNoChao');
        expect(p).not.toHaveProperty('auraAlvo');
        expect(publico()).toContain('Heroi detonou Mina.');
        expect(publico()).toContain('Goblin está dentro de Mina, a área de Heroi');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('segunda detonacao recusa e nao repete dano', () => {
        montar({ minha: nova({ poderes: [mina()] }), personagens: { Goblin: npc() } });
        detonarAura('a1');
        expect(detonarAura('a1').ok).toBe(false);
        expect(danos('Goblin')).toHaveLength(1);
    });
    it('ninguem dentro', () => {
        montar({ minha: nova({ poderes: [mina()] }) });
        expect(detonarAura('a1')).toEqual({ ok: true, alvos: [] });
        expect(publico()).toContain('não havia ninguém à vista');
    });
    it.each([
        ['sem lugar gravado', mina({}, { auraNoChao: undefined }), /ainda não está no Mapa/],
        ['desligado', mina({}, { ativa: false }), /Ligue/],
        ['nao e de detonar', mina({ age: undefined }), /Ligue/],
    ])('recusa: %s', (_n, item, motivo) => {
        montar({ minha: nova({ poderes: [item] }), personagens: { Goblin: npc() } });
        const r = detonarAura('a1');
        expect(r.ok).toBe(false);
        expect(r.motivo).toMatch(motivo);
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('id inexistente recusa', () => { montar(); expect(detonarAura('zz').ok).toBe(false); });
    it('fora de combate nao gasta Acao mesmo sem nenhuma', () => {
        montar({ minha: nova({ poderes: [mina({ acaoDetonar: 'padrao' })], acoes: acoes(0, 0), iniciativa: 0 }) });
        expect(detonarAura('a1').ok).toBe(true);
        expect(eu().acoes.padrao.atual).toBe(0);
    });
    it('em combate gasta a Acao pedida', () => {
        montar({ minha: nova({ poderes: [mina({ acaoDetonar: 'bonus' })], acoes: acoes(1, 1), iniciativa: 10 }) });
        expect(detonarAura('a1').ok).toBe(true);
        expect(eu().acoes.bonus.atual).toBe(0);
        expect(eu().acoes.padrao.atual).toBe(1);
    });
    it('Bonus sem sobra vira Acao', () => {
        montar({ minha: nova({ poderes: [mina({ acaoDetonar: 'bonus' })], acoes: acoes(1, 0), iniciativa: 10 }) });
        expect(detonarAura('a1').ok).toBe(true);
        expect(eu().acoes.padrao.atual).toBe(0);
    });
    it.each([['padrao', 0, 1], ['bonus', 0, 0]])('sem Acao (%s) recusa sem desligar nem aplicar', (acaoDetonar, p, b) => {
        montar({ minha: nova({ poderes: [mina({ acaoDetonar })], acoes: acoes(p, b), iniciativa: 10 }), personagens: { Goblin: npc() } });
        const r = detonarAura('a1');
        expect(r.ok).toBe(false);
        expect(r.motivo).toMatch(/Sem .* para detonar/);
        expect(eu().poderes[0].ativa).toBe(true);
        expect(eu().poderes[0].auraNoChao).toBeTruthy();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('sem acaoDetonar em combate nao gasta nada', () => {
        montar({ minha: nova({ poderes: [mina()], acoes: acoes(1, 1), iniciativa: 10 }) });
        detonarAura('a1');
        expect(eu().acoes.padrao.atual).toBe(1);
        expect(eu().acoes.bonus.atual).toBe(1);
    });
    it('NPC pelo nome', () => {
        montar({ personagens: { Vilao: npc({ poderes: [mina({ alvos: 'inimigos' })], posicao: pos(30, 30) }) } });
        const r = detonarAura('a1', 'Vilao');
        expect(r.ok).toBe(true);
        expect(r.alvos).toEqual(['Heroi']);
        expect(useStore.getState().personagens.Vilao.poderes[0].ativa).toBe(false);
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao');
        expect(publico()).toContain('Vilao detonou Mina');
    });
    it('item anulado nao deve ser detonado (nem gastar Acao e a area)', () => {
        montar({ minha: nova({ poderes: [mina({ acaoDetonar: 'padrao' })], acoes: acoes(1, 1), iniciativa: 10, anulacoes: [{ ref: { campo: 'poderes', id: 'a1' }, fonte: 'Vilao', restantes: 1 }] }), personagens: { Goblin: npc() } });
        const r = detonarAura('a1');
        expect(r.ok).toBe(false);
        expect(eu().acoes.padrao.atual).toBe(1);
        expect(eu().poderes[0].auraNoChao).toBeTruthy();
    });
});

describe('segredo de token oculto', () => {
    const oculto = { ...cenarioBase, tokensOcultos: ['Goblin'] };
    it('alvo oculto: a linha dele e privada, o publico nao o cita e o dano acontece', () => {
        montar({ minha: nova({ poderes: [mina()] }), personagens: { Goblin: npc() }, cenario: oculto });
        const r = detonarAura('a1');
        expect(r.alvos).toEqual(['Goblin']);
        expect(danos('Goblin')).toHaveLength(1);
        expect(publico()).not.toContain('Goblin');
        expect(feed().some(f => f.privado && f.texto.includes('Goblin'))).toBe(true);
    });
    it('a frase publica e identica com um oculto ou com ninguem na area', () => {
        montar({ minha: nova({ poderes: [mina()] }), personagens: { Goblin: npc() }, cenario: oculto });
        detonarAura('a1');
        const comOculto = publico();
        vi.clearAllMocks();
        montar({ minha: nova({ poderes: [mina()] }), cenario: oculto });
        detonarAura('a1');
        expect(publico()).toBe(comOculto);
    });
    it('aoAbrir em alvo oculto tambem e privado', () => {
        const item = mina({ age: undefined, aoAbrir: true });
        montar({ minha: nova({ poderes: [item] }), personagens: { Goblin: npc() }, cenario: oculto });
        aplicarAuraAoAbrir('Heroi', item);
        expect(feed().filter(f => /é pego por/.test(f.texto)).every(f => f.privado)).toBe(true);
        expect(publico()).not.toContain('Goblin');
    });
    it('dono oculto: nao anuncia a detonacao e a linha nao cita o dono', () => {
        montar({ personagens: { Vilao: npc({ poderes: [mina()] }) }, cenario: { ...cenarioBase, tokensOcultos: ['Vilao'] } });
        expect(detonarAura('a1', 'Vilao').ok).toBe(true);
        expect(publico()).not.toContain('Vilao');
        expect(publico()).toContain('uma área');
    });
});
