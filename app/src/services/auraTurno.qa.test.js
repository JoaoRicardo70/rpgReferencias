import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Fake fiel ao Realtime DB: update() (salvarCamposPersonagem) aparece no store NA HORA (o SDK real chama o listener de forma sincrona,
// provado em firebaseListenerSincrono.qa.test.js); a transacao da Vida (aplicarDanoDireto) so e registrada no "servidor" e nao muda o store.
const servidor = vi.hoisted(() => ({ vida: {}, store: null, sanitizar: null }));
vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn((nome, novo, opcoes = {}) => {
        const atual = servidor.vida[nome] ?? Number(opcoes.base);
        servidor.vida[nome] = Number.isFinite(Number(opcoes.base)) ? Math.max(0, atual + (novo - Number(opcoes.base))) : novo;
    }),
    salvarCamposPersonagem: vi.fn((nome, campos) => {
        const personagens = servidor.store.getState().personagens;
        const chave = personagens[nome] ? nome : servidor.sanitizar(nome);
        const ficha = JSON.parse(JSON.stringify(personagens[chave]));
        Object.entries(campos).forEach(([caminho, valor]) => {
            const partes = caminho.split('/');
            const ultima = partes.pop();
            const no = partes.reduce((o, k) => { if (!o[k]) o[k] = {}; return o[k]; }, ficha);
            if (valor === null) delete no[ultima]; else no[ultima] = JSON.parse(JSON.stringify(valor));
        });
        servidor.store.setState(s => ({ personagens: { ...s.personagens, [chave]: ficha } }));
    }),
}));
vi.mock('./empurrao', async (original) => ({ ...(await original()), pedirEmpurrao: vi.fn(() => []) }));

import useStore, { sanitizarNome } from '../stores/useStore';
import * as sync from './firebase-sync';
import { pedirEmpurrao } from './empurrao';
import { aplicarAurasNoTurno } from './auraTurno';
import { FATOR_EXIBICAO_VITAIS, getTetoExibidoComFator } from '../core/vitals';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual, base = 100000000) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const pos = (x = 0, y = 0) => ({ x, y, z: 0, cenaId: 'c1' });
const nova = (extra = {}) => ({
    vida: stat(5000 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: [], inventario: [], passivas: [], combate: {}, posicao: pos(), iniciativa: 0, ...extra,
});
const npc = (extra = {}) => nova({ isNPC: true, ...extra });
const cheia = (k, extra = {}) => { const f = nova(extra); f[k].atual = getTetoExibidoComFator(k, f); return f; };
const poderAura = (aura, extra = {}) => ({ id: 'a1', nome: 'Aura Relampago', ativa: true, auraTurno: { raio: 3, alvos: 'inimigos', ...aura }, ...extra });
const dano = (valor = '100') => ({ dano: { valor } });
const cenarioBase = { ativa: 'c1', lista: { c1: { escala: 1.5 } } };

function montar({ meuNome = 'Heroi', isMestre = false, minha = nova(), personagens = {}, cenario = cenarioBase } = {}) {
    useStore.setState({ meuNome, isMestre, minhaFicha: minha, personagens: { [sanitizarNome(meuNome)]: minha, ...personagens }, cenario, divisorPoderMesa: undefined });
    Object.entries(personagens).forEach(([n, f]) => { servidor.vida[n] = f.vida.atual; });
}
const eu = () => useStore.getState().minhaFicha;
const p = (n) => useStore.getState().personagens[n];
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0]);
const camposGravados = (nome) => sync.salvarCamposPersonagem.mock.calls.filter(c => c[0] === nome).map(c => c[1]);

beforeEach(() => {
    vi.clearAllMocks(); servidor.vida = {}; servidor.store = useStore; servidor.sanitizar = sanitizarNome;
    window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null);
});
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, isMestre: false, meuNome: '' }); });

describe('aplicarAurasNoTurno: dano', () => {
    it('minha aura em um NPC inimigo dentro da area: dano na Vida dele e um aviso no Feed', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(2, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 100 * F);
        const avisos = feed();
        expect(avisos).toHaveLength(1);
        expect(avisos[0]).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA' });
        expect(avisos[0].texto).toContain('Vilao começa o turno dentro de Aura Relampago, a aura de Heroi');
        expect(avisos[0].texto).toMatch(/Dano: 100.*Vilao sofreu/);
    });
    it('aura de um NPC em mim: minha Vida cai pelo store, salva em silencio e a ficha do dono nunca e gravada', () => {
        const dono = npc({ poderes: [poderAura({ efeitos: dano('100') })], posicao: pos(1, 0) });
        montar({ personagens: { Vilao: dono } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(eu().vida.atual).toBe(5000 * F - 100 * F);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
        expect(feed()[0].texto).toContain('a aura de Vilao');
    });
    it('fora da area: nada acontece (sem Feed, sem gravacao)', () => {
        const minha = nova({ poderes: [poderAura({ raio: 2, efeitos: dano() })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(3, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F);
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('outra cena: nada acontece', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano() })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c2');
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('aura desligada ou anulada nao age', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano() }, { ativa: false })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        const anulada = nova({ poderes: [poderAura({ efeitos: dano() })], anulacoes: [{ id: 'x', fonte: 'Vilao', ref: { campo: 'poderes', id: 'a1' }, em: 1 }] });
        montar({ minha: anulada, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('quem comeca o turno e o dono: a aura nunca cai no dono', () => {
        const minha = nova({ poderes: [poderAura({ alvos: 'todos', efeitos: dano() })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(eu().vida.atual).toBe(5000 * F);
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('sem meuNome e sem personagens nao quebra', () => {
        useStore.setState({ meuNome: '', minhaFicha: null, personagens: {}, cenario: {} });
        expect(() => aplicarAurasNoTurno('Vilao', 'c1')).not.toThrow();
        expect(() => aplicarAurasNoTurno('', undefined)).not.toThrow();
    });
});

describe('aplicarAurasNoTurno: estados e cura', () => {
    it('estado em NPC entra pelo campo condicoes dele', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: { estados: [{ id: 'lento', stacks: 2 }] } })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect((p('Vilao').condicoes || []).find(c => c.id === 'lento')).toMatchObject({ stacks: 2 });
        expect(feed()).toHaveLength(1);
    });
    it('estado em mim (dono outro) entra na minha ficha', () => {
        const dono = npc({ poderes: [poderAura({ efeitos: { estados: [{ id: 'lento' }] } })], posicao: pos(1, 0) });
        montar({ personagens: { Vilao: dono } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect((eu().condicoes || []).some(c => c.id === 'lento')).toBe(true);
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalledWith('Vilao', expect.anything());
    });
    it('cura em aliado dentro da area (alvos aliados)', () => {
        const minha = nova({ poderes: [poderAura({ alvos: 'aliados', efeitos: { suporte: { cura: { fixo: 200 } } } })] });
        const amigo = nova({ vida: stat(100 * F), posicao: pos(1, 0) });
        montar({ minha, personagens: { Amigo: amigo } });
        aplicarAurasNoTurno('Amigo', 'c1');
        const max = getVidaMaxBrutaNpc(p('Amigo'));
        expect(sync.aplicarDanoDireto).toHaveBeenCalledWith('Amigo', Math.min(max, 300 * F), { base: 100 * F, max });
        expect(feed()[0].texto).toContain('Amigo começa o turno dentro de');
    });
    it('cura nao cai em inimigo quando a aura e de aliados', () => {
        const minha = nova({ poderes: [poderAura({ alvos: 'aliados', efeitos: { suporte: { cura: { fixo: 200 } } } })] });
        montar({ minha, personagens: { Vilao: npc({ vida: stat(100 * F), posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('cura em mim vinda de um aliado jogador', () => {
        const amigo = nova({ poderes: [poderAura({ alvos: 'aliados', efeitos: { suporte: { cura: { fixo: 200 } } } })], posicao: pos(1, 0) });
        montar({ minha: nova({ vida: stat(100 * F) }), personagens: { Amigo: amigo } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(eu().vida.atual).toBe(300 * F);
    });
});

describe('aplicarAurasNoTurno: dreno', () => {
    const dreno = (extra = {}) => ({ energia: 'mana', pct: 10, ...extra });
    it('em NPC: grava so <energia>/atual dele e avisa', () => {
        const minha = nova({ poderes: [poderAura({ dreno: dreno() })] });
        const vilao = cheia('mana', { isNPC: true, posicao: pos(1, 0) });
        montar({ minha, personagens: { Vilao: vilao } });
        const teto = getTetoExibidoComFator('mana', vilao);
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(camposGravados('Vilao')).toHaveLength(1);
        expect(Object.keys(camposGravados('Vilao')[0])).toEqual(['mana/atual']);
        expect(p('Vilao').mana.atual).toBeCloseTo(teto * 0.9, 0);
        expect(feed()[0].texto).toContain('perdeu 10% de mana');
        expect(feed()[0].texto).not.toContain('para o dono da aura');
        expect(eu().mana.atual).toBe(100 * F); // sem roubar: o dono nao ganha
    });
    it('em mim (aura de NPC): a minha energia cai pelo store', () => {
        const minha = cheia('mana');
        const teto = getTetoExibidoComFator('mana', minha);
        montar({ minha, personagens: { Vilao: npc({ poderes: [poderAura({ dreno: dreno({ pct: 25 }) })], posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(eu().mana.atual).toBeCloseTo(teto * 0.75, 0);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('nunca leva a energia abaixo de zero (100%)', () => {
        const minha = nova({ poderes: [poderAura({ dreno: dreno({ pct: 100 }) })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(p('Vilao').mana.atual).toBe(0);
    });
    it('alvo sem aquela energia: nada e gravado e nao ha aviso', () => {
        const minha = nova({ poderes: [poderAura({ dreno: dreno({ energia: 'chakra' }) })] });
        const vilao = npc({ posicao: pos(1, 0) }); delete vilao.chakra;
        montar({ minha, personagens: { Vilao: vilao } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('alvo com a energia ja em zero: nada gravado, sem aviso', () => {
        const minha = nova({ poderes: [poderAura({ dreno: dreno() })] });
        const vilao = npc({ posicao: pos(1, 0) }); vilao.mana.atual = 0;
        montar({ minha, personagens: { Vilao: vilao } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });

    describe('com roubo', () => {
        it('dono sou eu: minha energia sobe pelo store (nao pelo Firebase) e o aviso diz que vai para o dono', () => {
            const minha = nova({ poderes: [poderAura({ dreno: dreno({ roubar: true }) })] });
            minha.mana.atual = 0;
            const vilao = cheia('mana', { isNPC: true, posicao: pos(1, 0) });
            montar({ minha, personagens: { Vilao: vilao } });
            const teto = getTetoExibidoComFator('mana', vilao);
            aplicarAurasNoTurno('Vilao', 'c1');
            expect(eu().mana.atual).toBeCloseTo(teto * 0.1, 0);
            expect(camposGravados('Heroi')).toEqual([]);
            expect(feed()[0].texto).toContain('para o dono da aura');
            expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        });
        it('dono e outro (alvo sou eu): grava SO <energia>/atual do dono, nunca a ficha inteira', () => {
            const dono = npc({ poderes: [poderAura({ dreno: dreno({ roubar: true }) })], posicao: pos(1, 0) });
            dono.mana.atual = 0;
            const minha = cheia('mana');
            const teto = getTetoExibidoComFator('mana', minha);
            montar({ minha, personagens: { Vilao: dono } });
            aplicarAurasNoTurno('Heroi', 'c1');
            const gravacoes = sync.salvarCamposPersonagem.mock.calls;
            expect(gravacoes).toHaveLength(1);
            expect(gravacoes[0][0]).toBe('Vilao');
            expect(Object.keys(gravacoes[0][1])).toEqual(['mana/atual']);
            expect(gravacoes[0][1]['mana/atual']).toBeCloseTo(teto * 0.1, 0);
            expect(eu().mana.atual).toBeCloseTo(teto * 0.9, 0);
            expect(p('Vilao').vida).toEqual(dono.vida); // resto da ficha do dono intacto
        });
        it('dono e outro e alvo e um terceiro: grava campo unico em cada um', () => {
            const dono = npc({ poderes: [poderAura({ alvos: 'todos', dreno: dreno({ roubar: true }) })], posicao: pos(1, 0) });
            dono.mana.atual = 0;
            const capanga = cheia('mana', { isNPC: true, posicao: pos(2, 0) });
            montar({ personagens: { Vilao: dono, Capanga: capanga } });
            aplicarAurasNoTurno('Capanga', 'c1');
            const gravacoes = sync.salvarCamposPersonagem.mock.calls;
            expect(gravacoes.map(g => g[0]).sort()).toEqual(['Capanga', 'Vilao']);
            gravacoes.forEach(g => expect(Object.keys(g[1])).toEqual(['mana/atual']));
        });
        it('roubo respeita o maximo do dono (dono: eu, quase cheio)', () => {
            const alvo = cheia('mana', { isNPC: true, posicao: pos(1, 0) });
            const teto = getTetoExibidoComFator('mana', alvo);
            const minha = nova({ poderes: [poderAura({ dreno: dreno({ roubar: true }) })] });
            minha.mana.atual = teto * 0.95;
            montar({ minha, personagens: { Vilao: alvo } });
            aplicarAurasNoTurno('Vilao', 'c1');
            expect(eu().mana.atual).toBeCloseTo(teto, 0);
            expect(eu().mana.atual).toBeLessThanOrEqual(teto + 1e-6);
        });
        it('roubo respeita o maximo do dono (dono: outro, quase cheio)', () => {
            const minha = cheia('mana');
            const teto = getTetoExibidoComFator('mana', minha);
            const dono = npc({ poderes: [poderAura({ dreno: dreno({ roubar: true }) })], posicao: pos(1, 0) });
            dono.mana.atual = teto * 0.95;
            montar({ minha, personagens: { Vilao: dono } });
            aplicarAurasNoTurno('Heroi', 'c1');
            const campos = camposGravados('Vilao');
            expect(campos).toHaveLength(1);
            expect(campos[0]['mana/atual']).toBeCloseTo(teto, 0);
            expect(campos[0]['mana/atual']).toBeLessThanOrEqual(teto + 1e-6);
        });
        it('dono outro ja no maximo: nada e gravado nele', () => {
            const dono = cheia('mana', { isNPC: true, poderes: [poderAura({ dreno: dreno({ roubar: true }) })], posicao: pos(1, 0) });
            montar({ minha: cheia('mana'), personagens: { Vilao: dono } });
            aplicarAurasNoTurno('Heroi', 'c1');
            expect(camposGravados('Vilao')).toEqual([]);
        });
        it('dono eu ja no maximo: energia continua no teto', () => {
            const minha = cheia('mana', { poderes: [poderAura({ dreno: dreno({ roubar: true }) })] });
            const teto = getTetoExibidoComFator('mana', minha);
            montar({ minha, personagens: { Vilao: cheia('mana', { isNPC: true, posicao: pos(1, 0) }) } });
            aplicarAurasNoTurno('Vilao', 'c1');
            expect(eu().mana.atual).toBeCloseTo(teto, 0);
        });
    });

    it('duas auras de dreno no mesmo alvo somam (leitura fresca entre elas)', () => {
        const minha = nova({ poderes: [poderAura({ dreno: dreno() }, { id: 'a1' }), poderAura({ dreno: dreno() }, { id: 'a2', nome: 'Outra' })] });
        const vilao = cheia('mana', { isNPC: true, posicao: pos(1, 0) });
        const teto = getTetoExibidoComFator('mana', vilao);
        montar({ minha, personagens: { Vilao: vilao } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(p('Vilao').mana.atual).toBeCloseTo(teto * 0.8, 0);
        expect(feed()).toHaveLength(2);
    });
});

describe('aplicarAurasNoTurno: somas e duplicidade', () => {
    it('duas auras de dano no mesmo alvo somam (200 no total)', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') }, { id: 'a1' }), poderAura({ efeitos: dano('100') }, { id: 'a2', nome: 'Outra' })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 200 * F);
        expect(feed()).toHaveLength(2);
    });
    it('donos diferentes somam no mesmo alvo', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        const amigo = nova({ poderes: [poderAura({ efeitos: dano('50') })], posicao: pos(0, 1) });
        montar({ minha, personagens: { Amigo: amigo, Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 150 * F);
    });
    it('minha ficha tambem em `personagens`: a aura nao age duas vezes', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        expect(Object.keys(useStore.getState().personagens)).toContain('Heroi');
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 100 * F);
        expect(feed()).toHaveLength(1);
    });
    it('nome com ponto: a copia em `personagens` usa a chave sanitizada e tambem nao duplica', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        montar({ meuNome: 'Heroi Jr.', minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        expect(Object.keys(useStore.getState().personagens)).toContain('Heroi Jr_');
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 100 * F);
        expect(feed()).toHaveLength(1);
        expect(feed()[0].texto).toContain('a aura de Heroi Jr.');
    });
    it('copia defasada de mim em `personagens` nao vale: vale a minhaFicha do store', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        const velha = nova({ poderes: [] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        useStore.setState(s => ({ personagens: { ...s.personagens, Heroi: velha } }));
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 100 * F);
    });
    it('chamar de novo no turno seguinte aplica de novo', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 200 * F);
    });
});

describe('aplicarAurasNoTurno: protecoes do alvo', () => {
    it('Imunidade total: dano nao e sofrido', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0), combate: { imunidadeTotal: { turnosRestantes: 2 } } }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F);
    });
    it('Imunidade total: estado nao entra e o Feed avisa', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: { estados: [{ id: 'lento' }] } })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0), combate: { imunidadeTotal: { turnosRestantes: 2 } } }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(p('Vilao').condicoes).toBeUndefined();
        expect(feed()[0].texto).toContain('Imunidade total');
    });
    it('Imunidade total: dreno nao tira nada e nao ha aviso', () => {
        const minha = nova({ poderes: [poderAura({ dreno: { energia: 'mana', pct: 50, roubar: true } })] });
        minha.mana.atual = 0;
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0), combate: { imunidadeTotal: { turnosRestantes: 1 } } }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(eu().mana.atual).toBe(0);
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('imunidade "exceto selo": aura sem a marca e barrada (dano e dreno)', () => {
        const imune = { combate: { imuneExceto: { marcas: ['selo'], origem: 'Limbo' } } };
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100'), dreno: { energia: 'mana', pct: 50 } })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0), ...imune }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F);
        expect(p('Vilao').mana.atual).toBe(100 * F);
        expect(feed()[0].texto).toContain('só pode ser atingido');
    });
    it('imunidade "exceto selo": aura com a marca selo passa (dano e dreno)', () => {
        const imune = { combate: { imuneExceto: { marcas: ['selo'], origem: 'Limbo' } } };
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100'), dreno: { energia: 'mana', pct: 50 } }, { marcas: ['selo'] })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0), ...imune }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBe(5000 * F - 100 * F);
        expect(p('Vilao').mana.atual).toBeLessThan(100 * F);
    });
});

describe('aplicarAurasNoTurno: regra de PvP (igual para Mestre e jogador)', () => {
    const cenarios = [[false], [true]];
    it.each(cenarios)('jogador contra jogador fora de combate e barrado (isMestre=%s), dano e dreno', (isMestre) => {
        const minha = nova({ poderes: [poderAura({ alvos: 'todos', efeitos: dano('100'), dreno: { energia: 'mana', pct: 50 } })] });
        montar({ isMestre, minha, personagens: { Amigo: nova({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Amigo', 'c1');
        expect(servidor.vida.Amigo).toBe(5000 * F);
        expect(p('Amigo').mana.atual).toBe(100 * F);
        expect(feed()[0].texto).toContain('Jogadores só podem atacar');
    });
    it.each(cenarios)('aura de jogador (outro) em mim, fora de combate: barrada (isMestre=%s)', (isMestre) => {
        const amigo = nova({ poderes: [poderAura({ alvos: 'todos', efeitos: dano('100') })], posicao: pos(1, 0) });
        montar({ isMestre, personagens: { Amigo: amigo } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(eu().vida.atual).toBe(5000 * F);
    });
    it.each(cenarios)('os dois em combate (iniciativa > 0): a aura age (isMestre=%s)', (isMestre) => {
        const minha = nova({ iniciativa: 10, poderes: [poderAura({ alvos: 'todos', efeitos: dano('100') })] });
        montar({ isMestre, minha, personagens: { Amigo: nova({ iniciativa: 8, posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Amigo', 'c1');
        expect(servidor.vida.Amigo).toBe(5000 * F - 100 * F);
    });
    it.each(cenarios)('aura de NPC em jogador fora de combate age (isMestre=%s)', (isMestre) => {
        const dono = npc({ poderes: [poderAura({ efeitos: dano('100') })], posicao: pos(1, 0) });
        montar({ isMestre, personagens: { Vilao: dono } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(eu().vida.atual).toBe(5000 * F - 100 * F);
    });
    it.each(cenarios)('cura entre jogadores fora de combate nao e agressao (isMestre=%s)', (isMestre) => {
        const minha = nova({ poderes: [poderAura({ alvos: 'aliados', efeitos: { suporte: { cura: { fixo: 100 } } } })] });
        montar({ isMestre, minha, personagens: { Amigo: nova({ vida: stat(100 * F), posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Amigo', 'c1');
        expect(sync.aplicarDanoDireto).toHaveBeenCalled();
    });
});

describe('aplicarAurasNoTurno: sem arremesso', () => {
    it('nunca pede empurrao/arremesso, mesmo com dano alto num NPC', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('4000') })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(servidor.vida.Vilao).toBeLessThan(5000 * F);
        expect(pedirEmpurrao).not.toHaveBeenCalled();
    });
    it('empurrao colocado a mao no dado bruto e descartado e nada e pedido', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: { ...dano('100'), empurrao: 5, arremesso: { puxa: true } } })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(pedirEmpurrao).not.toHaveBeenCalled();
        expect(feed()[0].texto).not.toMatch(/empurr|puxão/);
    });
    it('em mim (aura de NPC) tambem nao arremessa', () => {
        const dono = npc({ poderes: [poderAura({ efeitos: dano('4000') })], posicao: pos(1, 0) });
        montar({ personagens: { Vilao: dono } });
        aplicarAurasNoTurno('Heroi', 'c1');
        expect(pedirEmpurrao).not.toHaveBeenCalled();
    });
});

describe('aplicarAurasNoTurno: segredo no Feed', () => {
    const publicoNaoVaza = (e, ...segredos) => segredos.forEach(s => expect(e.texto).not.toContain(s));
    it('aura comum: o texto publico diz o nome da aura e o dono', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano() })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(feed()[0].texto).toContain('Aura Relampago, a aura de Heroi');
    });
    it('Habilidade secreta: so o textoMestre revela quem e qual', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano() }, { secreta: true, nome: 'Aura Oculta' })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        const e = feed()[0];
        expect(e.texto).toContain('dentro de uma aura');
        publicoNaoVaza(e, 'Aura Oculta', 'Heroi');
        expect(e.textoMestre).toContain('Aura Oculta, de Heroi');
    });
    it('dono oculto no Mapa: texto publico sem o nome do dono; Mestre le', () => {
        const dono = npc({ poderes: [poderAura({ efeitos: dano() })], posicao: pos(1, 0) });
        montar({ personagens: { Capanga: dono }, cenario: { ...cenarioBase, tokensOcultos: ['Capanga'] } });
        aplicarAurasNoTurno('Heroi', 'c1');
        const e = feed()[0];
        publicoNaoVaza(e, 'Capanga', 'Aura Relampago');
        expect(e.textoMestre).toContain('Aura Relampago, de Capanga');
    });
    it('dono oculto + dreno com roubo: tambem so no textoMestre', () => {
        const dono = npc({ poderes: [poderAura({ dreno: { energia: 'mana', pct: 10, roubar: true } })], posicao: pos(1, 0) });
        dono.mana.atual = 0;
        montar({ minha: cheia('mana'), personagens: { Capanga: dono }, cenario: { ...cenarioBase, tokensOcultos: ['Capanga'] } });
        aplicarAurasNoTurno('Heroi', 'c1');
        const e = feed()[0];
        publicoNaoVaza(e, 'Capanga');
        expect(e.textoMestre).toContain('de Capanga');
    });
    it('outro token oculto (que nao e o dono) nao esconde nada', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano() })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) }, cenario: { ...cenarioBase, tokensOcultos: ['Outro'] } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(feed()[0].texto).toContain('a aura de Heroi');
    });
});

describe('aplicarAurasNoTurno: resiliencia', () => {
    it('um erro numa aura nao impede a seguinte (e e registrado no console)', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        const quebrada = poderAura({ efeitos: dano('100') }, { id: 'a1', nome: 'Quebrada' });
        Object.defineProperty(quebrada, 'marcas', { enumerable: true, get() { throw new Error('boom'); } });
        const boa = poderAura({ efeitos: dano('100') }, { id: 'a2', nome: 'Boa' });
        montar({ minha: nova({ poderes: [quebrada, boa] }), personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        expect(() => aplicarAurasNoTurno('Vilao', 'c1')).not.toThrow();
        expect(erro).toHaveBeenCalledWith('Aura por turno falhou', expect.any(Error));
        expect(servidor.vida.Vilao).toBe(5000 * F - 100 * F);
        expect(feed()).toHaveLength(1);
        expect(feed()[0].texto).toContain('Boa');
    });
    it('erro no Feed da primeira aura tambem nao impede a segunda', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        sync.enviarParaFeed.mockImplementationOnce(() => { throw new Error('feed fora'); });
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') }, { id: 'a1' }), poderAura({ efeitos: dano('100') }, { id: 'a2', nome: 'Boa' })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        expect(() => aplicarAurasNoTurno('Vilao', 'c1')).not.toThrow();
        expect(servidor.vida.Vilao).toBe(5000 * F - 200 * F);
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(2);
    });
    it('alvo derrotado nao sofre aura', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100') })] });
        montar({ minha, personagens: { Vilao: npc({ vida: stat(0), posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('dano e dreno na mesma aura: um unico aviso com as duas partes', () => {
        const minha = nova({ poderes: [poderAura({ efeitos: dano('100'), dreno: { energia: 'mana', pct: 10 } })] });
        montar({ minha, personagens: { Vilao: npc({ posicao: pos(1, 0) }) } });
        aplicarAurasNoTurno('Vilao', 'c1');
        expect(feed()).toHaveLength(1);
        expect(feed()[0].texto).toMatch(/Dano: 100.*sofreu.*perdeu 10% de mana/);
    });
});
