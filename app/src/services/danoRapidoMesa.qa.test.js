import { describe, it, expect, vi, beforeEach } from 'vitest';
import { produce } from 'immer';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));
vi.mock('./danoAlvo', () => ({ aplicarDanoEmPersonagem: vi.fn() }));
vi.mock('../core/danoRapido', () => ({ calcularDanoRapido: vi.fn() }));

import { salvarFichaSilencioso, enviarParaFeed } from './firebase-sync';
import { aplicarDanoEmPersonagem } from './danoAlvo';
import { calcularDanoRapido } from '../core/danoRapido';
import { aplicarDanoRapidoNaMesa } from './danoRapidoMesa';
import useStore from '../stores/useStore';

const F = 1000; // fator de exibicao das vitais

// Calculo padrao: sem disputa, sem reducao; valor exibido = o digitado.
const calculo = (o = {}) => ({ disputa: null, valorBruto: 100, valor: 100, valorRaw: 100 * F, nivelOverride: null, textoReducao: '', ...o });

// updateFicha estilo Immer sobre uma variavel local.
function criarCtx(fichaInicial) {
    const ctx = { meuNome: 'Heroi', minhaFicha: fichaInicial, ficha: fichaInicial };
    ctx.updateFicha = vi.fn((fn) => { ctx.ficha = produce(ctx.ficha, fn); ctx.minhaFicha = ctx.ficha; });
    return ctx;
}
const fichaHeroi = (extra = {}) => ({ vida: { atual: 1000 * F }, escudos: [], poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const atacante = { nome: 'Chefe' };
const feed = () => enviarParaFeed.mock.calls.map(c => c[0]);

beforeEach(() => {
    vi.clearAllMocks();
    calcularDanoRapido.mockImplementation(() => calculo());
    aplicarDanoEmPersonagem.mockReturnValue({ texto: '', textos: [], escudosNovos: [], sobra: 100, naBarra: 100, anulado: false, vidaFinalBruta: 900 * F });
    useStore.setState({ minhaFicha: fichaHeroi(), cenario: { ativa: 'c1' }, divisorPoderMesa: 1, personagens: {} });
});

describe('aplicarDanoRapidoNaMesa - validacao de entrada', () => {
    it('sem alvo: nao faz nada e devolve undefined', () => {
        const ctx = criarCtx(fichaHeroi());
        expect(aplicarDanoRapidoNaMesa(ctx, null, 50, null, null, 0, atacante)).toBeUndefined();
        expect(aplicarDanoRapidoNaMesa(ctx, undefined, 50)).toBeUndefined();
        expect(calcularDanoRapido).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it.each([[0], [-5], [NaN], [undefined], [null], ['abc'], [0.4], [-0.2]])('dano invalido/zero (%s) nao calcula nem grava', (dano) => {
        const ctx = criarCtx(fichaHeroi());
        expect(aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, dano, null, null, 0, atacante)).toBeUndefined();
        expect(calcularDanoRapido).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(aplicarDanoEmPersonagem).not.toHaveBeenCalled();
    });
    it('dano fracionario e arredondado para baixo e dano em string numerica e aceito', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, 12.9, null, null, 0, atacante);
        expect(calcularDanoRapido.mock.calls[0][0].dano).toBe(12);
        aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, '30', null, null, 0, atacante);
        expect(calcularDanoRapido.mock.calls[1][0].dano).toBe(30);
    });
});

describe('aplicarDanoRapidoNaMesa - repassa o contexto ao calculo', () => {
    it('envia ficha do alvo, mesa, atacante e extras ao core', () => {
        useStore.setState({ divisorPoderMesa: 4, cenario: { ativa: 'c1', pontosDanoVida: 777 } });
        const ctx = criarCtx(fichaHeroi());
        const alvo = { nome: 'Vilao', ficha: { vida: { atual: 5 } } };
        aplicarDanoRapidoNaMesa(ctx, alvo, 50, 'Fogo', 3, 2, atacante, true, true, { tiposDano: ['corte'], ajuste: 5 });
        const arg = calcularDanoRapido.mock.calls[0][0];
        expect(arg).toMatchObject({ alvo, fichaDoAlvo: alvo.ficha, dano: 50, elemento: 'Fogo', nivelDominioOverride: 3, nivelDominioAtacante: 2, atacante, danoDeDado: true, verdadeiro: true, divisorMesa: 4, pontosVida: 777, tiposDano: ['corte'], ajuste: 5 });
        expect(arg.cenario).toEqual({ ativa: 'c1', pontosDanoVida: 777 });
    });
    it('danoVerdadeiro so vale com true estrito', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, 10, null, null, 0, atacante, false, 'sim');
        expect(calcularDanoRapido.mock.calls[0][0].verdadeiro).toBe(false);
    });
    it('quando o alvo e o proprio jogador, usa minhaFicha em vez de alvo.ficha', () => {
        const ctx = criarCtx(fichaHeroi({ marca: 'minha' }));
        aplicarDanoRapidoNaMesa(ctx, { nome: 'Heroi', ficha: { marca: 'velha' } }, 10, null, null, 0, atacante);
        expect(calcularDanoRapido.mock.calls[0][0].fichaDoAlvo.marca).toBe('minha');
    });
    it('extras ausentes nao quebram (padrao {})', () => {
        const ctx = criarCtx(fichaHeroi());
        expect(() => aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, 10, null, null, 0, atacante)).not.toThrow();
    });
});

describe('aplicarDanoRapidoNaMesa - alvo e outro personagem', () => {
    const alvo = () => ({ nome: 'Vilao', ficha: { vida: { atual: 1000 * F } } });
    it('grava via aplicarDanoEmPersonagem, nao mexe na minha ficha e devolve vidaAntes/Depois/escudos', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoEmPersonagem.mockReturnValue({ texto: '', textos: [], escudosNovos: [{ id: 'e1' }], sobra: 100, naBarra: 100, anulado: false, vidaFinalBruta: 900 * F });
        const r = aplicarDanoRapidoNaMesa(ctx, alvo(), 100, 'Fogo', null, 0, atacante);
        expect(aplicarDanoEmPersonagem).toHaveBeenCalledWith('Vilao', expect.any(Object), 100, 100 * F, expect.objectContaining({ elemento: 'Fogo', golpe: { nivel: 'normal', elemento: 'Fogo', tiposDano: [] } }));
        expect(ctx.updateFicha).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(r).toEqual({ vidaAntes: 1000 * F, vidaDepois: 900 * F, escudosDepois: [{ id: 'e1' }] });
    });
    it('vidaFinalBruta nao finita vira vidaDepois null; alvo sem ficha tem vidaAntes 0', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoEmPersonagem.mockReturnValue({ texto: '', textos: [], escudosNovos: undefined, sobra: 1, naBarra: 1, anulado: false, vidaFinalBruta: undefined });
        const r = aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao' }, 100, null, null, 0, atacante);
        expect(r).toEqual({ vidaAntes: 0, vidaDepois: null, escudosDepois: undefined });
    });
    it('autoinfligido (atacante e alvo com o mesmo nome) e sinalizado', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, { nome: 'Vilao' });
        expect(aplicarDanoEmPersonagem.mock.calls[0][4].autoInfligido).toBe(true);
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, atacante);
        expect(aplicarDanoEmPersonagem.mock.calls[1][4].autoInfligido).toBeUndefined();
    });
    it('feed publico: mostra o valor, nome do alvo e o atacante', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, atacante);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        const m = feed()[0];
        expect(m).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA' });
        expect(m.texto).toBe('⚔️ O Mestre aplicou 100 de dano em Vilao (golpe de Chefe)!');
        expect(m.textoMestre).toBeUndefined();
    });
    it('sem atacante o feed nao cita "golpe de"', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, undefined);
        expect(feed()[0].texto).toBe('⚔️ O Mestre aplicou 100 de dano em Vilao!');
    });
    it('inclui texto de reducao, escudo e gatilhos no feed', () => {
        const ctx = criarCtx(fichaHeroi());
        calcularDanoRapido.mockReturnValue(calculo({ textoReducao: ' (Dano Verdadeiro)' }));
        aplicarDanoEmPersonagem.mockReturnValue({ texto: 'Escudo absorveu 10', textos: ['Gatilho A', 'Gatilho B'], escudosNovos: [], sobra: 90, naBarra: 90, anulado: false, vidaFinalBruta: 1 });
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, atacante);
        const m = feed()[0];
        expect(m.texto).toContain('(Dano Verdadeiro)');
        expect(m.texto).toContain('🛡️ Escudo absorveu 10');
        expect(m.texto).toContain('🔔 Gatilho A · Gatilho B');
        expect(m.texto).not.toContain('%');
    });
    it('alvo anulado (imune/gatilho) nao gera texto de barra', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoEmPersonagem.mockReturnValue({ texto: '', textos: [], escudosNovos: [], sobra: 0, naBarra: 0, anulado: true, vidaFinalBruta: 1000 * F });
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, atacante);
        expect(feed()[0].textoMestre).toBeUndefined();
    });
    it('extras.privado marca o feed como privado', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, atacante, false, false, { privado: true });
        expect(feed()[0].privado).toBe(true);
        aplicarDanoRapidoNaMesa(ctx, alvo(), 100, null, null, 0, atacante);
        expect(feed()[1].privado).toBeUndefined();
    });
});

describe('aplicarDanoRapidoNaMesa - Disputa de Poder e ajuste', () => {
    const alvo = { nome: 'Vilao', ficha: { vida: { atual: 1000 * F } } };
    it('golpe anulado pela disputa: so avisa no feed, sem gravar, sem retorno', () => {
        const ctx = criarCtx(fichaHeroi());
        calcularDanoRapido.mockReturnValue(calculo({ disputa: { ativa: true, motivo: 'x' }, valorBruto: 0, valor: 0, valorRaw: 0 }));
        const r = aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, atacante);
        expect(r).toBeUndefined();
        expect(aplicarDanoEmPersonagem).not.toHaveBeenCalled();
        expect(ctx.updateFicha).not.toHaveBeenCalled();
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(feed()[0].texto).toBe('⚔️ O golpe de Chefe em Vilao não surtiu efeito!');
        expect(feed()[0].textoMestre).toContain('digitado: 100');
    });
    it('golpe anulado tambem nao grava quando o alvo sou eu', () => {
        const ctx = criarCtx(fichaHeroi());
        calcularDanoRapido.mockReturnValue(calculo({ disputa: { ativa: true }, valorBruto: 0, valor: 0, valorRaw: 0 }));
        aplicarDanoRapidoNaMesa(ctx, { nome: 'Heroi' }, 100, null, null, 0, atacante);
        expect(ctx.updateFicha).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('disputa anulada SEM atacante nao lanca e o feed diz so "O golpe em ..."', () => {
        // Antes lia atacante.nome sem checar atacante (TypeError); corrigido.
        const ctx = criarCtx(fichaHeroi());
        calcularDanoRapido.mockReturnValue(calculo({ disputa: { ativa: true }, valorBruto: 0, valor: 0, valorRaw: 0 }));
        expect(() => aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, undefined)).not.toThrow();
        expect(feed()[0].texto).toBe(`⚔️ O golpe em ${alvo.nome} não surtiu efeito!`);
    });
    it('disputa ativa com dano que passa: feed publico esconde os numeros e o Mestre ve o detalhe', () => {
        const ctx = criarCtx(fichaHeroi());
        calcularDanoRapido.mockReturnValue(calculo({ disputa: { ativa: true }, valorBruto: 40, valor: 40, valorRaw: 40 * F }));
        aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, atacante);
        const m = feed()[0];
        expect(m.texto).toBe('⚔️ O Mestre aplicou dano em Vilao (golpe de Chefe)!');
        expect(m.textoMestre).toContain('Aplicado: 40 (digitado 100)');
    });
    it('dado ou ajuste tambem escondem o numero do feed publico', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, atacante, true);
        expect(feed()[0].texto).not.toContain('100 de dano');
        aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, atacante, false, false, { ajuste: 3 });
        expect(feed()[1].texto).not.toContain('100 de dano');
        expect(feed()[1].textoMestre).toContain('Aplicado: 100');
    });
});

describe('aplicarDanoRapidoNaMesa - impacto de arremesso (extras.soMestre)', () => {
    it('mesa ve so o impacto; o numero fica no textoMestre; retorna o resultado', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoEmPersonagem.mockReturnValue({ texto: 'abs', textos: ['G1'], escudosNovos: [], sobra: 100, naBarra: 100, anulado: false, vidaFinalBruta: 900 * F });
        const r = aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: { vida: { atual: 1000 * F } } }, 100, null, null, 0, atacante, false, false, { soMestre: true, privado: true });
        const m = feed()[0];
        expect(m.texto).toBe('💥 Vilao sofreu o impacto! 🔔 G1');
        expect(m.privado).toBe(true);
        expect(m.textoMestre).toContain('Impacto: 100');
        expect(m.textoMestre).toContain('🛡️ abs');
        expect(m.texto).not.toMatch(/\b100\b/);
        expect(r.vidaDepois).toBe(900 * F);
    });
    it('sem gatilhos nem escudo o texto publico nao tem sobras', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, 100, null, null, 0, atacante, false, false, { soMestre: true });
        expect(feed()[0].texto).toBe('💥 Vilao sofreu o impacto!');
        expect(feed()[0].privado).toBeUndefined();
    });
});

describe('aplicarDanoRapidoNaMesa - alvo e o proprio jogador', () => {
    const euMesmo = { nome: 'Heroi' };
    it('reduz a vida na minha ficha via updateFicha, salva com debounce e devolve antes/depois', () => {
        const ctx = criarCtx(fichaHeroi());
        useStore.setState({ minhaFicha: ctx.minhaFicha });
        const r = aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, 'Fogo', null, 0, atacante);
        expect(ctx.updateFicha).toHaveBeenCalledTimes(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(r.vidaAntes).toBe(1000 * F);
        expect(r.vidaDepois).toBeLessThan(r.vidaAntes);
        expect(ctx.ficha.vida.atual).toBe(r.vidaDepois);
        expect(Array.isArray(r.escudosDepois)).toBe(true);
    });
    it('registra ultimo elemento recebido, nivel e soma Fadiga', () => {
        const ctx = criarCtx(fichaHeroi({ combate: { fadigaExtra: 5 } }));
        useStore.setState({ minhaFicha: ctx.minhaFicha });
        calcularDanoRapido.mockReturnValue(calculo({ nivelOverride: 2 }));
        aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, 'Gelo', 2, 0, atacante);
        expect(ctx.ficha.combate.ultimoElementoRecebido).toBe('Gelo');
        expect(ctx.ficha.combate.ultimoElementoRecebidoNivel).toBe(2);
        expect(ctx.ficha.combate.fadigaExtra).toBeGreaterThanOrEqual(5);
    });
    it('elemento ausente grava null; ficha sem objeto combate recebe um', () => {
        const f = fichaHeroi(); delete f.combate;
        const ctx = criarCtx(f);
        useStore.setState({ minhaFicha: ctx.minhaFicha });
        aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, undefined, null, 0, atacante);
        expect(ctx.ficha.combate.ultimoElementoRecebido).toBeNull();
    });
    it('vida nunca fica negativa com dano maior que a vida', () => {
        const ctx = criarCtx(fichaHeroi({ vida: { atual: 10 * F } }));
        useStore.setState({ minhaFicha: ctx.minhaFicha });
        const r = aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, null, null, 0, atacante);
        expect(r.vidaDepois).toBe(0);
        expect(r.vidaAntes).toBe(10 * F);
    });
    it('ficha sem vida definida: vidaAntes 0 e nao lanca', () => {
        const f = fichaHeroi(); delete f.vida;
        const ctx = criarCtx(f);
        useStore.setState({ minhaFicha: f });
        const r = aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, null, null, 0, atacante);
        expect(r.vidaAntes).toBe(0);
    });
    it('escudo absorve antes da Vida e o texto aparece no feed', () => {
        const ctx = criarCtx(fichaHeroi({ escudos: [{ id: 's1', nome: 'Barreira', valor: 60, max: 60 }] }));
        useStore.setState({ minhaFicha: ctx.minhaFicha });
        const r = aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, null, null, 0, atacante);
        // Se o escudo foi reconhecido, a vida perde menos que o dano cheio.
        expect(r.vidaAntes - r.vidaDepois).toBeLessThan(100 * F);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
    });
    it('dano em si mesmo (atacante = alvo) nao quebra', () => {
        const ctx = criarCtx(fichaHeroi());
        useStore.setState({ minhaFicha: ctx.minhaFicha });
        expect(() => aplicarDanoRapidoNaMesa(ctx, euMesmo, 100, null, null, 0, { nome: 'Heroi' })).not.toThrow();
        expect(ctx.updateFicha).toHaveBeenCalled();
    });
});

describe('aplicarDanoRapidoNaMesa - falhas de dependencias', () => {
    it('erro no calculo do core propaga (nao e engolido)', () => {
        const ctx = criarCtx(fichaHeroi());
        calcularDanoRapido.mockImplementation(() => { throw new Error('calculo falhou'); });
        expect(() => aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, 10, null, null, 0, atacante)).toThrow('calculo falhou');
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('erro ao gravar em outro personagem propaga e nao publica no feed', () => {
        const ctx = criarCtx(fichaHeroi());
        aplicarDanoEmPersonagem.mockImplementation(() => { throw new Error('firebase fora'); });
        expect(() => aplicarDanoRapidoNaMesa(ctx, { nome: 'Vilao', ficha: {} }, 10, null, null, 0, atacante)).toThrow('firebase fora');
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('chamadas repetidas sao independentes (sem estado compartilhado)', () => {
        const ctx = criarCtx(fichaHeroi());
        const alvo = { nome: 'Vilao', ficha: { vida: { atual: 1000 * F } } };
        const a = aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, atacante);
        const b = aplicarDanoRapidoNaMesa(ctx, alvo, 100, null, null, 0, atacante);
        expect(a).toEqual(b);
        expect(enviarParaFeed).toHaveBeenCalledTimes(2);
    });
});
