import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed } from './firebase-sync';
import { abrirPedidoDeDefesa, resolverPendentes, lerPendentes, redirecionarDefesa, pedidosVisiveis, opcaoDeRedirecionar } from './escolhaDefesa';

// QA - Indesviável/Imbloqueável no pedido de defesa.
vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const acertos = () => enviados().filter(e => e.tipo === 'acerto');
function preparar(atacante = ficha(), personagens = { Vilao: ficha(), Goblin: ficha() }, over = {}) {
    useStore.setState({ mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, feedCombate: [], minhaFicha: atacante, personagens, cenario: { ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [] }, ...over });
}
// Acerto 1: só o acerto automático faz o golpe entrar.
const abrir = ({ atacante = ficha(), semDefesa, nomes = ['Vilao'], extra = {} } = {}) => abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Heroi', acertoTotal: 1, naturalD20: 2, ...extra }, itens: nomes.map(nome => ({ nome, alvoId: `pj:${nome}` })), fichaAtacante: atacante, poderAtacante: null, semDefesa });
function escolher(mapa) {
    const id = lerPendentes()[0].id;
    resolverPendentes(Object.entries(mapa).map(([alvo, escolha]) => ({ defesaEscolha: { id, alvo, escolha } })));
    return Object.fromEntries(acertos()[0].alvosArea.map(a => [a.nome, a.acertou]));
}

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

const CASOS = [
    ['indesviavel', 'evasiva', true], ['indesviavel', 'resistencia', false],
    ['imbloqueavel', 'resistencia', true], ['imbloqueavel', 'evasiva', false],
];

describe.each([['caixa da vez', false], ['marca na arma', true]])('%s', (_, naArma) => {
    it.each(CASOS)('%s contra %s: acertou = %s', (marca, escolha, acertou) => {
        const atacante = ficha(naArma ? { inventario: [{ id: 'a', tipo: 'arma', equipado: true, [marca]: true }] } : {});
        preparar(atacante);
        expect(abrir({ atacante, semDefesa: naArma ? null : { [marca]: true } })).toBe(true);
        expect(escolher({ Vilao: escolha })).toEqual({ Vilao: acertou });
    });
});

describe('revelação', () => {
    it('antes da escolha o Feed só leva o pedido, sem a marca; o resultado sai depois', () => {
        const atacante = ficha({ inventario: [{ id: 'a', tipo: 'arma', equipado: true, imbloqueavel: true }] });
        preparar(atacante);
        abrir({ atacante, semDefesa: { indesviavel: true } });
        expect(enviados()).toHaveLength(1);
        expect(acertos()).toHaveLength(0);
        expect(JSON.stringify(enviados())).not.toMatch(/indesvi|imbloq|semDefesa|autom/i);
        escolher({ Vilao: 'evasiva' });
        expect(acertos()).toHaveLength(1);
    });
    it('área: cada alvo é resolvido pela própria escolha', () => {
        preparar();
        abrir({ nomes: ['Vilao', 'Goblin'], semDefesa: { indesviavel: true }, extra: { areaEf: 3 } });
        expect(lerPendentes()[0].alvos.map(a => a.automatico)).toEqual([{ evasiva: true, resistencia: false }, { evasiva: true, resistencia: false }]);
        expect(escolher({ Vilao: 'evasiva', Goblin: 'resistencia' })).toEqual({ Vilao: true, Goblin: false });
    });
});

describe('redirecionar o golpe mantém a marca da vez', () => {
    const em = (x, y) => ({ posicao: { x, y, cenaId: 'default' } });
    const desorientar = { id: 'dz', nome: 'Desorientar', efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: 'redirecionar', valor: 1 }] };
    it('o novo alvo que Esquiva também é acertado por um golpe Indesviável', () => {
        const atacante = ficha({ ...em(5, 8) });
        const heroiAlvo = ficha({ poderes: [desorientar], ...em(5, 5) });
        preparar(atacante, { Vilao: heroiAlvo, Goblin: ficha({ isNPC: true, ...em(6, 5) }) });
        abrir({ atacante, semDefesa: { indesviavel: true } });
        const id = lerPendentes()[0].id;
        // O alvo (aparelho dele) redireciona; o atacante processa a mensagem.
        useStore.setState({ feedCombate: [enviados()[0]], meuNome: 'Vilao', fichaDono: 'Vilao', minhaFicha: heroiAlvo, personagens: { Heroi: atacante, Goblin: ficha({ isNPC: true, ...em(6, 5) }) } });
        const pedido = pedidosVisiveis(useStore.getState().feedCombate).find(p => p.id === id);
        expect(opcaoDeRedirecionar(pedido, 'Vilao')?.candidatos).toEqual(['Goblin']);
        expect(redirecionarDefesa(id, 'Vilao', 'Goblin')).toBe(true);
        const msg = enviados().at(-1);
        preparar(atacante, { Vilao: heroiAlvo, Goblin: ficha({ isNPC: true, ...em(6, 5) }) });
        resolverPendentes([msg]);
        const p = lerPendentes()[0];
        expect(p.alvos.map(a => a.nome)).toEqual(['Goblin']);
        expect(p.alvos[0].automatico).toEqual({ evasiva: true, resistencia: false });
    });
});
