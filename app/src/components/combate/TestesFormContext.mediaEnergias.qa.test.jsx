import React from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { TestesFormProvider, useTestesForm } from './TestesFormContext';
import { preparoDoTeste } from '../../core/testesFicha';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));
const wrapper = ({ children }) => <TestesFormProvider>{children}</TestesFormProvider>;
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const ficha = { mana: { base: 100 }, aura: { base: 200 }, chakra: { base: 300 }, corpo: { base: 400 } };
function montar(f) {
    useStore.setState({ minhaFicha: f, meuNome: 'Heroi', setAbaAtiva: vi.fn() });
    return renderHook(() => useTestesForm(), { wrapper }).result;
}

describe('aba Testes: Poder e Vontade', () => {
    it('o modificador mostrado e o mesmo de preparoDoTeste', () => {
        const r = montar(ficha);
        expect(r.current.getModificadorDoisDigitos('mediaEnergias')).toBe(preparoDoTeste(ficha, 'poder').mod);
    });
    it('ficha vazia: 0', () => {
        expect(montar({}).current.getModificadorDoisDigitos('mediaEnergias')).toBe(0);
    });
    it('a rolagem soma a media e o feed diz "média das energias"', () => {
        vi.spyOn(Math, 'random').mockReturnValue((10 - 0.5) / 20);
        enviarParaFeed.mockClear();
        montar(ficha).current.executarRolagem('vontade', 'Vontade', 'mediaEnergias', true);
        const e = enviarParaFeed.mock.calls[0][0];
        expect(e.total).toBe(35);
        expect(e.detalheCalc).toContain('MÉDIA DAS ENERGIAS');
        expect(e.detalheCalc).not.toContain('MEDIAENERGIAS');
    });
});
