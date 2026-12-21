import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const pdfMock = vi.hoisted(() => ({ falhas: 0, cargas: 0 }));
vi.mock('pdfjs-dist', () => { pdfMock.cargas++; return { GlobalWorkerOptions: {}, version: '9.9.9', getDocument: vi.fn() }; });

import * as L from './sextaFeiraChatLocal';

beforeEach(() => localStorage.clear());
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('preferencias do chat', () => {
    it('sem nada salvo devolve o padrao (copia, nao a referencia)', () => {
        const p = L.lerPreferenciasChat();
        expect(p).toEqual(L.PREFERENCIAS_CHAT_PADRAO);
        expect(p).not.toBe(L.PREFERENCIAS_CHAT_PADRAO);
    });
    it('salvar e ler faz mescla com o padrao', () => {
        L.salvarPreferenciasChat({ voz: true });
        expect(L.lerPreferenciasChat()).toEqual({ ...L.PREFERENCIAS_CHAT_PADRAO, voz: true });
    });
    it.each(['{quebrado', 'null', '42', '"texto"', 'true'])('localStorage corrompido (%s) cai no padrao', (v) => {
        localStorage.setItem('rpgSextaFeira_preferencias', v);
        expect(L.lerPreferenciasChat()).toEqual(L.PREFERENCIAS_CHAT_PADRAO);
    });
    it('localStorage lancando erro nao quebra leitura nem escrita', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cheio'); });
        expect(L.lerPreferenciasChat()).toEqual(L.PREFERENCIAS_CHAT_PADRAO);
        expect(() => L.salvarPreferenciasChat({ voz: true })).not.toThrow();
    });
});

describe('chaveChatLocal e inicioDoDia', () => {
    it('separa por mesa e usa semMesa quando vazia', () => {
        expect(L.chaveChatLocal('M1', 'Ana')).toBe('rpgSextaFeira_chat_M1_Ana');
        expect(L.chaveChatLocal('', 'Ana')).toBe('rpgSextaFeira_chat_semMesa_Ana');
        expect(L.chaveChatLocal(null, 'Ana')).toBe('rpgSextaFeira_chat_semMesa_Ana');
        expect(L.chaveChatLocal(undefined, 'Ana')).not.toBe(L.chaveChatLocal('M1', 'Ana'));
    });
    it('inicioDoDia e meia-noite local', () => {
        const d = new Date(L.inicioDoDia());
        expect([d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]).toEqual([0, 0, 0, 0]);
    });
});

describe('passagem da conversa', () => {
    it('sem marca nao e recente; vale ate 20s e nao e consumida pela leitura', () => {
        vi.useFakeTimers();
        vi.setSystemTime(1_000_000);
        expect(L.passagemRecente('k1')).toBe(false);
        L.marcarPassagem('k1');
        expect(L.passagemRecente('k1')).toBe(true);
        expect(L.passagemRecente('k1')).toBe(true);
        vi.advanceTimersByTime(20000);
        expect(L.passagemRecente('k1')).toBe(true);
        vi.advanceTimersByTime(1);
        expect(L.passagemRecente('k1')).toBe(false);
    });
    it('chaves sao independentes e marcar de novo renova', () => {
        vi.useFakeTimers();
        vi.setSystemTime(5_000_000);
        L.marcarPassagem('a');
        vi.advanceTimersByTime(15000);
        L.marcarPassagem('b');
        expect(L.passagemRecente('c')).toBe(false);
        vi.advanceTimersByTime(10000);
        expect(L.passagemRecente('a')).toBe(false);
        expect(L.passagemRecente('b')).toBe(true);
        L.marcarPassagem('a');
        expect(L.passagemRecente('a')).toBe(true);
    });
});

describe('ranks', () => {
    it('TODOS_RANKS = base + estendidos, ids unicos', () => {
        expect(L.TODOS_RANKS).toHaveLength(L.baseRanks.length + L.extendedRanks.length);
        expect(L.extendedRanks).toHaveLength(L.extendedLetters.length * 3);
        const ids = L.TODOS_RANKS.map(r => r.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(L.TODOS_RANKS[0].id).toBe('EX');
        L.extendedRanks.forEach(r => expect(r.cor).toMatch(/^#[0-9a-f]{6}$/));
    });
});

describe('carregarPdfjs', () => {
    it('carrega uma vez, reutiliza a promessa e configura o worker', async () => {
        const p1 = L.carregarPdfjs();
        const p2 = L.carregarPdfjs();
        expect(p2).toBe(p1);
        const lib = await p1;
        expect(lib.GlobalWorkerOptions.workerSrc).toContain('pdfjs-dist@9.9.9');
        expect(L.carregarPdfjs()).toBe(p1);
        expect(pdfMock.cargas).toBe(1);
    });
});
