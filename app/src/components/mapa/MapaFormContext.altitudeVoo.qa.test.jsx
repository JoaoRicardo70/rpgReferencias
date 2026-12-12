import React from 'react';
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaVisao, MapaControlesSuperiores } from './MapaGrelha';
import useStore from '../../stores/useStore';

// ---------------------------------------------------------------------------
// QA - Altitude no Mapa: campo Z que so reseta com a altura salva/cena/quem se move, vooAqui/voarAqui,
// botao .mapa-voar-aqui, Enter no Z, barra de confirmacao "a N m de altura" e img nos tokens3D.
// ---------------------------------------------------------------------------

vi.mock('./Tabuleiro3D', () => ({ default: () => <div data-testid="tab3d" /> }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../services/firebase-sync');

const stat = (atual) => ({ atual, base: 100000, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({
    iniciativa: 10, posicoes: { default: { x: 2, y: 2, z: 0, cenaId: 'default' } },
    vida: stat(500000), mana: stat(500), aura: stat(500), chakra: stat(500), corpo: stat(500),
    divisores: { vida: 1, status: 1, mana: 1, aura: 1, chakra: 1, corpo: 1 }, poderes: [], passivas: [], inventario: [], condicoes: [], ...extra,
});
const cenario = (extra = {}) => ({
    ativa: 'default',
    lista: { default: { nome: 'Arena', escala: 1.5, unidade: 'm', img: 'https://exemplo.invalid/m.png' }, outra: { nome: 'Outra', escala: 1.5, unidade: 'm', img: 'https://exemplo.invalid/n.png' } },
    ...extra,
});

let probe;
function Probe() { probe = useMapaForm(); return null; }
function preparar(over = {}) {
    useStore.setState({
        meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: '', abaAtiva: 'aba-mapa', alvoSelecionado: null, entidadeInspecionada: null,
        minhaFicha: ficha(), personagens: {}, feedCombate: [], divisorPoderMesa: 1, cenario: cenario(), ...over,
    });
}
const montar = () => render(<MapaFormProvider><Probe /><MapaControlesSuperiores /><MapaVisao /></MapaFormProvider>);
const campoZ = () => screen.getByLabelText('Altitude em metros');
const botao = () => document.querySelector('.mapa-voar-aqui');
const zSalvo = () => useStore.getState().minhaFicha.posicoes.default.z;

beforeEach(() => { window.alert = vi.fn(); window.confirm = vi.fn(() => true); localStorage.clear(); preparar(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('campo Z (altitudeInput) so reseta com altura salva / cena / quem se move', () => {
    it('comeca com a altura salva da ficha', () => {
        preparar({ minhaFicha: ficha({ posicoes: { default: { x: 2, y: 2, z: 6 } } }) });
        montar();
        expect(probe.altitudeInput).toBe(6);
        expect(campoZ().value).toBe('6');
    });
    it('mudanca na ficha que NAO toca o z (vida, iniciativa) preserva o Z digitado', () => {
        montar();
        act(() => { probe.setAltitudeInput('12'); });
        expect(probe.altitudeInput).toBe('12');
        act(() => { useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, vida: stat(1234) } }); });
        act(() => { useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, iniciativa: 99 } }); });
        expect(probe.altitudeInput).toBe('12');
        expect(campoZ().value).toBe('12');
    });
    it('mudar a posicao x/y sem mudar o z tambem preserva o Z digitado', () => {
        montar();
        act(() => { probe.setAltitudeInput('8'); });
        act(() => { useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, posicoes: { default: { x: 5, y: 5, z: 0, cenaId: 'default' } } } }); });
        expect(probe.altitudeInput).toBe('8');
    });
    it('quando o z salvo muda (sincronizacao), o campo acompanha', () => {
        montar();
        act(() => { probe.setAltitudeInput('12'); });
        act(() => { useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, posicoes: { default: { x: 2, y: 2, z: 30, cenaId: 'default' } } } }); });
        expect(probe.altitudeInput).toBe(30);
    });
    it('trocar de cena volta o campo para a altura salva da outra cena', () => {
        preparar({ minhaFicha: ficha({ posicoes: { default: { x: 2, y: 2, z: 0 }, outra: { x: 1, y: 1, z: 4 } } }) });
        montar();
        act(() => { probe.setAltitudeInput('12'); });
        act(() => { useStore.setState({ cenario: cenario({ ativa: 'outra' }) }); });
        expect(probe.altitudeInput).toBe(4);
    });
    it('z salvo ausente conta 0', () => {
        preparar({ minhaFicha: ficha({ posicoes: { default: { x: 2, y: 2 } } }) });
        montar();
        expect(probe.altitudeInput).toBe(0);
    });
});

describe('vooAqui / voarAqui', () => {
    it('Z igual ao salvo: vooAqui null e sem botao', () => {
        montar();
        expect(probe.vooAqui).toBeNull();
        expect(botao()).toBeNull();
    });
    it('Z diferente: vooAqui descreve o voo na propria casa', () => {
        montar();
        act(() => { probe.setAltitudeInput('10'); });
        expect(probe.vooAqui).toEqual({ x: 2, y: 2, de: 0, para: 10 });
    });
    it('fora do Mapa (sem x): vooAqui null', () => {
        preparar({ minhaFicha: ficha({ posicoes: {} }) });
        montar();
        act(() => { probe.setAltitudeInput('10'); });
        expect(probe.vooAqui).toBeNull();
        expect(botao()).toBeNull();
    });
    it('voarAqui marca movimentoPendente na propria casa e NAO move ainda', () => {
        montar();
        act(() => { probe.setAltitudeInput('10'); });
        act(() => { probe.voarAqui(); });
        expect(probe.movimentoPendente).toEqual({ x: 2, y: 2 });
        expect(zSalvo()).toBe(0);
    });
    it('voarAqui + confirmarMovimento salva o z novo na mesma casa', () => {
        montar();
        act(() => { probe.setAltitudeInput('10'); });
        act(() => { probe.voarAqui(); });
        act(() => { probe.confirmarMovimento(); });
        const pos = useStore.getState().minhaFicha.posicoes.default;
        expect(pos).toMatchObject({ x: 2, y: 2, z: 10 });
        expect(probe.movimentoPendente).toBeNull();
        expect(probe.vooAqui).toBeNull(); // agora Z == salvo
        expect(probe.altitudeInput).toBe(10); // e o campo nao foi apagado
    });
    it('voarAqui sem diferenca de Z nao faz nada', () => {
        montar();
        act(() => { probe.voarAqui(); });
        expect(probe.movimentoPendente).toBeNull();
    });
    it('Z digitado em branco ("" = 0) a partir de z=5: pousar na mesma casa', () => {
        preparar({ minhaFicha: ficha({ posicoes: { default: { x: 2, y: 2, z: 5 } } }) });
        montar();
        act(() => { probe.setAltitudeInput(''); });
        expect(probe.vooAqui).toMatchObject({ de: 5, para: 0 });
        act(() => { probe.voarAqui(); });
        act(() => { probe.confirmarMovimento(); });
        expect(zSalvo()).toBe(0);
    });
    it('cancelar apos voarAqui nao altera o z salvo', () => {
        montar();
        act(() => { probe.setAltitudeInput('10'); });
        act(() => { probe.voarAqui(); });
        act(() => { probe.cancelarMovimento(); });
        expect(zSalvo()).toBe(0);
        expect(probe.movimentoPendente).toBeNull();
    });
});

describe('UI: botao e barra de confirmacao', () => {
    it('o botao so aparece com Z diferente e o texto acompanha a direcao', () => {
        preparar({ minhaFicha: ficha({ posicoes: { default: { x: 2, y: 2, z: 5 } } }) });
        montar();
        expect(botao()).toBeNull();
        fireEvent.change(campoZ(), { target: { value: '9' } });
        expect(botao().textContent).toBe('🕊️ Voar aqui');
        fireEvent.change(campoZ(), { target: { value: '2' } });
        expect(botao().textContent).toBe('⬇️ Descer aqui');
        fireEvent.change(campoZ(), { target: { value: '0' } });
        expect(botao().textContent).toBe('🛬 Pousar aqui');
        fireEvent.change(campoZ(), { target: { value: '5' } });
        expect(botao()).toBeNull();
    });
    it('clicar no botao abre a barra "a N m de altura" e confirmar salva', () => {
        montar();
        fireEvent.change(campoZ(), { target: { value: '7' } });
        fireEvent.click(botao());
        const barra = screen.getByRole('alertdialog');
        expect(barra.textContent).toContain('(2, 2)');
        expect(barra.textContent).toContain('a 7 m de altura');
        fireEvent.click(screen.getByText('✅ Ir para lá'));
        expect(zSalvo()).toBe(7);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(botao()).toBeNull();
    });
    it('Enter no campo Z abre a confirmacao; outras teclas nao', () => {
        montar();
        fireEvent.change(campoZ(), { target: { value: '3' } });
        fireEvent.keyDown(campoZ(), { key: 'a' });
        expect(screen.queryByRole('alertdialog')).toBeNull();
        fireEvent.keyDown(campoZ(), { key: 'Enter' });
        expect(screen.getByRole('alertdialog').textContent).toContain('a 3 m de altura');
    });
    it('Enter com Z igual ao salvo nao abre nada', () => {
        montar();
        fireEvent.keyDown(campoZ(), { key: 'Enter' });
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it('pousar (Z=0): a barra nao fala em altura', () => {
        preparar({ minhaFicha: ficha({ posicoes: { default: { x: 2, y: 2, z: 5 } } }) });
        montar();
        fireEvent.change(campoZ(), { target: { value: '0' } });
        fireEvent.click(botao());
        expect(screen.getByRole('alertdialog').textContent).not.toContain('de altura');
    });
    it('clicar numa casa com Z=0 nao menciona altura; com Z>0 menciona; com Z negativo tambem', () => {
        montar();
        const casa = document.querySelector('.map-cell[data-x="5"][data-y="6"]');
        fireEvent.click(casa);
        expect(screen.getByRole('alertdialog').textContent).not.toContain('de altura');
        fireEvent.change(campoZ(), { target: { value: '4' } });
        expect(screen.getByRole('alertdialog').textContent).toContain('a 4 m de altura');
        fireEvent.change(campoZ(), { target: { value: '-2' } });
        expect(screen.getByRole('alertdialog').textContent).toContain('a -2 m de altura');
    });
    it('digitar o Z e clicar numa casa: confirmar move para la na altura digitada (regressao do Z apagado)', () => {
        montar();
        fireEvent.change(campoZ(), { target: { value: '6' } });
        // uma mudanca qualquer na ficha entre digitar e clicar nao pode apagar o Z
        act(() => { useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, vida: stat(42) } }); });
        fireEvent.click(document.querySelector('.map-cell[data-x="5"][data-y="6"]'));
        fireEvent.click(screen.getByText('✅ Ir para lá'));
        expect(useStore.getState().minhaFicha.posicoes.default).toMatchObject({ x: 5, y: 6, z: 6 });
    });
});

describe('tokens3D: img do standee', () => {
    const bruno = (extra = {}) => ficha({ iniciativa: 20, posicoes: { default: { x: 3, y: 3, z: 7 } }, avatar: { base: 'https://exemplo.invalid/bruno.png' }, ...extra });
    it('inclui img (avatar) de cada token; sem avatar, sem a chave img', () => {
        preparar({ personagens: { Bruno: bruno(), Carla: ficha({ posicoes: { default: { x: 4, y: 4, z: 0 } } }) } });
        montar();
        expect(probe.tokens3D.find(t => t.nome === 'Bruno')).toMatchObject({ img: 'https://exemplo.invalid/bruno.png', z: 7 });
        const carla = probe.tokens3D.find(t => t.nome === 'Carla');
        expect(carla).toBeTruthy();
        expect('img' in carla).toBe(false);
    });
    it('vulto (cegueira por vultos): sem img e sem nome real', () => {
        preparar({
            minhaFicha: ficha({ condicoes: [{ id: 'cego', stacks: 1 }], avatar: { base: 'https://exemplo.invalid/alice.png' } }),
            personagens: { Bruno: bruno() },
            cenario: cenario({ percepcaoCegos: { Alice: 'vultos' } }),
        });
        montar();
        const b = probe.tokens3D.find(t => t.vulto);
        expect(b).toBeTruthy();
        expect('img' in b).toBe(false);
        expect(JSON.stringify(b)).not.toContain('bruno.png');
        // o proprio personagem nunca e vulto e mantem a imagem
        expect(probe.tokens3D.find(t => t.nome === 'Alice')).toMatchObject({ img: 'https://exemplo.invalid/alice.png' });
    });
});
