import React from 'react';
import { render, cleanup, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DefesaEscolhaBarra from './DefesaEscolhaBarra';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('../../services/gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const em = (x, y) => ({ posicao: { x, y, cenaId: 'default' } });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const NOME = 'Golpe Secreto da Sombra';
const poderContra = (efeito = 'contra_cancelar') => ({ id: 'cc', nome: NOME, efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: efeito }] });
const comContra = (pos, over = {}, efeito) => ficha({ poderes: [poderContra(efeito)], ...pos, ...over });
const cenario = (over = {}) => ({ ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [], ...over });
const pedido = (extra = {}, alvos = ['Heroi']) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos, ...extra } });
const escolha = (e, alvo = 'Heroi') => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id: 'p1', alvo, escolha: e, porMestre: false } });
const pedidoDoContra = (nome = 'Heroi', alvo = 'Vilao') => ({ tipo: 'sistema', nome, ts: 5, defesaPedido: { id: 'p2', alvos: [alvo], contraDe: 'p1' } });
const acertoDoContra = (acertou, nome = 'Heroi', alvo = 'Vilao') => ({ tipo: 'acerto', nome, ts: 6, contraDe: 'p1', defesaPedidoId: 'p2', alvosArea: [{ nome: alvo, acertou }] });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const barra = () => screen.queryByRole('region', { name: 'Escolha de defesa' });
const botaoContra = () => screen.queryByRole('button', { name: /Contra-atacar/ });
const texto = () => (barra() ? barra().textContent : '');
let aviso;

function preparar(over = {}) {
    aviso = vi.fn();
    useStore.setState({
        mesaId: 'mesa-teste', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), alvoSelecionado: null, adicionarAviso: aviso,
        minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 1 } } }), feedCombate: [pedido()],
        personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) },
        ...over,
    });
}

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); preparar(); });
afterEach(() => cleanup());

describe('DefesaEscolhaBarra - Contra-ataque: aparece e some', () => {
    it('mostra o botao, o texto com o nome do poder e (Reacao), mantendo Esquiva e Bloqueio', () => {
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeTruthy();
        expect(botaoContra().disabled).toBe(false);
        expect(screen.getByRole('button', { name: 'Esquiva de Heroi' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Bloqueio de Heroi' })).toBeTruthy();
        expect(texto()).toContain(`${NOME} (Reação): contra-atacar antes. Se acertar, o golpe é cancelado.`);
    });
    it('efeito livre: sem o "(Reacao)" no texto', () => {
        preparar({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }, 'contra_cancelar_livre') });
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeTruthy();
        expect(texto()).toContain(`${NOME}: contra-atacar antes.`);
        expect(texto()).not.toContain('(Reação)');
    });
    it.each([
        ['sem Reacao sobrando', { minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }) }],
        ['sem o efeito', { minhaFicha: ficha(em(5, 5)) }],
        ['incapacitado', { minhaFicha: comContra(em(5, 5), { condicoes: [{ id: 'incapacitado', stacks: 1 }] }) }],
        ['paralisado', { minhaFicha: comContra(em(5, 5), { condicoes: [{ id: 'paralisado', stacks: 1 }] }) }],
        ['dormindo', { minhaFicha: comContra(em(5, 5), { condicoes: [{ id: 'dormindo', stacks: 1 }] }) }],
        ['pedido que e um contra-ataque', { feedCombate: [pedido({ contraDe: 'p0' })] }],
        ['atacante sem ficha', { personagens: {} }],
    ])('%s: nao oferece Contra-atacar, mas Esquiva e Bloqueio seguem', (_n, over) => {
        preparar(over);
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeNull();
        expect(screen.getByRole('button', { name: 'Esquiva de Heroi' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Bloqueio de Heroi' })).toBeTruthy();
    });
    it('imobilizado ainda ve o botao', () => {
        preparar({ minhaFicha: comContra(em(5, 5), { condicoes: [{ id: 'imobilizado', stacks: 1 }] }) });
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeTruthy();
    });
    it('fora de alcance: botao desabilitado com o motivo ao lado; clicar nao faz nada', () => {
        preparar({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 1 } }, inventario: [{ equipado: true, tipo: 'arma', alcance: 1 }] }), personagens: { Vilao: ficha({ isNPC: true, ...em(5, 12) }) } });
        render(<DefesaEscolhaBarra />);
        expect(botaoContra().disabled).toBe(true);
        expect(texto()).toMatch(/fora de alcance/);
        fireEvent.click(botaoContra());
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(1);
    });
    it('a opcao some quando a Reacao acaba durante a tela aberta', () => {
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeTruthy();
        act(() => { useStore.setState({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }) }); });
        expect(botaoContra()).toBeNull();
    });
    it('terceiro jogador nunca ve a opcao nem a barra', () => {
        preparar({ meuNome: 'Curioso', fichaDono: 'Curioso', minhaFicha: ficha(), personagens: { Vilao: ficha({ isNPC: true }), Heroi: comContra(em(5, 5)) } });
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
    it('atacante nao ve a opcao no proprio golpe', () => {
        preparar({ meuNome: 'Vilao', fichaDono: 'Vilao', minhaFicha: ficha({ isNPC: true, ...em(5, 6) }), personagens: { Heroi: comContra(em(5, 5)) }, feedCombate: [] });
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeNull();
    });
    it('atacante fora da visao do jogador (token oculto): nao oferece', () => {
        preparar({ cenario: cenario({ tokensOcultos: ['Vilao'] }) });
        render(<DefesaEscolhaBarra />);
        expect(botaoContra()).toBeNull();
    });
});

describe('DefesaEscolhaBarra - Contra-ataque: clique', () => {
    it('clicar envia a escolha, gasta 1 Reacao, mira no atacante e mostra o passo seguinte', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.click(botaoContra());
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0]).toMatchObject({ defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha: 'contra_atacar', porMestre: false } });
        expect(JSON.stringify(enviados()[0])).not.toContain(NOME);
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(0);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Vilao');
        expect(aviso).not.toHaveBeenCalled();
        expect(botaoContra()).toBeNull();
    });
    // O segundo clique antes de o Feed devolver a escolha nao pode gastar outra Reacao.
    it('clique duplo no contra gasta so 1 Reacao e envia uma unica escolha (mesmo com 2 Reacoes)', () => {
        preparar({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 2 } } }) });
        render(<DefesaEscolhaBarra />);
        const b = botaoContra();
        fireEvent.click(b);
        fireEvent.click(b);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(1);
    });
    it('clique duplo no contra LIVRE envia uma unica escolha', () => {
        preparar({ minhaFicha: comContra(em(5, 5), {}, 'contra_cancelar_livre') });
        render(<DefesaEscolhaBarra />);
        const b = botaoContra();
        fireEvent.click(b);
        if (botaoContra()) fireEvent.click(botaoContra()); else fireEvent.click(b);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
    });
    it('falha no clique (Reacao gasta por fora, sem re-render): avisa, nao envia e Esquiva segue disponivel', () => {
        const f = useStore.getState().minhaFicha;
        render(<DefesaEscolhaBarra />);
        f.acoes = { reacao: { atual: 0, max: 2, extra: 0 } };
        fireEvent.click(botaoContra());
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalledTimes(1);
        expect(aviso.mock.calls[0][0]).toMatch(/Não dá mais para contra-atacar/);
        fireEvent.click(screen.getByRole('button', { name: 'Esquiva de Heroi' }));
        expect(enviados()).toHaveLength(1);
        expect(enviados()[0].defesaEscolha.escolha).toBe('evasiva');
    });
    it('Esquiva e Bloqueio normais continuam sem gastar Reacao', () => {
        render(<DefesaEscolhaBarra />);
        fireEvent.click(screen.getByRole('button', { name: 'Bloqueio de Heroi' }));
        expect(enviados()[0].defesaEscolha).toMatchObject({ escolha: 'resistencia', porMestre: false });
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(1);
    });
});

describe('DefesaEscolhaBarra - Contra-ataque: depois de escolher (cada situacao)', () => {
    const comEscolha = (...mais) => ({ feedCombate: [pedido(), escolha('contra_atacar'), ...mais], minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }) });

    it('esperando: pede para rolar o Acerto e deixa desistir (Esquiva e Bloqueio), sem botao de contra', () => {
        preparar(comEscolha());
        render(<DefesaEscolhaBarra />);
        expect(texto()).toMatch(/Role agora o Acerto contra Vilao \(Mapa ou aba Acerto\)\./);
        expect(texto()).toContain('Desistiu? Escolha a defesa:');
        expect(botaoContra()).toBeNull();
        expect(screen.getByRole('button', { name: 'Esquiva de Heroi' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Bloqueio de Heroi' })).toBeTruthy();
        expect(texto()).not.toMatch(/atacou você/);
    });
    it('esperando: desistir e escolher a defesa envia a defesa e esconde o cartao', () => {
        preparar(comEscolha());
        render(<DefesaEscolhaBarra />);
        fireEvent.click(screen.getByRole('button', { name: 'Esquiva de Heroi' }));
        expect(enviados()).toHaveLength(1);
        expect(enviados()[0].defesaEscolha).toMatchObject({ id: 'p1', alvo: 'Heroi', escolha: 'evasiva', porMestre: false });
        expect(barra()).toBeNull();
    });
    it('rolado: mostra que o contra foi feito, sem botoes de defesa', () => {
        preparar(comEscolha(pedidoDoContra()));
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('Contra-ataque feito: aguardando a defesa de Vilao.');
        expect(screen.queryByRole('button', { name: 'Esquiva de Heroi' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Bloqueio de Heroi' })).toBeNull();
        expect(botaoContra()).toBeNull();
    });
    it('acertou: mostra que o golpe esta sendo cancelado, sem botoes de defesa', () => {
        preparar(comEscolha(pedidoDoContra(), acertoDoContra(true)));
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('O contra-ataque acertou: o golpe de Vilao está sendo cancelado.');
        expect(screen.queryByRole('button', { name: 'Esquiva de Heroi' })).toBeNull();
    });
    it('errou: pede a defesa de verdade (Esquiva e Bloqueio) e ela e enviada', () => {
        preparar(comEscolha(pedidoDoContra(), acertoDoContra(false)));
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('O contra-ataque errou. Como você se defende de Vilao?');
        expect(texto()).not.toContain('Desistiu?');
        fireEvent.click(screen.getByRole('button', { name: 'Bloqueio de Heroi' }));
        expect(enviados()[0].defesaEscolha).toMatchObject({ id: 'p1', alvo: 'Heroi', escolha: 'resistencia' });
        expect(barra()).toBeNull();
    });
    it('errou porque o atacante redirecionou o contra para outro: tambem pede a defesa', () => {
        preparar(comEscolha(pedidoDoContra(), { ...acertoDoContra(true), alvosArea: [{ nome: 'Aliado', acertou: true }] }));
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('O contra-ataque errou.');
    });
    it('a tela acompanha o Feed: esperando -> rolado -> errou, sem recarregar', () => {
        preparar(comEscolha());
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('Role agora o Acerto');
        act(() => { useStore.setState({ feedCombate: [pedido(), escolha('contra_atacar'), pedidoDoContra()] }); });
        expect(texto()).toContain('Contra-ataque feito');
        act(() => { useStore.setState({ feedCombate: [pedido(), escolha('contra_atacar'), pedidoDoContra(), acertoDoContra(false)] }); });
        expect(texto()).toContain('O contra-ataque errou.');
    });
    it('golpe ja fechado (Acerto cancelado publicado): o cartao some', () => {
        preparar(comEscolha(pedidoDoContra(), acertoDoContra(true), { tipo: 'acerto', nome: 'Vilao', defesaPedidoId: 'p1', golpeCancelado: 'Heroi', alvosArea: [{ nome: 'Heroi', cancelado: true, acertou: false }] }));
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
    it('pedido repostado com contra ja traz o estado esperando', () => {
        preparar({ feedCombate: [pedido({ contra: ['Heroi'] })], minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }) });
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('Role agora o Acerto contra Vilao');
    });
    it('defesa escolhida depois do contra no Feed: cartao some (a defesa vale)', () => {
        preparar(comEscolha(escolha('evasiva')));
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
});

describe('DefesaEscolhaBarra - Contra-ataque: Mestre', () => {
    const goblin = (over = {}, efeito) => comContra(em(5, 5), { isNPC: true, acoes: { reacao: { atual: 1 } }, ...over }, efeito);
    const mestre = (extra = {}) => preparar({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', minhaFicha: ficha(), feedCombate: [pedido({}, ['Goblin'])], personagens: { Goblin: goblin(), Vilao: ficha({ isNPC: true, ...em(5, 6) }) }, ...extra });

    it('Mestre ve o botao para o NPC e clicar envia a escolha pelo NPC, gastando a Reacao dele', () => {
        mestre();
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('Vilao atacou Goblin. Como se defende?');
        fireEvent.click(botaoContra());
        expect(enviados()[0]).toMatchObject({ defesaEscolha: { id: 'p1', alvo: 'Goblin', escolha: 'contra_atacar' } });
        expect(useStore.getState().personagens.Goblin.acoes.reacao.atual).toBe(1);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Vilao');
    });
    it('NPC com contra escolhido: texto fala em terceira pessoa (de Goblin)', () => {
        mestre({ feedCombate: [pedido({}, ['Goblin']), escolha('contra_atacar', 'Goblin')] });
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('Role agora o Acerto de Goblin contra Vilao');
        expect(screen.getByRole('button', { name: 'Esquiva de Goblin' })).toBeTruthy();
    });
    it('NPC: errou pergunta "Como Goblin se defende de Vilao?" e a escolha sai como porMestre', () => {
        const fp = (n) => ({ ...pedidoDoContra('Goblin', 'Vilao') });
        mestre({ feedCombate: [pedido({}, ['Goblin']), escolha('contra_atacar', 'Goblin'), fp(), acertoDoContra(false, 'Goblin', 'Vilao')] });
        render(<DefesaEscolhaBarra />);
        expect(texto()).toContain('O contra-ataque errou. Como Goblin se defende de Vilao?');
        fireEvent.click(screen.getByRole('button', { name: 'Esquiva de Goblin' }));
        expect(enviados()[0].defesaEscolha).toMatchObject({ alvo: 'Goblin', escolha: 'evasiva', porMestre: true });
    });

    describe('"Resolver por" (Mestre acompanhando um jogador)', () => {
        const comJogador = (...mais) => preparar({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', minhaFicha: ficha(), feedCombate: [pedido(), ...mais], personagens: { Heroi: comContra(em(5, 5)), Vilao: ficha({ isNPC: true, ...em(5, 6) }) } });
        const resolverPor = () => screen.queryByRole('button', { name: /Resolver por Heroi/ });

        it('sem escolha ainda: aguarda a defesa e oferece Resolver por', () => {
            comJogador();
            render(<DefesaEscolhaBarra />);
            expect(texto()).toContain('aguardando a defesa de Heroi');
            expect(resolverPor()).toBeTruthy();
        });
        it('contra esperando: aguarda o contra-ataque e AINDA oferece Resolver por', () => {
            comJogador(escolha('contra_atacar'));
            render(<DefesaEscolhaBarra />);
            expect(texto()).toContain('aguardando o contra-ataque de Heroi');
            expect(resolverPor()).toBeTruthy();
        });
        it('contra esperando: Resolver por abre as defesas e a escolha sai como porMestre', () => {
            comJogador(escolha('contra_atacar'));
            render(<DefesaEscolhaBarra />);
            fireEvent.click(resolverPor());
            fireEvent.click(screen.getByRole('button', { name: 'Esquiva de Heroi' }));
            expect(enviados()[0].defesaEscolha).toMatchObject({ id: 'p1', alvo: 'Heroi', escolha: 'evasiva', porMestre: true });
        });
        it('contra rolado: Resolver por some', () => {
            comJogador(escolha('contra_atacar'), pedidoDoContra());
            render(<DefesaEscolhaBarra />);
            expect(texto()).toContain('aguardando o contra-ataque de Heroi');
            expect(resolverPor()).toBeNull();
        });
        it('contra acertou: Resolver por some', () => {
            comJogador(escolha('contra_atacar'), pedidoDoContra(), acertoDoContra(true));
            render(<DefesaEscolhaBarra />);
            expect(resolverPor()).toBeNull();
        });
        it('contra errou: Resolver por volta', () => {
            comJogador(escolha('contra_atacar'), pedidoDoContra(), acertoDoContra(false));
            render(<DefesaEscolhaBarra />);
            expect(resolverPor()).toBeTruthy();
        });
        it('Mestre nunca ve o botao Contra-atacar para um jogador (so para NPC)', () => {
            comJogador();
            render(<DefesaEscolhaBarra />);
            expect(botaoContra()).toBeNull();
        });
    });
});
