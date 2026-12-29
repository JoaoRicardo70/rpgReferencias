import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { abrirPedidoDeDefesa, resolverPendentes, lerPendentes, opcoesDeElemento, responderDefesa, pedidosVisiveis, cancelarPedido } from './escolhaDefesa';

// QA - Defesa com elemento (serviço).
vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const tec = (elemento, extra = {}) => ({ id: elemento, nome: `T ${elemento}`, elemento, equipado: true, ...extra });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const comAgua = (reacao = 1, extra = {}) => ficha({ ataquesElementais: [tec('Água')], acoes: { reacao: { atual: reacao } }, ...extra });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const msgPedido = (alvos = ['Heroi'], extra = {}) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos, ...extra } });
const msgEscolha = (escolha, alvo = 'Heroi', extra = {}) => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id: 'p1', alvo, escolha, porMestre: false, ...extra } });
function cena(over = {}) {
    useStore.setState({ mesaId: 'm', meuNome: 'Heroi', fichaDono: over.meuNome || 'Heroi', isMestre: false, cenario: {}, feedCombate: [msgPedido()], minhaFicha: comAgua(), personagens: { Vilao: ficha(), Goblin: comAgua(2, { isNPC: true }) }, ...over });
}
const reacao = () => useStore.getState().minhaFicha.acoes.reacao.atual;
const nadaMudou = () => { expect(enviarParaFeed).not.toHaveBeenCalled(); expect(salvarFichaSilencioso).not.toHaveBeenCalled(); expect(salvarCamposPersonagem).not.toHaveBeenCalled(); };

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); cena(); });

describe('opcoesDeElemento', () => {
    it('com Reação e elemento', () => expect(opcoesDeElemento('Heroi')).toEqual(['agua']));
    it('sem Reação: vazio', () => { cena({ minhaFicha: comAgua(0) }); expect(opcoesDeElemento('Heroi')).toEqual([]); });
    it('vantagens desligadas: vazio', () => { cena({ cenario: { vantagensElementais: { ligado: false } } }); expect(opcoesDeElemento('Heroi')).toEqual([]); });
    it('sem ficha: vazio', () => expect(opcoesDeElemento('Ninguem')).toEqual([]));
});

describe('responderDefesa com elemento', () => {
    it('minha ficha: gasta UMA Reação, manda elemento e devolve true', () => {
        cena({ minhaFicha: comAgua(2) });
        expect(responderDefesa('p1', 'Heroi', 'evasiva', { elemento: 'agua' })).toBe(true);
        expect(reacao()).toBe(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0].defesaEscolha).toEqual({ id: 'p1', alvo: 'Heroi', escolha: 'evasiva', porMestre: false, elemento: 'agua' });
        expect(enviados()[0].texto).toMatch(/Heroi se cerca de .*Água \(Reação\)/);
    });
    it('NPC pelo Mestre: grava só a Reação do NPC', () => {
        cena({ meuNome: 'Mestre', isMestre: true, feedCombate: [msgPedido(['Goblin'])] });
        expect(responderDefesa('p1', 'Goblin', 'resistencia', { nome: 'Mestre', porMestre: true, elemento: 'agua' })).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Goblin');
        expect(campos['acoes/reacao'].atual).toBe(1);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Goblin', porMestre: true, elemento: 'agua' } });
    });
    it.each([
        ['sem Reação', { minhaFicha: comAgua(0) }, 'p1', 'agua'],
        ['elemento que não tem', {}, 'p1', 'fogo'],
        ['vantagens desligadas', { cenario: { vantagensElementais: { ligado: false } } }, 'p1', 'agua'],
        ['pedido inexistente', {}, 'zzz', 'agua'],
        ['pedido cancelado', { feedCombate: [msgPedido(), { defesaCancelada: { id: 'p1' } }] }, 'p1', 'agua'],
        ['pedido já publicado', { feedCombate: [msgPedido(), { tipo: 'acerto', nome: 'Vilao', ts: 3, defesaPedidoId: 'p1' }] }, 'p1', 'agua'],
        ['alvo fora do pedido', { feedCombate: [msgPedido(['Goblin'])] }, 'p1', 'agua'],
        ['já respondido', { feedCombate: [msgPedido(), msgEscolha('evasiva')] }, 'p1', 'agua'],
    ])('%s: false, sem gastar nem enviar', (_, over, id, elemento) => {
        cena(over);
        const antes = reacao();
        expect(responderDefesa(id, 'Heroi', 'evasiva', { elemento })).toBe(false);
        expect(reacao()).toBe(antes);
        nadaMudou();
    });
    it('depois de um contra-ataque que errou ainda pode', () => {
        cena({ feedCombate: [msgPedido(), msgEscolha('contra_atacar')] });
        expect(responderDefesa('p1', 'Heroi', 'resistencia', { elemento: 'agua' })).toBe(true);
        expect(reacao()).toBe(0);
    });
    it('sem elemento: tudo como antes (não gasta, sem campo, mesmo texto)', () => {
        expect(responderDefesa('p1', 'Heroi', 'evasiva')).toBe(true);
        expect(reacao()).toBe(1);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviados()[0].defesaEscolha).toEqual({ id: 'p1', alvo: 'Heroi', escolha: 'evasiva', porMestre: false });
        expect(enviados()[0].texto).toBe('🛡️ Heroi escolheu a defesa.');
    });
});

describe('pedido e publicação', () => {
    const atacar = (fichaAtacante, itens = [{ nome: 'Heroi' }], extra = {}) => {
        cena({ meuNome: 'Vilao', minhaFicha: ficha(), feedCombate: [], personagens: { Heroi: comAgua(), Goblin: comAgua(2, { isNPC: true }), Aliado: ficha() }, ...extra });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 5, nome: 'Vilao', acertoTotal: 9999 }, itens, fichaAtacante, poderAtacante: null });
        return enviados()[0];
    };
    it('traz o elemento do golpe', () => {
        const e = atacar(ficha({ ataquesElementais: [tec('Fogo')] }));
        expect(e.defesaPedido.elemento).toBe('fogo');
        expect(pedidosVisiveis([])[0].elemento).toBe('fogo');
    });
    it('golpe físico: sem campo', () => expect(atacar(ficha()).defesaPedido).not.toHaveProperty('elemento'));
    it('Habilidade secreta: não entrega o elemento (nem no pedido local)', () => {
        const e = atacar(ficha({ poderes: [{ id: 's', ativa: true, uso: 'ataque', vertente: 'Elemental', elemento: 'Fogo', secreta: true }] }));
        expect(e.defesaPedido).not.toHaveProperty('elemento');
        expect(pedidosVisiveis([])[0]).not.toHaveProperty('elemento');
        expect(lerPendentes()[0].elemento).toBe('');
    });
    it('área: cada atingido com o seu elemento; quem não escolheu nenhum fica sem', () => {
        const e = atacar(ficha(), [{ nome: 'Heroi' }, { nome: 'Goblin' }, { nome: 'Aliado' }]);
        const id = e.defesaPedido.id;
        const esc = (alvo, elemento) => ({ defesaEscolha: { id, alvo, escolha: 'evasiva', porMestre: false, ...(elemento ? { elemento } : {}) } });
        resolverPendentes([e, esc('Heroi', 'agua'), esc('Goblin', 'vento'), esc('Aliado')]);
        const acerto = enviados().find(x => x.tipo === 'acerto');
        const por = Object.fromEntries(acerto.alvosArea.map(a => [a.nome, a]));
        expect(por.Heroi).toMatchObject({ acertou: true, defesaElemental: 'agua' });
        expect(por.Goblin).toMatchObject({ acertou: true, defesaElemental: 'vento' });
        expect(por.Aliado).not.toHaveProperty('defesaElemental');
    });
    it('quem não foi atingido não leva defesaElemental', () => {
        const e = atacar(ficha(), [{ nome: 'Heroi' }]);
        const p = lerPendentes();
        p[0].acertoTotal = -1000;
        localStorage.setItem(Object.keys(localStorage).find(k => k.startsWith('rpgDefesasPendentes')), JSON.stringify(p));
        resolverPendentes([e, { defesaEscolha: { id: e.defesaPedido.id, alvo: 'Heroi', escolha: 'evasiva', elemento: 'agua' } }]);
        const item = enviados().find(x => x.tipo === 'acerto').alvosArea[0];
        expect(item.acertou).toBe(false);
        expect(item).not.toHaveProperty('defesaElemental');
    });
    it('escolhas chegando em momentos diferentes (a primeira sai do Feed) mantêm o elemento', () => {
        const e = atacar(ficha(), [{ nome: 'Heroi' }, { nome: 'Goblin' }]);
        const id = e.defesaPedido.id;
        resolverPendentes([e, { defesaEscolha: { id, alvo: 'Heroi', escolha: 'evasiva', elemento: 'agua' } }]);
        resolverPendentes([e, { defesaEscolha: { id, alvo: 'Goblin', escolha: 'evasiva' } }]);
        const itens = enviados().find(x => x.tipo === 'acerto').alvosArea;
        expect(itens.find(a => a.nome === 'Heroi').defesaElemental).toBe('agua');
    });
});

describe('golpe que não acontece devolve a Reação', () => {
    const pedido = (id, alvos = ['Heroi']) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id, alvos } });
    const escolheu = (id, alvo, extra = {}) => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id, alvo, escolha: 'evasiva', porMestre: false, ...extra } });
    it('cancelado: volta uma vez só, mesmo com dois cliques', () => {
        cena({ minhaFicha: comAgua(0), feedCombate: [pedido('c1'), escolheu('c1', 'Heroi', { elemento: 'agua' })] });
        cancelarPedido('c1'); cancelarPedido('c1');
        expect(reacao()).toBe(1);
    });
    it('cancelado sem elemento: nada volta', () => {
        cena({ minhaFicha: comAgua(0), feedCombate: [pedido('c2'), escolheu('c2', 'Heroi')] });
        cancelarPedido('c2');
        expect(reacao()).toBe(0);
    });
    it('desvio pelos Nervos: volta a de quem tinha se cercado', () => {
        cena({ meuNome: 'Vilao', minhaFicha: ficha(), personagens: { Heroi: comAgua(0), Goblin: ficha(), Aliado: ficha() }, feedCombate: [] });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', nome: 'Vilao', ts: 5, acertoTotal: 20, areaEf: 3 }, itens: [{ nome: 'Heroi' }, { nome: 'Goblin' }], fichaAtacante: ficha(), poderAtacante: 1 });
        const { id } = lerPendentes()[0];
        const feed = [pedido(id, ['Heroi', 'Goblin']), escolheu(id, 'Heroi', { elemento: 'agua' }), { tipo: 'sistema', nervosDesvio: { id, dono: 'Aliado', para: '' } }];
        useStore.setState({ feedCombate: feed });
        salvarCamposPersonagem.mockClear();
        resolverPendentes(feed);
        expect(lerPendentes()).toEqual([]);
        const daReacao = salvarCamposPersonagem.mock.calls.filter(c => c[1]['acoes/reacao']);
        expect(daReacao).toHaveLength(1);
        expect(daReacao[0][0]).toBe('Heroi');
        expect(daReacao[0][1]['acoes/reacao'].atual).toBe(1);
    });
    it('dormindo não se cerca de elemento; imobilizado, sim', () => {
        cena({ minhaFicha: comAgua(1, { condicoes: [{ id: 'dormindo', stacks: 1 }] }) });
        expect(opcoesDeElemento('Heroi')).toEqual([]);
        cena({ minhaFicha: comAgua(1, { condicoes: [{ id: 'imobilizado', stacks: 1 }] }) });
        expect(opcoesDeElemento('Heroi')).toEqual(['agua']);
    });
});

describe('cancelar no aparelho de quem atacou', () => {
    it('com o pedido repostado só para quem falta, devolve também a de quem já tinha escolhido', () => {
        cena({ meuNome: 'Vilao', minhaFicha: ficha(), personagens: { Heroi: comAgua(0), Goblin: ficha() }, feedCombate: [] });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', nome: 'Vilao', ts: 6, acertoTotal: 20, areaEf: 3 }, itens: [{ nome: 'Heroi' }, { nome: 'Goblin' }], fichaAtacante: ficha(), poderAtacante: 1 });
        const { id } = lerPendentes()[0];
        const pedido = (alvos) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id, alvos } });
        const feed = [pedido(['Heroi', 'Goblin']), { tipo: 'sistema', nome: 'Heroi', defesaEscolha: { id, alvo: 'Heroi', escolha: 'evasiva', porMestre: false, elemento: 'agua' } }];
        useStore.setState({ feedCombate: feed }); resolverPendentes(feed);
        useStore.setState({ feedCombate: [pedido(['Goblin'])] });
        salvarCamposPersonagem.mockClear();
        cancelarPedido(id);
        expect(salvarCamposPersonagem.mock.calls.map(c => [c[0], c[1]['acoes/reacao'].atual])).toEqual([['Heroi', 1]]);
    });
});
