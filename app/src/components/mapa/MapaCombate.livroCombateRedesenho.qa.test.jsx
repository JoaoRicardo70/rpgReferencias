import React from 'react';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaAtalhoAtaques } from './MapaCombate';
import useStore from '../../stores/useStore';
import { energiasDoLivro } from '../../core/livroCombate';
import { vidaFalsaPara } from '../../core/ilusoes';

// QA - Livro de Combate do Mapa redesenhado como livro aberto (MapaAtalhoAtaques):
// página da esquerda (título, dono, alvo, Acerto, energias, Sumário) e da direita (Capítulo), teclas e rolagem.
let ataqueCtx;
let poderesCtx;
let elemCtx;
let fichaAtiva;
vi.mock('../combate/AtaqueFormContext', () => ({ useAtaqueForm: () => ataqueCtx }));
vi.mock('../poderes/PoderesFormContext', () => ({ usePoderesForm: () => poderesCtx }));
vi.mock('../arsenal/ElementosFormContext', () => ({ useElementosForm: () => elemCtx, emogis: {}, cores: {} }));
vi.mock('../arsenal/ArsenalFormContext', () => ({ useArsenalForm: () => null }));
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => null, urlSeguraParaCss: (u) => u, calcularCA: () => 10 }));
vi.mock('../Ficha Def/FichaAlvoContext', () => ({
    useFichaAtiva: () => ({ ficha: fichaAtiva, updateFicha: vi.fn() }),
    useCallSaveAtivo: () => vi.fn()
}));
vi.mock('../../hooks/useGastarAcao', () => ({ default: () => () => true }));
vi.mock('../forca/ForcaPainel', () => ({ default: () => <div className="forca-painel-stub">Painel da Força</div> }));
vi.mock('../../stores/useStore');

const SALVOS = [
    { id: 1, nome: 'Combo', config: { armaStatusUsados: ['forca'], poderesIds: [], magiasIds: [] } },
    { id: 2, nome: 'Rajada', config: { armaStatusUsados: [], poderesIds: [], magiasIds: [] } }
];
const PODERES = [
    { id: 'p1', nome: 'Golpe Rapido', ativa: true, categoria: 'poder' },
    { id: 'p2', nome: 'Escudo Etereo', ativa: false, categoria: 'poder' },
    { id: 'p3', nome: 'Modo Furia', ativa: true, categoria: 'habilidade' }
];
const MAGIAS = [
    { id: 'm1', nome: 'Bola de Fogo', elemento: 'Fogo', equipado: true },
    { id: 'm2', nome: 'Jato Dagua', elemento: 'Agua', equipado: false }
];
const REDUCOES = [
    { id: 'r1', nome: 'Pele de Aço', tipo: 'passiva', percentual: 20, elementos: ['todos'] },
    { id: 'r2', nome: 'Escudo de Fogo', tipo: 'ativa', ativa: false, percentual: 50, elementos: ['Fogo'] }
];
const VITAIS = {
    vida: { base: 1000000, atual: 400000 },
    mana: { base: 1000000, atual: 250000 },
    aura: { base: 2000000, atual: 2000000 }
};

// Ilusão que engana a própria Alice mostrando 37% de Vida para ela (core/ilusoes.js > vidaFalsaPara).
const PERSONAGENS = { Ilusionista: { poderes: [{ id: 'pi', ativa: true }] }, Alice: {} };
const ILUSOES = {
    i1: {
        id: 'i1', usuario: 'Ilusionista', poderId: 'pi', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 10,
        alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
        mapa: { e1: { id: 'e1', tipo: 'vida', quem: 'Alice', pct: 37, cena: 'default', criadoEm: 10 } }
    }
};

let storeState;
function montar({ ficha = {}, ataque = {}, store = {}, semPoderes = false, semElem = false } = {}) {
    fichaAtiva = JSON.parse(JSON.stringify({
        poderes: PODERES, ataquesElementais: MAGIAS, reducoesDano: REDUCOES, inventario: [],
        forcaConexao: { acesso: true, tecnicas: { t1: { nome: 'Empurrão' } } },
        ataqueConfig: { ataquesSalvos: SALVOS }, ...VITAIS, ...ficha
    }));
    ataqueCtx = {
        minhaFicha: fichaAtiva, podeRolarDano: true, ignorarTravaAcerto: false, alvoAtaque: null,
        poderesAtivos: [], magiasOfensivas: [], armaEquipada: null,
        rolarAtaqueSalvo: vi.fn(() => true), rolarDanoCustomizado: vi.fn(() => true), rolarDano: vi.fn(() => true), setIgnorarTravaAcerto: vi.fn(),
        ...ataque
    };
    poderesCtx = semPoderes ? null : { minhaFicha: fichaAtiva, togglePoder: vi.fn(), mudarEstagioPoder: vi.fn() };
    elemCtx = semElem ? null : { minhaFicha: fichaAtiva, toggleEquiparElem: vi.fn() };
    storeState = {
        pastasFechadasMapaTecnicas: {}, setPastasFechadasMapaTecnicas: vi.fn(),
        meuNome: 'Alice', isMestre: false, personagens: {}, cenario: {}, ...store
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(storeState) : storeState));
    useStore.getState = () => storeState;
    return render(<MapaAtalhoAtaques />);
}
const abrir = () => fireEvent.click(screen.getByTitle('Atalho dos Ataques Salvos'));
const q = (sel, raiz = document) => raiz.querySelector(sel);
const fundo = () => q('.atalho-livro-fundo');
const barra = () => q('.atalho-livro-barra');
const abas = () => screen.queryAllByRole('tab');
const aba = (txt) => abas().find(a => a.textContent.includes(txt));
const abaAtiva = () => abas().find(a => a.getAttribute('aria-selected') === 'true');
const tecla = (key, opts = {}, alvo = fundo()) => fireEvent.keyDown(alvo, { key, ...opts });
const pctTexto = (key) => q(`.atalho-livro-vital--${key} .atalho-livro-vital-pct`)?.textContent;

let scrollOriginal;
beforeEach(() => {
    vi.clearAllMocks();
    try { localStorage.clear(); } catch (e) { /* sem localStorage */ }
    scrollOriginal = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
});
afterEach(() => {
    cleanup();
    if (scrollOriginal) Object.defineProperty(Element.prototype, 'scrollIntoView', scrollOriginal);
    else delete Element.prototype.scrollIntoView;
});

describe('página da esquerda - cabeçalho, alvo e Acerto', () => {
    it('título h2 "Livro de Combate" e nome do dono (meuNome do store)', () => {
        montar(); abrir();
        const h2 = q('h2', barra());
        expect(h2).not.toBeNull();
        expect(h2.textContent).toBe('Livro de Combate');
        expect(barra().textContent).toContain('Alice');
    });

    it('o nome da ficha, quando existe, aparece como dono', () => {
        montar({ ficha: { nome: 'Alice Kaze' } }); abrir();
        expect(q('.atalho-livro-dono').textContent).toBe('Alice Kaze');
    });

    it('sem alvo mostra "Sem alvo"; com alvo mostra "🎯 Nome"', () => {
        montar(); abrir();
        expect(q('.atalho-livro-topo').textContent).toContain('Sem alvo');
        cleanup();
        montar({ ataque: { alvoAtaque: { nome: 'Bruno' } } }); abrir();
        const topo = q('.atalho-livro-topo');
        expect(topo.textContent).toContain('🎯 Bruno');
        expect(topo.textContent).not.toContain('Sem alvo');
    });

    it.each([
        [{ podeRolarDano: true, ignorarTravaAcerto: false }, 'liberado'],
        [{ podeRolarDano: false, ignorarTravaAcerto: true }, 'ignorado'],
        [{ podeRolarDano: false, ignorarTravaAcerto: false }, 'aguardando']
    ])('Acerto %o -> .atalho-livro-acerto--%s', (ataque, id) => {
        montar({ ataque }); abrir();
        const topo = q('.atalho-livro-topo');
        const el = q('.atalho-livro-acerto', topo);
        expect(el.classList.contains(`atalho-livro-acerto--${id}`)).toBe(true);
        expect(topo.querySelectorAll('[class*="atalho-livro-acerto--"]')).toHaveLength(1);
    });
});

describe('página da esquerda - energias', () => {
    it('mostra uma barra por energia que a ficha tem, com o % calculado', () => {
        montar(); abrir();
        const grupo = screen.getByRole('group', { name: 'Energias' });
        expect(grupo.classList.contains('atalho-livro-vitais')).toBe(true);
        const esperado = energiasDoLivro(fichaAtiva);
        expect(esperado.map(e => e.key)).toEqual(['vida', 'mana', 'aura']);
        esperado.forEach(e => {
            expect(q(`.atalho-livro-vital--${e.key}`, grupo)).not.toBeNull();
            expect(pctTexto(e.key)).toBe(`${e.pct}%`);
        });
        expect(pctTexto('vida')).toBe('40%');
        expect(pctTexto('mana')).toBe('25%');
        expect(q('.atalho-livro-vital--chakra')).toBeNull();
        expect(q('.atalho-livro-vital--corpo')).toBeNull();
    });

    it('sem nenhuma energia na ficha não mostra o grupo', () => {
        montar({ ficha: { vida: null, mana: null, aura: null } }); abrir();
        expect(screen.queryByRole('group', { name: 'Energias' })).toBeNull();
        expect(q('.atalho-livro-vital')).toBeNull();
    });

    it('jogador enganado por ilusão vê a Vida falsa (37%)', () => {
        const store = { isMestre: false, meuNome: 'Alice', personagens: PERSONAGENS, cenario: { ilusoes: ILUSOES } };
        expect(vidaFalsaPara(ILUSOES, 'Alice', PERSONAGENS, 'Alice')).toBe(37); // pré-condição do cenário
        montar({ store }); abrir();
        expect(pctTexto('vida')).toBe('37%');
        expect(pctTexto('mana')).toBe('25%');
    });

    it('o Mestre vê a Vida real mesmo com a ilusão', () => {
        const store = { isMestre: true, meuNome: 'Alice', personagens: PERSONAGENS, cenario: { ilusoes: ILUSOES } };
        montar({ store }); abrir();
        expect(pctTexto('vida')).toBe('40%');
    });
});

describe('Sumário (capítulos)', () => {
    it('ordem, numeração romana, rótulos e contadores', () => {
        montar(); abrir();
        expect(barra().textContent).toContain('Sumário');
        const t = abas();
        expect(t).toHaveLength(6);
        expect(t.map(a => a.querySelector('.atalho-livro-marcador-num').textContent)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI']);
        const rotulos = ['Arma', 'Ataques Salvos', 'Habilidades e Formas', 'Técnicas Elementais', 'Defesas', 'Força'];
        t.forEach((a, i) => expect(a.textContent).toContain(rotulos[i]));
        const contador = (txt) => aba(txt).querySelector('small').textContent;
        expect(contador('Arma')).toBe('0');
        expect(contador('Ataques Salvos')).toBe('2');
        expect(contador('Habilidades e Formas')).toBe('★ 2/3');
        expect(contador('Técnicas Elementais')).toBe('★ 1/2');
        expect(contador('Defesas')).toBe('★ 1/2');
        expect(contador('Força')).toBe('1');
    });

    it('a numeração acompanha os capítulos visíveis (sem Habilidades/Elementais)', () => {
        montar({ semPoderes: true, semElem: true, ficha: { reducoesDano: [], forcaConexao: null } }); abrir();
        const t = abas();
        expect(t).toHaveLength(2);
        expect(t.map(a => a.querySelector('.atalho-livro-marcador-num').textContent)).toEqual(['I', 'II']);
    });

    it('Força só aparece com acesso liberado e técnicas', () => {
        montar({ ficha: { forcaConexao: { acesso: false, tecnicas: { t1: {} } } } }); abrir();
        expect(aba('Força')).toBeUndefined();
    });
});

describe('página da direita - cabeçalho do capítulo', () => {
    it('o tabpanel começa com o header do capítulo atual (Capítulo II, Ataques Salvos)', () => {
        montar(); abrir();
        const painel = screen.getByRole('tabpanel');
        const header = painel.firstElementChild;
        expect(header.tagName).toBe('HEADER');
        expect(header.classList.contains('atalho-livro-capitulo')).toBe(true);
        expect(q('.atalho-livro-capitulo-num', header).textContent).toBe('Capítulo II');
        expect(q('.atalho-livro-capitulo-titulo', header).textContent).toContain('Ataques Salvos');
        expect(q('.atalho-livro-capitulo-sub', header).textContent.length).toBeGreaterThan(0);
    });

    it('trocar de capítulo pelo Sumário troca o header', () => {
        montar(); abrir();
        fireEvent.click(aba('Força'));
        const header = q('.atalho-livro-capitulo');
        expect(q('.atalho-livro-capitulo-num', header).textContent).toBe('Capítulo VI');
        expect(q('.atalho-livro-capitulo-titulo', header).textContent).toContain('Força');
        expect(screen.getByText('Painel da Força')).toBeTruthy();
        fireEvent.click(aba('Arma'));
        expect(q('.atalho-livro-capitulo-num').textContent).toBe('Capítulo I');
    });
});

describe('teclado', () => {
    it('→ e ← trocam de capítulo dando a volta', () => {
        montar(); abrir();
        expect(abaAtiva().textContent).toContain('Ataques Salvos');
        tecla('ArrowRight');
        expect(abaAtiva().textContent).toContain('Habilidades e Formas');
        tecla('ArrowLeft'); tecla('ArrowLeft');
        expect(abaAtiva().textContent).toContain('Arma');
        tecla('ArrowLeft');
        expect(abaAtiva().textContent).toContain('Força');
        tecla('ArrowRight');
        expect(abaAtiva().textContent).toContain('Arma');
    });

    it('setas não vazam para um listener de keydown no window (stopPropagation)', () => {
        const ouvinte = vi.fn();
        window.addEventListener('keydown', ouvinte);
        try {
            montar(); abrir();
            tecla('ArrowRight');
            tecla('ArrowLeft');
            expect(ouvinte).not.toHaveBeenCalled();
            // controle: outra tecla chega ao window normalmente
            tecla('w');
            expect(ouvinte).toHaveBeenCalledTimes(1);
        } finally {
            window.removeEventListener('keydown', ouvinte);
        }
    });

    it('setas com ctrl/meta/alt não trocam de capítulo', () => {
        montar(); abrir();
        tecla('ArrowRight', { ctrlKey: true });
        tecla('ArrowRight', { metaKey: true });
        tecla('ArrowLeft', { altKey: true });
        expect(abaAtiva().textContent).toContain('Ataques Salvos');
    });

    it('setas dentro de um input não trocam de capítulo', () => {
        montar(); abrir();
        fireEvent.click(aba('Arma'));
        const input = q('.atalho-livro-paginas input');
        expect(input).not.toBeNull();
        tecla('ArrowRight', {}, input);
        expect(abaAtiva().textContent).toContain('Arma');
    });

    it.each(['TEXTAREA', 'SELECT'])('setas vindas de %s dentro do livro são ignoradas', (tag) => {
        montar(); abrir();
        const campo = document.createElement(tag.toLowerCase());
        q('.atalho-livro-paginas').appendChild(campo);
        tecla('ArrowRight', {}, campo);
        expect(abaAtiva().textContent).toContain('Ataques Salvos');
        campo.remove();
    });

    it('1–9 escolhem ataque só no capítulo Ataques Salvos', () => {
        montar(); abrir();
        tecla('2');
        expect(q('.golpe-opcoes')).not.toBeNull();
        expect(q('.golpe-opcoes').textContent).toContain('Rajada');
        cleanup();
        montar(); abrir();
        fireEvent.click(aba('Arma'));
        tecla('1');
        expect(q('.golpe-opcoes')).toBeNull();
        fireEvent.click(aba('Ataques Salvos'));
        expect(q('.golpe-opcoes')).toBeNull();
    });

    it('1–9 não escolhem nada sem Acerto liberado', () => {
        montar({ ataque: { podeRolarDano: false, ignorarTravaAcerto: false } }); abrir();
        tecla('1');
        expect(q('.golpe-opcoes')).toBeNull();
    });

    it('Esc fecha o livro', () => {
        montar(); abrir();
        expect(fundo()).not.toBeNull();
        tecla('Escape');
        expect(fundo()).toBeNull();
    });
});

describe('fechar, foco e rolagem', () => {
    it('o botão de fechar tem o texto "FECHAR LIVRO" e fecha', () => {
        montar(); abrir();
        const botao = within(barra()).getByRole('button', { name: /FECHAR LIVRO/ });
        expect(q('.atalho-livro-fechar-texto', botao).textContent).toBe('FECHAR LIVRO');
        fireEvent.click(botao);
        expect(fundo()).toBeNull();
    });

    it('abrir põe o foco no diálogo do livro', () => {
        montar(); abrir();
        const f = fundo();
        expect(f.getAttribute('role')).toBe('dialog');
        expect(document.activeElement).toBe(f);
    });

    it('trocar de capítulo volta a página da direita ao topo', () => {
        montar(); abrir();
        const miolo = q('.atalho-livro-miolo');
        let topo = 0;
        Object.defineProperty(miolo, 'scrollTop', { configurable: true, get: () => topo, set: (v) => { topo = v; } });
        miolo.scrollTop = 250;
        tecla('ArrowRight');
        expect(miolo.scrollTop).toBe(0);
        miolo.scrollTop = 99;
        fireEvent.click(aba('Defesas'));
        expect(miolo.scrollTop).toBe(0);
    });

    it('trocar de capítulo chama scrollIntoView na aba ativa (quando existe)', () => {
        const chamadas = [];
        Element.prototype.scrollIntoView = function (o) { chamadas.push({ el: this, o }); };
        montar(); abrir();
        chamadas.length = 0;
        tecla('ArrowRight');
        const ativa = abaAtiva();
        expect(ativa.textContent).toContain('Habilidades e Formas');
        expect(chamadas.some(c => c.el === ativa)).toBe(true);
    });

    it('sem scrollIntoView no navegador nada quebra', () => {
        delete Element.prototype.scrollIntoView;
        montar();
        expect(() => { abrir(); tecla('ArrowRight'); tecla('ArrowLeft'); tecla('1'); }).not.toThrow();
        expect(q('.golpe-opcoes')).not.toBeNull();
    });

    it('escolher uma carta abre as opções do golpe e chama scrollIntoView nelas', () => {
        const chamadas = [];
        Element.prototype.scrollIntoView = function (o) { chamadas.push({ el: this, o }); };
        montar(); abrir();
        chamadas.length = 0;
        const carta = screen.getAllByRole('button').find(b => b.classList.contains('atalho-livro-carta') && b.textContent.includes('Combo'));
        act(() => { fireEvent.click(carta); });
        const opcoes = q('.golpe-opcoes');
        expect(opcoes).not.toBeNull();
        expect(opcoes.textContent).toContain('Combo');
        expect(chamadas.some(c => c.el === opcoes)).toBe(true);
    });
});
