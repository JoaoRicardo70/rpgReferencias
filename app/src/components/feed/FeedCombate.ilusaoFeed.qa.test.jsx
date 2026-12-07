import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));

const GENJ = { id: 'p1', nome: 'Tsukuyomi', ativa: true };
const sis = (texto, ts) => ({ tipo: 'sistema', nome: 'SISTEMA', texto, ts });
const dano = (nome, alvoNome, ts) => ({ tipo: 'dano', nome, dano: 10, danoAplicado: 10, fatorVida: 1, atributosUsados: 'Forca', alvoNome, alvoSobreviveu: true, overkill: 0, ts });
const il = (extra = {}, estado = 'oculta') => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Naruto', estado, cd: 10 }], ...extra });
const FALSA = { f1: { id: 'f1', texto: 'Kai acertou voce com 3.000', criadoEm: 200 } };
const ESC = { e1: { id: 'e1', tipo: 'esconder', quem: 'Sakura', cena: 'c1', criadoEm: 1 } };
const REAIS = () => [sis('inicio', 100), dano('Sakura', 'Boss', 150), sis('Sakura recuou', 160), sis('fim', 300)];

function montar({ feed = REAIS(), meuNome = 'Naruto', isMestre = false, ilusao = il({ feedFalso: FALSA }), poderes = [GENJ] } = {}) {
    const state = {
        feedCombate: feed, isMestre, minhaFicha: {}, meuNome,
        cenario: { ativa: 'c1', ilusoes: ilusao ? { i1: ilusao } : {} },
        personagens: { Itachi: { poderes }, Naruto: {}, Sasuke: {}, Sakura: {} },
    };
    useStore.mockImplementation((sel) => sel(state));
    const { container } = render(<FeedCombate />);
    return { texto: container.textContent, container, feed };
}
// o feed e renderizado do mais novo para o mais antigo
const ordem = (t, ...ps) => ps.map(p => t.indexOf(p));
afterEach(cleanup);

describe('FeedCombate com ilusao (etapa 3)', () => {
    it('jogador enganado (oculta) ve a linha falsa como mensagem do sistema, na posicao do horario', () => {
        const { texto, container } = montar();
        expect(texto).toContain('Kai acertou voce com 3.000');
        const h3 = [...container.querySelectorAll('h3')].map(h => h.textContent);
        expect(h3).toContain('Kai acertou voce com 3.000');
        const [pFim, pFalsa, pInicio] = ordem(texto, 'fim', 'Kai acertou', 'inicio');
        expect(pFim).toBeLessThan(pFalsa);
        expect(pFalsa).toBeLessThan(pInicio);
    });
    it('estado detectada tambem ve a linha falsa', () => {
        expect(montar({ ilusao: il({ feedFalso: FALSA }, 'detectada') }).texto).toContain('Kai acertou');
    });
    it('linha falsa mais antiga que tudo vai para o fim da tela; sem horario nas reais fica depois', () => {
        const antiga = { f1: { id: 'f1', texto: 'MUITO ANTIGA', criadoEm: 1 } };
        const { texto } = montar({ ilusao: il({ feedFalso: antiga }) });
        expect(texto.indexOf('MUITO ANTIGA')).toBeGreaterThan(texto.indexOf('inicio'));
    });
    it('quem foi escondido (autor, alvo, texto do sistema) some do feed do enganado', () => {
        const feed = [sis('inicio', 100), dano('Sakura', 'Boss', 150), dano('Boss', 'Sakura', 160), sis('Sakura recuou', 170), dano('Boss', 'Naruto', 180)];
        const { texto } = montar({ feed, ilusao: il({ mapa: ESC }) });
        expect(texto).not.toContain('Sakura');
        expect(texto).toContain('inicio');
        expect(texto).toContain('Naruto');
    });
    it('Mestre ve o feed real, sem linhas falsas e com os escondidos', () => {
        const { texto } = montar({ isMestre: true, meuNome: 'Mestre', ilusao: il({ feedFalso: FALSA, mapa: ESC }) });
        expect(texto).not.toContain('Kai acertou');
        expect(texto).toContain('Sakura recuou');
    });
    it('Mestre com nome de alvo tambem ve o real', () => {
        expect(montar({ isMestre: true, ilusao: il({ feedFalso: FALSA, mapa: ESC }) }).texto).not.toContain('Kai acertou');
    });
    it('outro jogador (nao enganado) ve o feed real', () => {
        const { texto } = montar({ meuNome: 'Sasuke', ilusao: il({ feedFalso: FALSA, mapa: ESC }) });
        expect(texto).not.toContain('Kai acertou');
        expect(texto).toContain('Sakura recuou');
    });
    it('alvo pendente, quebrada ou resistiu ve o real', () => {
        ['pendente', 'quebrada', 'resistiu'].forEach((e) => {
            const { texto } = montar({ ilusao: il({ feedFalso: FALSA, mapa: ESC }, e) });
            expect(texto).not.toContain('Kai acertou');
            expect(texto).toContain('Sakura recuou');
            cleanup();
        });
    });
    it('Poder desligado (ou removido) devolve o feed real', () => {
        [[{ ...GENJ, ativa: false }], []].forEach((poderes) => {
            const { texto } = montar({ poderes, ilusao: il({ feedFalso: FALSA, mapa: ESC }) });
            expect(texto).not.toContain('Kai acertou');
            expect(texto).toContain('Sakura recuou');
            cleanup();
        });
    });
    it('sem ilusoes no cenario o feed e igual ao real', () => {
        const a = montar({ ilusao: null }).container.innerHTML;
        cleanup();
        const b = montar({ ilusao: il({ feedFalso: FALSA }, 'quebrada') }).container.innerHTML;
        expect(a).toBe(b);
    });
    it('o feed no store nao e alterado (mesmo array, mesmo conteudo)', () => {
        const feed = REAIS();
        const copia = JSON.parse(JSON.stringify(feed));
        montar({ feed, ilusao: il({ feedFalso: FALSA, mapa: ESC }) });
        expect(feed).toEqual(copia);
        expect(feed).toHaveLength(4);
    });
    it('nada na tela denuncia ilusao/falso', () => {
        const { texto, container } = montar({ ilusao: il({ feedFalso: FALSA, mapa: ESC }) });
        expect(texto.toLowerCase()).not.toMatch(/ilus|falso|falsa|fake|genjutsu|tsukuyomi/);
        expect(container.innerHTML.toLowerCase()).not.toMatch(/ilus|fals|fake|genjutsu|tsukuyomi/);
    });
    it('varias linhas falsas entram ordenadas por horario', () => {
        const ffs = { a: { id: 'a', texto: 'LINHA-B', criadoEm: 250 }, b: { id: 'b', texto: 'LINHA-A', criadoEm: 120 } };
        const { texto } = montar({ ilusao: il({ feedFalso: ffs }) });
        const [pFim, pB, pSakura, pA, pInicio] = ordem(texto, 'fim', 'LINHA-B', 'Sakura recuou', 'LINHA-A', 'inicio');
        expect(pFim).toBeLessThan(pB);
        expect(pB).toBeLessThan(pSakura);
        expect(pSakura).toBeLessThan(pA);
        expect(pA).toBeLessThan(pInicio);
    });
    it('feed vazio do enganado ainda mostra a linha falsa e nao quebra', () => {
        expect(montar({ feed: [] }).texto).toContain('Kai acertou');
    });
});
