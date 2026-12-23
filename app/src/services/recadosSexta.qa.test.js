import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({ push: vi.fn(), remove: vi.fn(), update: vi.fn(), onValue: vi.fn(), firebase: { db: {} } }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => path),
    query: vi.fn((r, l) => ({ path: r, l })),
    limitToLast: vi.fn((n) => ({ limitToLast: n })),
    push: m.push, remove: m.remove, update: m.update, onValue: m.onValue,
}));
vi.mock('./firebase-config', () => ({ get db() { return m.firebase.db; }, functions: {}, auth: {} }));

import { enviarRecado, apagarRecados, escutarRecados } from './recadosSexta';

beforeEach(() => {
    vi.clearAllMocks();
    m.firebase.db = {};
    m.push.mockResolvedValue({}); m.remove.mockResolvedValue(); m.update.mockResolvedValue();
});
const base = 'mesas/M1/sextaFeira/recados';

describe('enviarRecado', () => {
    it('grava no no sanitizado do destinatario', async () => {
        expect(await enviarRecado('M1', { de: 'Ana', para: 'Jo.ão/#1', texto: '  oi   mundo ', persona: 'bb' })).toEqual({ ok: true });
        const [path, dado] = m.push.mock.calls[0];
        expect(path).toBe(`${base}/Jo_ão__1`);
        expect(dado).toMatchObject({ de: 'Ana', para: 'Jo.ão/#1', texto: 'oi mundo', persona: 'bb' });
        expect(dado.em).toBeGreaterThan(0);
        expect(dado).not.toHaveProperty('id');
    });
    it.each([
        [{ de: 'Ana', para: '', texto: 'x' }], [{ de: 'Ana', para: '   ', texto: 'x' }],
        [{ de: 'Ana', para: 'B', texto: '  ' }], [{ de: '', para: 'B', texto: 'x' }],
    ])('recusa %j', async (r) => {
        expect((await enviarRecado('M1', r)).erro).toBeTruthy();
        expect(m.push).not.toHaveBeenCalled();
    });
    it('sem mesa ou sem db: erro', async () => {
        const r = { de: 'A', para: 'B', texto: 'x' };
        expect((await enviarRecado('', r)).erro).toBeTruthy();
        m.firebase.db = null;
        expect((await enviarRecado('M1', r)).erro).toBeTruthy();
        expect(m.push).not.toHaveBeenCalled();
    });
    it('falha do push propaga (quem chama trata)', async () => {
        m.push.mockRejectedValue(new Error('denied'));
        await expect(enviarRecado('M1', { de: 'A', para: 'B', texto: 'x' })).rejects.toThrow('denied');
    });
});

describe('apagarRecados', () => {
    it('um id usa remove no filho', async () => {
        await apagarRecados('M1', 'B.o', ['k1', null]);
        expect(m.remove).toHaveBeenCalledWith(`${base}/B_o/k1`);
        expect(m.update).not.toHaveBeenCalled();
    });
    it('varios usam um update com null', async () => {
        await apagarRecados('M1', 'Bo', ['k1', 'k2']);
        expect(m.update).toHaveBeenCalledWith(`${base}/Bo`, { k1: null, k2: null });
        expect(m.remove).not.toHaveBeenCalled();
    });
    it.each([[[]], [null], [['', undefined]]])('lista %j nao toca no banco (nunca apaga o no inteiro)', async (ids) => {
        await apagarRecados('M1', 'Bo', ids);
        await apagarRecados('M1', '', ['k']);
        expect(m.remove).not.toHaveBeenCalled();
        expect(m.update).not.toHaveBeenCalled();
    });
});

describe('escutarRecados', () => {
    it('devolve o unsubscribe e mapeia a lista em ordem', () => {
        const un = vi.fn(); let cb; let erroCb;
        m.onValue.mockImplementation((q, a, e) => { cb = a; erroCb = e; return un; });
        const aoMudar = vi.fn(); const aoErro = vi.fn();
        const parar = escutarRecados('M1', 'B#', aoMudar, aoErro);
        expect(parar).toBe(un);
        expect(m.onValue.mock.calls[0][0]).toEqual({ path: `${base}/B_`, l: { limitToLast: 20 } });
        cb({ val: () => ({ b: { de: 'X', texto: '2', em: 2 }, a: { de: 'X', texto: '1', em: 1 }, lixo: { de: '' } }) });
        expect(aoMudar.mock.calls[0][0].map(r => r.id)).toEqual(['a', 'b']);
        cb({ val: () => null });
        expect(aoMudar.mock.calls[1][0]).toEqual([]);
        erroCb(new Error('e'));
        expect(aoErro).toHaveBeenCalled();
    });
    it('sem mesa/nome/db: funcao vazia e nao escuta', () => {
        expect(() => { escutarRecados('', 'B', vi.fn())(); escutarRecados('M1', '', vi.fn())(); }).not.toThrow();
        m.firebase.db = null;
        escutarRecados('M1', 'B', vi.fn())();
        expect(m.onValue).not.toHaveBeenCalled();
    });
});
