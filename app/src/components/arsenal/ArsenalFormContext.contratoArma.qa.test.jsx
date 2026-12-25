import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ArsenalFormProvider, useArsenalForm } from './ArsenalFormContext';
import { RelicarioProvider, useRelicario } from '../Ficha Def/RelicarioPanel';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), uploadImagem: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));

let state; let probe;
function ProbeArsenal() { probe = useArsenalForm(); return null; }
function ProbeRelicario() { probe = useRelicario(); return null; }
const telas = [
    ['Arsenal', () => <ArsenalFormProvider><ProbeArsenal /></ArsenalFormProvider>, (id) => probe.toggleEquiparItem(id)],
    ['Relicário', () => <RelicarioProvider><ProbeRelicario /></RelicarioProvider>, (id) => probe.toggleEquiparById(id)],
];
function montar(tela, inventario, poderes = []) {
    state = {
        minhaFicha: { inventario, poderes, armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true, passivas: [], runas: [], formas: [], formasVerdadeiras: [] } },
        meuNome: 'Heroi', isMestre: true, personagens: {}, cenario: {},
        updateFicha: vi.fn((cb) => cb(state.minhaFicha)),
        itemEditandoId: null, setItemEditandoId: vi.fn(), efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(tela());
    vi.mocked(salvarFichaSilencioso).mockClear();
}
const item = (tipo, extra = {}) => ({ id: 1, tipo, nome: 'Item', equipado: false, ...extra });
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe.each(telas)('%s: contrato da Arma Espiritual', (_, tela, equipar) => {
    it('recusa arma comum com aviso, sem salvar', () => {
        montar(tela, [item('arma')]);
        act(() => { equipar(1); });
        expect(state.minhaFicha.inventario[0].equipado).toBe(false);
        expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('contrato com Lamina'));
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('deixa equipar armadura', () => {
        montar(tela, [item('armadura')]);
        act(() => { equipar(1); });
        expect(state.minhaFicha.inventario[0].equipado).toBe(true);
    });
    it('deixa desequipar arma que já estava na mão', () => {
        montar(tela, [item('arma', { equipado: true })]);
        act(() => { equipar(1); });
        expect(state.minhaFicha.inventario[0].equipado).toBe(false);
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('com o contrato ignorado equipa normalmente', () => {
        montar(tela, [item('arma')], [{ id: 'c', nome: 'Conversao', ativa: true, efeitos: [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }] }]);
        act(() => { equipar(1); });
        expect(state.minhaFicha.inventario[0].equipado).toBe(true);
    });
});
