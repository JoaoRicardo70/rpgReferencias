import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AcertoPanel from './AcertoPanel';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';
import { lerPendentes } from '../../services/escolhaDefesa';

// QA - caixas "Só neste golpe" no Acerto (motor e pedido de defesa reais).
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

let ficha; let state;
function montar({ alvo = true, x = 1 } = {}) {
    ficha = { iniciativa: 10, inventario: [{ id: 'a', tipo: 'arma', equipado: true, alcance: 10 }], poderes: [], passivas: [], ataquesElementais: [], ataqueConfig: {}, posicao: { x: 0, y: 0, z: 0, cenaId: 'c' } };
    state = {
        mesaId: 'm', fichaDono: 'Heroi', minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, feedCombate: [],
        personagens: { Vilao: { iniciativa: 5, isNPC: true, inventario: [], poderes: [], passivas: [], posicao: { x, y: 0, z: 0, cenaId: 'c' } } },
        alvoSelecionado: alvo ? 'pj:Vilao' : null, setAbaAtiva: vi.fn(), updateFicha: vi.fn((cb) => cb(ficha)),
        cenario: { ativa: 'c', lista: { c: { escala: 1.5 } }, zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    return render(<AcertoPanel />);
}
const caixa = (n) => screen.getByRole('checkbox', { name: n });
const rolar = () => fireEvent.click(screen.getByRole('button', { name: /ROLAR ACERTO|TENTAR ACERTAR/ }));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('Acerto - Indesviável/Imbloqueável da vez', () => {
    it('as caixas aparecem desmarcadas e marcá-las não grava nada', () => {
        montar();
        const antes = JSON.stringify(ficha);
        fireEvent.click(caixa('Indesviável'));
        fireEvent.click(caixa('Imbloqueável'));
        expect(JSON.stringify(ficha)).toBe(antes);
        expect(state.updateFicha).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it.each([['Indesviável', { evasiva: true, resistencia: false }], ['Imbloqueável', { evasiva: false, resistencia: true }]])('%s vale na rolagem contra alvo e desmarca depois', (nome, auto) => {
        montar();
        fireEvent.click(caixa(nome));
        rolar();
        expect(lerPendentes()[0].alvos[0].automatico).toEqual(auto);
        expect(caixa(nome).checked).toBe(false);
        expect(JSON.stringify(ficha)).not.toMatch(/indesviavel|imbloqueavel/);
        expect(JSON.stringify(enviarParaFeed.mock.calls)).not.toMatch(/indesvi|imbloq/i);
    });
    it('a rolagem seguinte não herda a marca', () => {
        montar();
        fireEvent.click(caixa('Indesviável'));
        rolar();
        rolar();
        expect(lerPendentes().at(-1).alvos[0].automatico).toEqual({ evasiva: false, resistencia: false });
    });
    it('rolagem livre mantém marcada', () => {
        montar({ alvo: false });
        fireEvent.click(caixa('Indesviável'));
        rolar();
        expect(enviarParaFeed).toHaveBeenCalled();
        expect(caixa('Indesviável').checked).toBe(true);
    });
    it('rolagem abortada (PvP fora de combate) mantém marcada', () => {
        const r = montar();
        state.personagens = { Vilao: { ...state.personagens.Vilao, isNPC: false, iniciativa: 0 } };
        r.rerender(<AcertoPanel />);
        fireEvent.click(caixa('Imbloqueável'));
        rolar();
        expect(window.alert).toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(caixa('Imbloqueável').checked).toBe(true);
    });
});
