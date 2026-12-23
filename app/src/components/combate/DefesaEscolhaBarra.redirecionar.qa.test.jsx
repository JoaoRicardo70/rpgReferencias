import React from 'react';
import { render, cleanup, screen, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DefesaEscolhaBarra from './DefesaEscolhaBarra';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const em = (x, y) => ({ posicao: { x, y, cenaId: 'default' } });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const desorientar = (alcance = 1) => ({ id: 'dz', nome: 'Desorientar', efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: 'redirecionar', valor: alcance }] });
const comPoder = (pos, over = {}) => ficha({ poderes: [desorientar()], ...pos, ...over });
const cenario = (over = {}) => ({ ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [], ...over });
const pedido = (extra = {}) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Heroi'], ...extra } });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const barra = () => screen.queryByRole('region', { name: 'Escolha de defesa' });
const botaoRedirecionar = () => screen.queryByRole('button', { name: /Redirecionar/ });
const seletor = () => screen.queryByLabelText('Em quem Heroi joga o golpe');
const opcoes = () => Array.from(seletor().querySelectorAll('option')).map(o => o.value);
let aviso;

function preparar(over = {}) {
    aviso = vi.fn();
    useStore.setState({
        mesaId: 'mesa-teste', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), alvoSelecionado: null, adicionarAviso: aviso,
        minhaFicha: comPoder(em(5, 5)), feedCombate: [pedido()],
        personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)), Amigo: ficha(em(4, 5)), Longe: ficha(em(9, 9)) },
        ...over,
    });
}

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); preparar(); });
afterEach(() => cleanup());

describe('DefesaEscolhaBarra - Redirecionar: aparece e some', () => {
    it('com Reacao, o poder e gente ao lado: mostra o seletor so com quem esta ao lado e mantem Esquiva e Bloqueio', () => {
        render(<DefesaEscolhaBarra />);
        expect(screen.getByRole('button', { name: 'Esquiva de Heroi' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Bloqueio de Heroi' })).toBeTruthy();
        expect(botaoRedirecionar()).toBeTruthy();
        expect(opcoes()).toEqual(['Aliado', 'Amigo']);
        expect(barra().textContent).toMatch(/Desorientar \(Reação\): jogar o golpe em/);
    });
    it('nunca lista o atacante, quem esta longe nem caidos', () => {
        preparar({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha({ vida: { atual: 0 }, ...em(6, 5) }), Amigo: ficha(em(4, 5)), Longe: ficha(em(9, 9)) } });
        render(<DefesaEscolhaBarra />);
        expect(opcoes()).toEqual(['Amigo']);
    });
    it.each([
        ['golpe em area', { feedCombate: [pedido({ area: true })] }],
        ['golpe ja redirecionado', { feedCombate: [pedido({ semRedirecionar: true })] }],
        ['sem o poder', { minhaFicha: ficha(em(5, 5)) }],
        ['sem Reacao sobrando', { minhaFicha: comPoder(em(5, 5), { acoes: { reacao: { atual: 0 } } }) }],
        ['imobilizado', { minhaFicha: comPoder(em(5, 5), { condicoes: [{ id: 'imobilizado', stacks: 1 }] }) }],
        ['incapacitado', { minhaFicha: comPoder(em(5, 5), { condicoes: [{ id: 'incapacitado', stacks: 1 }] }) }],
        ['ninguem ao lado', { personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Longe: ficha(em(9, 9)) } }],
        ['so o atacante ao lado', { personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }) } }],
    ])('%s: nao oferece Redirecionar, mas Esquiva e Bloqueio seguem', (_n, over) => {
        preparar(over);
        render(<DefesaEscolhaBarra />);
        expect(botaoRedirecionar()).toBeNull();
        expect(seletor()).toBeNull();
        expect(screen.getByRole('button', { name: 'Esquiva de Heroi' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Bloqueio de Heroi' })).toBeTruthy();
    });
    it('a opcao some quando a Reacao acaba durante a tela aberta', () => {
        render(<DefesaEscolhaBarra />);
        expect(botaoRedirecionar()).toBeTruthy();
        act(() => { useStore.setState({ minhaFicha: comPoder(em(5, 5), { acoes: { reacao: { atual: 0 } } }) }); });
        expect(botaoRedirecionar()).toBeNull();
    });
    it('a opcao some quando o ultimo vizinho se afasta', () => {
        preparar({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) } });
        render(<DefesaEscolhaBarra />);
        expect(botaoRedirecionar()).toBeTruthy();
        act(() => { useStore.setState({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(9, 9)) } }); });
        expect(botaoRedirecionar()).toBeNull();
    });
    it('terceiro jogador (nao e o alvo) nunca ve a opcao', () => {
        preparar({ meuNome: 'Curioso', fichaDono: 'Curioso', minhaFicha: ficha(), personagens: { Vilao: ficha({ isNPC: true }), Heroi: comPoder(em(5, 5)), Aliado: ficha(em(6, 5)) } });
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
    it('atacante que espera o resultado nao ve a opcao', () => {
        preparar({ meuNome: 'Vilao', fichaDono: 'Vilao', minhaFicha: ficha({ isNPC: true, ...em(5, 6) }), personagens: { Heroi: comPoder(em(5, 5)), Aliado: ficha(em(6, 5)) }, feedCombate: [] });
        render(<DefesaEscolhaBarra />);
        expect(botaoRedirecionar()).toBeNull();
    });
});

describe('DefesaEscolhaBarra - Redirecionar: clique', () => {
    it('clicar envia a escolha com o destino, gasta 1 Reacao e esconde o cartao', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.click(botaoRedirecionar());
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0]).toMatchObject({ defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha: 'redirecionar', para: 'Aliado', porMestre: false } });
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(barra()).toBeNull();
        expect(aviso).not.toHaveBeenCalled();
    });
    it('o destino escolhido no seletor e o enviado', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.change(seletor(), { target: { value: 'Amigo' } });
        fireEvent.click(botaoRedirecionar());
        expect(enviados()[0].defesaEscolha.para).toBe('Amigo');
    });
    it('clique duplo gasta so 1 Reacao e envia uma unica escolha (mesmo com 2 Reacoes)', () => {
        render(<DefesaEscolhaBarra />);
        const b = botaoRedirecionar();
        fireEvent.click(b);
        fireEvent.click(b);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(1);
    });
    it('Esquiva depois de redirecionar nao acontece (cartao sumiu)', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.click(botaoRedirecionar());
        expect(screen.queryByRole('button', { name: 'Esquiva de Heroi' })).toBeNull();
    });
    it('Esquiva normal continua enviando a defesa e nao gasta Reacao', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.click(screen.getByRole('button', { name: 'Esquiva de Heroi' }));
        expect(enviados()[0]).toMatchObject({ defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha: 'evasiva', porMestre: false } });
        expect(useStore.getState().minhaFicha.acoes).toBeUndefined();
        expect(barra()).toBeNull();
    });
    it('Bloqueio normal continua enviando a defesa', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.click(screen.getByRole('button', { name: 'Bloqueio de Heroi' }));
        expect(enviados()[0]).toMatchObject({ defesaEscolha: { escolha: 'resistencia' } });
    });
    it('falha no clique (Reacao gasta por fora, sem re-render): avisa, nao gasta, nao envia e o cartao continua', () => {
        const f = useStore.getState().minhaFicha;
        render(<DefesaEscolhaBarra />);
        f.acoes = { reacao: { atual: 0, max: 2, extra: 0 } };
        fireEvent.click(botaoRedirecionar());
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalledTimes(1);
        expect(aviso.mock.calls[0][0]).toMatch(/Não dá mais para redirecionar/);
        expect(f.acoes.reacao.atual).toBe(0);
        expect(screen.getByRole('button', { name: 'Esquiva de Heroi' })).toBeTruthy();
    });
    it('depois da falha ainda da para escolher Esquiva', () => {
        const f = useStore.getState().minhaFicha;
        render(<DefesaEscolhaBarra />);
        f.acoes = { reacao: { atual: 0, max: 2, extra: 0 } };
        fireEvent.click(botaoRedirecionar());
        fireEvent.click(screen.getByRole('button', { name: 'Esquiva de Heroi' }));
        expect(enviados()).toHaveLength(1);
        expect(enviados()[0].defesaEscolha.escolha).toBe('evasiva');
    });
});

describe('DefesaEscolhaBarra - Redirecionar: nomes que o jogador nao pode ver', () => {
    it('token oculto fica fora da lista; os outros ficam', () => {
        preparar({ cenario: cenario({ tokensOcultos: ['Aliado'] }) });
        render(<DefesaEscolhaBarra />);
        expect(opcoes()).toEqual(['Amigo']);
        expect(barra().textContent).not.toMatch(/Aliado/);
    });
    it('se o unico vizinho esta oculto, nao ha opcao e o nome nao aparece em lugar nenhum', () => {
        preparar({ cenario: cenario({ tokensOcultos: ['Aliado'] }), personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) } });
        render(<DefesaEscolhaBarra />);
        expect(botaoRedirecionar()).toBeNull();
        expect(barra().textContent).not.toMatch(/Aliado/);
    });
    it('o Mestre tambem nao tem token oculto como destino (o nome iria para o Feed)', () => {
        preparar({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', minhaFicha: ficha(), cenario: cenario({ tokensOcultos: ['Aliado'] }), feedCombate: [pedido({ alvos: ['Goblin'] })], personagens: { Goblin: comPoder(em(5, 5), { isNPC: true }), Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) } });
        render(<DefesaEscolhaBarra />);
        expect(screen.getByRole('button', { name: 'Esquiva de Goblin' })).toBeTruthy();
        expect(botaoRedirecionar()).toBeNull();
    });
    it('o Mestre ve a opcao para um NPC dele com um vizinho visivel', () => {
        preparar({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', minhaFicha: ficha(), feedCombate: [pedido({ alvos: ['Goblin'] })], personagens: { Goblin: comPoder(em(5, 5), { isNPC: true }), Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) } });
        render(<DefesaEscolhaBarra />);
        const sel = screen.getByLabelText('Em quem Goblin joga o golpe');
        expect(Array.from(sel.querySelectorAll('option')).map(o => o.value)).toEqual(['Aliado']);
        fireEvent.click(botaoRedirecionar());
        // Observacao: a barra nao passa { nome } nem porMestre; a entrada sai assinada pelo NPC e com porMestre false (diferente de Esquiva/Bloqueio, que usam o nome do Mestre).
        expect(enviados()[0]).toMatchObject({ nome: 'Goblin', defesaEscolha: { alvo: 'Goblin', escolha: 'redirecionar', para: 'Aliado' } });
    });
    it('jogador cego sem perceber nada: lista vazia, sem opcao', () => {
        preparar({ minhaFicha: comPoder(em(5, 5), { condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Heroi: 'nada' } }) });
        render(<DefesaEscolhaBarra />);
        expect(botaoRedirecionar()).toBeNull();
    });
    it('jogador cego que so ve vultos: so entra quem ele mirou', () => {
        preparar({ minhaFicha: comPoder(em(5, 5), { condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Heroi: 'vultos' } }), alvoSelecionado: 'pj:Amigo' });
        render(<DefesaEscolhaBarra />);
        expect(opcoes()).toEqual(['Amigo']);
    });
    it('jogador cego que distingue quem e quem: ve todos os vizinhos', () => {
        preparar({ minhaFicha: comPoder(em(5, 5), { condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Heroi: 'distingue' } }) });
        render(<DefesaEscolhaBarra />);
        expect(opcoes()).toEqual(['Aliado', 'Amigo']);
    });
});
