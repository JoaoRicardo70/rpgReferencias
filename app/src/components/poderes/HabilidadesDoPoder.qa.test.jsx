import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import HabilidadesDoPoder from './HabilidadesDoPoder';
import { UsoDiretoUsar } from './UsoDireto';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { getAcoesExibicao } from '../../core/acoes';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
// Item de uso direto do Grimorio (ficha.poderes). `direto` guarda so os efeitos; o resto e do proprio item.
const item = (extra = {}) => ({ id: 'i1', nome: 'Limbo', descricao: 'texto longo', categoria: 'habilidade', uso: 'direto', ativa: false, efeitos: [], efeitosPassivos: [], tipoAcao: 'livre', direto: {}, ...extra });
const mae = (extra = {}) => ({ id: 7, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, efeitos: [], efeitosPassivos: [], ...extra });
const ficha = (poderes, extra = {}) => ({
    vida: stat(1), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes, inventario: [], passivas: [], combate: {},
    acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 2, atual: 2 }, reacao: { max: 2, atual: 2 } }, ...extra,
});
const preparar = (poderes = [item()], extra) => useStore.setState({ minhaFicha: ficha(poderes, extra), meuNome: 'Aria', personagens: {}, cenario: {}, isMestre: false });
const eu = () => useStore.getState().minhaFicha;
const poderAtual = (id = 'i1') => eu().poderes.find(p => String(p.id) === String(id));
// Relê o item da store a cada render, como o Grimorio faz.
function Vivo({ id = 'i1', ...resto }) { const p = useStore(s => s.minhaFicha.poderes.find(x => String(x.id) === String(id))); return <UsoDiretoUsar poder={p} {...resto} />; }
const usar = (nome = 'Limbo') => fireEvent.click(screen.getByRole('button', { name: `Usar ${nome}` }));
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0]);
const status = () => screen.getByRole('status').textContent;
const digitar = (el, valor) => fireEvent.change(el, { target: { value: valor } });

beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {} }); });

describe('UsoDiretoUsar - usar', () => {
    it('publica: feed sem privado, com dado, efeito e custo; estado gravado', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        preparar([item({ direto: { dados: '2d6+1', efeitoMesa: 'empurra o alvo' }, custoPorTurno: { valor: 10, modo: 'fixo', energia: 'mana' }, usosMax: 2, usosPor: 'descanso', recargaTurnos: 2 })]);
        render(<Vivo compacto />);
        usar();
        expect(feed()).toHaveLength(1);
        const e = feed()[0];
        expect(e).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA' });
        expect('privado' in e).toBe(false);
        expect(e.texto).toContain('Aria usou Limbo');
        expect(e.texto).toContain('2d6+1: 3');
        expect(e.texto).toContain('Mestre resolve: empurra o alvo');
        expect(e.texto).toContain('mana');
        expect(e.texto).toContain('ao usar');
        expect(eu().mana.atual).toBe(90 * F);
        expect(eu().combate.usosPoderes.i1.n).toBe(1);
        expect(poderAtual().recargaRestante).toBe(2);
        expect(poderAtual().ativa).toBe(false);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(status()).toContain('Usada');
        expect(screen.getByText(/1\/2 usos/)).toBeTruthy();
    });
    it.each([
        ['secreta', { direto: { secreta: true } }, false],
        ['Genjutsu', { genjutsu: { rank: 3, sentidos: ['visao'] } }, true],
    ])('%s: entrada privada para o Mestre', (_n, extra, genjutsu) => {
        preparar([item(extra)]);
        render(<Vivo />);
        usar();
        expect(feed()[0].privado).toBe(true);
        expect(feed()[0].rotuloPrivado).toContain('só o Mestre');
        expect(feed()[0].texto.includes('Ilusões')).toBe(genjutsu);
        expect(status()).toContain('só o Mestre foi avisado');
    });
    it('requisito de Poder ligado nao atendido: avisa e nao gasta nada; ligado, usa', () => {
        let agora = 1000;
        vi.spyOn(Date, 'now').mockImplementation(() => agora);
        preparar([mae({ ativa: false }), item({ tipoAcao: 'acao', usosMax: 1, usosPor: 'descanso', requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 7, nome: 'Olho Rubro' } }] })]);
        render(<Vivo />);
        usar();
        expect(status()).toContain('"Limbo" precisa de');
        expect(status()).toContain('Olho Rubro');
        expect(feed()).toHaveLength(0);
        expect(eu().acoes.padrao.atual).toBe(2);
        expect(eu().combate).toEqual({});
        act(() => { useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, poderes: s.minhaFicha.poderes.map(p => (p.id === 7 ? { ...p, ativa: true } : p)) } })); });
        agora += 1000;
        usar();
        expect(feed()).toHaveLength(1);
        expect(eu().combate.usosPoderes.i1.n).toBe(1);
    });
    it('sem energia: nao gasta a Acao nem o uso', () => {
        preparar([item({ tipoAcao: 'acao', usosMax: 2, usosPor: 'cena', custoPorTurno: { valor: 5000, modo: 'fixo', energia: 'mana' } })]);
        render(<Vivo />);
        usar();
        expect(status()).toBe('Sem mana para o custo.');
        expect(eu().acoes.padrao.atual).toBe(2);
        expect(eu().combate).toEqual({});
        expect(feed()).toHaveLength(0);
    });
    it.each([['acao', 'padrao'], ['bonus', 'bonus'], ['reacao', 'reacao']])('tipoAcao %s gasta a Acao %s', (tipoAcao, chave) => {
        preparar([item({ tipoAcao })]);
        const antes = getAcoesExibicao(eu())[chave].atual;
        render(<Vivo />);
        usar();
        expect(getAcoesExibicao(eu())[chave].atual).toBe(antes - 1);
    });
    it('tipoAcao vazio gasta a Acao padrao (Habilidade de uso direto vale como Acao)', () => {
        preparar([item({ tipoAcao: '' })]);
        const antes = getAcoesExibicao(eu()).padrao.atual;
        render(<Vivo />);
        usar();
        expect(getAcoesExibicao(eu()).padrao.atual).toBe(antes - 1);
    });
    it('Acao Livre e Movimento nao gastam Acao controlada', () => {
        preparar([item({ tipoAcao: 'livre' })]);
        render(<Vivo />);
        usar();
        expect(eu().acoes).toEqual({ padrao: { max: 2, atual: 2 }, bonus: { max: 2, atual: 2 }, reacao: { max: 2, atual: 2 } });
        expect(feed()).toHaveLength(1);
    });
    it('sem Acao e cancelando a confirmacao: nada e gasto', () => {
        preparar([item({ tipoAcao: 'reacao', usosMax: 1, usosPor: 'descanso' })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, acoes: { ...s.minhaFicha.acoes, reacao: { max: 2, atual: 0 } } } }));
        window.confirm = vi.fn(() => false);
        render(<Vivo />);
        usar();
        expect(window.confirm).toHaveBeenCalled();
        expect(feed()).toHaveLength(0);
        expect(eu().combate).toEqual({});
    });
    it('sem Acao mas confirmando: usa mesmo assim', () => {
        preparar([item({ tipoAcao: 'reacao' })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, acoes: { ...s.minhaFicha.acoes, reacao: { max: 2, atual: 0 } } } }));
        render(<Vivo />);
        usar();
        expect(window.confirm).toHaveBeenCalled();
        expect(feed()).toHaveLength(1);
    });
    it('duplo clique usa uma vez; depois de 500ms usa de novo', () => {
        let agora = 10000;
        vi.spyOn(Date, 'now').mockImplementation(() => agora);
        preparar([item({ usosMax: 5, usosPor: 'descanso' })]);
        render(<Vivo />);
        usar(); usar();
        expect(feed()).toHaveLength(1);
        agora += 600;
        usar();
        expect(feed()).toHaveLength(2);
        expect(eu().combate.usosPoderes.i1.n).toBe(2);
    });
    it('usos esgotados: avisa, nao gasta Acao e nao manda ao feed', () => {
        preparar([item({ tipoAcao: 'acao', usosMax: 1, usosPor: 'descanso' })]);
        render(<Vivo />);
        let agora = 1000;
        vi.spyOn(Date, 'now').mockImplementation(() => agora);
        usar();
        agora += 1000;
        usar();
        expect(status()).toContain('Sem usos');
        expect(feed()).toHaveLength(1);
        expect(eu().acoes.padrao.atual).toBe(1);
        expect(eu().combate.usosPoderes.i1.n).toBe(1);
    });
    it('recarga: depois de usar, o item fica em recarga e o botao avisa', () => {
        preparar([item({ recargaTurnos: 2 })]);
        render(<Vivo />);
        let agora = 1000;
        vi.spyOn(Date, 'now').mockImplementation(() => agora);
        usar();
        agora += 1000;
        usar();
        expect(status()).toBe('Limbo em recarga: faltam 2 turnos');
        expect(feed()).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Usar Limbo' }).getAttribute('aria-disabled')).toBe('true');
        expect(screen.getByRole('button', { name: 'Usar Limbo' }).title).toBe('Limbo em recarga: faltam 2 turnos');
    });
    it('botao sem impedimento nao fica aria-disabled', () => {
        preparar();
        render(<Vivo />);
        expect(screen.getByRole('button', { name: 'Usar Limbo' }).getAttribute('aria-disabled')).toBe('false');
    });
    it('Habilidade de Raca bloqueada nao e usada', () => {
        preparar([item({ categoria: 'habilidadeRaca', bloqueio: { ativo: true, motivo: 'Ainda dorme' } })]);
        render(<Vivo />);
        usar();
        expect(status()).toContain('bloqueada');
        expect(feed()).toHaveLength(0);
    });
    it('item inexistente na ficha (apagado enquanto a tela estava aberta) nao gasta nada e avisa', () => {
        preparar([item()]);
        const velho = poderAtual();
        render(<UsoDiretoUsar poder={velho} />);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, poderes: [] } }));
        usar();
        expect(status()).toBeTruthy();
        expect(feed()).toHaveLength(0);
    });
    it('passiva, item que nao e direto e poder nulo nao tem botao Usar', () => {
        preparar([item({ direto: { passiva: true } })]);
        const { container, rerender } = render(<Vivo />);
        expect(screen.queryByRole('button', { name: /^Usar/ })).toBeNull();
        expect(container.innerHTML).toBe('');
        rerender(<UsoDiretoUsar poder={item({ uso: 'ligar' })} />);
        expect(container.innerHTML).toBe('');
        rerender(<UsoDiretoUsar poder={null} />);
        expect(container.innerHTML).toBe('');
    });
    it('compacto mostra nome e selos; nao compacto so o botao', () => {
        preparar([item({ direto: { dano: { valor: '300' }, alvo: 'um' } })]);
        const { container, rerender } = render(<Vivo />);
        expect(container.querySelector('.hab-selo')).toBeNull();
        expect(container.querySelector('.uso-direto--compacto')).toBeNull();
        rerender(<Vivo compacto />);
        expect(container.querySelector('.uso-direto--compacto')).not.toBeNull();
        expect(screen.getByText('💥 300')).toBeTruthy();
        expect(screen.getByText('Limbo')).toBeTruthy();
    });
});

describe('UsoDiretoUsar - Mestre na ficha de outro personagem', () => {
    it('gasta na ficha do alvo, salva o alvo e usa o nome dele no feed', async () => {
        preparar();
        useStore.setState({ isMestre: true, meuNome: 'Narrador', personagens: { Borin: ficha([item({ tipoAcao: 'acao', usosMax: 1, usosPor: 'descanso' })]) } });
        const poder = useStore.getState().personagens.Borin.poderes[0];
        render(<FichaAlvoProvider nome="Borin"><UsoDiretoUsar poder={poder} /></FichaAlvoProvider>);
        const antes = getAcoesExibicao(useStore.getState().personagens.Borin).padrao.atual;
        await act(async () => { usar(); });
        const alvo = useStore.getState().personagens.Borin;
        expect(alvo.combate.usosPoderes.i1.n).toBe(1);
        expect(getAcoesExibicao(alvo).padrao.atual).toBe(antes - 1);
        expect(eu().combate).toEqual({});
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Borin');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(feed()[0].texto).toContain('Borin usou Limbo');
    });
});

describe('HabilidadesDoPoder - cria itens de uso direto que nascem do Poder', () => {
    const abrirNova = () => fireEvent.click(screen.getByRole('button', { name: /\+ Habilidade que nasce daqui/ }));
    const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar Habilidade' }));
    const nome = () => screen.getByLabelText('Nome da Habilidade');
    const novos = () => eu().poderes.slice(1);

    it('nao renderiza para Poder inexistente e nao tem Editar/Apagar/Usar', () => {
        preparar([mae()]);
        const { container, rerender } = render(<HabilidadesDoPoder poderId={999} />);
        expect(container.innerHTML).toBe('');
        rerender(<HabilidadesDoPoder poderId={7} />);
        expect(screen.queryByRole('button', { name: /Editar|Apagar|^Usar/ })).toBeNull();
        expect(screen.getByRole('button', { name: /Importar do texto/ })).toBeTruthy();
    });
    it('valida nome, dado e custo antes de salvar', () => {
        preparar([mae()]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('nome');
        digitar(nome(), 'Limbo');
        digitar(screen.getByPlaceholderText('1d4'), 'muito');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Dado inválido');
        digitar(screen.getByPlaceholderText('1d4'), '');
        digitar(screen.getByLabelText(/Custo ao usar/, { selector: 'input' }), '150');
        digitar(screen.getByLabelText('Modo do custo'), 'percMax');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Custo inválido');
        digitar(screen.getByLabelText('Modo do custo'), 'fixo');
        digitar(screen.getByLabelText(/Custo ao usar/, { selector: 'input' }), '-3');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Custo inválido');
        expect(eu().poderes).toHaveLength(1);
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('cria com todos os campos: vira item na lista, com origem e requisito do Poder', () => {
        preparar([mae({ pasta: 'Olhos' })]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        digitar(nome(), '  Sombra ✨ ');
        digitar(screen.getByLabelText(/Como se usa/), 'reacao');
        digitar(screen.getByPlaceholderText('1d4'), 'D8+2');
        digitar(screen.getByLabelText(/Custo ao usar/, { selector: 'input' }), '5');
        digitar(screen.getByLabelText('Energia do custo'), 'aura');
        digitar(screen.getByPlaceholderText('livre'), '3');
        digitar(screen.getByLabelText('Efeito que o Mestre resolve'), 'cega');
        fireEvent.click(screen.getByLabelText(/Não anunciar/));
        fireEvent.click(screen.getByLabelText(/Esta Habilidade é um Genjutsu/));
        salvar();
        expect(novos()).toHaveLength(1);
        const [it] = novos();
        expect(it).toMatchObject({
            nome: 'Sombra ✨', categoria: 'habilidade', uso: 'direto', ativa: false, tipoAcao: 'reacao', pasta: 'Olhos',
            custoPorTurno: [{ valor: 5, modo: 'fixo', energia: 'aura' }], usosMax: 3, usosPor: 'descanso', genjutsu: { rank: 1 },
            nasceDe: { tipo: 'poder', id: 7, nome: 'Olho Rubro' },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 7, nome: 'Olho Rubro' } }],
            direto: { dados: '1d8+2', efeitoMesa: 'cega', secreta: true },
        });
        expect(it.id).toMatch(/^hbm_7_/);
        expect(JSON.stringify(it)).not.toContain('undefined');
        expect(eu().poderes[0]).not.toHaveProperty('habilidades');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(screen.getByRole('status').textContent).toContain('Sombra');
        expect(screen.getByRole('status').textContent).toContain('Olho Rubro');
        expect(screen.queryByLabelText('Nome da Habilidade')).toBeNull();
    });
    it('"Pode ser usada sem ativar o Poder" nao cria o requisito', () => {
        preparar([mae()]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        digitar(nome(), 'Eco');
        fireEvent.click(screen.getByLabelText(/sem ativar o Poder/));
        salvar();
        expect(novos()[0]).not.toHaveProperty('requisitos');
        expect(novos()[0].nasceDe.id).toBe(7);
    });
    it('Passiva cria item passivo (sem Acao, sem efeitos automaticos)', () => {
        preparar([mae()]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        digitar(nome(), 'Aura Fixa');
        digitar(screen.getByLabelText(/Como se usa/), 'passiva');
        expect(screen.queryByRole('button', { name: /Efeitos automáticos/ })).toBeNull();
        salvar();
        expect(novos()[0]).toMatchObject({ tipoAcao: '', direto: { passiva: true } });
    });
    it('cancelar nao cria nada', () => {
        preparar([mae()]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        digitar(nome(), 'Outro');
        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(eu().poderes).toHaveLength(1);
        expect(screen.queryByLabelText('Nome da Habilidade')).toBeNull();
    });
    it('criar duas seguidas gera itens distintos', () => {
        preparar([mae()]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova(); digitar(nome(), 'Um'); salvar();
        abrirNova(); digitar(nome(), 'Dois'); salvar();
        expect(novos().map(p => p.nome)).toEqual(['Um', 'Dois']);
        expect(new Set(novos().map(p => p.id)).size).toBe(2);
    });
    it('item criado ja e usavel pelo botao Usar quando o Poder esta ligado', () => {
        preparar([mae()]);
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova(); digitar(nome(), 'Raio'); salvar();
        cleanup();
        render(<Vivo id={novos()[0].id} />);
        usar('Raio');
        expect(feed()).toHaveLength(1);
        expect(feed()[0].texto).toContain('Aria usou Raio');
    });
    it('na ficha de outro personagem (Mestre) grava na ficha dele', async () => {
        preparar([mae()]);
        useStore.setState({ isMestre: true, meuNome: 'Narrador', personagens: { Borin: ficha([mae()]) } });
        render(<FichaAlvoProvider nome="Borin"><HabilidadesDoPoder poderId={7} /></FichaAlvoProvider>);
        await act(async () => { abrirNova(); });
        digitar(nome(), 'Raio');
        await act(async () => { salvar(); });
        expect(useStore.getState().personagens.Borin.poderes).toHaveLength(2);
        expect(eu().poderes).toHaveLength(1);
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Borin');
    });
});
