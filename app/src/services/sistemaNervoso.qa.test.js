// QA: Sistema Nervoso aplicado na mesa (services/sistemaNervoso.js, escolhaDefesa.js, hooks/useSistemaNervoso.js), com Firebase de mentira.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem } from './firebase-sync';
import { aplicarDanoRapidoNaMesa } from './danoRapidoMesa';
import {
    acompanharNervos, devolverDano, limparOrfas, comandarNervo, motivoDoComandoAgora, expulsarNervo, soltarNervos, oferecerNervo,
    responderConvite, esquivarPeloAliado, motivoNaoEsquivar, contarIntencao,
} from './sistemaNervoso';
import { abrirPedidoDeDefesa, resolverPendentes, opcaoDeDesvioNervoso, pedidosVisiveis, opcaoDeContraAtaque } from './escolhaDefesa';
import { comandoPorId } from '../core/sistemaNervoso';
import { getAcoesExibicao } from '../core/acoes';
import { gastarBracoMorto } from './ajudar';
import { aplicarEstadosDoGolpe } from './posGolpe';
import { turnosDoNervo } from '../core/sistemaNervoso';
import { instintoFalhaContra } from '../core/nervos';
import useSistemaNervoso from '../hooks/useSistemaNervoso';

const mesa = vi.hoisted(() => ({ seq: 0, feed: [] }));

vi.mock('./firebase-sync', () => {
    const chave = () => `k${String(++mesa.seq).padStart(6, '0')}`;
    return {
        chaveAgoraDoFeed: vi.fn(chave),
        enviarParaFeed: vi.fn(),
        salvarCamposPersonagem: vi.fn(),
        salvarFichaSilencioso: vi.fn(),
        salvarCenarioCompleto: vi.fn(),
    };
});
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));
vi.mock('./danoRapidoMesa', () => ({ aplicarDanoRapidoNaMesa: vi.fn() }));
// O Poder e o teste de Constituição vêm da própria ficha de teste.
vi.mock('../core/disputaPoder', async (orig) => ({
    ...(await orig()),
    getPoderDeEntidade: (f) => (f ? (f.poderTeste ?? 100) : null),
    getPoderParaDisputa: (f) => (f ? (f.poderTeste ?? 100) : null),
}));
vi.mock('../core/testesFicha', async (orig) => ({ ...(await orig()), rolarTeste: (f) => ({ total: f.con ?? 10 }) }));

const chaveFeed = () => `k${String(++mesa.seq).padStart(6, '0')}`;
function publicar(entrada) {
    const e = { ...entrada, _chave: chaveFeed() };
    mesa.feed = [...mesa.feed, e];
    useStore.setState({ feedCombate: mesa.feed });
    return e;
}
function gravar(nome, campos) {
    const ps = useStore.getState().personagens;
    const f = JSON.parse(JSON.stringify(ps[nome] || {}));
    Object.entries(campos).forEach(([caminho, v]) => {
        const partes = caminho.split('/'); const ult = partes.pop();
        let o = f;
        partes.forEach((p) => { if (!o[p] || typeof o[p] !== 'object') o[p] = {}; o = o[p]; });
        if (v === null || v === undefined) delete o[ult];
        else if (typeof v === 'object' && !Array.isArray(v)) o[ult] = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined));
        else o[ult] = v;
    });
    useStore.setState({ personagens: { ...ps, [nome]: f } });
}

const ef = (atributo, valor = 1) => ({ atributo, propriedade: 'base', valor });
const forma = (extra = []) => ({ id: 'forma', nome: 'Forma Raio', ativa: true, efeitos: [ef('sistema_nervoso', 3), ...extra] });
const instinto = () => ({ id: 'inst', nome: 'Instinto', ativa: true, tipoInstinto: 'superior', efeitos: [ef('instinto_superior', 2)] });
const em = (x, y) => ({ posicao: { x, y, z: 0, cenaId: 'default' } });
const ficha = (over = {}) => ({ iniciativa: 10, poderes: [], passivas: [], inventario: [], combate: {}, vida: { atual: 500000 }, ...over });
const heroi = (over = {}) => ficha({ poderes: [forma(), instinto()], combate: { sistemaNervoso: { dono: 'Heroi', marco: 'k000000' } }, ...em(5, 5), ...over });
const vilao = (over = {}) => ficha({ isNPC: true, poderes: [instinto()], ...em(10, 10), ...over });
const lig = (n, over = {}) => ({ dono: 'Heroi', n, lado: 'aliados', ...over });
const comNervos = (n, over = {}, extra = {}) => vilao({ combate: { nervos: { Heroi: lig(n, extra) } }, ...over });

function cena({ minha = heroi(), personagens = {}, rodada = 2, ocultos = [], ...over } = {}) {
    mesa.feed = [];
    useStore.setState({
        mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, userLogado: 'Heroi', mesaCriador: 'Mestre', alvoSelecionado: null, avisosAcao: [],
        cenario: { ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: ocultos, combates: { default: { ativo: true, rodada } } },
        feedCombate: [], minhaFicha: minha,
        personagens: { Vilao: vilao(), Goblin: vilao({ ...em(20, 20) }), Aliado: ficha({ ...em(6, 6) }), ...personagens },
    });
}
const st = () => useStore.getState();
const p = (nome) => (nome === st().meuNome ? st().minhaFicha : st().personagens[nome]);
const nervo = (nome) => p(nome).combate?.nervos?.Heroi;
const reacao = () => st().minhaFicha.acoes?.reacao?.atual;
const maxReacao = () => getAcoesExibicao(st().minhaFicha).reacao.max;
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const publicos = () => enviados().filter(e => !e.privado);
const golpe = (alvo, extra = {}) => publicar({ tipo: 'dano', nome: 'Heroi', dano: 1000, elemento: 'Raio', alvoNome: alvo, danoAplicado: 1000, ts: Date.now(), ...extra });
const rodada = (r) => useStore.setState({ cenario: { ...st().cenario, combates: { default: { ativo: true, rodada: r } } } });
const acompanhar = (mapa = new Map()) => { act(() => { acompanharNervos('Heroi', st().feedCombate, mapa); }); return mapa; };

beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks(); mesa.seq = 0;
    enviarParaFeed.mockImplementation((e) => { publicar(e); });
    salvarCamposPersonagem.mockImplementation((n, c) => { gravar(n, c); return Promise.resolve(true); });
});

describe('criar Nervos pelo Feed', () => {
    it('golpe de Raio cria 1; o segundo na mesma rodada não; na seguinte sim', () => {
        cena();
        golpe('Vilao'); acompanhar();
        expect(nervo('Vilao').n).toBe(1);
        golpe('Vilao'); acompanhar();
        expect(nervo('Vilao').n).toBe(1);
        rodada(3); golpe('Vilao'); acompanhar();
        expect(nervo('Vilao').n).toBe(2);
    });
    it('processar o mesmo Feed duas vezes (inclusive após recarregar) não soma de novo', () => {
        cena();
        golpe('Vilao'); const m = acompanhar(); rodada(3); acompanhar(m); acompanhar(new Map());
        expect(nervo('Vilao').n).toBe(1);
    });
    it('ligar outro solta o anterior e o limite da rodada do solto continua', () => {
        cena();
        golpe('Vilao'); acompanhar();
        golpe('Goblin'); acompanhar();
        expect(nervo('Goblin').n).toBe(1);
        expect(nervo('Vilao').n).toBe(0);
        golpe('Vilao'); acompanhar();
        expect(nervo('Vilao').n).toBe(0);
    });
    it('[limite da rodada] dois golpes processados juntos (Vilao, depois Goblin): Vilao não ganha outro na mesma rodada', () => {
        cena();
        golpe('Vilao'); golpe('Goblin'); acompanhar();
        golpe('Vilao'); acompanhar();
        expect(nervo('Vilao')?.n || 0).toBe(0);
    });
    it.each([
        ['dobro do Poder', { poderTeste: 200 }],
        ['sem_nervos', { poderes: [{ id: 's', ativa: true, efeitos: [ef('sem_nervos')] }] }],
        ['Imunidade total', { combate: { imunidadeTotal: { turnosRestantes: 1 } } }],
        ['fora da luta', { iniciativa: 0 }],
    ])('alvo com %s não recebe', (_, over) => {
        cena({ personagens: { Vilao: vilao(over) } });
        golpe('Vilao'); acompanhar();
        expect(nervo('Vilao')).toBeUndefined();
    });
    it('alvo com mais Poder, abaixo do dobro, recebe sem teste', () => {
        cena({ personagens: { Vilao: vilao({ poderTeste: 199, con: 99 }) } });
        golpe('Vilao'); acompanhar();
        expect(nervo('Vilao').n).toBe(1);
    });
    it('[privacidade] alvo oculto: aviso do Nervo sai só privado', () => {
        cena({ ocultos: ['Vilao'] });
        golpe('Vilao'); enviarParaFeed.mockClear(); acompanhar();
        expect(JSON.stringify(publicos())).not.toContain('Vilao');
    });
});

describe('contra-ataque, Nervo 2 e reduções', () => {
    it('contra-ataque que cancela soma 1 além do golpe, uma vez por rodada', () => {
        cena();
        golpe('Vilao');
        publicar({ tipo: 'acerto', nome: 'Vilao', golpeCancelado: 'Heroi' });
        publicar({ tipo: 'acerto', nome: 'Vilao', golpeCancelado: 'Heroi' });
        acompanhar();
        expect(nervo('Vilao').n).toBe(2);
    });
    it('estado com prazo de golpe com 1 turno extra', () => {
        cena({ personagens: { Vilao: comNervos(2) } });
        const alvo = { isPersonagem: true, personagemNome: 'Vilao', nome: 'Vilao', ficha: p('Vilao') };
        const r = aplicarEstadosDoGolpe({ idAlvo: 'pj:Vilao', alvo, estados: [{ id: 'incapacitado', stacks: 1, duracao: 2 }], fonte: 'Heroi', turnosExtras: turnosDoNervo(alvo.ficha, 'Heroi', 'Raio') });
        expect(r.aplicados[0].duracao).toBe(3);
    });
    it('Romper reduzido dura 2 turnos; Curto reduzido não dobra nem incapacita', () => {
        cena({ personagens: { Vilao: comNervos(3, { poderTeste: 150, con: 20 }) } });
        act(() => { comandarNervo('Heroi', 'Vilao', 'romper'); });
        expect(p('Vilao').combate.instintoRompido).toEqual({ de: 'Heroi', turnos: 2 });
        cena({ personagens: { Vilao: comNervos(3, { poderTeste: 150, con: 20 }, { dano: 700 }) } });
        act(() => { comandarNervo('Heroi', 'Vilao', 'curto'); });
        expect(aplicarDanoRapidoNaMesa.mock.calls.at(-1)[2]).toBe(700);
        expect((p('Vilao').condicoes || []).map(c => c.id)).not.toContain('incapacitado');
    });
});

describe('ligado que passa a ignorar os Nervos', () => {
    const golem = { id: 'g', nome: 'Golem', ativa: true, efeitos: [ef('sem_nervos')] };
    it.each([
        ['corpo sem nervos', { poderes: [instinto(), golem] }],
        ['Imunidade total', { combate: { nervos: { Heroi: lig(2) }, imunidadeTotal: { turnosRestantes: 2 } } }],
        ['dobro do Poder', { poderTeste: 200 }],
    ])('%s: a ligação se solta, o Instinto volta a valer e não regrava', (_, over) => {
        cena({ personagens: { Vilao: comNervos(2, over) } });
        expect(instintoFalhaContra(p('Vilao'), p('Heroi'))).toBe(true);
        const mapa = acompanhar();
        expect(nervo('Vilao').n).toBe(0);
        expect(instintoFalhaContra(p('Vilao'), p('Heroi'))).toBe(false);
        const gravou = salvarCamposPersonagem.mock.calls.length;
        acompanhar(mapa);
        expect(salvarCamposPersonagem.mock.calls.length).toBe(gravou);
    });
    it('abaixo do dobro do Poder continua ligado', () => {
        cena({ personagens: { Vilao: comNervos(2, { poderTeste: 199 }) } });
        acompanhar();
        expect(nervo('Vilao').n).toBe(2);
    });
    it('o dono descansou no meio da luta: os Nervos antigos não continuam', () => {
        cena({ minha: heroi({ combate: {} }), personagens: { Vilao: comNervos(3, {}, { usouN3: true }) } });
        acompanhar();
        expect(p('Heroi').combate.sistemaNervoso.marco).toBeTruthy();
        expect(nervo('Vilao')).toMatchObject({ n: 0, usouN3: true });
    });
});

describe('desligar', () => {
    const desligar = () => useStore.setState({ minhaFicha: { ...st().minhaFicha, poderes: [{ ...forma(), ativa: false }, instinto()] } });
    it('Forma desligada: os Nervos somem, os limites ficam e não grava em laço', () => {
        cena({ personagens: { Vilao: comNervos(2, {}, { usouN3: true, golpeRodada: 2 }) } });
        desligar(); acompanhar();
        expect(nervo('Vilao')).toMatchObject({ n: 0, usouN3: true, golpeRodada: 2 });
        expect(st().minhaFicha.combate.sistemaNervoso).toBeUndefined();
        salvarCamposPersonagem.mockClear(); acompanhar();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('Instinto desligado também solta', () => {
        cena({ personagens: { Vilao: comNervos(2) } });
        useStore.setState({ minhaFicha: { ...st().minhaFicha, poderes: [forma()] } }); acompanhar();
        expect(nervo('Vilao').n).toBe(0);
    });
    it('dono fora da luta: apaga tudo', () => {
        cena({ personagens: { Vilao: comNervos(2) } });
        useStore.setState({ minhaFicha: { ...st().minhaFicha, iniciativa: 0 } }); acompanhar();
        expect(nervo('Vilao')).toBeUndefined();
    });
    it('sem Aura no turno: solta todos', () => {
        cena({ personagens: { Vilao: comNervos(2) }, minha: heroi({ combate: { sistemaNervoso: { dono: 'Heroi', marco: 'k000000', semAura: true } } }) });
        acompanhar();
        expect(nervo('Vilao').n).toBe(0);
    });
    it('órfãs: limpar duas vezes grava uma vez só (fora e dentro da luta)', () => {
        cena({ minha: heroi({ combate: {} }), personagens: { Vilao: comNervos(2), Goblin: comNervos(1, { iniciativa: 0 }) } });
        limparOrfas('Vilao'); limparOrfas('Goblin');
        expect(nervo('Vilao').n).toBe(0);
        expect(nervo('Goblin')).toBeUndefined();
        salvarCamposPersonagem.mockClear();
        limparOrfas('Vilao'); limparOrfas('Goblin');
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('hook: estabiliza sem gravar em laço', () => {
        cena({ personagens: { Vilao: comNervos(2) } });
        const h = renderHook(() => useSistemaNervoso());
        desligar(); h.rerender();
        const n = salvarCamposPersonagem.mock.calls.length;
        h.rerender(); h.rerender();
        expect(salvarCamposPersonagem.mock.calls.length).toBe(n);
        expect(nervo('Vilao').n).toBe(0);
        h.unmount();
    });
});

describe('comandos', () => {
    const com = (n, over = {}, extra = {}, opts = {}) => cena({ personagens: { Vilao: comNervos(n, over, extra) }, ...opts });
    const dar = (id, extras) => { let r; act(() => { r = comandarNervo('Heroi', 'Vilao', id, extras); }); return r; };

    it('Espasmo: gasta 1 Reação, corta Ação Bônus agora e no próximo turno; 1 por rodada', () => {
        com(2);
        expect(dar('espasmo')).toBe('');
        expect(reacao()).toBe(maxReacao() - 1);
        expect(p('Vilao').acoes.bonus.atual).toBe(0);
        expect(p('Vilao').combate.acoesCortadas).toEqual({ bonus: true });
        expect(nervo('Vilao')).toMatchObject({ n: 2, comandoRodada: 2 });
        expect(motivoDoComandoAgora('Heroi', 'Vilao', comandoPorId('braco'))).toMatch(/1 comando/);
    });
    it('com 3 Nervos o comando de Nervo 1/2 é grátis uma vez por rodada', () => {
        com(3);
        expect(dar('braco')).toBe('');
        expect(reacao()).toBeUndefined(); // nada gasto
        expect(st().minhaFicha.combate.sistemaNervoso.gratisRodada).toBe(2);
    });
    it.each([['dobro do Poder', { poderTeste: 200 }], ['sem_nervos', { poderes: [{ id: 's', ativa: true, efeitos: [ef('sem_nervos')] }] }], ['Imunidade total', { combate: { nervos: { Heroi: lig(2) }, imunidadeTotal: { turnosRestantes: 1 } } }]])(
        '%s: recusa com o mesmo texto e não gasta nada', (_, over) => {
            com(2, over);
            expect(dar('espasmo')).toBe('Os Nervos não respondem neste alvo.');
            expect(salvarCamposPersonagem).not.toHaveBeenCalled();
            expect(enviarParaFeed).not.toHaveBeenCalled();
            expect(reacao()).toBeUndefined();
        });
    it('mais Poder e vence o teste (empate): sai reduzido, resultado só privado', () => {
        com(2, { poderTeste: 150, con: 10 });
        dar('braco');
        expect(p('Vilao').combate.bracoMorto).toEqual({ de: 'Heroi', soContra: true });
        const testes = enviados().filter(e => /Constituição/.test(e.texto));
        expect(testes).toHaveLength(1);
        expect(testes[0].privado).toBe(true);
        expect(JSON.stringify(publicos())).not.toMatch(/Constituição|reduzido/);
    });
    it('mais Poder e perde o teste: sai inteiro', () => {
        com(2, { poderTeste: 150, con: 9 });
        dar('braco');
        expect(p('Vilao').combate.bracoMorto).toEqual({ de: 'Heroi' });
    });
    it('Braço Morto some depois do Acerto', () => {
        com(2); dar('braco');
        act(() => { gastarBracoMorto('Vilao', p('Vilao')); });
        expect(p('Vilao').combate.bracoMorto).toBeUndefined();
    });
    it('Reflexo Roubado zera as Reações', () => {
        com(2); dar('reflexo');
        expect(p('Vilao').acoes.reacao.atual).toBe(0);
        expect(p('Vilao').combate.acoesCortadas).toEqual({ reacao: true });
    });
    it('Puxar o Fio: surge ao lado; sem Mapa não gasta nada', () => {
        com(1); expect(dar('puxar')).toBe('');
        const h = st().minhaFicha.posicoes.default;
        expect(Math.max(Math.abs(h.x - 10), Math.abs(h.y - 10))).toBe(1);
        com(1, { posicao: undefined }); vi.clearAllMocks();
        expect(dar('puxar')).toMatch(/Mapa/);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(reacao()).toBeUndefined();
    });
    it('Passo Forçado: move 10 casas e zera os Nervos; sem caminho não gasta', () => {
        com(3); expect(dar('passo', { direcao: 'l' })).toBe('');
        expect(p('Vilao').posicoes.default).toMatchObject({ x: 20, y: 10 });
        expect(nervo('Vilao')).toMatchObject({ n: 0, usouN3: true });
        com(3, { ...em(0, 0) }); vi.clearAllMocks();
        expect(dar('passo', { direcao: 'o' })).toMatch(/caminho/);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(reacao()).toBeUndefined();
    });
    it('Curto-Circuito: o dobro do dano e Incapacitado; depois o Nervo 3 não repete na cena', () => {
        com(3, {}, { dano: 700, elemento: 'Raio' });
        dar('curto');
        expect(aplicarDanoRapidoNaMesa.mock.calls[0][2]).toBe(1400);
        expect(p('Vilao').condicoes.map(c => c.id)).toContain('incapacitado');
        gravar('Vilao', { 'combate/nervos/Heroi/n': 3 }); rodada(3);
        expect(motivoDoComandoAgora('Heroi', 'Vilao', comandoPorId('passo'))).toMatch(/já foi usado/);
    });
    it('Romper: sem Instinto não sai e não gasta', () => {
        com(3, { poderes: [] });
        expect(dar('romper')).toMatch(/Instinto/);
        expect(reacao()).toBeUndefined();
    });
    it('Incapacitado não comanda', () => {
        com(2, {}, {}, { minha: heroi({ condicoes: [{ id: 'incapacitado', stacks: 1 }] }) });
        expect(dar('espasmo')).toMatch(/não consegue agir/);
    });
    it('Nervo 1: o contra-ataque que vem do Instinto não sai contra o dono', () => {
        const contra = { ...instinto(), efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: 'contra_cancelar' }] };
        com(1, { poderes: [contra] });
        useStore.setState({ isMestre: true });
        expect(opcaoDeContraAtaque({ id: 'x', atacante: 'Heroi', alvos: ['Vilao'], escolhas: {} }, 'Vilao')).toBeNull();
    });
    it('[privacidade] dono e alvo ocultos: nenhum texto público traz os nomes', () => {
        com(2, {}, {}, { ocultos: ['Vilao'] });
        dar('espasmo');
        expect(publicos().map(e => e.texto).join(' ')).not.toContain('Vilao');
    });
});

describe('expulsar, soltar, intenção', () => {
    const vil = () => { useStore.setState({ meuNome: 'Vilao', minhaFicha: st().personagens.Vilao, personagens: { ...st().personagens, Heroi: st().minhaFicha } }); };
    it('expulsar gasta 1 Ação e tira 1 Nervo, mantendo limites', () => {
        cena({ personagens: { Vilao: comNervos(1, {}, { golpeRodada: 2, comandoRodada: 2, usouN3: true }) } });
        vil();
        const antes = p('Vilao').acoes?.padrao?.atual;
        expect(expulsarNervo('Vilao', 'Heroi')).toBe('');
        expect(p('Vilao').acoes.padrao.atual).toBeLessThan(antes ?? p('Vilao').acoes.padrao.max);
        expect(nervo('Vilao')).toMatchObject({ n: 0, golpeRodada: 2, comandoRodada: 2, usouN3: true });
    });
    it('sem Ação não expulsa', () => {
        cena({ personagens: { Vilao: comNervos(2, { acoes: { padrao: { atual: 0, max: 2 } } }) } }); vil();
        expect(expulsarNervo('Vilao', 'Heroi')).toMatch(/Sem Ação/);
        expect(nervo('Vilao').n).toBe(2);
    });
    it('soltar não zera os limites', () => {
        cena({ personagens: { Vilao: comNervos(3, {}, { golpeRodada: 2, contraRodada: 2, comandoRodada: 2, usouN3: true }) } });
        soltarNervos('Heroi', 'Vilao');
        expect(nervo('Vilao')).toMatchObject({ n: 0, golpeRodada: 2, contraRodada: 2, comandoRodada: 2, usouN3: true });
    });
    it('intenção só do Mestre, limitada a 160', () => {
        cena({ personagens: { Vilao: comNervos(1) } });
        expect(contarIntencao('Vilao', 'Heroi', 'x')).toBe(false);
        useStore.setState({ isMestre: true });
        contarIntencao('Vilao', 'Heroi', 'a'.repeat(500));
        expect(nervo('Vilao').intencao.texto).toHaveLength(160);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});

describe('dor que volta', () => {
    const vida = () => st().minhaFicha.vida.atual;
    it('5% por Nervo do que o ligado perdeu; cura não conta; não repete', () => {
        cena({ personagens: { Vilao: comNervos(2, { vida: { atual: 9000000 } }) }, minha: heroi({ vida: { base: 10000000, atual: 5000000 } }) });
        const m = new Map();
        act(() => devolverDano('Heroi', m));
        gravar('Vilao', { 'vida/atual': 8900000 });
        act(() => devolverDano('Heroi', m));
        expect(vida()).toBe(5000000 - 10000); // 10% de 100000
        act(() => devolverDano('Heroi', m));
        gravar('Vilao', { 'vida/atual': 9500000 });
        act(() => devolverDano('Heroi', m));
        expect(vida()).toBe(4990000);
    });
    it('nunca derruba o dono', () => {
        cena({ personagens: { Vilao: comNervos(3, { vida: { atual: 900000000 } }) }, minha: heroi({ vida: { base: 10000000, atual: 3000 } }) });
        const m = new Map();
        act(() => devolverDano('Heroi', m));
        gravar('Vilao', { 'vida/atual': 0 });
        act(() => devolverDano('Heroi', m));
        expect(vida()).toBe(1000);
    });
    it('dados ruins de Vida não gravam NaN', () => {
        cena({ personagens: { Vilao: comNervos(2, { vida: { atual: 'abc' } }), Goblin: comNervos(2, { vida: undefined }) } });
        const m = new Map();
        act(() => { devolverDano('Heroi', m); devolverDano('Heroi', m); });
        expect(vida()).toBe(500000);
    });
});

describe('aliado', () => {
    const aliadoLigado = (over = {}) => ficha({ ...em(6, 6), combate: { nervos: { Heroi: lig(1, { aliado: true }) } }, ...over });
    it('convite, aceitar (1 Nervo) e recusar', () => {
        cena();
        expect(oferecerNervo('Heroi', 'Aliado')).toBe('');
        expect(nervo('Aliado')).toMatchObject({ n: 0, convite: true, aliado: true });
        responderConvite('Aliado', 'Heroi', true);
        expect(nervo('Aliado')).toMatchObject({ n: 1, aliado: true });
        expect(nervo('Aliado').convite).toBeFalsy();
        expect(motivoDoComandoAgora('Heroi', 'Aliado', comandoPorId('espasmo'))).not.toBe('');
        cena(); oferecerNervo('Heroi', 'Aliado'); responderConvite('Aliado', 'Heroi', false);
        expect(nervo('Aliado')).toBeUndefined();
    });

    // O atacante guarda o golpe; o dono move o aliado; o aparelho do atacante publica.
    function golpeNoAliado({ area = false } = {}) {
        cena({ personagens: { Aliado: aliadoLigado() } });
        const eu = st().minhaFicha;
        const comoAtacante = () => useStore.setState({ meuNome: 'Vilao', fichaDono: 'Vilao', minhaFicha: st().personagens.Vilao, personagens: { ...st().personagens, Heroi: st().minhaFicha } });
        const comoDono = () => useStore.setState({ meuNome: 'Heroi', fichaDono: 'Heroi', minhaFicha: st().personagens.Heroi });
        useStore.setState({ personagens: { ...st().personagens, Heroi: eu } });
        comoAtacante();
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', nome: 'Vilao', ts: Date.now(), acertoTotal: 999, ...(area ? { areaEf: 2 } : {}) }, itens: [{ nome: 'Aliado' }], fichaAtacante: st().minhaFicha, poderAtacante: 100 });
        const id = st().feedCombate.find(f => f.defesaPedido).defesaPedido.id;
        return { id, comoAtacante, comoDono };
    }
    it('esquiva gasta a Reação do dono e tira o aliado do golpe', () => {
        const { id, comoAtacante, comoDono } = golpeNoAliado();
        comoDono();
        expect(esquivarPeloAliado('Heroi', id, 'Aliado')).toBe('');
        expect(reacao()).toBe(maxReacao() - 1);
        comoAtacante(); resolverPendentes(st().feedCombate);
        const acerto = st().feedCombate.find(f => f.tipo === 'acerto');
        expect(acerto.alvosArea[0]).toMatchObject({ acertou: false, desviou: true });
    });
    it('golpe que a Esquiva não evita vira Bloqueio e a Reação volta', () => {
        const { id, comoAtacante, comoDono } = golpeNoAliado();
        const pend = JSON.parse(localStorage.getItem('rpgDefesasPendentes_m_Vilao'));
        pend[0].alvos[0].automatico = { evasiva: true, resistencia: false };
        localStorage.setItem('rpgDefesasPendentes_m_Vilao', JSON.stringify(pend));
        comoDono(); esquivarPeloAliado('Heroi', id, 'Aliado');
        comoAtacante(); resolverPendentes(st().feedCombate);
        const acerto = st().feedCombate.find(f => f.tipo === 'acerto');
        expect(acerto.alvosArea[0].tipoDefesa).toBe('resistencia');
        expect(p('Heroi').acoes.reacao.atual).toBe(getAcoesExibicao(p('Heroi')).reacao.max);
    });
    it('atacante com o dobro do Poder, sem Reação ou não ligado: não esquiva', () => {
        cena({ personagens: { Aliado: aliadoLigado(), Vilao: vilao({ poderTeste: 200 }) } });
        expect(motivoNaoEsquivar('Heroi', { atacante: 'Vilao' }, 'Aliado')).not.toBe('');
        cena({ personagens: { Aliado: aliadoLigado() }, minha: heroi({ acoes: { reacao: { atual: 0, max: 1 } } }) });
        expect(motivoNaoEsquivar('Heroi', { atacante: 'Vilao' }, 'Aliado')).toMatch(/Reação/);
        cena();
        expect(motivoNaoEsquivar('Heroi', { atacante: 'Vilao' }, 'Aliado')).toMatch(/ligado/);
    });
});

describe('Golpe Desviado', () => {
    // Este aparelho é o do atacante (Vilao); o desvio do dono chega pelo Feed.
    function armar({ area = false, ocultos = [], alvos = ['Aliado'] } = {}) {
        cena({ ocultos });
        const heroiF = st().minhaFicha;
        useStore.setState({ meuNome: 'Vilao', fichaDono: 'Vilao', minhaFicha: comNervos(3), personagens: { ...st().personagens, Heroi: heroiF } });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', nome: 'Vilao', ts: Date.now(), acertoTotal: 50, ...(area ? { areaEf: 2 } : {}) }, itens: alvos.map(nome => ({ nome })), fichaAtacante: st().minhaFicha, poderAtacante: 100 });
        return st().feedCombate.find(f => f.defesaPedido).defesaPedido.id;
    }
    const desvio = (id, para) => { publicar({ tipo: 'sistema', nome: 'Heroi', nervosDesvio: { id, dono: 'Heroi', para } }); resolverPendentes(st().feedCombate); };
    const acertos = () => st().feedCombate.filter(f => f.tipo === 'acerto');

    it('joga em outro, que escolhe a própria defesa', () => {
        const id = armar();
        expect(opcaoDeDesvioNervoso(id, 'Vilao', 'Heroi').candidatos).toContain('Goblin');
        expect(opcaoDeDesvioNervoso(id, 'Vilao', 'Heroi').candidatos).not.toContain('Heroi');
        desvio(id, 'Goblin');
        expect(acertos()).toHaveLength(0);
        expect(pedidosVisiveis(st().feedCombate).find(x => x.id === id).alvos).toEqual(['Goblin']);
    });
    it('sem destino: cancela sem atingir ninguém e não vira Nervo de contra-ataque', () => {
        const id = armar(); desvio(id, '');
        expect(acertos()[0]).toMatchObject({ golpeCancelado: 'Heroi', porNervos: true });
        expect(acertos()[0].alvosArea[0].acertou).toBe(false);
    });
    it('em área só cancela', () => {
        const id = armar({ area: true, alvos: ['Aliado', 'Goblin'] });
        expect(opcaoDeDesvioNervoso(id, 'Vilao', 'Heroi').candidatos).toEqual([]);
        desvio(id, 'Goblin');
        expect(acertos()[0].porNervos).toBe(true);
    });
    it('não se aplica duas vezes ao mesmo golpe', () => {
        const id = armar(); desvio(id, 'Goblin');
        expect(opcaoDeDesvioNervoso(id, 'Vilao', 'Heroi')).toBeNull();
        desvio(id, '');
        expect(acertos()).toHaveLength(0);
    });
    it('golpe já resolvido: comando não gasta nada', () => {
        cena({ personagens: { Vilao: comNervos(3) } });
        expect(comandarNervo('Heroi', 'Vilao', 'desviar', { pedidoId: 'nao-existe' })).toBe('Este golpe já foi resolvido.');
        expect(reacao()).toBeUndefined();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('[privacidade] atacante com token oculto: textos públicos do desvio (cancelar) não trazem o nome dele', () => {
        const id = armar({ ocultos: ['Vilao'] });
        enviarParaFeed.mockClear(); desvio(id, '');
        const textos = publicos().filter(e => e.tipo === 'sistema').map(e => e.texto || '').join(' ');
        expect(textos).not.toContain('Vilao');
    });
});
