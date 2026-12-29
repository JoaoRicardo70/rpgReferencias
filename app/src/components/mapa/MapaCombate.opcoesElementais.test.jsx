import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaMagiasElementais } from './MapaCombate';
import { ElementosFormProvider } from '../arsenal/ElementosFormContext';
import useStore from '../../stores/useStore';

// Técnicas Elementais no atalho do Mapa: ⚙️ abre Energia da combustão e "conjurar como Poder" (+ %), gravados na própria técnica.

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', () => ({ calcularDano: vi.fn(() => ({ dano: 10, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
}));

let mockState;
function montar({ conjura = false, magias }) {
    mockState = {
        minhaFicha: { combate: conjura ? { conjuraComoPoder: true } : {}, ataquesElementais: magias },
        meuNome: 'Heroi', isMestre: true, personagens: {},
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-mapa', feedCombate: [], alvoSelecionado: null,
        elemEditandoId: null, setElemEditandoId: vi.fn(),
        pastasFechadasMapaTecnicas: {},
        setPastasFechadasMapaTecnicas: vi.fn(),
    };
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(mockState) : mockState));
    useStore.getState = () => mockState;
    return render(<ElementosFormProvider><MapaMagiasElementais /></ElementosFormProvider>);
}

const rajada = (extra = {}) => ({ id: 1, nome: 'Rajada', elemento: 'Fogo', equipado: true, custoValor: 10, custoValorMax: 30, energiaCombustao: 'mana', ...extra });
const botoesOpcoes = (c) => [...c.querySelectorAll('.mapa-tecnica-opcoes')];

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('Técnicas Elementais - opções no atalho do Mapa', () => {
    it('só as técnicas memorizadas e ofensivas ganham o ⚙️', () => {
        const { container } = montar({ magias: [rajada(), rajada({ id: 2, nome: 'Fraca', equipado: false }), rajada({ id: 3, nome: 'Barreira', tipoMecanica: 'suporte' })] });
        expect(botoesOpcoes(container)).toHaveLength(1);
    });

    it('trocar a energia grava na técnica (mesmo campo da aba Ataque)', () => {
        const magias = [rajada()];
        const { container, getByLabelText } = montar({ magias });
        fireEvent.click(botoesOpcoes(container)[0]);
        fireEvent.change(getByLabelText(/Energia da combustão/), { target: { value: 'aura' } });
        // ⇄ Fogo é técnica de elemento: flexível. A escolha vai para energiaEscolhida e a marca 'flexivel' fica (core/energiaTecnica.js).
        expect(magias[0].energiaCombustao).toBe('flexivel');
        expect(magias[0].energiaEscolhida).toBe('aura');
    });

    it('conjurar como Poder só aparece com a capacidade liberada e liga/desliga na técnica', () => {
        const magias = [rajada()];
        const sem = montar({ magias });
        fireEvent.click(botoesOpcoes(sem.container)[0]);
        expect(sem.queryByText(/Conjurar como Poder/)).toBeNull();
        cleanup();

        const com = montar({ conjura: true, magias });
        fireEvent.click(botoesOpcoes(com.container)[0]);
        fireEvent.click(com.getByLabelText(/Conjurar como Poder/));
        expect(magias[0].comoPoder).toBe(true);
    });

    it('técnica vetada (semComoPoder) não oferece conjurar como Poder', () => {
        const { container, queryByText } = montar({ conjura: true, magias: [rajada({ semComoPoder: true })] });
        fireEvent.click(botoesOpcoes(container)[0]);
        expect(queryByText(/Conjurar como Poder/)).toBeNull();
    });

    it('o ⚙️ de novo ou Fechar esconde as opções', () => {
        const { container, queryByLabelText, getByText } = montar({ magias: [rajada()] });
        fireEvent.click(botoesOpcoes(container)[0]);
        expect(queryByLabelText(/Energia da combustão/)).toBeTruthy();
        fireEvent.click(getByText('Fechar'));
        expect(queryByLabelText(/Energia da combustão/)).toBeNull();
    });
});
