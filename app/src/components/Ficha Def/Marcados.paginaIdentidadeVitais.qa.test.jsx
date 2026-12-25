import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';

// QA — Página I (Identidade e Vitais) enxugada: faixa de Fadiga, grade da bio, regen no cabeçalho,
// resumo de Regeneração recolhido, multiplicadores de PV/PM e alerta de barra baixa.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
}));

const VITAIS = ['vida', 'mana', 'aura', 'chakra', 'corpo'];
const NOMES = { vida: 'Vida (HP)', mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };

function fichaBase(overrides = {}) {
    return {
        vida: { base: 1000000 }, mana: { base: 1000000 }, aura: { base: 1000000 }, chakra: { base: 1000000 }, corpo: { base: 1000000 },
        forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
        energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
        ascensaoBase: 1, divisores: {}, bio: {}, estetica: {}, labels: {}, statusPool: 0,
        poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [],
        ...overrides,
    };
}

function montar(ficha) {
    const estado = {
        minhaFicha: ficha,
        updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador',
        importarDaAbaStatus: vi.fn(),
    };
    useStore.mockImplementation((sel) => (sel ? sel(estado) : estado));
    const r = render(<MarcadosPanel />);
    return { ...r, estado, atualizar: () => r.rerender(<MarcadosPanel />) };
}

const blocoVital = (nome) => screen.getByDisplayValue(nome).parentElement.parentElement.parentElement;
const blocoPrimordial = (nome) => screen.getByDisplayValue(nome).parentElement.parentElement;

beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn(() => true);
    window.alert = vi.fn();
});
afterEach(() => cleanup());

describe('Faixa de Fadiga', () => {
    it.each([
        [undefined, 'calma', 0], [0, 'calma', 0], [0.4, 'calma', 0], [-30, 'calma', 0],
        [1, 'leve', 1], [24, 'leve', 24], [24.6, 'media', 25], [25, 'media', 25],
        [49, 'media', 49], [50, 'alta', 50], [100, 'alta', 100], [5000, 'alta', 100],
    ])('fadigaExtra=%s -> nível %s, %s%% no medidor', (extra, nivel, pct) => {
        const { container } = montar(fichaBase({ combate: { fadigaExtra: extra } }));
        const faixa = container.querySelector('.ficha-fadiga');
        expect(faixa.classList.contains(`ficha-fadiga--${nivel}`)).toBe(true);
        expect(faixa.className.match(/ficha-fadiga--/g)).toHaveLength(1);
        expect(faixa.style.getPropertyValue('--fadiga-pct')).toBe(`${pct}%`);
        const medidor = screen.getByRole('meter', { name: 'Fadiga atual' });
        expect(medidor.getAttribute('aria-valuenow')).toBe(String(pct));
        expect(medidor.getAttribute('aria-valuemin')).toBe('0');
        expect(medidor.getAttribute('aria-valuemax')).toBe('100');
        expect(faixa.querySelector('.ficha-fadiga-valor').textContent).toBe(`${pct}%`);
    });

    it('"Zerar Fadiga" existe mesmo sem fadiga e sem combate, e zera sem erro', () => {
        const ficha = fichaBase();
        montar(ficha);
        fireEvent.click(screen.getByRole('button', { name: /Zerar Fadiga/ }));
        expect(ficha.combate).toEqual({ fadigaTurnos: 0, fadigaExtra: 0 });
    });

    it('"Zerar Fadiga" leva a faixa de alta para calma', () => {
        const ficha = fichaBase({ combate: { fadigaExtra: 80, fadigaTurnos: 4 } });
        const { container, atualizar } = montar(ficha);
        fireEvent.click(screen.getByRole('button', { name: /Zerar Fadiga/ }));
        atualizar();
        expect(container.querySelector('.ficha-fadiga--calma')).toBeTruthy();
    });

    it('−/+ mudam os Turnos Cansativos e nunca ficam negativos', () => {
        const ficha = fichaBase();
        const { container, atualizar } = montar(ficha);
        const menos = () => screen.getByRole('button', { name: 'Tirar 1 turno cansativo' });
        const mais = () => screen.getByRole('button', { name: 'Somar 1 turno cansativo' });
        const contador = () => container.querySelector('.ficha-fadiga-contador > span').textContent;
        fireEvent.click(menos()); atualizar();
        expect(ficha.combate.fadigaTurnos).toBe(0);
        fireEvent.click(mais()); fireEvent.click(mais()); atualizar();
        expect(contador()).toBe('2');
        fireEvent.click(menos()); atualizar();
        expect(contador()).toBe('1');
    });

    it('"Por turno" mostra o padrão 5 e grava combate.fadigaPorTurno como número', () => {
        const ficha = fichaBase();
        const { container } = montar(ficha);
        const campo = container.querySelector('.ficha-fadiga-campo input');
        expect(campo.value).toBe('5');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '12' } });
        expect(ficha.combate.fadigaPorTurno).toBe(12);
    });
});

describe('Grade da bio', () => {
    it('tem 11 itens; só Raça, Linha Temporal e Classe são largos e vêm por último', () => {
        const { container } = montar(fichaBase());
        const itens = [...container.querySelectorAll('.ficha-bio > .ficha-bio-item')];
        expect(itens).toHaveLength(11);
        const rotulos = itens.map(i => i.querySelector('.ficha-bio-rotulo input').value);
        expect(rotulos.slice(-3)).toEqual(['Raça', 'Linha Temporal', 'Classe']);
        expect(itens.map(i => i.classList.contains('ficha-bio-item--largo')))
            .toEqual([...Array(8).fill(false), true, true, true]);
    });

    it('a Linha Temporal continua gravando bio.mesa', () => {
        const ficha = fichaBase();
        const { container } = montar(ficha);
        const select = container.querySelectorAll('.ficha-bio-item')[9].querySelector('select');
        const outra = [...select.options].map(o => o.value).find(v => v !== 'presente');
        fireEvent.change(select, { target: { value: outra } });
        expect(ficha.bio.mesa).toBe(outra);
    });
});

describe('Regeneração no cabeçalho de cada vital', () => {
    it.each(VITAIS)('%s: chip próprio grava regeneracaoPct', (k) => {
        const ficha = fichaBase();
        montar(ficha);
        const input = screen.getByRole('spinbutton', { name: `Regeneração de ${NOMES[k]} (% por turno)` });
        expect(input.closest('.ficha-regen-mini')).toBeTruthy();
        fireEvent.change(input, { target: { value: '3.5' } });
        expect(ficha[k].regeneracaoPct).toBe(3.5);
        VITAIS.filter(o => o !== k).forEach(o => expect(ficha[o].regeneracaoPct).toBeUndefined());
    });

    it('limita entre 0 e 100', () => {
        const ficha = fichaBase({ mana: { base: 1000000, regeneracaoPct: 10 } });
        montar(ficha);
        const input = screen.getByRole('spinbutton', { name: 'Regeneração de Mana (% por turno)' });
        fireEvent.change(input, { target: { value: '250' } });
        expect(ficha.mana.regeneracaoPct).toBe(100);
        fireEvent.change(input, { target: { value: '-4' } });
        expect(ficha.mana.regeneracaoPct).toBe(0);
    });

    it('usa o rótulo personalizado no aria-label', () => {
        montar(fichaBase({ labels: { lblMana: 'Éter' } }));
        expect(screen.getByRole('spinbutton', { name: 'Regeneração de Éter (% por turno)' })).toBeTruthy();
    });

    it('com buff mostra "+ X% = Y%/turno" e marca o chip como ativo; sem nada, não', () => {
        montar(fichaBase({
            mana: { base: 1000000, regeneracaoPct: 2 },
            poderes: [{ id: 'p1', nome: 'Bênção', categoria: 'passiva', ativa: true, efeitos: [{ atributo: 'mana', propriedade: 'regeneracao', valor: 3 }] }],
        }));
        const chip = blocoVital('Mana').querySelector('.ficha-regen-mini');
        expect(chip.querySelector('.ficha-regen-mini-buff').textContent).toBe('+ 3% = 5%/turno');
        expect(chip.classList.contains('ficha-regen-mini--ativa')).toBe(true);
        const semNada = blocoVital('Aura').querySelector('.ficha-regen-mini');
        expect(semNada.querySelector('.ficha-regen-mini-buff')).toBeNull();
        expect(semNada.classList.contains('ficha-regen-mini--ativa')).toBe(false);
    });
});

describe('Resumo de Regeneração recolhido', () => {
    it('começa fechado, com chip "nenhuma", depois da barra de Força', () => {
        const { container } = montar(fichaBase());
        const resumo = container.querySelector('details.regen-resumo');
        expect(resumo.open).toBe(false);
        const chips = resumo.querySelectorAll(':scope > summary .regen-resumo-chip');
        expect(chips).toHaveLength(1);
        expect(chips[0].textContent).toBe('nenhuma');
        expect(chips[0].classList.contains('regen-resumo-chip--vazio')).toBe(true);
        const forca = blocoVital('Força').querySelector('.ficha-barra');
        expect(forca.compareDocumentPosition(resumo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(container.querySelectorAll('details.regen-resumo')).toHaveLength(1);
    });

    it('mostra um chip por vital que regenera', () => {
        const { container } = montar(fichaBase({
            vida: { base: 1000000, regeneracaoPct: 5 },
            chakra: { base: 1000000, regeneracaoPct: 2.5 },
        }));
        const chips = [...container.querySelectorAll('.regen-resumo-chip')].map(c => c.textContent);
        expect(chips).toEqual(['Vida +5%', 'Chakra +2,5%']);
    });
});

describe('Multiplicadores de PV e PM', () => {
    it.each([
        ['Pontos Vitais (PV)', 'Mult. de Vida (PV)', 'multiplicadorVida'],
        ['Pontos Mortais (PM)', 'Mult. de Morte (PM)', 'multiplicadorMorte'],
    ])('%s: fica ao lado do rótulo, começa em 1 e grava %s', (rotulo, nome, campo) => {
        const ficha = fichaBase();
        montar(ficha);
        const input = screen.getByRole('textbox', { name: new RegExp(nome.replace(/[().]/g, '\\$&')) });
        const label = input.closest('.ficha-mult');
        expect(label.querySelector('.ficha-mult-nome').textContent).toBe(nome);
        expect(label.parentElement).toBe(screen.getByDisplayValue(rotulo).parentElement);
        expect(input.value).toBe('1');
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: '3' } });
        expect(ficha[campo]).toBe(3);
    });
});

describe('Alerta de barra baixa', () => {
    const barraDe = (nome) => blocoVital(nome).querySelector('.ficha-barra');
    const preenchimento = (barra) => barra.firstElementChild.firstElementChild.style.width;

    it.each([
        [0, '0%', true], [250000, '25%', true], [260000, '26%', false], [1000000, '100%', false],
    ])('mana atual=%s (%s) -> alerta %s', (atual, largura, alerta) => {
        montar(fichaBase({ mana: { base: 1000000, atual } }));
        const barra = barraDe('Mana');
        expect(preenchimento(barra)).toBe(largura);
        expect(barra.classList.contains('ficha-barra--baixa')).toBe(alerta);
    });

    it('os 5 vitais zerados alertam quando são de barra única', () => {
        const zerados = Object.fromEntries(VITAIS.map(k => [k, { base: 1000000, atual: 0 }]));
        montar(fichaBase(zerados));
        const comBarraUnica = VITAIS.filter(k => barraDe(NOMES[k]));
        expect(comBarraUnica).toEqual(VITAIS);
        comBarraUnica.forEach(k => expect(barraDe(NOMES[k]).classList.contains('ficha-barra--baixa'), k).toBe(true));
    });

    it('PV, PM e Força vazios nunca alertam', () => {
        montar(fichaBase({ pv: { atual: 0 }, pm: { atual: 0 }, energiaForca: { atual: 0 } }));
        [blocoPrimordial('Pontos Vitais (PV)'), blocoPrimordial('Pontos Mortais (PM)'), blocoVital('Força')].forEach(bloco => {
            const barra = bloco.querySelector('.ficha-barra');
            expect(preenchimento(barra)).toBe('0%');
            expect(barra.classList.contains('ficha-barra--baixa')).toBe(false);
        });
    });
});
