import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import useMinhaVidaFalsa from '../shared/useVidaFalsa';
import { PAGINAS_FICHA } from '../../core/navegacao';
import { TINTA_GRIMORIO, variaveisDoGrimorio, calcularCoresCarta } from '../../core/aparenciaGrimorio';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';

vi.mock('../../stores/useStore');
vi.mock('../shared/useVidaFalsa', () => ({ default: vi.fn(() => null) }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));

// Páginas 3-6 e 8 têm testes próprios; aqui só interessa a moldura do livro em volta delas.
vi.mock('./RelicarioPanel', () => ({ default: () => null }));
vi.mock('./ClassificacaoPanel', () => ({ default: () => null }));
vi.mock('./PactosPanel', () => ({ default: () => null }));
vi.mock('./CombateFichaPanel', () => ({ default: () => null }));
vi.mock('./AjustesPanel', () => ({ default: () => null }));

const AVATAR = 'data:image/png;base64,AA==';

function montar({ estetica = {}, avatar = { base: AVATAR }, bio = { classe: '' }, extra = {} } = {}) {
    const ficha = {
        mana: { base: 100000000 }, aura: { base: 100000000 }, chakra: { base: 100000000 }, corpo: { base: 100000000 },
        vida: { base: 100000000 }, divisores: {}, bio, estetica, labels: {}, avatar, ...extra,
    };
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: false, personagens: {},
        divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(), efeitosTempArsenal: [], efeitosTempPassivosArsenal: [],
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return { ficha, state, ...render(<MarcadosPanel />) };
}
const grimorio = () => { document.body.className = 'theme-grimorio'; };
const q = (c, s) => c.querySelector(s);
const retratos = () => screen.queryAllByAltText('Avatar');
const botoes = () => within(screen.getByRole('navigation', { name: 'Sumário da ficha' })).getAllByRole('button');
const numero = (t) => Number(t.replace(/\./g, '').replace(',', '.'));

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); useMinhaVidaFalsa.mockReturnValue(null); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.className = ''; });

describe('fora do Grimório', () => {
    it('usa o mesmo layout (Sumário | página | carta), mas sem os adornos do livro', () => {
        document.body.className = 'theme-cyber';
        const { container } = montar();
        expect(q(container, '.grim-ficha-layout.ficha-layout-tema')).toBeTruthy();
        for (const s of ['.grim-cabecalho-livro', '.grim-livro-estrelas', '.grim-livro-losango', '.ficha-grimorio']) {
            expect(q(container, s)).toBeNull();
        }
        expect(retratos()).toHaveLength(1);
        expect(q(container, '.grim-ficha-carta img[alt="Avatar"]')).toBeTruthy();
        expect(screen.queryByText(/Próxima ⮞/)).toBeNull();
        expect(q(container, '.grim-numero-pagina').textContent).toBe('— I —');
        expect(q(container, '.ficha-diario').style.getPropertyValue('--carta-metal')).toBe('');
        fireEvent.click(screen.getByText('🎨 Estilo'));
        expect(q(container, '.ficha-modal-dica').textContent).not.toContain('Grimório');
    });
});

describe('layout do Grimório', () => {
    it('tem as três colunas na ordem, com a página no centro', () => {
        grimorio();
        const { container } = montar();
        const filhos = [...q(container, '.grim-ficha-layout').children];
        expect(filhos.map(e => [e.tagName, e.className])).toEqual([
            ['DIV', 'grim-ficha-esquerda'], ['DIV', 'grim-ficha-centro'], ['ASIDE', 'grim-ficha-lado']]);
        // Coluna da esquerda: Sumário e, embaixo, o painel Aparência começando recolhido.
        expect(q(filhos[0], 'nav.grim-sumario-ficha')).toBeTruthy();
        const aparencia = within(filhos[0]).getByRole('button', { name: /Aparência/ });
        expect(aparencia.getAttribute('aria-expanded')).toBe('false');
        expect(q(filhos[1], '.ficha-diario.ficha-grimorio')).toBeTruthy();
        expect(screen.queryByText(/Próxima ⮞/)).toBeNull();
        expect(screen.queryByText(/⮜ Anterior/)).toBeNull();
    });
    it('retrato aparece uma única vez, na coluna da carta, em qualquer página', () => {
        grimorio();
        const { container } = montar();
        const conferir = () => {
            expect(retratos()).toHaveLength(1);
            expect(retratos()[0].closest('.grim-ficha-lado')).toBeTruthy();
            expect(q(container, '.avatar-coluna')).toBeNull();
        };
        conferir();
        fireEvent.click(botoes()[6]);
        conferir();
    });
    it.each([[{}], [{ base: '' }], [undefined]])('sem avatar (%j): nenhum retrato e o envio de foto fica na coluna', (avatar) => {
        grimorio();
        const { container } = montar({ avatar: avatar ?? null });
        expect(retratos()).toHaveLength(0);
        const aside = q(container, '.grim-ficha-lado');
        expect(within(aside).getByText(/Colar Fotografia/)).toBeTruthy();
        expect(screen.getAllByText(/Colar Fotografia/)).toHaveLength(1);
    });
    it('cabeçalho, número de página, adornos e aria-current acompanham as 8 páginas', () => {
        grimorio();
        const { container } = montar({ bio: { classe: '', apelido: 'Kael' } });
        expect(botoes()).toHaveLength(8);
        PAGINAS_FICHA.forEach((p, i) => {
            fireEvent.click(botoes()[i]);
            const spans = q(container, '.grim-cabecalho-livro').querySelectorAll('span');
            expect(spans[0].textContent).toBe('Grimório de Kael');
            expect(spans[1].textContent).toBe(`${p.numeral} · ${p.nome}`);
            expect(q(container, '.grim-numero-pagina').textContent).toBe(`— ${p.numeral} —`);
            expect(botoes().filter(b => b.getAttribute('aria-current') === 'page')).toEqual([botoes()[i]]);
        });
        expect(q(container, '.grim-livro-estrelas').textContent).toBe('★★★★★');
        expect(q(container, '.grim-livro-losango')).toBeTruthy();
    });
    it.each([undefined, ''])('apelido %j cai no nome do personagem', (apelido) => {
        grimorio();
        const { container } = montar({ bio: { apelido } });
        expect(q(container, '.grim-cabecalho-livro').textContent).toContain('Grimório de Testador');
    });
    it('dica aparece no modal de Estilo', () => {
        grimorio();
        const { container } = montar();
        expect(q(container, '.ficha-modal-dica')).toBeNull();
        fireEvent.click(screen.getByText('🎨 Estilo'));
        expect(q(container, '.ficha-modal-dica').textContent).toContain('Grimório');
    });
    it('acompanha a troca de estilo com a ficha aberta, ida e volta, mantendo a página', async () => {
        document.body.className = 'theme-cyber';
        const { container } = montar();
        await act(async () => { grimorio(); });
        expect(q(container, '.grim-ficha-layout')).toBeTruthy();
        expect(q(container, '.ficha-layout-tema')).toBeNull();
        fireEvent.click(botoes()[6]);
        await act(async () => { document.body.className = 'theme-cyber'; });
        expect(q(container, '.ficha-layout-tema')).toBeTruthy();
        expect(q(container, '.ficha-grimorio')).toBeNull();
        expect(botoes()[6].getAttribute('aria-current')).toBe('page');
    });
});

describe('cores da carta na página', () => {
    const vars = (estetica) => {
        grimorio();
        const { container } = montar({ estetica });
        const s = q(container, '.ficha-grimorio').style;
        return ['--carta-metal', '--carta-painel', '--carta-estrela'].map(n => s.getPropertyValue(n));
    };
    it('sem escolha: painel segue a energia', () => {
        const c = calcularCoresCarta(undefined);
        expect(vars({})).toEqual([c.metalMeio, 'var(--grim-energia)', c.corEstrela]);
    });
    it('moldura própria: painel usa a cor escolhida', () => {
        const carta = { moldura: 'propria', corPropria: '#118833', metal: 'ouro', estrelas: 'brancas' };
        const c = calcularCoresCarta(carta);
        expect(vars({ carta })).toEqual([c.metalMeio, '#118833', c.corEstrela]);
    });
    it.each([['lixo'], [{ moldura: 'propria', corPropria: 'red;}' }], [{ moldura: 'x', metal: 'y' }]])('carta malformada %j não quebra', (carta) => {
        const [metal, painel, estrela] = vars({ carta });
        expect(metal).toMatch(/^#[0-9a-f]{6}$/i);
        expect(painel).toMatch(/^(#[0-9a-f]{6}|var\(--grim-energia\))$/i);
        expect(estrela).toMatch(/^#[0-9a-f]{6}$/i);
    });
});

describe('coluna da carta: Poder e vitais', () => {
    const vitais = (c) => [...c.querySelectorAll('.grim-vital [role="meter"]')];
    // Na página I o Poder e os vitais já aparecem completos; o resumo da coluna só entra nas outras páginas.
    const irParaPagina2 = () => fireEvent.click(botoes()[1]);

    it('na página I não repete o resumo; nas outras ele aparece', () => {
        grimorio();
        const { container } = montar();
        expect(screen.queryByRole('region', { name: 'Poder máximo' })).toBeNull();
        expect(vitais(container)).toHaveLength(0);
        irParaPagina2();
        expect(screen.getByRole('region', { name: 'Poder máximo' })).toBeTruthy();
        expect(vitais(container)).toHaveLength(5);
    });

    it('cinco medidores coerentes, texto pt-BR e largura proporcional', () => {
        grimorio();
        const { container } = montar({ extra: { mana: { base: 100000000, atual: 50000000 } } });
        irParaPagina2();
        expect(screen.getByRole('region', { name: 'Poder máximo' })).toBeTruthy();
        expect(vitais(container)).toHaveLength(5);
        for (const m of vitais(container)) {
            const atual = Number(m.getAttribute('aria-valuenow'));
            const total = Number(m.getAttribute('aria-valuemax'));
            expect(m.getAttribute('aria-valuemin')).toBe('0');
            expect(atual).toBeGreaterThanOrEqual(0);
            expect(atual).toBeLessThanOrEqual(total);
            expect(m.getAttribute('aria-valuetext')).toBe(`${atual.toLocaleString('pt-BR')} / ${total.toLocaleString('pt-BR')}`);
            expect(m.textContent).toBe(m.getAttribute('aria-valuetext'));
            expect(m.getAttribute('aria-label')).toBeTruthy();
        }
    });
    it('atual salvo é dividido pelo fator de exibição; negativo vira 0 e excesso vira o teto', () => {
        grimorio();
        const base = { base: 100000000 };
        const { container } = montar({ extra: { mana: { ...base, atual: 5000000 }, aura: { ...base, atual: -5 }, chakra: { ...base, atual: 1e15 } } });
        irParaPagina2();
        const [, mana, aura, chakra] = vitais(container);
        const v = (m) => Number(m.getAttribute('aria-valuenow'));
        expect(v(mana)).toBe(Math.floor(5000000 / FATOR_EXIBICAO_VITAIS));
        expect(v(aura)).toBe(0);
        expect(aura.querySelector('.grim-vital-cheio').style.width).toBe('0%');
        expect(v(chakra)).toBe(Number(chakra.getAttribute('aria-valuemax')));
        expect(chakra.querySelector('.grim-vital-cheio').style.width).toBe('100%');
    });
    it('ficha zerada não gera NaN', () => {
        grimorio();
        const z = { base: 0 };
        const { container } = montar({ extra: { mana: z, aura: z, chakra: z, corpo: z, vida: z } });
        irParaPagina2();
        expect(q(container, '.grim-ficha-lado').textContent).not.toMatch(/NaN|Infinity|undefined/);
    });
    it('Vida falsa (ilusão) vale na barra compacta', () => {
        grimorio();
        useMinhaVidaFalsa.mockReturnValue(25);
        const { container } = montar();
        irParaPagina2();
        const [vida] = vitais(container);
        const total = Number(vida.getAttribute('aria-valuemax'));
        expect(total).toBeGreaterThan(0);
        expect(Math.abs(Number(vida.getAttribute('aria-valuenow')) - total * 0.25)).toBeLessThanOrEqual(1);
        expect(parseFloat(vida.querySelector('.grim-vital-cheio').style.width)).toBeCloseTo(25, 5);
    });
    it('os números batem com os campos da página 1', () => {
        grimorio();
        const { container } = montar({ extra: { mana: { base: 100000000, atual: 5000000 } } });
        const pagina = [...q(container, '.ficha-diario').querySelectorAll('input')].map(i => numero(i.value));
        irParaPagina2();
        const mana = vitais(container)[1];
        expect(pagina).toContain(Number(mana.getAttribute('aria-valuenow')));
    });
    it('usa a cor de barra salva', () => {
        grimorio();
        const { container } = montar({ estetica: { coresBarras: { mana: '#123456' } } });
        irParaPagina2();
        expect(vitais(container)[1].style.getPropertyValue('--vital-cor')).toBe('#123456');
        expect(vitais(container)[0].style.getPropertyValue('--vital-cor')).toBe('#ff0000');
    });
});

describe('TINTA_GRIMORIO', () => {
    it('é a tinta clara usada nas variáveis do tema', () => {
        expect(TINTA_GRIMORIO).toBe('#ede4d6');
        expect(variaveisDoGrimorio()['--grim-tinta']).toBe(TINTA_GRIMORIO);
    });
    it('os radares usam a tinta do livro no Grimório e a do Estilo fora dele', () => {
        const estetica = { corTintaRadar: '#123456' };
        const pintados = (c) => c.querySelector('.ficha-diario').innerHTML;
        grimorio();
        const a = montar({ estetica });
        fireEvent.click(botoes()[1]);
        const dentro = [...a.container.querySelectorAll('.ficha-diario svg')].map(s => s.outerHTML).join('');
        expect(dentro).toContain(TINTA_GRIMORIO);
        expect(dentro).not.toContain('#123456');
        cleanup();
        document.body.className = 'theme-cyber';
        const b = montar({ estetica });
        fireEvent.click(botoes()[1]);
        expect(pintados(b.container)).toContain('#123456');
        expect([...b.container.querySelectorAll('svg')].map(s => s.outerHTML).join('')).not.toContain(TINTA_GRIMORIO);
    });
});
