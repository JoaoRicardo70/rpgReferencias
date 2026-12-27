import React from 'react';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import CatalogoForca from './CatalogoForca';
import { CATALOGO_FORCA } from '../../core/forcaCatalogo';

const FAIXA = 'luz-limpar-a-mente'; // custo 10-50, Lado da Luz
const tec = CATALOGO_FORCA.find(t => t.id === FAIXA);
const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const conexao = (luz, extra = {}) => ({ energiaForca: { max: 200 }, forcaConexao: { acesso: true, afinidades: { luz, sombrio: 0, neutro: 0 }, tecnicas: {}, ...extra } });
const originalUpdate = useStore.getState().updateFichaAlvo;

const montar = ({ isMestre = true, personagens, minhaFicha = conexao(100) } = {}) => {
    useStore.setState({
        isMestre, meuNome: 'Mestra', minhaFicha,
        personagens: personagens || {
            Aaa_Orc: { isNPC: true }, Bruno: conexao(0), Zeca: conexao(100), Carla: {}, Goblin: { bio: { mesa: 'npc' } },
        },
    });
    return render(<CatalogoForca />);
};
const itens = () => Array.from(document.querySelectorAll('.forca-catalogo-item'));
const item = (nome = tec.nome) => itens().find(li => li.querySelector('b').textContent.endsWith(` ${nome}`));
const filtrar = (rotulo, value) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
const escolher = (nome) => filtrar('Ensinar para', nome);
const ensinar = (nome = tec.nome) => fireEvent.click(within(item(nome)).getByRole('button', { name: `Ensinar ${nome}` }));
const total = () => {
    const mais = screen.queryByText(/^Mostrar mais/);
    return itens().length + (mais ? Number(mais.textContent.match(/\((\d+)\)/)[1]) : 0);
};

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, meuNome: '', minhaFicha: {}, personagens: {}, updateFichaAlvo: originalUpdate }); });

describe('CatalogoForca - visibilidade e seletor', () => {
    it.each([[false], [undefined], ['sim'], [1]])('não renderiza com isMestre = %s', (isMestre) => {
        useStore.setState({ isMestre, meuNome: 'Ana', minhaFicha: {}, personagens: {} });
        const { container } = render(<CatalogoForca />);
        expect(container.firstChild).toBeNull();
    });
    it('lista jogadores primeiro e NPCs depois, incluindo a ficha do Mestre', () => {
        montar();
        const opcoes = Array.from(screen.getByLabelText('Ensinar para').options).map(o => o.textContent);
        expect(opcoes).toEqual(['Ensinar para...', '🧑 Bruno', '🧑 Carla', '🧑 Mestra', '🧑 Zeca', '👹 Aaa_Orc', '👹 Goblin']);
    });
    it('não duplica o Mestre quando ele já está em personagens', () => {
        montar({ personagens: { Mestra: {}, Bruno: {} } });
        expect(screen.getByLabelText('Ensinar para').options).toHaveLength(3);
    });
    it('Ensinar fica desativado até escolher alguém', () => {
        montar();
        const botoes = () => screen.getAllByRole('button', { name: /^Ensinar / });
        expect(botoes()).toHaveLength(30);
        expect(botoes().every(b => b.disabled)).toBe(true);
        escolher('Bruno');
        expect(botoes().every(b => !b.disabled)).toBe(true);
        escolher('');
        expect(botoes().every(b => b.disabled)).toBe(true);
    });
});

describe('CatalogoForca - ensinar', () => {
    it('ensina outro personagem e salva a ficha alvo', () => {
        const spy = vi.fn(originalUpdate);
        useStore.setState({ updateFichaAlvo: spy });
        montar();
        escolher('Bruno');
        ensinar();
        expect(spy).toHaveBeenCalledWith('Bruno', expect.any(Function));
        const { personagens, minhaFicha } = useStore.getState();
        expect(personagens.Bruno.forcaConexao.tecnicas[FAIXA]).toEqual({ maestriaPct: 0, usos: 0 });
        expect(minhaFicha.forcaConexao.tecnicas[FAIXA]).toBeUndefined();
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledExactlyOnceWith('Bruno');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(screen.getByRole('status').textContent).toBe(`✔ Bruno aprendeu ${tec.nome}.`);
        expect(within(item()).getByText('✔ Conhecida')).toBeTruthy();
        expect(within(item()).queryByRole('button')).toBeNull();
        escolher('Zeca');
        expect(screen.queryByRole('status')).toBeNull();
        expect(within(item()).queryByText('✔ Conhecida')).toBeNull();
    });
    it('ensina uma ficha sem forcaConexao', () => {
        montar();
        escolher('Carla');
        ensinar();
        expect(useStore.getState().personagens.Carla.forcaConexao.tecnicas[FAIXA]).toEqual({ maestriaPct: 0, usos: 0 });
    });
    it('ensina a própria ficha do Mestre pelo salvar normal', () => {
        montar();
        escolher('Mestra');
        ensinar();
        expect(useStore.getState().minhaFicha.forcaConexao.tecnicas[FAIXA]).toEqual({ maestriaPct: 0, usos: 0 });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(sync.salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(within(item()).getByText('✔ Conhecida')).toBeTruthy();
    });
    it('updateFichaAlvo devolvendo false mostra o erro e não salva', () => {
        useStore.setState({ updateFichaAlvo: vi.fn(() => false) });
        montar();
        escolher('Bruno');
        ensinar();
        expect(screen.getByRole('status').textContent).toBe(`Não consegui ensinar ${tec.nome} a Bruno.`);
        expect(sync.salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('aluno que saiu da mesa depois de escolhido mostra o erro', () => {
        montar();
        escolher('Bruno');
        act(() => useStore.setState({ personagens: {} }));
        ensinar();
        expect(screen.getByRole('status').textContent).toBe(`Não consegui ensinar ${tec.nome} a Bruno.`);
        expect(sync.salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
    });
});

describe('CatalogoForca - sincronização da ficha alvo', () => {
    it('inicia ao escolher, para ao trocar e ao desmontar', () => {
        const { unmount } = montar();
        expect(sync.iniciarSincronizacaoFichaAlvo).not.toHaveBeenCalled();
        escolher('Bruno');
        expect(sync.iniciarSincronizacaoFichaAlvo).toHaveBeenCalledExactlyOnceWith('Bruno');
        expect(sync.pararSincronizacaoFichaAlvo).not.toHaveBeenCalled();
        ensinar();
        expect(sync.iniciarSincronizacaoFichaAlvo).toHaveBeenCalledTimes(1);
        escolher('Zeca');
        expect(sync.pararSincronizacaoFichaAlvo).toHaveBeenCalledExactlyOnceWith('Bruno');
        expect(sync.iniciarSincronizacaoFichaAlvo).toHaveBeenLastCalledWith('Zeca');
        unmount();
        expect(sync.pararSincronizacaoFichaAlvo).toHaveBeenCalledTimes(2);
        expect(sync.pararSincronizacaoFichaAlvo).toHaveBeenLastCalledWith('Zeca');
    });
    it('não sincroniza a ficha do próprio Mestre', () => {
        const { unmount } = montar();
        escolher('Mestra');
        unmount();
        expect(sync.iniciarSincronizacaoFichaAlvo).not.toHaveBeenCalled();
        expect(sync.pararSincronizacaoFichaAlvo).not.toHaveBeenCalled();
    });
    it('trocar de outro para o Mestre para só a anterior', () => {
        montar();
        escolher('Bruno');
        escolher('Mestra');
        expect(sync.pararSincronizacaoFichaAlvo).toHaveBeenCalledExactlyOnceWith('Bruno');
        expect(sync.iniciarSincronizacaoFichaAlvo).toHaveBeenCalledTimes(1);
    });
});

describe('CatalogoForca - filtros e paginação', () => {
    it('filtra por Lado, Família (inclusive sem Família) e tipo', () => {
        montar();
        expect(total()).toBe(CATALOGO_FORCA.length);
        filtrar('Filtrar por Lado', 'neutro');
        expect(total()).toBe(CATALOGO_FORCA.filter(t => t.lado === 'neutro').length);
        filtrar('Filtrar por Lado', '');
        filtrar('Filtrar por Família', 'solar');
        expect(total()).toBe(CATALOGO_FORCA.filter(t => t.familia === 'solar').length);
        filtrar('Filtrar por tipo', 'ultimate');
        expect(total()).toBe(CATALOGO_FORCA.filter(t => t.familia === 'solar' && t.categoria === 'ultimate').length);
        filtrar('Filtrar por tipo', '');
        filtrar('Filtrar por Família', '-');
        expect(total()).toBe(CATALOGO_FORCA.filter(t => !t.familia).length);
    });
    it('busca ignora acento, caixa e espaços', () => {
        montar();
        filtrar('Buscar técnica da Força', '  VINCULO ANIMAL ');
        expect(item('Vínculo Animal')).toBeTruthy();
        expect(total()).toBe(CATALOGO_FORCA.filter(t => semAcento(`${t.nome} ${t.original} ${t.descricao}`).includes('vinculo animal')).length);
    });
    it('Mostrar mais pagina de 30 em 30 e filtrar volta ao começo', () => {
        montar();
        expect(itens()).toHaveLength(30);
        fireEvent.click(screen.getByText(`Mostrar mais (${CATALOGO_FORCA.length - 30})`));
        expect(itens()).toHaveLength(60);
        filtrar('Filtrar por Lado', 'luz');
        expect(itens()).toHaveLength(Math.min(30, CATALOGO_FORCA.filter(t => t.lado === 'luz').length));
    });
    it('mostra o texto de resultado vazio', () => {
        montar();
        filtrar('Buscar técnica da Força', 'zzzzz');
        expect(itens()).toHaveLength(0);
        expect(screen.getByText('Nenhuma técnica com esse filtro.')).toBeTruthy();
        expect(screen.queryByText(/^Mostrar mais/)).toBeNull();
    });
});

describe('CatalogoForca - custo e aviso de acesso', () => {
    it('o custo usa a afinidade do personagem escolhido', () => {
        montar();
        const info = () => item().querySelector('.forca-catalogo-info').textContent;
        expect(info()).toContain('custo pela afinidade');
        escolher('Zeca');
        expect(info()).toContain('10% a 50%');
        escolher('Bruno');
        expect(info()).toContain('15% a 75%');
        escolher('Mestra');
        expect(info()).toContain('10% a 50%');
    });
    it('técnica sem número mostra "maestria"', () => {
        montar();
        filtrar('Buscar técnica da Força', 'Telekinesis');
        escolher('Zeca');
        expect(item('Telecinese').querySelector('.forca-catalogo-info').textContent).toContain('maestria');
    });
    it('avisa só quando o escolhido não tem acesso', () => {
        montar();
        const aviso = () => screen.queryByText(/ainda não tem a conexão com a Força liberada/);
        expect(aviso()).toBeNull();
        escolher('Carla');
        expect(aviso().textContent).toContain('Carla');
        escolher('Bruno');
        expect(aviso()).toBeNull();
    });
});
