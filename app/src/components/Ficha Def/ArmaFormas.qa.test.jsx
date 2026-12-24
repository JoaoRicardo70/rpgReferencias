import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ArmaFormas from './ArmaFormas';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

let state; let ficha; let salvar; let updateFicha;
function montar({ arma = {}, podeEditar = true, podeTrocar = true, extra = {} } = {}) {
    ficha = {
        armaEspiritual: { nome: 'Lamina', acessoArma: true, equipada: true, armaTipo: 'espada', danoBase: '1d6', ...arma },
        poderes: [], inventario: [], ataquesElementais: [], ...extra,
    };
    salvar = vi.fn(); updateFicha = vi.fn((cb) => cb(ficha));
    state = { meuNome: 'Heroi', minhaFicha: ficha, cenario: {}, updateFicha };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(<ArmaFormas ficha={ficha} updateFicha={updateFicha} salvar={salvar} podeEditar={podeEditar} podeTrocar={podeTrocar} renderAtributos={() => <span>atributos</span>} />);
}
beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const forma = (extra = {}) => ({ id: 'io', nome: 'Io-iôs', dano: '2d4', armaTipo: 'chicote', atributos: [], ...extra });
const exigeChicote = { poderes: [{ id: 'p', nome: 'Laco', ativa: true, requisitos: [{ tipo: 'armaTipo', valores: ['chicote'] }] }] };

describe('ArmaFormas', () => {
    it('jogador sem formas nem contrato não vê nada; com contrato vê o aviso sem caixa', () => {
        expect(montar({ podeEditar: false }).container.innerHTML).toBe('');
        cleanup();
        const r = montar({ podeEditar: false, arma: { contrato: true } });
        expect(r.container.textContent).toContain('não pode empunhar outra arma');
        expect(r.container.querySelector('input[type=checkbox]')).toBeNull();
    });
    it('jogador só troca a forma; travado não troca', () => {
        const r = montar({ podeEditar: false, podeTrocar: false, arma: { formasArma: [forma()] } });
        expect(r.container.querySelector('select').disabled).toBe(true);
        expect(r.queryByText('+ Forma de combate')).toBeNull();
        expect(r.queryByLabelText(/Apagar a forma/)).toBeNull();
    });
    it('cria até o limite e avisa dano inválido', () => {
        const r = montar();
        fireEvent.click(r.getByText('+ Forma de combate'));
        expect(ficha.armaEspiritual.formasArma).toHaveLength(1);
        expect(salvar).toHaveBeenCalled();
        cleanup();
        const cheio = montar({ arma: { formasArma: Array.from({ length: 8 }, (_, i) => forma({ id: `f${i}`, dano: i ? '2d4' : 'abc' })) } });
        expect(cheio.queryByText('+ Forma de combate')).toBeNull();
        expect(cheio.container.textContent).toContain('não é um dado válido');
    });
    it('ligar o contrato guarda a arma comum e avisa', () => {
        const r = montar({ extra: { inventario: [{ id: 1, tipo: 'arma', nome: 'Espada', equipado: true }] } });
        fireEvent.click(r.container.querySelector('input[type=checkbox]'));
        expect(ficha.armaEspiritual.contrato).toBe(true);
        expect(ficha.inventario[0].equipado).toBe(false);
        expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Espada'));
        expect(salvar).toHaveBeenCalled();
    });
    it('desligar o contrato apaga o campo', () => {
        const r = montar({ arma: { contrato: true } });
        fireEvent.click(r.container.querySelector('input[type=checkbox]'));
        expect('contrato' in ficha.armaEspiritual).toBe(false);
    });
    it('mudar o tipo da forma em uso desliga quem dependia do tipo antigo', () => {
        const r = montar({ arma: { formasArma: [forma()], formaArmaId: 'io' }, extra: structuredClone(exigeChicote) });
        fireEvent.change(r.getByLabelText('Tipo de arma'), { target: { value: 'arco' } });
        expect(ficha.poderes[0].ativa).toBe(false);
    });
    it('apagar a forma em uso limpa formaArmaId', () => {
        const r = montar({ arma: { formasArma: [forma()], formaArmaId: 'io' } });
        fireEvent.click(r.getByLabelText('Apagar a forma Io-iôs'));
        expect(ficha.armaEspiritual.formasArma).toEqual([]);
        expect('formaArmaId' in ficha.armaEspiritual).toBe(false);
    });
    it('apagar a forma em uso desliga quem exigia o tipo dela', () => {
        const r = montar({ arma: { formasArma: [forma()], formaArmaId: 'io' }, extra: structuredClone(exigeChicote) });
        fireEvent.click(r.getByLabelText('Apagar a forma Io-iôs'));
        expect(ficha.poderes[0].ativa).toBe(false);
    });
});
