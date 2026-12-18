import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('../combate/AtaqueFormContext', () => ({ useAtaqueForm: () => ctxMock.valor }));
const elemMock = { valor: null };
const arsenalMock = { valor: null };
vi.mock('../arsenal/ElementosFormContext', () => ({ useElementosForm: () => elemMock.valor }));
vi.mock('../arsenal/ArsenalFormContext', () => ({ useArsenalForm: () => arsenalMock.valor }));
vi.mock('./MapaCombate', () => ({ useAlternarTecnica: () => vi.fn() }));
vi.mock('./MapaOpcoesGolpe', () => ({ default: () => <div data-testid="opcoes-golpe" /> }));
vi.mock('../shared/useCegueira', () => ({ useNomeNaTela: () => (n) => n }));

import useStore from '../../stores/useStore';
import { BarraDeAcoes3D } from './MapaHotbar3D';

const tec = (id, nome, elemento) => ({ id, nome, elemento, equipado: true });
const fichaElementos = () => ({
    ataquesElementais: [tec('m1', 'Bola de Fogo', 'Fogo'), tec('m2', 'Chama Azul', 'Fogo'), tec('m3', 'Relâmpago', 'Raio'), tec('m4', 'Lança de Gelo', 'Gelo'), tec('m5', 'Sem Elemento', '')],
    ataqueConfig: { ataquesSalvos: [{ id: 's1', nome: 'Golpe de Fogo', config: { poderesIds: [], magiasIds: [], armaStatusUsados: [] } }], formulasSalvas: [] },
});
const fichaSoTecnicas = (n, elemento = 'Fogo') => ({ ataquesElementais: Array.from({ length: n }, (_, i) => tec('m' + i, 'Tec ' + i, elemento)) });
const ctx = (ficha, extra = {}) => ({ minhaFicha: ficha, poderesAtivos: [], magiasOfensivas: [], armaEquipada: null, alvoAtaque: null, ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), ...extra });
const slotsEl = () => document.getElementById('mapa-3d-hotbar-slots');
const slotsBotoes = () => within(slotsEl()).queryAllByRole('button');
const nomes = () => slotsBotoes().map(b => b.getAttribute('aria-label'));
const abas = () => screen.getAllByRole('tab').map(t => t.textContent);
const busca = () => document.querySelector('.mapa-3d-hotbar-busca');
const digitar = (v) => fireEvent.change(busca(), { target: { value: v } });
const aba = (nome) => screen.getAllByRole('tab').find(t => t.textContent.includes(nome));
const grupoElementos = () => screen.queryByRole('group', { name: 'Filtrar técnicas por elemento' });
const slot = (nome) => slotsBotoes().find(b => b.getAttribute('aria-label') === nome);

beforeEach(() => {
    localStorage.clear();
    ctxMock.valor = ctx(fichaElementos());
    elemMock.valor = { toggleEquiparElem: vi.fn() };
    arsenalMock.valor = { toggleEquiparItem: vi.fn() };
    act(() => { useStore.setState({ telaCheia3D: true, atorCombate: null, meuNome: 'Goku' }); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); document.body.innerHTML = ''; });

describe('Fixados', () => {
    it('sem fixados: aba escondida; botão direito fixa, aba aparece e vai para ela', () => {
        render(<BarraDeAcoes3D />);
        expect(abas().some(t => t.includes('Fixados'))).toBe(false);
        fireEvent.click(aba('Grimório'));
        fireEvent.contextMenu(slot('Bola de Fogo'));
        expect(abas()[0]).toContain('Fixados');
        expect(aba('Fixados').textContent).toContain('1');
        expect(slot('Bola de Fogo').className).toContain('fixo');
        expect(slot('Bola de Fogo').textContent).toContain('★');
        expect(JSON.parse(localStorage.getItem('rpgHotbar3D_Goku'))).toEqual(['mm1']);
    });
    it('botão direito não executa o slot (contextmenu cancelado)', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.click(aba('Grimório'));
        const cancelado = !fireEvent.contextMenu(slot('Bola de Fogo'));
        expect(cancelado).toBe(true);
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('soltar o último some a aba e a barra volta para a primeira aba com algo', () => {
        localStorage.setItem('rpgHotbar3D_Goku', JSON.stringify(['mm1']));
        render(<BarraDeAcoes3D />);
        expect(aba('Fixados').getAttribute('aria-selected')).toBe('true');
        fireEvent.contextMenu(slot('Bola de Fogo'));
        expect(abas().some(t => t.includes('Fixados'))).toBe(false);
        expect(aba('Ataques').getAttribute('aria-selected')).toBe('true');
        expect(JSON.parse(localStorage.getItem('rpgHotbar3D_Goku'))).toEqual([]);
    });
    it('abre em Fixados quando o localStorage tem fixados e ignora chaves que não existem mais', () => {
        localStorage.setItem('rpgHotbar3D_Goku', JSON.stringify(['mm3', 'fantasma', 'mm1']));
        render(<BarraDeAcoes3D />);
        expect(aba('Fixados').getAttribute('aria-selected')).toBe('true');
        expect(nomes()).toEqual(['Relâmpago', 'Bola de Fogo']); // ordem em que fixou
        expect(aba('Fixados').textContent).toContain('2');
    });
    it('fixados só de chaves inexistentes: sem aba Fixados', () => {
        localStorage.setItem('rpgHotbar3D_Goku', JSON.stringify(['fantasma']));
        render(<BarraDeAcoes3D />);
        expect(abas().some(t => t.includes('Fixados'))).toBe(false);
    });
    it('localStorage corrompido não quebra a barra', () => {
        localStorage.setItem('rpgHotbar3D_Goku', '{nao-json');
        render(<BarraDeAcoes3D />);
        expect(abas().some(t => t.includes('Fixados'))).toBe(false);
        expect(document.querySelector('.mapa-3d-hotbar')).toBeTruthy();
    });
    it('guarda por personagem: o ator de combate usa a própria lista', () => {
        localStorage.setItem('rpgHotbar3D_Goku', JSON.stringify(['mm1']));
        localStorage.setItem('rpgHotbar3D_Vegeta', JSON.stringify(['mm3']));
        act(() => { useStore.setState({ atorCombate: { nome: 'Vegeta' } }); });
        render(<BarraDeAcoes3D />);
        expect(nomes()).toEqual(['Relâmpago']);
        fireEvent.contextMenu(slot('Relâmpago'));
        expect(JSON.parse(localStorage.getItem('rpgHotbar3D_Goku'))).toEqual(['mm1']);
        expect(JSON.parse(localStorage.getItem('rpgHotbar3D_Vegeta'))).toEqual([]);
    });
    it('trocar o ator relê os fixados do novo dono', () => {
        localStorage.setItem('rpgHotbar3D_Goku', JSON.stringify(['mm1']));
        localStorage.setItem('rpgHotbar3D_Vegeta', JSON.stringify(['mm3']));
        render(<BarraDeAcoes3D />);
        expect(nomes()).toEqual(['Bola de Fogo']);
        act(() => { useStore.setState({ atorCombate: { nome: 'Vegeta' } }); });
        expect(nomes()).toEqual(['Relâmpago']);
    });
    it('tecla 1 em Fixados executa o item fixado', () => {
        localStorage.setItem('rpgHotbar3D_Goku', JSON.stringify(['mm3', 'mm1']));
        render(<BarraDeAcoes3D />);
        fireEvent.keyDown(document.body, { key: '1' });
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m3');
        fireEvent.keyDown(document.body, { key: '2' });
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenLastCalledWith('m1');
    });
    it('mais de 30 fixados: o mais antigo sai', () => {
        ctxMock.valor = ctx(fichaSoTecnicas(35));
        render(<BarraDeAcoes3D />);
        for (let i = 0; i < 31; i++) {
            // cada fixação reabre a barra em Fixados, então volta ao Grimório para achar o próximo
            fireEvent.click(aba('Grimório'));
            const alvo = Math.floor(i / 10);
            for (let k = 0; k < alvo; k++) fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
            fireEvent.contextMenu(slot('Tec ' + i));
        }
        const salvo = JSON.parse(localStorage.getItem('rpgHotbar3D_Goku'));
        expect(salvo).toHaveLength(30);
        expect(salvo).not.toContain('mm0');
        expect(salvo[29]).toBe('mm30');
    });
});

describe('Busca', () => {
    it('procura em todas as abas, mostra a contagem e some com Esc', () => {
        render(<BarraDeAcoes3D />);
        digitar('fogo');
        expect(nomes()).toEqual(['Golpe de Fogo', 'Bola de Fogo', 'Chama Azul']); // Chama Azul: elemento Fogo
        expect(screen.getByRole('status').textContent).toBe('3 resultados');
        expect(aba('Ataques').getAttribute('aria-selected')).toBe('false');
        fireEvent.keyDown(busca(), { key: 'Escape' });
        expect(busca().value).toBe('');
        expect(screen.queryByRole('status')).toBeNull();
        expect(aba('Ataques').getAttribute('aria-selected')).toBe('true');
    });
    it('singular, sem acento/maiúscula e palavras em qualquer ordem', () => {
        render(<BarraDeAcoes3D />);
        digitar('RELAMPAGO');
        expect(screen.getByRole('status').textContent).toBe('1 resultado');
        digitar('gelo lanca');
        expect(nomes()).toEqual(['Lança de Gelo']);
    });
    it('"Nada encontrado" sem resultados, sem slots', () => {
        render(<BarraDeAcoes3D />);
        digitar('zzzz');
        expect(screen.getByRole('status').textContent).toBe('Nada encontrado');
        expect(slotsBotoes()).toHaveLength(0);
    });
    it('só espaços não conta como busca', () => {
        render(<BarraDeAcoes3D />);
        digitar('   ');
        expect(screen.queryByRole('status')).toBeNull();
        expect(aba('Ataques').getAttribute('aria-selected')).toBe('true');
    });
    it('Enter usa o primeiro resultado utilizável, pulando o bloqueado', () => {
        render(<BarraDeAcoes3D />);
        digitar('fogo');
        expect(slot('Golpe de Fogo').getAttribute('aria-disabled')).toBe('true');
        fireEvent.keyDown(busca(), { key: 'Enter' });
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledTimes(1);
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m1');
    });
    it('Enter com o ataque liberado usa o primeiro (abre as opções)', () => {
        ctxMock.valor = ctx(fichaElementos(), { ignorarTravaAcerto: true });
        render(<BarraDeAcoes3D />);
        digitar('fogo');
        fireEvent.keyDown(busca(), { key: 'Enter' });
        expect(screen.getByTestId('opcoes-golpe')).toBeTruthy();
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('Enter sem resultado utilizável não faz nada', () => {
        render(<BarraDeAcoes3D />);
        digitar('golpe');
        fireEvent.keyDown(busca(), { key: 'Enter' });
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
    });
    it('digitar números na busca não aciona slots', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.click(aba('Grimório'));
        busca().focus();
        fireEvent.keyDown(busca(), { key: '1' });
        fireEvent.keyDown(busca(), { key: '0' });
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('tecla 1 durante a busca (foco fora do campo) usa o primeiro resultado visível', () => {
        render(<BarraDeAcoes3D />);
        digitar('gelo');
        fireEvent.keyDown(document.body, { key: '1' });
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m4');
    });
    it('ArrowDown foca o primeiro slot', () => {
        render(<BarraDeAcoes3D />);
        digitar('fogo');
        fireEvent.keyDown(busca(), { key: 'ArrowDown' });
        expect(document.activeElement).toBe(slotsBotoes()[0]);
    });
    it('trocar de aba limpa busca e filtro', () => {
        render(<BarraDeAcoes3D />);
        digitar('fogo');
        fireEvent.click(aba('Grimório'));
        expect(busca().value).toBe('');
        expect(screen.queryByRole('status')).toBeNull();
        fireEvent.click(within(grupoElementos()).getByRole('button', { name: /^Fogo/ }));
        expect(nomes()).toEqual(['Bola de Fogo', 'Chama Azul']);
        fireEvent.click(aba('Ataques'));
        fireEvent.click(aba('Grimório'));
        expect(nomes()).toHaveLength(5);
    });
    it('a trava de Acerto aparece durante a busca', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.click(aba('Grimório'));
        expect(document.querySelector('.mapa-3d-hotbar-trava')).toBeNull();
        digitar('fogo');
        expect(document.querySelector('.mapa-3d-hotbar-trava')).toBeTruthy();
    });
});

describe('Filtro por elemento', () => {
    it('chips no Grimório com contagem; filtrar e voltar com Todos', () => {
        render(<BarraDeAcoes3D />);
        expect(grupoElementos()).toBeNull(); // aba Ataques
        fireEvent.click(aba('Grimório'));
        const g = within(grupoElementos());
        expect(g.getAllByRole('button').map(b => b.textContent)).toEqual(['Todos', 'Fogo 2', 'Raio 1', 'Gelo 1']);
        fireEvent.click(g.getByRole('button', { name: /^Raio/ }));
        expect(nomes()).toEqual(['Relâmpago']);
        expect(g.getByRole('button', { name: /^Raio/ }).getAttribute('aria-pressed')).toBe('true');
        expect(g.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(g.getByRole('button', { name: /^Raio/ })); // clicar de novo solta
        expect(nomes()).toHaveLength(5);
        fireEvent.click(g.getByRole('button', { name: /^Gelo/ }));
        fireEvent.click(g.getByRole('button', { name: 'Todos' }));
        expect(nomes()).toHaveLength(5);
        expect(g.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
    });
    it('slot ganha --cor-slot e .ligado pelo elemento/equipado', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.click(aba('Grimório'));
        expect(slot('Bola de Fogo').style.getPropertyValue('--cor-slot')).not.toBe('');
        expect(slot('Bola de Fogo').className).toContain('ligado');
        expect(slot('Sem Elemento').style.getPropertyValue('--cor-slot')).toBe('');
    });
    it('escondidos com 1 elemento só', () => {
        ctxMock.valor = ctx(fichaSoTecnicas(4, 'Fogo'));
        render(<BarraDeAcoes3D />);
        expect(grupoElementos()).toBeNull();
    });
    it('escondidos durante a busca', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.click(aba('Grimório'));
        expect(grupoElementos()).toBeTruthy();
        digitar('fogo');
        expect(grupoElementos()).toBeNull();
    });
    it('filtro volta à página 1', () => {
        const ficha = { ataquesElementais: [...Array.from({ length: 12 }, (_, i) => tec('f' + i, 'Fogo ' + i, 'Fogo')), tec('g1', 'Gelo 1', 'Gelo')] };
        ctxMock.valor = ctx(ficha);
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
        expect(screen.getByRole('group', { name: 'Página 2 de 2' })).toBeTruthy();
        fireEvent.click(within(grupoElementos()).getByRole('button', { name: /^Gelo/ }));
        expect(nomes()).toEqual(['Gelo 1']);
    });
});

describe('Páginas', () => {
    it('bolinhas navegam e o rótulo acompanha', () => {
        ctxMock.valor = ctx(fichaSoTecnicas(25));
        render(<BarraDeAcoes3D />);
        expect(screen.getByRole('group', { name: 'Página 1 de 3' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Página 3' }));
        expect(screen.getByRole('group', { name: 'Página 3 de 3' })).toBeTruthy();
        expect(nomes()).toEqual(['Tec 20', 'Tec 21', 'Tec 22', 'Tec 23', 'Tec 24']);
        expect(screen.getByRole('button', { name: 'Página 3' }).getAttribute('aria-current')).toBe('page');
        fireEvent.keyDown(document.body, { key: '1' });
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m20');
    });
    it('12 páginas ainda tem bolinhas; 13 vira texto', () => {
        ctxMock.valor = ctx(fichaSoTecnicas(120));
        const { unmount } = render(<BarraDeAcoes3D />);
        expect(screen.getByRole('group', { name: 'Página 1 de 12' })).toBeTruthy();
        expect(document.querySelectorAll('.mapa-3d-hotbar-bolinha')).toHaveLength(12);
        unmount();
        ctxMock.valor = ctx(fichaSoTecnicas(121));
        render(<BarraDeAcoes3D />);
        expect(document.querySelectorAll('.mapa-3d-hotbar-bolinha')).toHaveLength(0);
        expect(screen.getByText('Página 1 de 13')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
        expect(screen.getByText('Página 2 de 13')).toBeTruthy();
    });
    it('uma página só: sem bolinhas, setas nem texto', () => {
        render(<BarraDeAcoes3D />);
        expect(document.querySelector('.mapa-3d-hotbar-bolinhas')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Próxima página' })).toBeNull();
        expect(document.querySelector('.mapa-3d-hotbar-paginas')).toBeNull();
    });
    it('rodinha troca de página, com freio de 150ms e limites', () => {
        ctxMock.valor = ctx(fichaSoTecnicas(25));
        let agora = 10000;
        vi.spyOn(Date, 'now').mockImplementation(() => agora);
        render(<BarraDeAcoes3D />);
        const rotulo = () => document.querySelector('.mapa-3d-hotbar-bolinhas').getAttribute('aria-label');
        fireEvent.wheel(slotsEl(), { deltaY: 100 });
        expect(rotulo()).toBe('Página 2 de 3');
        agora += 50; // dentro do freio: ignora
        fireEvent.wheel(slotsEl(), { deltaY: 100 });
        expect(rotulo()).toBe('Página 2 de 3');
        agora += 200;
        fireEvent.wheel(slotsEl(), { deltaY: 100 });
        expect(rotulo()).toBe('Página 3 de 3');
        agora += 200;
        fireEvent.wheel(slotsEl(), { deltaY: 100 }); // já na última
        expect(rotulo()).toBe('Página 3 de 3');
        agora += 200;
        fireEvent.wheel(slotsEl(), { deltaY: -100 });
        expect(rotulo()).toBe('Página 2 de 3');
        agora += 200;
        fireEvent.wheel(slotsEl(), { deltaY: 0 });
        expect(rotulo()).toBe('Página 2 de 3');
    });
    it('rodinha com uma página só não faz nada', () => {
        render(<BarraDeAcoes3D />);
        expect(() => fireEvent.wheel(slotsEl(), { deltaY: 100 })).not.toThrow();
        expect(document.querySelector('.mapa-3d-hotbar-bolinhas')).toBeNull();
    });
});
