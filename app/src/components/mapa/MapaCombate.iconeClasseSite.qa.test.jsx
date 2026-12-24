import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { MapaHologramaAcao } from './MapaCombate';
import { MapaFormProvider } from './MapaFormContext';
import useStore from '../../stores/useStore';

// ---------------------------------------------------------------------------
// QA — Moldura de combate do Mapa (MapaHologramaAcao). Importa o componente
// diretamente de MapaCombate.jsx (não de MapaPanel.jsx) porque MapaPanel.jsx
// importa (via AIFormContext.jsx) o pacote pdfjs-dist, que quebra em jsdom com
// "ReferenceError: DOMMatrix is not defined" — um problema de ambiente
// pré-existente e completamente alheio a este componente. useMapaForm() usa
// Context de verdade (não é um hook puro sobre useStore), então o teste
// precisa envolver o componente no MapaFormProvider real, com useStore
// mockado por baixo dele.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    zerarIniciativaGlobal: vi.fn(),
    enviarParaFeed: vi.fn(),
    uploadImagem: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
}));

function criarStat(atual, base) {
    return { atual, base, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: '1.0', mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 };
}

function criarFichaDeCombate(vidaAtual) {
    const ficha = {
        posicao: { x: 0, y: 0 },
        vida: criarStat(vidaAtual, 1000000),
        mana: criarStat(500, 100000),
        aura: criarStat(500, 100000),
        chakra: criarStat(500, 100000),
        corpo: criarStat(500, 100000),
        divisores: { vida: 1, status: 1, mana: 1, aura: 1, chakra: 1, corpo: 1 },
        // 🔥 ascensaoBase bem alto pra neutralizar o "Multiplicador de Força" (core/poder.js >
        // calcularFatorMultiplicadorForca, replicado de Ficha Def/Marcados.jsx > LinhaVital) —
        // sem isso, um "base" grande o bastante pra cruzar a fronteira de compressão TAMBÉM
        // dispara um bônus de Ascensão por overflow de Prestígio incidental (fator>1),
        // contaminando estes testes que são sobre a escala de exibição (calcVitalScale), não sobre
        // o Multiplicador de Força (esse tem sua própria suíte, Marcados.multiplicadorForcaVitais).
        ascensaoBase: 1000000,
    };
    ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].forEach(s => {
        ficha[s] = criarStat(0, 1000);
    });
    return ficha;
}

function montarMockState(overrides = {}) {
    return {
        minhaFicha: { posicao: { x: 0, y: 0 } },
        meuNome: 'Kakaroto',
        personagens: {},
        feedCombate: [],
        updateFicha: vi.fn(),
        isMestre: false,
        mesaCriador: '',
        alvoSelecionado: null,
        cenario: {},
        abaAtiva: 'aba-mapa',
        divisorPoderMesa: 1,
        ...overrides,
    };
}

function renderHolograma(mockState) {
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(mockState) : mockState));
    useStore.getState = vi.fn(() => mockState);
    return render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
}

describe('MapaHologramaAcao: ícone da classe', () => {
    afterEach(() => { cleanup(); vi.clearAllMocks(); });
    const montar = (classe, classes) => {
        const ficha = criarFichaDeCombate(500000);
        ficha.bio = { classe };
        if (classes) ficha.compendioOverrides = { classes };
        return renderHolograma(montarMockState({ minhaFicha: ficha, feedCombate: [{ tipo: 'dano', nome: 'Kakaroto', dano: 1 }] }));
    };
    const img = (c, classe) => c.querySelector(`h2 img[alt="${classe}"]`);

    it('sem edição usa o ícone do site no lugar do emoji', () => {
        const { container } = montar('saber');
        expect(img(container, 'saber').getAttribute('src')).toBe('/classes/saber.webp');
    });
    it('override vazio usa o do site; ícone próprio vence', () => {
        const a = montar('saber', { saber: { iconeUrl: '' } });
        expect(img(a.container, 'saber').getAttribute('src')).toBe('/classes/saber.webp');
        cleanup();
        const b = montar('saber', { saber: { iconeUrl: 'meu.png' } });
        expect(img(b.container, 'saber').getAttribute('src')).toBe('meu.png');
    });
    it('"desconhecido" continua sem imagem', () => {
        const { container } = montar('desconhecido');
        expect(container.querySelector('h2 img')).toBeNull();
    });
});
