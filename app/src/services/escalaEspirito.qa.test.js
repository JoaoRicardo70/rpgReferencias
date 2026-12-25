import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('firebase/database', async (importOriginal) => ({
    ...(await importOriginal()),
    ref: vi.fn((db, caminho) => caminho),
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    runTransaction: vi.fn(() => Promise.resolve()),
}));
vi.mock('./firebase-config', () => ({ db: {}, auth: {}, app: {}, storage: {} }));
vi.mock('./firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn() }));

import { set, remove } from 'firebase/database';
import useStore from '../stores/useStore';
import { invocarCopias } from './invocacao';
import { planejarUsoSuporte } from './suporte';

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ forca: vital(100), vida: vital(1e9, 1e6), mana: vital(1000, 10), aura: vital(1000, 10), chakra: vital(1000, 10), corpo: vital(500, 10), poderes: [], inventario: [], ataquesElementais: [], bio: {}, combate: {}, ...extra });

beforeEach(() => vi.clearAllMocks());

describe('invocarCopias com quem', () => {
    const anterior = { invocacao: { dono: 'Heroi', fonte: { id: 1 } } };
    const poder = { id: 1, nome: 'Chamado' };

    it('NPC fora da mesa: erro e não dispensa a anterior', async () => {
        useStore.setState({ mesaId: 'm', personagens: { 'Espirito de Heroi': anterior }, cenario: {} });
        const r = await invocarCopias({ dono: 'Heroi', fichaDono: ficha(), poder, invoca: { quem: 'Sumido' } });
        expect(r.erro).toContain('Sumido');
        expect(remove).not.toHaveBeenCalled();
        expect(set).not.toHaveBeenCalled();
    });
    it('grava um espírito com a ficha do NPC, vida cheia, NPC intacto', async () => {
        const npc = ficha({ isNPC: true, forca: vital(999), vida: vital(2000, 5) });
        const antes = JSON.parse(JSON.stringify(npc));
        useStore.setState({ mesaId: 'm', personagens: { Espirito: npc }, cenario: {} });
        const r = await invocarCopias({ dono: 'Heroi', fichaDono: ficha(), poder, invoca: { quem: 'Espirito', quantidade: 4, nome: 'Espirito' } });
        expect(r.nomes).toEqual(['Espirito de Heroi']);
        expect(set).toHaveBeenCalledTimes(1);
        const gravada = set.mock.calls[0][1];
        expect(gravada.forca.base).toBe(999);
        expect(gravada.vida.atual).toBeGreaterThan(5);
        expect(npc).toEqual(antes);
    });
    it('reinvocar mantém o nome sem número', async () => {
        useStore.setState({ mesaId: 'm', personagens: { Espirito: ficha({ isNPC: true }), 'Espirito de Heroi': anterior }, cenario: {} });
        const r = await invocarCopias({ dono: 'Heroi', fichaDono: ficha(), poder, invoca: { quem: 'Espirito' } });
        expect(remove).toHaveBeenCalledTimes(1);
        expect(r.nomes).toEqual(['Espirito de Heroi']);
    });
});

describe('planejarUsoSuporte com escala', () => {
    it('usa o contador de QUEM USA, não o do alvo', () => {
        const item = { id: 'i', nome: 'Cura', suporte: { cura: { fixo: 10, escala: { contadorId: 'c', perc: 100 } }, alvos: 'ambos', acao: 'nenhuma' } };
        const fichas = {
            Heroi: ficha({ contadores: [{ id: 'c', nome: 'N', valor: 2 }] }),
            Aliado: ficha({ contadores: [{ id: 'c', nome: 'N', valor: 9 }] }),
        };
        const p = planejarUsoSuporte({ item, meuNome: 'Heroi', fichas, aliados: ['Aliado'] });
        expect(p.receptores.map(r => [r.nome, r.cura.total])).toEqual([['Heroi', 30], ['Aliado', 30]]);
    });
});
