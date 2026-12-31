import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { ESCALA_PODER_CALCULADO } from '../../core/poder.js';

// ---------------------------------------------------------------------------
// QA — Poderes do Grimório (ficha.poderes) e o Poder do Scouter.
//
// Regra atual: multiplicador de Status/Vida/Energia/Dano (mFormas incluído) de um
// Poder do Grimório vale como Poder direto do MESMO tipo (core/poder.js >
// getPoderDiretoMultiplier), aplicado depois da injeção de Ascensão. Ele NÃO entra
// em getBuffs, então não move glob.finalF, Ascensão/Prestígio nem o máximo de vida.
//
// O campo ESTÁTICO ficha.<attr>.mFormas (escrito por fora do Grimório, ex.: pela aba
// Status) continua contando no Scouter por glob.finalF.
//
// A validação é feita renderizando o MarcadosPanel real e lendo a leitura auxiliar
// em notação científica do Scouter.
//
// 🔽 ESCALA (core/poder.js): as leituras esperadas derivam de ESCALA_PODER_CALCULADO
// via exibirPoder(), em vez de números mágicos.
// ---------------------------------------------------------------------------
function escalarPoder(valorBruto) {
    return Math.floor(valorBruto / ESCALA_PODER_CALCULADO);
}
function exibirPoder(valorBruto) {
    return Number(Number(escalarPoder(valorBruto)).toExponential(2));
}

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
}));

// Ficha minimalista com todas as 6 categorias (vida/mana/aura/chakra/corpo/
// status) zeradas por padrão. Bases mantidas bem abaixo dos divisores de
// prestígio de cada categoria (vida: 1e6, status: 1e3 por atributo médio)
// para garantir prestígio = 0 em todas elas — isso mantém a Ascensão Geral
// Efetiva presa em 1 (ascensaoBase=1 * multiplicadorForcaAscensao=1, sem
// overflow), o que isola a variável sob teste (glob.finalF, via mFormas) do
// resto da fórmula do Scouter (poderComAscensao).
function fichaMinimaScouter(overrides = {}) {
    return {
        vida: { base: 0 },
        mana: { base: 0 },
        aura: { base: 0 },
        chakra: { base: 0 },
        corpo: { base: 0 },
        forca: { base: 0 },
        destreza: { base: 0 },
        inteligencia: { base: 0 },
        sabedoria: { base: 0 },
        energiaEsp: { base: 0 },
        carisma: { base: 0 },
        stamina: { base: 0 },
        constituicao: { base: 0 },
        divisores: {},
        bio: {},
        estetica: {},
        labels: {},
        poderes: [],
        inventario: [],
        seresSelados: [],
        ...overrides,
    };
}

// Poder_Base = (vida*10)/6 = (600.000.000*10)/6 = 1.000.000.000, amortecido (^0,9) ≈
// 125.892.541,18, multiplicadorAscensao = 1.1^1 = 1.1 (ascensaoBase padrão, sem overflow —
// ver divisores.vida MINÚSCULO nas fichas que usam esse valor). poderMultiplicado (finalF=1)
// ≈ 138.481.795,30, injeção suave ×(1+1) -> poderComAscensao ≈ 276.963.590,59
// (PODER_COM_ASCENSAO_BASE, valor EXATO conferido em Node). Cada cenário deriva sua leitura
// esperada desse valor (multiplicado pelo finalF quando aplicável) via exibirPoder().
// 🔽 vida/forca bumped em sessões sucessivas (600 -> 6.000.000 -> 600.000.000, acompanhando
// os aumentos de ESCALA_PODER_CALCULADO) pra manter dígitos suficientes depois da divisão.
const PODER_COM_ASCENSAO_BASE = 276963590.5947169;

// Mock de useStore que gera uma NOVA referência de ficha a cada updateFicha,
// espelhando o Immer real — necessário para que o useMemo do Scouter
// recalcule em um re-render normal via `rerender()`.
function montarMockUseStoreReativo(fichaInicial) {
    const mockState = {
        minhaFicha: fichaInicial,
        updateFicha: null,
        meuNome: 'Testador',
        importarDaAbaStatus: vi.fn(),
    };
    mockState.updateFicha = vi.fn((callback) => {
        const nova = { ...mockState.minhaFicha };
        callback(nova);
        mockState.minhaFicha = nova;
    });
    useStore.mockImplementation((selector) => (selector ? selector(mockState) : mockState));
    return mockState;
}

// Localiza o span da leitura auxiliar em notação científica do Scouter
// (ex: "1.10E4") — único texto do componente que casa com esse padrão.
function lerPoderGlobalExibido() {
    const span = screen.getByText((_, el) => el?.tagName === 'SPAN' && /^-?\d+(\.\d+)?E-?\d+$/.test(el.textContent || ''));
    return Number(span.textContent);
}

describe('MarcadosPanel — Grimório (poderes[]) com mformas num eixo move o Scouter como Poder direto', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.confirm = vi.fn(() => true);
        window.alert = vi.fn();
    });

    afterEach(() => {
        cleanup();
    });

    // 🔥 divisores.vida MINÚSCULO: vida=600.000.000 sozinha já é grande o bastante pra gerar
    // overflow real de Prestígio, que contaminaria ascensaoGeralEfetiva além do ascensaoBase=1
    // puro (ver mesmo mecanismo documentado em Marcados.divisorPoderGM.test.jsx). O divisor
    // minúsculo (1e-12) neutraliza esse overflow, preservando PODER_COM_ASCENSAO_BASE exato.
    // glob.finalF fica em 1 nos dois estados; ligado, o mformas 2 vale como Poder direto x2:
    // leitura = 276.963.590,59 x 2 = 553.927.181,19.
    it('ativar uma Forma via poderes[] com efeito atributo:"vida"/propriedade:"mformas" multiplica a leitura do Scouter por 2 (Poder direto)', () => {
        const ficha = fichaMinimaScouter({
            vida: { base: 600000000 },
            divisores: { vida: 0.000000000001 },
            poderes: [{ nome: 'Forma Vital', ativa: false, efeitos: [{ atributo: 'vida', propriedade: 'mformas', valor: 2 }] }],
        });
        const mockState = montarMockUseStoreReativo(ficha);

        const { rerender } = render(<MarcadosPanel />);
        const valorDesligado = lerPoderGlobalExibido();
        expect(valorDesligado).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE));

        mockState.updateFicha((f) => { f.poderes[0].ativa = true; });
        rerender(<MarcadosPanel />);
        const valorLigado = lerPoderGlobalExibido();
        expect(valorLigado).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE * 2));
        expect(valorLigado).toBeGreaterThan(valorDesligado);

        mockState.updateFicha((f) => { f.poderes[0].ativa = false; });
        rerender(<MarcadosPanel />);
        const valorRevertido = lerPoderGlobalExibido();
        expect(valorRevertido).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE));
    });
});

describe('MarcadosPanel — cobertura multi-eixo: o Poder direto vale para qualquer eixo, não só "vida" (eixo status, âncora "forca")', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.confirm = vi.fn(() => true);
        window.alert = vi.fn();
    });

    afterEach(() => {
        cleanup();
    });

    // getEfetivoMFormas(ficha, 'status') usa a âncora 'forca' (anchor =
    // k==='status' ? 'forca' : k). Poder_Base = (statusEfetivo*100)/6, com
    // statusEfetivo = somaStatus/8 e apenas forca.base=480.000.000 setado (demais 7
    // atributos físicos = 0): statusEfetivo = 480.000.000/8 = 60.000.000 => Poder_Base =
    // (60.000.000*100)/6 = 1.000.000.000 (mesmo Poder_Base do teste do eixo vida acima, logo
    // mesmo baseline PODER_COM_ASCENSAO_BASE — ver comentário no describe acima). Verificado
    // que, ao contrário do eixo vida, este cenário não precisa de divisores.status
    // neutralizador (conferido rodando a fórmula real em Node).
    it('ativar uma Forma via poderes[] com efeito atributo:"forca"/propriedade:"mformas" multiplica a leitura por 2 (eixo status, Poder direto)', () => {
        const ficha = fichaMinimaScouter({
            forca: { base: 480000000 },
            poderes: [{ nome: 'Forma de Combate', ativa: false, efeitos: [{ atributo: 'forca', propriedade: 'mformas', valor: 2 }] }],
        });
        const mockState = montarMockUseStoreReativo(ficha);

        const { rerender } = render(<MarcadosPanel />);
        const valorDesligado = lerPoderGlobalExibido();
        expect(valorDesligado).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE));

        mockState.updateFicha((f) => { f.poderes[0].ativa = true; });
        rerender(<MarcadosPanel />);
        const valorLigado = lerPoderGlobalExibido();
        expect(valorLigado).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE * 2));
        expect(valorLigado).toBeGreaterThan(valorDesligado);

        mockState.updateFicha((f) => { f.poderes[0].ativa = false; });
        rerender(<MarcadosPanel />);
        const valorRevertido = lerPoderGlobalExibido();
        expect(valorRevertido).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE));
    });
});

describe('MarcadosPanel — campo ESTÁTICO ficha.<attr>.mFormas (fora do Grimório) continua contando no Scouter', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.confirm = vi.fn(() => true);
        window.alert = vi.fn();
    });

    afterEach(() => {
        cleanup();
    });

    // Rota A (campo estático, ex.: escrito pela aba Status): ficha.forca.mFormas
    // = 3, sem buffs de poderes[] -> v=3 -> getEfetivoMFormas retorna v=3
    // diretamente -> glob.finalF = 1+(3-1) = 3. Isso multiplica o poderMultiplicado
    // (não o poderComAscensao final diretamente) por 3, então a leitura esperada é
    // PODER_COM_ASCENSAO_BASE*3 (a injeção de Ascensão continua a mesma nos dois casos).
    //
    // Rota B (mformas 3 de um Poder ativo): Poder direto x3, depois da injeção de Ascensão;
    // como a injeção aqui é x(1+1) linear sobre o mesmo valor, também dá BASE*3.
    // As duas juntas: finalF 3 x Poder direto 3 = BASE*9.
    it('campo estático mFormas=3 (finalF) e mformas 3 de poderes[] (Poder direto) dão x3 cada e x9 juntos', () => {
        const fichaEstatica = fichaMinimaScouter({
            vida: { base: 600000000 },
            divisores: { vida: 0.000000000001 },
            forca: { base: 0, mFormas: 3 },
        });
        montarMockUseStoreReativo(fichaEstatica);
        const { unmount } = render(<MarcadosPanel />);
        const leituraEstatica = lerPoderGlobalExibido();
        unmount();

        const fichaBuff = fichaMinimaScouter({
            vida: { base: 600000000 },
            divisores: { vida: 0.000000000001 },
            forca: { base: 0 },
            poderes: [{ nome: 'Forma de Combate III', ativa: true, efeitos: [{ atributo: 'forca', propriedade: 'mformas', valor: 3 }] }],
        });
        montarMockUseStoreReativo(fichaBuff);
        render(<MarcadosPanel />);
        const leituraBuff = lerPoderGlobalExibido();
        cleanup();

        montarMockUseStoreReativo({ ...fichaBuff, forca: { base: 0, mFormas: 3 } });
        render(<MarcadosPanel />);
        const leituraJuntas = lerPoderGlobalExibido();

        expect(leituraEstatica).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE * 3));
        expect(leituraBuff).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE * 3));
        expect(leituraJuntas).toBe(exibirPoder(PODER_COM_ASCENSAO_BASE * 9));
    });
});

describe('MarcadosPanel — Grimório (poderes[]) não infla o Poder INDIRETAMENTE via Ascensão/Prestígio (só o Poder direto)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.confirm = vi.fn(() => true);
        window.alert = vi.fn();
    });

    afterEach(() => {
        cleanup();
    });

    // As fichas de "gargalo único" acima (fichaMinimaScouter, com 5 das 6 categorias
    // zeradas) não conseguem expor um vazamento pela Ascensão: como Math.min(...) entre
    // as 6 categorias já trava nivelCompletos em 0 (as 5 categorias zeradas nunca sobem),
    // um bônus de mFormas isolado em "vida" nunca muda o mínimo. Aqui, TODAS as 6
    // categorias têm overflow de Prestígio > 0, com "vida" deliberadamente MENOR que as
    // outras 5 (o gargalo real) — só assim um bônus de mFormas em "vida" vindo do
    // Grimório teria como empurrar o mínimo para cima, se ainda vazasse pela Ascensão.
    //
    // vida=1e8 -> prestígio bruto=100 -> bonusAscensao=floor(100/100)=1 (o gargalo).
    // mana/aura/chakra/corpo=5e9 -> prestígio bruto=500 -> bonusAscensao=5 cada.
    // forca..constituicao=500000 (média) -> prestígio bruto(status)=500 -> bonusAscensao=5.
    // Como nivelCompletos usa a MÉDIA das 6 categorias (ver core/poder.js, "🔥ãCORREÇÃO"),
    // o valor exato não importa aqui — o que este teste comprova é que ativar/desativar o
    // efeito de mFormas em "vida" NÃO muda a leitura, comparando o resultado antes/depois
    // (sem depender de nenhum número mágico).
    function fichaComGargaloDeVida(overrides = {}) {
        return {
            vida: { base: 100000000 },
            mana: { base: 5000000000 },
            aura: { base: 5000000000 },
            chakra: { base: 5000000000 },
            corpo: { base: 5000000000 },
            forca: { base: 500000 },
            destreza: { base: 500000 },
            inteligencia: { base: 500000 },
            sabedoria: { base: 500000 },
            energiaEsp: { base: 500000 },
            carisma: { base: 500000 },
            stamina: { base: 500000 },
            constituicao: { base: 500000 },
            divisores: {},
            bio: {},
            estetica: {},
            labels: {},
            poderes: [],
            inventario: [],
            seresSelados: [],
            ...overrides,
        };
    }

    // Se o mformas de vida de um Poder vazasse pra Ascensão, a leitura mudaria por outro fator
    // além do x60 do Poder direto. A referência é a mesma ficha com o efeito escrito como
    // poder_direto mformas 60 (que nunca entra em getBuffs): as leituras têm de ser idênticas.

    it('efeito de poderes[] com atributo:"vida"/propriedade:"mformas" não altera a Ascensão/Prestígio (só multiplica x60 como Poder direto), mesmo quando "vida" é o gargalo do mínimo entre as 6 categorias', () => {
        const ficha = fichaComGargaloDeVida({
            poderes: [{ nome: 'Forma Vital Extrema', ativa: false, efeitos: [{ atributo: 'vida', propriedade: 'mformas', valor: 60 }] }],
        });
        const mockState = montarMockUseStoreReativo(ficha);

        const { rerender } = render(<MarcadosPanel />);
        const valorDesligado = lerPoderGlobalExibido();

        mockState.updateFicha((f) => { f.poderes[0].ativa = true; });
        rerender(<MarcadosPanel />);
        const valorLigado = lerPoderGlobalExibido();

        // 3 algarismos significativos na leitura: a razão pode fugir de 60 em no máximo ~1%.
        expect(Math.abs(valorLigado / valorDesligado - 60)).toBeLessThan(0.6);

        mockState.updateFicha((f) => { f.poderes[0].ativa = false; });
        rerender(<MarcadosPanel />);
        const valorRevertido = lerPoderGlobalExibido();
        expect(valorRevertido).toBe(valorDesligado);

        cleanup();
        montarMockUseStoreReativo(fichaComGargaloDeVida({
            poderes: [{ nome: 'Direto', ativa: true, efeitos: [{ atributo: 'poder_direto', propriedade: 'mformas', valor: 60 }] }],
        }));
        render(<MarcadosPanel />);
        expect(lerPoderGlobalExibido()).toBe(valorLigado);
    });
});
