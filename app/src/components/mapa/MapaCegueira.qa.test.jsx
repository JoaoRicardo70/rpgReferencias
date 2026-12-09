import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaVisao } from './MapaGrelha';
import { MapaIniciativaTracker, MapaHologramaAcao } from './MapaCombate';
import useStore from '../../stores/useStore';

const tabuleiro = { props: null };
vi.mock('./Tabuleiro3D', () => ({ default: (p) => { tabuleiro.props = p; return <div data-testid="tab3d" />; } }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../services/firebase-sync');

const stat = (atual) => ({ atual, base: 100000, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({
    iniciativa: 10, posicoes: { default: { x: 1, y: 1, z: 0 } },
    vida: stat(500000), mana: stat(500), aura: stat(500), chakra: stat(500), corpo: stat(500),
    divisores: { vida: 1, status: 1, mana: 1, aura: 1, chakra: 1, corpo: 1 }, poderes: [], passivas: [], inventario: [], condicoes: [], ...extra,
});
const alice = () => ficha({ iniciativa: 5, condicoes: [{ id: 'cego', stacks: 1 }] });
const bruno = () => ficha({ iniciativa: 20, posicoes: { default: { x: 3, y: 3, z: 7 } } });
const oculto = () => ficha({ posicoes: { default: { x: 5, y: 5, z: 0 } } });

let probe;
function Probe() { probe = useMapaForm(); return null; }
const cenarioCom = (ajuste, extra = {}) => ({
    ativa: 'default', lista: { default: { nome: 'Arena', escala: 1.5, unidade: 'm', img: 'https://exemplo.invalid/m.png' } },
    zonas: [{ id: 'z1', nome: 'Névoa de Bruno', x: 4, y: 4, raio: 1, rgb: '255,0,0', cenaId: 'default' }],
    ...(ajuste ? { percepcaoCegos: { Alice: ajuste } } : {}), ...extra,
});
function preparar(ajuste, over = {}, extraCenario = {}) {
    useStore.setState({
        meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: '', abaAtiva: 'aba-mapa', alvoSelecionado: null, entidadeInspecionada: null,
        minhaFicha: alice(), personagens: { Bruno: bruno(), Oculto: oculto() }, feedCombate: [], divisorPoderMesa: 1,
        cenario: cenarioCom(ajuste, { tokensOcultos: ['Oculto'], ...extraCenario }),
        ...over,
    });
}
const montar = () => render(<MapaFormProvider><Probe /><MapaVisao /><div data-testid="barra"><MapaIniciativaTracker /></div><div data-testid="moldura"><MapaHologramaAcao /></div></MapaFormProvider>);
const grade = () => document.getElementById('combat-grid');
const tokens = () => [...document.querySelectorAll('.player-token')];
const vultos = () => [...document.querySelectorAll('.token-vulto')];
// Tudo o que um jogador consegue ler: texto, title, aria-label e alt.
const tudoLegivel = () => document.body.textContent + [...document.querySelectorAll('[title],[aria-label],[alt]')].map(e => `${e.getAttribute('title')} ${e.getAttribute('aria-label')} ${e.getAttribute('alt')}`).join(' ');

beforeEach(() => { tabuleiro.props = null; window.alert = vi.fn(); window.confirm = vi.fn(() => true); localStorage.clear(); preparar('nada'); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('nível 0 (nada)', () => {
    it('só o próprio token, sem zonas, mapa escuro e sem imagem', () => {
        montar();
        expect(tokens()).toHaveLength(1);
        expect(tokens()[0].className).toContain('my-token');
        expect(grade().className).toContain('mapa-cego');
        expect(grade().style.backgroundImage).toBe('none');
        expect(document.querySelector('.mapa-cego-aviso').textContent).toMatch(/não enxerga nada/);
        expect(tudoLegivel()).not.toMatch(/Névoa|Bruno|Oculto/);
        expect(probe.tokens3D.map(t => t.nome)).toEqual(['Alice']);
    });
    it('ainda pode se mover', () => {
        montar();
        fireEvent.click(document.querySelector('.map-cell[data-x="2"][data-y="1"]'));
        expect(probe.movimentoPendente).toMatchObject({ x: 2, y: 1 });
    });
    it('sem efeito e sem ajuste também é nível 0', () => {
        preparar('');
        montar();
        expect(probe.cegueira).toBe(0);
        expect(tokens()).toHaveLength(1);
    });
    it('sem ficha de posição própria o tabuleiro fica vazio', () => {
        preparar('nada', { minhaFicha: { ...alice(), posicoes: {} } });
        montar();
        expect(tokens()).toHaveLength(0);
    });
});

describe('nível 1 (vultos)', () => {
    beforeEach(() => preparar('vultos'));
    it('outros viram "?" sem nome, retrato, altura; ocultos continuam fora; zona sem nome', () => {
        montar();
        expect(tokens()).toHaveLength(2);
        expect(vultos()).toHaveLength(1);
        expect(vultos()[0].textContent).toBe('?');
        expect(vultos()[0].style.backgroundImage).toBe('');
        expect(vultos()[0].style.backgroundColor).toBe('');
        expect(tudoLegivel()).not.toMatch(/Névoa|Bruno|Oculto|7m/);
    });
    it('clicar no vulto mira e clicar de novo solta, sem inspecionar nem mover', () => {
        montar();
        fireEvent.click(vultos()[0]);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Bruno');
        expect(vultos()[0].className).toContain('token-alvo');
        expect(useStore.getState().entidadeInspecionada).toBeNull();
        expect(probe.movimentoPendente).toBeFalsy();
        expect(tudoLegivel()).not.toContain('Bruno');
        fireEvent.click(vultos()[0]);
        expect(useStore.getState().alvoSelecionado).toBeNull();
    });
    it('PvP fora de combate: não mira e o aviso não cita o nome', () => {
        preparar('vultos', { minhaFicha: { ...alice(), iniciativa: 0 } });
        montar();
        fireEvent.click(vultos()[0]);
        expect(useStore.getState().alvoSelecionado).toBeNull();
        expect(window.alert).toHaveBeenCalledWith('Não dá para mirar nesse vulto.');
    });
    it('3D: silhueta sem altitude/cor; oculto não é enviado; clique mira', () => {
        montar();
        act(() => probe.setModo3D(true));
        const t = tabuleiro.props.tokens;
        expect(t.map(x => x.nome).sort()).toEqual(['Alice', 'Bruno']);
        expect(t.find(x => x.nome === 'Bruno')).toMatchObject({ vulto: true, z: 0, cor: '#444444' });
        expect(t.find(x => x.nome === 'Alice').vulto).toBeUndefined();
        expect(tabuleiro.props.escuro).toBe(true);
        expect(tabuleiro.props.mapUrl).toBe('');
        act(() => tabuleiro.props.inspecionarToken('Bruno'));
        expect(useStore.getState().alvoSelecionado).toBe('pj:Bruno');
        expect(useStore.getState().entidadeInspecionada).toBeNull();
        act(() => tabuleiro.props.inspecionarToken('Alice'));
        expect(useStore.getState().entidadeInspecionada).toEqual({ tipo: 'jogador', id: 'Alice' });
    });
});

describe.each(['nada', 'vultos'])('painéis no ajuste %s', (ajuste) => {
    const acao = (nome, extra = {}) => ({ tipo: 'acerto', ts: 10, nome, acertoTotal: 4321, ...extra });
    const moldura = () => screen.getByTestId('moldura').textContent;
    const barra = () => screen.getByTestId('barra').textContent;

    it('barra, turno e moldura não revelam o outro que está agindo', () => {
        preparar(ajuste, { feedCombate: [acao('Bruno')] });
        montar();
        expect(probe.jogadorDaVez.nome).toBe('Bruno');
        expect(barra()).toContain('Alguém está agindo');
        expect(barra()).toContain('não consegue identificar');
        expect(moldura()).toContain('não consegue ver quem está agindo');
        expect(tudoLegivel()).not.toMatch(/Bruno|Oculto/);
    });
    it('histórico e inspeção de outro ficam fechados mesmo já escolhidos antes de cegar', () => {
        preparar(ajuste, { minhaFicha: { ...alice(), condicoes: [] }, feedCombate: [acao('Bruno')] });
        montar();
        act(() => { probe.setJogadorHistory('Bruno'); probe.inspecionar('jogador', 'Bruno'); });
        expect(screen.getByText('Histórico: Bruno')).toBeTruthy();
        act(() => useStore.setState({ minhaFicha: alice() }));
        expect(screen.queryByText('Histórico: Bruno')).toBeNull();
        expect(probe.inspecao).toBeNull();
        expect(tudoLegivel()).not.toContain('Bruno');
    });
    it('fora de combate a ação de outro não aparece', () => {
        preparar(ajuste, { minhaFicha: { ...alice(), iniciativa: 0 }, personagens: { Bruno: { ...bruno(), iniciativa: 0 } }, feedCombate: [acao('Bruno')] });
        montar();
        expect(moldura()).toContain('O campo de batalha aguarda');
        expect(tudoLegivel()).not.toContain('Bruno');
    });
    it('na minha vez, minha ação aparece com o alvo como "vulto"', () => {
        preparar(ajuste, {
            personagens: { Bruno: { ...bruno(), iniciativa: 1 } },
            feedCombate: [acao('Alice', { alvosArea: [{ nome: 'Bruno', acertou: true, defesa: 12 }] })],
        });
        montar();
        expect(moldura()).toContain('Superou vulto');
        expect(moldura()).toContain(String(probe.fmt(4321)));
        expect(tudoLegivel()).not.toContain('Bruno');
    });
});

describe('nível 2 e quem não é afetado', () => {
    it('nível 2: escuro, mas com nomes, zonas e inspeção', () => {
        preparar('distingue');
        montar();
        expect(grade().className).toContain('mapa-cego');
        expect(vultos()).toHaveLength(0);
        expect(grade().textContent).toContain('Névoa de Bruno');
        expect(document.querySelector('.player-token[title^="Bruno"]')).toBeTruthy();
        expect(probe.tokens3D.find(t => t.nome === 'Bruno')).toMatchObject({ z: 7 });
        expect(probe.tokens3D.some(t => t.vulto || t.nome === 'Oculto')).toBe(false);
        expect(screen.getByTestId('barra').textContent).toContain('Bruno');
        expect(screen.getByTestId('moldura').textContent).toContain('Bruno');
    });
    it('jogador que enxerga: nada muda (exceto ocultos, fora do 3D)', () => {
        preparar('nada', { minhaFicha: { ...alice(), condicoes: [] } });
        montar();
        expect(document.querySelector('.mapa-cego-aviso')).toBeNull();
        expect(grade().className).not.toContain('mapa-cego');
        expect(grade().style.backgroundImage).toContain('m.png');
        expect(tokens()).toHaveLength(2);
        expect(probe.tokens3D.map(t => t.nome).sort()).toEqual(['Alice', 'Bruno']);
    });
    it('Mestre cego não é afetado e recebe os ocultos no 3D', () => {
        preparar('nada', { meuNome: 'Alice', isMestre: true });
        montar();
        expect(probe.cegueira).toBeNull();
        expect(tokens()).toHaveLength(3);
        expect(probe.tokens3D.map(t => t.nome).sort()).toEqual(['Alice', 'Bruno', 'Oculto']);
    });
    it('Cego/Surdo antigo também escurece', () => {
        preparar('', { minhaFicha: { ...alice(), condicoes: [{ id: 'cegosurdo', stacks: 1 }] } });
        montar();
        expect(probe.cegueira).toBe(0);
    });
});
