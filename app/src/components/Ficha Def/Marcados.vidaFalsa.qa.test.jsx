import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';

// Vida falsa sobre o próprio personagem: a tela mostra o valor falso e uma edição grava a Vida REAL
// ajustada só pela diferença digitada (nunca o número falso).
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
}));

const ficha = () => ({
    vida: { base: 1000000, atual: 800000 }, mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
    forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
});

function montar({ pct = 50, isMestre = false } = {}) {
    const state = {
        minhaFicha: ficha(), meuNome: 'Alice', isMestre, importarDaAbaStatus: vi.fn(),
        personagens: { Mestre1: { poderes: [{ id: 'p1', ativa: true }] } },
        cenario: pct === null ? {} : {
            ilusoes: {
                i1: {
                    id: 'i1', usuario: 'Mestre1', poderId: 'p1', rank: 5, sentidos: ['visao'], criadoEm: 1,
                    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
                    mapa: { v1: { id: 'v1', tipo: 'vida', quem: 'Alice', pct, cena: 'default', criadoEm: 2 } },
                },
            },
        },
    };
    state.updateFicha = vi.fn((cb) => { const nova = structuredClone(state.minhaFicha); cb(nova); state.minhaFicha = nova; });
    useStore.mockImplementation((sel) => (sel ? sel(state) : state));
    const r = render(<MarcadosPanel />);
    const campo = () => {
        const wrapper = screen.getByDisplayValue('Vida (HP)').parentElement.parentElement.parentElement;
        return wrapper.children[1].querySelector('input');
    };
    return { state, campo, atualizar: () => r.rerender(<MarcadosPanel />) };
}

// Digita como um usuário: foca, digita tecla a tecla sobre o que o campo mostrar, e sai do campo.
function digitar(campo, atualizar, texto) {
    fireEvent.focus(campo());
    for (let i = 1; i <= texto.length; i++) {
        fireEvent.change(campo(), { target: { value: texto.slice(0, i) } });
        atualizar();
    }
    fireEvent.blur(campo());
    atualizar();
}

describe('Marcados - Vida falsa sobre mim', () => {
    beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); window.alert = vi.fn(); });
    afterEach(() => cleanup());

    it('mostra o valor falso (50% de 1.000), nao o real (800)', () => {
        const { campo } = montar();
        expect(campo().value).toBe('500');
    });

    it('sem ilusao mostra a Vida real', () => {
        const { campo } = montar({ pct: null });
        expect(campo().value).toBe('800');
    });

    it('o Mestre nunca ve o valor falso', () => {
        const { campo } = montar({ isMestre: true });
        expect(campo().value).toBe('800');
    });

    it('apenas exibir nao altera a ficha', () => {
        const { state, campo, atualizar } = montar();
        fireEvent.focus(campo());
        fireEvent.blur(campo());
        atualizar();
        expect(state.minhaFicha.vida.atual).toBe(800000);
    });

    it('digitar 490 sobre os 500 falsos tira so 10 da Vida real', () => {
        const { state, campo, atualizar } = montar();
        digitar(campo, atualizar, '490');
        expect(state.minhaFicha.vida.atual).toBe(790000);
    });

    it('digitar um valor maior cura so a diferenca', () => {
        const { state, campo, atualizar } = montar();
        digitar(campo, atualizar, '600');
        expect(state.minhaFicha.vida.atual).toBe(900000);
    });

    it('apagar o campo e sair nao zera nem altera a Vida real', () => {
        const { state, campo, atualizar } = montar();
        fireEvent.focus(campo());
        fireEvent.change(campo(), { target: { value: '' } });
        atualizar();
        fireEvent.blur(campo());
        atualizar();
        expect(state.minhaFicha.vida.atual).toBe(800000);
    });

    it('Enter aplica a edicao sem precisar clicar fora', () => {
        const { state, campo, atualizar } = montar();
        campo().focus();
        fireEvent.focus(campo());
        fireEvent.change(campo(), { target: { value: '490' } });
        atualizar();
        expect(state.minhaFicha.vida.atual).toBe(800000); // ainda digitando
        fireEvent.keyDown(campo(), { key: 'Enter' });
        atualizar();
        expect(state.minhaFicha.vida.atual).toBe(790000);
        expect(campo().value).toBe('500'); // a tela segue mostrando o falso
    });

    it('sem ilusao a edicao continua gravando o numero digitado', () => {
        const { state, campo, atualizar } = montar({ pct: null });
        digitar(campo, atualizar, '490');
        expect(state.minhaFicha.vida.atual).toBe(490000);
    });
});
