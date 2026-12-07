import { describe, it, expect, vi, beforeEach } from 'vitest';

let emitir;
vi.mock('firebase/database', async (orig) => ({
    ...(await orig()),
    ref: vi.fn((db, caminho) => caminho || ''),
    onValue: vi.fn((r, cb) => { emitir = (v) => cb({ val: () => (v == null ? v : JSON.parse(JSON.stringify(v))) }); return () => {}; }),
    update: vi.fn(() => Promise.resolve()),
}));
vi.mock('./firebase-config', () => ({ db: {} }));

import { update } from 'firebase/database';
import useStore from '../stores/useStore';
import { iniciarListenerFichaPropria, salvarFirebaseImediato, resetSincronizacaoFicha } from './firebase-sync';

const a = { id: 1, nome: 'A' };
const dado = { id: 2, nome: 'Dado', concedidoEm: 100 };

describe('ficha própria recebendo um item concedido', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetSincronizacaoFicha();
        useStore.setState({ mesaId: 'm1', meuNome: 'Aluno', fichaDono: 'Aluno', minhaFicha: { poderes: [{ nome: 'A', id: 1, efeitos: [] }] } });
        iniciarListenerFichaPropria('Aluno');
        emitir({ poderes: [a] });
    });

    it('sem edição real: adota o item e o próximo save não o apaga', async () => {
        emitir({ poderes: [a, dado] });
        expect(useStore.getState().minhaFicha.poderes.map(p => p.nome)).toEqual(['A', 'Dado']);
        await salvarFirebaseImediato();
        expect(update).not.toHaveBeenCalled();
    });
    it('com edição pendente: o save leva a edição e o item concedido', async () => {
        useStore.getState().updateFicha((f) => { f.poderes[0].nome = 'A editado'; });
        emitir({ poderes: [a, dado] });
        await salvarFirebaseImediato();
        expect(update.mock.calls[0][1].poderes.map(p => p.nome)).toEqual(['A editado', 'Dado']);
    });
});
