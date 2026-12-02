import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed } from './firebase-sync';
import { dispararResultadoDoAcerto } from './gatilhosEventos';
import { abrirPedidoDeDefesa, resolverPendentes, responderDefesa, cancelarPedido, temDefesaPendente, lerPendentes, pedidosVisiveis, ouvirPendentes, valoresDeDefesa } from './escolhaDefesa';
import { BASE_CA } from '../core/utils';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ...over });
const indesviavel = () => ficha({ passivas: [{ nome: 'Mira', efeitos: [{ atributo: 'acerto_automatico', propriedade: 'base', valor: 1, quando: 'alvo_defende_com:evasiva' }] }] });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const acertos = () => enviados().filter(e => e.tipo === 'acerto');

function preparar(over = {}) {
    useStore.setState({ mesaId: 'mesa-teste', meuNome: 'Atacante', fichaDono: 'Atacante', isMestre: false, minhaFicha: ficha(), personagens: { Defensor: ficha(), Goblin: ficha() }, ...over });
}
const feedData = (over = {}) => ({ tipo: 'acerto', ts: 1000, nome: 'Atacante', acertoTotal: 987654, naturalD20: 17, dadoNatural: 17, rolagem: '<strong>17</strong>', alvosArea: [{ nome: 'Defensor', acertou: true, defesa: 12 }], ...over });
function abrir({ itens = [{ nome: 'Defensor', acertou: true, defesa: 12, alvoId: 'pj:Defensor' }], fichaAtacante = ficha(), dados = {} } = {}) {
    return abrirPedidoDeDefesa({ feedData: feedData(dados), itens, fichaAtacante, poderAtacante: null });
}
const idAtual = () => lerPendentes()[0].id;
const msgEscolha = (alvo, escolha = 'evasiva', id = idAtual()) => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id, alvo, escolha } });

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); preparar(); });
afterEach(() => { vi.useRealTimers(); });

describe('abrirPedidoDeDefesa', () => {
    it('sem mesa devolve false e nao grava nem envia', () => {
        preparar({ mesaId: '' });
        expect(abrir()).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(temDefesaPendente('Atacante')).toBe(false);
    });
    it('sem itens ou so com o proprio atacante devolve false', () => {
        expect(abrir({ itens: [] })).toBe(false);
        expect(abrir({ itens: null })).toBe(false);
        expect(abrir({ itens: [{ nome: 'Atacante' }] })).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(lerPendentes()).toEqual([]);
    });
    it('grava o golpe e envia um pedido sem nenhum valor da rolagem', () => {
        expect(abrir({ fichaAtacante: indesviavel() })).toBe(true);
        expect(enviados()).toHaveLength(1);
        const e = enviados()[0];
        expect(Object.keys(e).sort()).toEqual(['defesaPedido', 'nome', 'texto', 'tipo', 'ts']);
        expect(e.tipo).toBe('sistema');
        expect(Object.keys(e.defesaPedido).sort()).toEqual(['alvos', 'id']);
        expect(e.defesaPedido.alvos).toEqual(['Defensor']);
        expect(e.texto).not.toMatch(/987654|17|Indesvi|autom/i);
        const [p] = lerPendentes();
        expect(p).toMatchObject({ acertoTotal: 987654, naturalD20: 17 });
        expect(p.feedBase.alvosArea).toBeUndefined();
        expect(p.alvos[0].automatico).toEqual({ evasiva: true, resistencia: false });
        expect(temDefesaPendente('atacante')).toBe(true);
        expect(temDefesaPendente('Goblin')).toBe(false);
    });
    it('em area o proprio atacante nao e perguntado', () => {
        abrir({ itens: [{ nome: 'Atacante' }, { nome: 'Defensor' }] });
        expect(enviados()[0].defesaPedido.alvos).toEqual(['Defensor']);
        expect(lerPendentes()[0].alvos[0]).toMatchObject({ escolher: false, escolhaFixa: 'evasiva' });
    });
    it('Mestre com Acerto oculto (padrao) guarda o golpe como oculto', () => {
        preparar({ isMestre: true });
        abrir();
        expect(lerPendentes()[0].feedBase.valorOculto).toBe(true);
    });
    it('Mestre com ocultacao desligada ao atacar: ligar depois nao muda o golpe guardado', () => {
        preparar({ isMestre: true });
        localStorage.setItem('rpg_acerto_mestre_oculto', '0');
        abrir();
        localStorage.setItem('rpg_acerto_mestre_oculto', '1');
        resolverPendentes([msgEscolha('Defensor')]);
        // O enviarParaFeed real so respeita a decisao antiga se valorOculto vier explicito (boolean).
        expect(acertos()[0].valorOculto).toBe(false);
    });
});

describe('resolverPendentes', () => {
    it('publica exatamente uma vez quando todos escolheram', () => {
        abrir({ itens: [{ nome: 'Defensor' }, { nome: 'Goblin' }] });
        const id = idAtual();
        resolverPendentes([msgEscolha('Defensor', 'evasiva', id)]);
        expect(acertos()).toHaveLength(0);
        const feed = [msgEscolha('Defensor', 'evasiva', id), msgEscolha('Goblin', 'resistencia', id)];
        resolverPendentes(feed);
        resolverPendentes(feed);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0]).toMatchObject({ defesaPedidoId: id, acertoTotal: 987654 });
        expect(acertos()[0].ts).not.toBe(1000);
        expect(acertos()[0].alvosArea.map(a => a.tipoDefesa)).toEqual(['evasiva', 'resistencia']);
        expect(dispararResultadoDoAcerto).toHaveBeenCalledTimes(1);
        expect(temDefesaPendente('Atacante')).toBe(false);
    });
    it('ouvinte que reentra durante a publicacao nao publica duas vezes', () => {
        abrir();
        const feed = [msgEscolha('Defensor')];
        const parar = ouvirPendentes(() => resolverPendentes(feed));
        resolverPendentes(feed);
        parar();
        expect(acertos()).toHaveLength(1);
    });
    it('Indesviavel escolhendo Esquiva: acerta, marca e revela depois do Acerto', () => {
        abrir({ fichaAtacante: indesviavel(), dados: { acertoTotal: 0, naturalD20: null } });
        resolverPendentes([msgEscolha('Defensor', 'evasiva')]);
        expect(acertos()[0].alvosArea[0]).toMatchObject({ acertou: true, proibicao: 'indesviavel' });
        expect(acertos()[0].acertoAutomatico).toBe(true);
        expect(enviados().at(-1).texto).toMatch(/Indesviável/);
    });
    it('Indesviavel escolhendo Bloqueio: golpe normal e nada revelado', () => {
        abrir({ fichaAtacante: indesviavel(), dados: { acertoTotal: 0, naturalD20: null } });
        resolverPendentes([msgEscolha('Defensor', 'resistencia')]);
        expect(acertos()[0].alvosArea[0].acertou).toBe(false);
        expect(acertos()[0].acertoAutomatico).toBeUndefined();
        expect(enviados().some(e => /Indesvi/.test(e.texto || ''))).toBe(false);
    });
    it('textos de gatilho viram aviso do sistema', () => {
        dispararResultadoDoAcerto.mockReturnValueOnce(['gatilho X']);
        abrir();
        resolverPendentes([msgEscolha('Defensor')]);
        expect(enviados().at(-1).texto).toBe('🔔 gatilho X');
    });
    it('espera enquanto falta a ficha de um alvo e publica quando ela chega', () => {
        abrir();
        const feed = [msgEscolha('Defensor')];
        preparar({ personagens: {} });
        resolverPendentes(feed);
        expect(acertos()).toHaveLength(0);
        expect(temDefesaPendente('Atacante')).toBe(true);
        preparar();
        resolverPendentes(feed);
        expect(acertos()).toHaveLength(1);
    });
    it('espera enquanto fichaDono difere de meuNome', () => {
        abrir();
        const feed = [msgEscolha('Defensor')];
        useStore.setState({ fichaDono: 'Goblin' });
        resolverPendentes(feed);
        expect(acertos()).toHaveLength(0);
        useStore.setState({ fichaDono: 'Atacante' });
        resolverPendentes(feed);
        expect(acertos()).toHaveLength(1);
    });
    it('usuario sem ficha salva na nuvem (fichaDono vazio) publica normalmente', () => {
        useStore.setState({ fichaDono: '' });
        abrir();
        resolverPendentes([msgEscolha('Defensor')]);
        expect(acertos()).toHaveLength(1);
        expect(temDefesaPendente('Atacante')).toBe(false);
    });
    it('guarda as escolhas depois que elas saem do feed', () => {
        abrir({ itens: [{ nome: 'Defensor' }, { nome: 'Goblin' }] });
        const id = idAtual();
        resolverPendentes([msgEscolha('Defensor', 'resistencia', id)]);
        expect(lerPendentes()[0].escolhas.Defensor.escolha).toBe('resistencia');
        resolverPendentes([msgEscolha('Goblin', 'evasiva', id)]);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea[0].tipoDefesa).toBe('resistencia');
    });
    it('a primeira escolha guardada vence uma posterior', () => {
        abrir({ itens: [{ nome: 'Defensor' }, { nome: 'Goblin' }] });
        const id = idAtual();
        resolverPendentes([msgEscolha('Defensor', 'resistencia', id)]);
        resolverPendentes([msgEscolha('Defensor', 'evasiva', id), msgEscolha('Goblin', 'evasiva', id)]);
        expect(acertos()[0].alvosArea[0].tipoDefesa).toBe('resistencia');
    });
    it.each([['cancelado', (id) => ({ defesaCancelada: { id } })], ['ja publicado', (id) => ({ tipo: 'acerto', defesaPedidoId: id })]])('esquece pedido %s sem publicar', (_n, entrada) => {
        abrir();
        const id = idAtual();
        enviarParaFeed.mockClear();
        resolverPendentes([entrada(id), msgEscolha('Defensor', 'evasiva', id)]);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(lerPendentes()).toEqual([]);
    });
    it('reposta o pedido so para quem falta com feed >= 45 sem ele, respeitando o intervalo', () => {
        vi.useFakeTimers();
        vi.setSystemTime(1_000_000);
        abrir({ itens: [{ nome: 'Defensor' }, { nome: 'Goblin' }] });
        const id = idAtual();
        resolverPendentes([msgEscolha('Defensor', 'evasiva', id)]);
        enviarParaFeed.mockClear();
        const cheio = Array.from({ length: 45 }, () => ({ tipo: 'sistema' }));
        resolverPendentes(cheio.slice(1));
        expect(enviarParaFeed).not.toHaveBeenCalled();
        resolverPendentes(cheio);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0].defesaPedido).toEqual({ id, alvos: ['Goblin'] });
        expect(enviados()[0]).not.toHaveProperty('acertoTotal');
        resolverPendentes(cheio);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        vi.setSystemTime(1_030_001);
        resolverPendentes(cheio);
        expect(enviarParaFeed).toHaveBeenCalledTimes(2);
    });
    it('nao reposta se o pedido ainda esta no feed cheio', () => {
        abrir();
        const id = idAtual();
        enviarParaFeed.mockClear();
        resolverPendentes([...Array.from({ length: 49 }, () => ({ tipo: 'sistema' })), { defesaPedido: { id, alvos: ['Defensor'] } }]);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});

describe('cancelar, responder e consultas', () => {
    it('cancelarPedido esquece, avisa o feed e impede publicacao', () => {
        abrir();
        const id = idAtual();
        enviarParaFeed.mockClear();
        cancelarPedido(id, { nome: 'Atacante' });
        expect(temDefesaPendente('Atacante')).toBe(false);
        expect(enviados()[0]).toMatchObject({ tipo: 'sistema', defesaCancelada: { id } });
        resolverPendentes([msgEscolha('Defensor', 'evasiva', id)]);
        expect(acertos()).toHaveLength(0);
    });
    it('responderDefesa envia a escolha, marcando quando foi o Mestre', () => {
        responderDefesa('p1', 'Goblin', 'resistencia', { nome: 'Mestre', porMestre: true });
        expect(enviados()[0]).toMatchObject({ tipo: 'sistema', nome: 'Mestre', defesaEscolha: { id: 'p1', alvo: 'Goblin', escolha: 'resistencia', porMestre: true } });
    });
    it('pedidosVisiveis inclui o guardado que ja saiu do feed', () => {
        abrir();
        expect(pedidosVisiveis([])).toMatchObject([{ id: idAtual(), atacante: 'Atacante', alvos: ['Defensor'] }]);
    });
    it('pendentes sao separados por personagem e JSON corrompido nao lanca', () => {
        abrir();
        useStore.setState({ meuNome: 'Goblin' });
        expect(lerPendentes()).toEqual([]);
        localStorage.setItem('rpgDefesasPendentes_mesa-teste_Goblin', '{nao-json');
        expect(lerPendentes()).toEqual([]);
    });
    it('valoresDeDefesa sem ficha usa a CA base', () => {
        expect(valoresDeDefesa('Ninguem')).toEqual({ evasiva: BASE_CA, resistencia: BASE_CA });
    });
});
