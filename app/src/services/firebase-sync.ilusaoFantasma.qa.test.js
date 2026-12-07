import { describe, it, expect, vi, beforeEach } from 'vitest';
import { aplicarDanoDireto, aplicarFadigaDireta, aplicarElementoDireto, aplicarElementoNivelDireto, salvarCamposPersonagem, setModoPlasmic } from './firebase-sync';
import useStore from '../stores/useStore';
import { ref, set, update } from 'firebase/database';
import { MARCA_FANTASMA } from '../core/ilusoes';

// Figuras falsas de ilusao (nome + marca invisivel) nunca podem gerar escrita no Firebase.
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => path),
    set: vi.fn(() => Promise.resolve()),
    update: vi.fn(() => Promise.resolve()),
    get: vi.fn(),
    push: vi.fn(() => Promise.resolve()),
    remove: vi.fn(),
    onValue: vi.fn(),
    onChildAdded: vi.fn(),
    onDisconnect: vi.fn(() => ({ remove: () => Promise.resolve() })),
    limitToLast: vi.fn(),
    query: vi.fn(),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
vi.mock('../stores/useStore', () => ({
    default: { getState: vi.fn() },
    sanitizarNome: vi.fn((n) => String(n).replace(/[.#$[\]/]/g, '_')),
}));

const FANTASMA = `Vulto${String.fromCharCode(0x200b)}`;

beforeEach(() => {
    vi.clearAllMocks();
    setModoPlasmic(false);
    useStore.getState.mockReturnValue({ mesaId: 'mesa1' });
});

describe('firebase-sync - nome fantasma (marca invisivel)', () => {
    it('a marca e U+200B', () => { expect(MARCA_FANTASMA).toBe(String.fromCharCode(0x200b)); });

    it('aplicarDanoDireto ignora fantasma e grava nome normal', () => {
        aplicarDanoDireto(FANTASMA, 10);
        expect(set).not.toHaveBeenCalled();
        expect(ref).not.toHaveBeenCalled();
        aplicarDanoDireto('Vulto', 10);
        expect(set).toHaveBeenCalledTimes(1);
        expect(ref).toHaveBeenCalledWith({}, 'mesas/mesa1/personagens/Vulto/vida/atual');
    });
    it('aplicarFadigaDireta ignora fantasma e grava nome normal', () => {
        aplicarFadigaDireta(FANTASMA, 5);
        expect(set).not.toHaveBeenCalled();
        aplicarFadigaDireta('Vulto', 5);
        expect(set).toHaveBeenCalledTimes(1);
        expect(ref).toHaveBeenCalledWith({}, 'mesas/mesa1/personagens/Vulto/combate/fadigaExtra');
    });
    it('aplicarElementoDireto ignora fantasma e grava nome normal', () => {
        aplicarElementoDireto(FANTASMA, 'fogo');
        expect(set).not.toHaveBeenCalled();
        aplicarElementoDireto('Vulto', 'fogo');
        expect(set).toHaveBeenCalledTimes(1);
    });
    it('aplicarElementoNivelDireto ignora fantasma e grava nome normal', () => {
        aplicarElementoNivelDireto(FANTASMA, 3);
        expect(set).not.toHaveBeenCalled();
        aplicarElementoNivelDireto('Vulto', 3);
        expect(set).toHaveBeenCalledTimes(1);
    });
    it('salvarCamposPersonagem ignora fantasma (resolve false) e grava nome normal', async () => {
        expect(await salvarCamposPersonagem(FANTASMA, { 'vida/atual': 1 })).toBe(false);
        expect(update).not.toHaveBeenCalled();
        await salvarCamposPersonagem('Vulto', { 'vida/atual': 1 });
        expect(update).toHaveBeenCalledTimes(1);
        expect(Object.keys(update.mock.calls[0][1])[0]).toContain('Vulto/vida/atual');
    });
    it('marca no MEIO do nome nao conta como fantasma (so no fim)', () => {
        aplicarDanoDireto(`Vu${String.fromCharCode(0x200b)}lto`, 1);
        expect(set).toHaveBeenCalledTimes(1);
    });
    it('nome fantasma nunca chega a ref() em nenhuma das 5 funcoes', async () => {
        aplicarDanoDireto(FANTASMA, 1); aplicarFadigaDireta(FANTASMA, 1); aplicarElementoDireto(FANTASMA, 'x'); aplicarElementoNivelDireto(FANTASMA, 1);
        await salvarCamposPersonagem(FANTASMA, { a: 1 });
        expect(ref).not.toHaveBeenCalled();
        expect(set).not.toHaveBeenCalled();
        expect(update).not.toHaveBeenCalled();
    });
});
