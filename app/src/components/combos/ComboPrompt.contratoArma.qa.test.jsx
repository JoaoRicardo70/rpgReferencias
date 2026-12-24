import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ComboPrompt from './ComboPrompt';
import useStore from '../../stores/useStore';
import { somarBuffTemporario } from '../../core/suporte';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));
afterEach(() => cleanup());

describe('fim do combate e o contrato da Arma Espiritual', () => {
    it('o buff "até o fim do combate" que ignorava o contrato acaba: a arma comum sai da mão', () => {
        const buffs = somarBuffTemporario([], { id: 'c', nome: 'Conversao', fonte: 'X', efeitos: [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }], duracaoModo: 'combate' });
        const ficha = {
            iniciativa: 7, combate: {}, buffsTemporarios: buffs, poderes: [],
            armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true },
            inventario: [{ id: 1, tipo: 'arma', nome: 'Espada', equipado: true }],
        };
        let state = { feedCombate: [], meuNome: 'Heroi', minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), adicionarAviso: vi.fn() };
        useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
        const r = render(<ComboPrompt />);
        state = { ...state, minhaFicha: { ...ficha, iniciativa: 0 } };
        r.rerender(<ComboPrompt />);
        expect(ficha.buffsTemporarios).toHaveLength(0);
        expect(ficha.inventario[0].equipado).toBe(false);
    });
});
