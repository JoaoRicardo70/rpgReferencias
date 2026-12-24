import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso, salvarCenarioCompleto } from './firebase-sync';
import { dispararResultadoDoAcerto } from './gatilhosEventos';
import { abrirPedidoDeDefesa, resolverPendentes, lerPendentes, opcaoDeContraAtaque, contraAtacarDefesa, pedidosVisiveis, temDefesaPendente } from './escolhaDefesa';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const em = (x, y, cenaId = 'default') => ({ posicao: { x, y, cenaId } });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const NOME_SECRETO = 'Golpe Secreto da Sombra';
const poderContra = (efeito = 'contra_cancelar') => ({ id: 'cc', nome: NOME_SECRETO, efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: efeito }] });
const comContra = (pos, over = {}, efeito) => ficha({ poderes: [poderContra(efeito)], ...pos, ...over });
const cenario = (over = {}) => ({ ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [], ...over });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const acertos = () => enviados().filter(e => e.tipo === 'acerto');
const msgPedido = (extra = {}) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Heroi'], ...extra } });
const msgEscolha = (escolha, alvo = 'Heroi', id = 'p1') => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id, alvo, escolha, porMestre: false } });
const feedCheio = () => Array.from({ length: 50 }, (_, i) => ({ tipo: 'sistema', nome: 'SISTEMA', ts: 100 + i, texto: 'x' }));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

// ---------------------------------------------------------------- opcaoDeContraAtaque
describe('opcaoDeContraAtaque', () => {
    function cena(over = {}) {
        useStore.setState({
            mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), feedCombate: [], alvoSelecionado: null,
            minhaFicha: comContra(em(5, 5)),
            personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }) },
            ...over,
        });
    }
    const pedido = (over = {}) => ({ id: 'p1', atacante: 'Vilao', ts: 1, alvos: ['Heroi'], escolhas: {}, ...over });
    beforeEach(() => cena());

    it('devolve nome, livre, atacante e motivo vazio quando alcanca', () => {
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toEqual({ nome: NOME_SECRETO, livre: false, atacante: 'Vilao', motivo: '' });
    });
    it('efeito livre: livre true', () => {
        cena({ minhaFicha: comContra(em(5, 5), {}, 'contra_cancelar_livre') });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi').livre).toBe(true);
    });
    it('sem Reacao: null; sem Reacao com efeito livre: oferece', () => {
        cena({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }) });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toBeNull();
        cena({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }, 'contra_cancelar_livre') });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).not.toBeNull();
    });
    it('sem o efeito: null', () => {
        cena({ minhaFicha: ficha(em(5, 5)) });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toBeNull();
    });
    it.each(['incapacitado', 'paralisado', 'dormindo'])('%s: null', (id) => {
        cena({ minhaFicha: comContra(em(5, 5), { condicoes: [{ id, stacks: 1 }] }) });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toBeNull();
    });
    it('imobilizado PODE contra-atacar', () => {
        cena({ minhaFicha: comContra(em(5, 5), { condicoes: [{ id: 'imobilizado', stacks: 1 }] }) });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).not.toBeNull();
    });
    it('pedido que ja e um contra-ataque (contraDe): null, nao encadeia', () => {
        expect(opcaoDeContraAtaque(pedido({ contraDe: 'p0' }), 'Heroi')).toBeNull();
    });
    it('quem ja escolheu (contra ou defesa): null', () => {
        expect(opcaoDeContraAtaque(pedido({ escolhas: { Heroi: { escolha: 'contra_atacar' } } }), 'Heroi')).toBeNull();
        expect(opcaoDeContraAtaque(pedido({ escolhas: { Heroi: { escolha: 'evasiva' } } }), 'Heroi')).toBeNull();
    });
    it('pedido nulo, alvo sem ficha: null sem estourar', () => {
        expect(opcaoDeContraAtaque(null, 'Heroi')).toBeNull();
        expect(opcaoDeContraAtaque(pedido(), 'Ninguem')).toBeNull();
    });
    it('atacante sem ficha: null', () => {
        cena({ personagens: {} });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toBeNull();
    });
    it('atacante nao visivel: null; visivel true: oferece', () => {
        expect(opcaoDeContraAtaque(pedido(), 'Heroi', { visivel: () => false })).toBeNull();
        expect(opcaoDeContraAtaque(pedido(), 'Heroi', { visivel: (n) => n === 'Vilao' })).not.toBeNull();
    });
    it('regra de PvP: jogador contra jogador so em combate (os dois com iniciativa)', () => {
        cena({ minhaFicha: comContra(em(5, 5), { iniciativa: 10 }), personagens: { Vilao: ficha({ ...em(5, 6), iniciativa: 0 }) } });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toBeNull();
        cena({ minhaFicha: comContra(em(5, 5), { iniciativa: 0 }), personagens: { Vilao: ficha({ ...em(5, 6), iniciativa: 10 }) } });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).toBeNull();
        cena({ minhaFicha: comContra(em(5, 5), { iniciativa: 10 }), personagens: { Vilao: ficha({ ...em(5, 6), iniciativa: 10 }) } });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi')).not.toBeNull();
    });
    it('fora de alcance (arma de alcance 1): devolve com motivo, nao null', () => {
        cena({ minhaFicha: comContra(em(5, 5), { inventario: [{ equipado: true, tipo: 'arma', alcance: 1 }] }), personagens: { Vilao: ficha({ isNPC: true, ...em(5, 9) }) } });
        const o = opcaoDeContraAtaque(pedido(), 'Heroi');
        expect(o).not.toBeNull();
        expect(o.motivo).toMatch(/fora de alcance/);
    });
    it('dentro do alcance da arma: sem motivo', () => {
        cena({ minhaFicha: comContra(em(5, 5), { inventario: [{ equipado: true, tipo: 'arma', alcance: 1 }] }) });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi').motivo).toBe('');
    });
    it('sem alcance declarado: qualquer distancia na mesma cena vale', () => {
        cena({ personagens: { Vilao: ficha({ isNPC: true, ...em(40, 40) }) } });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi').motivo).toBe('');
    });
    it('atacante em outra cena: motivo', () => {
        cena({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6, 'outra') }) } });
        expect(opcaoDeContraAtaque(pedido(), 'Heroi').motivo).toMatch(/outra cena/);
    });
});

// ---------------------------------------------------------------- contraAtacarDefesa
describe('contraAtacarDefesa (aparelho de quem foi atacado)', () => {
    function cena({ feed = [msgPedido()], efeito, ...over } = {}) {
        useStore.setState({
            mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), feedCombate: feed, alvoSelecionado: null,
            minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 1 } } }, efeito),
            personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) },
            ...over,
        });
    }
    const reacaoAtual = () => useStore.getState().minhaFicha.acoes.reacao.atual;
    beforeEach(() => cena());

    it('sucesso: gasta 1 Reacao, salva, mira no atacante e envia ao Feed sem o nome da habilidade', () => {
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(true);
        expect(reacaoAtual()).toBe(0);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Vilao');
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0]).toMatchObject({ tipo: 'sistema', nome: 'Heroi', defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha: 'contra_atacar', porMestre: false } });
        expect(enviados()[0].texto).toMatch(/Heroi vai contra-atacar Vilao antes do golpe/);
        expect(JSON.stringify(enviados()[0])).not.toContain(NOME_SECRETO);
    });
    it('efeito livre: nao gasta Reacao nem salva a ficha, mas envia e mira', () => {
        cena({ efeito: 'contra_cancelar_livre' });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(true);
        expect(reacaoAtual()).toBe(1);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Vilao');
    });
    it('segundo clique sem Reacao (feed ainda sem a escolha): recusado, nada enviado nem gasto de novo', () => {
        contraAtacarDefesa('p1', 'Heroi');
        enviarParaFeed.mockClear(); salvarFichaSilencioso.mockClear();
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(reacaoAtual()).toBe(0);
    });
    it('segundo clique com o Feed ja trazendo a escolha: recusado, mesmo com Reacao sobrando e com efeito livre', () => {
        cena({ feed: [msgPedido(), msgEscolha('contra_atacar')] });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        cena({ efeito: 'contra_cancelar_livre', feed: [msgPedido(), msgEscolha('contra_atacar')] });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: pedido cancelado', () => {
        cena({ feed: [msgPedido(), { tipo: 'sistema', defesaCancelada: { id: 'p1' } }] });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: pedido fechado pelo Acerto', () => {
        cena({ feed: [msgPedido(), { tipo: 'acerto', nome: 'Vilao', defesaPedidoId: 'p1' }] });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('recusa sem gastar: defesa ja escolhida', () => {
        cena({ feed: [msgPedido(), msgEscolha('evasiva')] });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: pedido inexistente, alvo que nao esta no pedido', () => {
        expect(contraAtacarDefesa('nao-existe', 'Heroi')).toBe(false);
        expect(contraAtacarDefesa('p1', 'Aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: o pedido ja e um contra-ataque (contraDe)', () => {
        cena({ feed: [msgPedido({ contraDe: 'p0' })] });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('recusa sem gastar: sem Reacao', () => {
        cena({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } }) });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: incapacitado', () => {
        cena({ minhaFicha: comContra(em(5, 5), { condicoes: [{ id: 'incapacitado', stacks: 1 }], acoes: { reacao: { atual: 1 } } }) });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('fora de alcance: recusa sem gastar, sem enviar e sem mudar a mira', () => {
        cena({ minhaFicha: comContra(em(5, 5), { acoes: { reacao: { atual: 1 } }, inventario: [{ equipado: true, tipo: 'arma', alcance: 1 }] }), personagens: { Vilao: ficha({ isNPC: true, ...em(5, 12) }) } });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(useStore.getState().alvoSelecionado).toBeNull();
    });
    it('atacante sem ficha: recusa sem gastar', () => {
        cena({ personagens: {} });
        expect(contraAtacarDefesa('p1', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });

    describe('Mestre no lugar de um NPC (gravacao remota)', () => {
        const feed = [{ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Goblin'] } }];
        function mestre(efeito) {
            const goblin = comContra(em(5, 5), { isNPC: true, acoes: { reacao: { atual: 1 } } }, efeito);
            useStore.setState({ mesaId: 'm', meuNome: 'Mestre', fichaDono: 'Mestre', isMestre: true, cenario: cenario(), feedCombate: feed, alvoSelecionado: null, minhaFicha: ficha(), personagens: { Goblin: goblin, Vilao: ficha({ isNPC: true, ...em(5, 6) }) } });
            return goblin;
        }
        it('grava so a Reacao do NPC, sem tocar a ficha local nem a do Mestre', () => {
            const goblin = mestre();
            expect(contraAtacarDefesa('p1', 'Goblin', { nome: 'Mestre' })).toBe(true);
            expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
            const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
            expect(nome).toBe('Goblin');
            expect(Object.keys(campos)).toEqual(['acoes/reacao']);
            expect(campos['acoes/reacao'].atual).toBe(0);
            expect(salvarFichaSilencioso).not.toHaveBeenCalled();
            expect(goblin.acoes.reacao.atual).toBe(1);
            expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Goblin', escolha: 'contra_atacar' } });
            expect(useStore.getState().alvoSelecionado).toBe('pj:Vilao');
        });
        it('efeito livre: nada e gravado', () => {
            mestre('contra_cancelar_livre');
            expect(contraAtacarDefesa('p1', 'Goblin', { nome: 'Mestre' })).toBe(true);
            expect(salvarCamposPersonagem).not.toHaveBeenCalled();
            expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        });
    });
});

// ---------------------------------------------------------------- abrirPedidoDeDefesa do contra-ataque
describe('abrirPedidoDeDefesa marca contraDe', () => {
    // Heroi (aparelho dele) escolheu contra-atacar o golpe p1 do Vilao e agora rola o Acerto.
    function cena({ feed, personagens } = {}) {
        const minha = comContra(em(5, 5), { acoes: { reacao: { atual: 0 } } });
        useStore.setState({
            mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), alvoSelecionado: 'pj:Vilao', minhaFicha: minha,
            feedCombate: feed || [msgPedido(), msgEscolha('contra_atacar')],
            personagens: personagens || { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) },
        });
        return minha;
    }
    const rolar = (itens, areaEf, minha) => abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 10, nome: 'Heroi', acertoTotal: 987654, naturalD20: 12, ...(areaEf ? { areaEf } : {}) }, itens, fichaAtacante: minha || ficha(), poderAtacante: null });
    const pedidoEnviado = () => enviados().find(e => e.defesaPedido);

    it('situacao esperando e atacante entre os alvos: marca no pedido do Feed e no golpe guardado', () => {
        const m = cena();
        expect(rolar([{ nome: 'Vilao', alvoId: 'pj:Vilao' }], 0, m)).toBe(true);
        expect(pedidoEnviado().defesaPedido).toMatchObject({ alvos: ['Vilao'], contraDe: 'p1' });
        expect(pedidoEnviado().texto).toMatch(/Heroi contra-atacou Vilao/);
        expect(lerPendentes()[0].feedBase.contraDe).toBe('p1');
        expect(pedidosVisiveis([])[0].contraDe).toBe('p1');
        expect(JSON.stringify(pedidoEnviado())).not.toMatch(/987654/);
    });
    it('golpe em area que inclui o atacante entre os alvos: marca', () => {
        const m = cena();
        rolar([{ nome: 'Aliado', alvoId: 'pj:Aliado' }, { nome: 'Vilao', alvoId: 'pj:Vilao' }], 3, m);
        expect(pedidoEnviado().defesaPedido.contraDe).toBe('p1');
        expect(pedidoEnviado().defesaPedido.area).toBe(true);
    });
    it('atacante fora dos alvos: nao marca (ataque comum)', () => {
        const m = cena();
        rolar([{ nome: 'Aliado', alvoId: 'pj:Aliado' }], 0, m);
        expect('contraDe' in pedidoEnviado().defesaPedido).toBe(false);
        expect(lerPendentes()[0].feedBase.contraDe).toBeUndefined();
        expect(pedidoEnviado().texto).toMatch(/Heroi atacou Aliado/);
    });
    it('sem ter escolhido contra-atacar: nao marca', () => {
        const m = cena({ feed: [msgPedido()] });
        rolar([{ nome: 'Vilao' }], 0, m);
        expect('contraDe' in pedidoEnviado().defesaPedido).toBe(false);
    });
    it('escolheu defesa no lugar do contra: nao marca', () => {
        const m = cena({ feed: [msgPedido(), msgEscolha('contra_atacar'), msgEscolha('evasiva')] });
        rolar([{ nome: 'Vilao' }], 0, m);
        expect('contraDe' in pedidoEnviado().defesaPedido).toBe(false);
    });
    it('contra ja rolado (situacao rolado): um segundo ataque nao marca de novo', () => {
        const jaRolado = { tipo: 'sistema', nome: 'Heroi', ts: 5, defesaPedido: { id: 'p2', alvos: ['Vilao'], contraDe: 'p1' } };
        const m = cena({ feed: [msgPedido(), msgEscolha('contra_atacar'), jaRolado] });
        rolar([{ nome: 'Vilao' }], 0, m);
        expect('contraDe' in pedidoEnviado().defesaPedido).toBe(false);
    });
    it('golpe do Vilao em outro alvo (Heroi nao esta no pedido): nao marca', () => {
        const m = cena({ feed: [msgPedido({ alvos: ['Aliado'] }), msgEscolha('contra_atacar', 'Aliado')] });
        rolar([{ nome: 'Vilao' }], 0, m);
        expect('contraDe' in pedidoEnviado().defesaPedido).toBe(false);
    });
    it('o pedido do contra repostado leva contraDe tambem', () => {
        const m = cena();
        rolar([{ nome: 'Vilao', alvoId: 'pj:Vilao' }], 0, m);
        const id = lerPendentes()[0].id;
        enviarParaFeed.mockClear();
        resolverPendentes(feedCheio());
        const repost = enviados().find(e => e.defesaPedido);
        expect(repost.defesaPedido).toMatchObject({ id, alvos: ['Vilao'], contraDe: 'p1' });
    });
});

// ---------------------------------------------------------------- resolverPendentes: lado do atacante
describe('resolverPendentes com contra-ataque (aparelho do atacante)', () => {
    function golpe({ areaEf, alvos = [{ nome: 'Heroi', alvoId: 'pj:Heroi' }], zonas, zonaId, personagens } = {}) {
        const minha = ficha({ isNPC: true, ...em(5, 6) });
        useStore.setState({
            mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', isMestre: false, cenario: cenario({ ...(zonas ? { zonas } : {}) }), alvoSelecionado: 'pj:Heroi', minhaFicha: minha, feedCombate: [],
            personagens: personagens || { Heroi: comContra(em(5, 5)), Aliado: ficha(em(6, 5)) },
        });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1000, nome: 'Vilao', acertoTotal: 987654, naturalD20: 12, ...(areaEf ? { areaEf } : {}), ...(zonaId ? { zonaIdGerada: zonaId } : {}) }, itens: alvos, fichaAtacante: minha, poderAtacante: null });
        const id = lerPendentes()[0].id;
        const base = enviados().find(e => e.defesaPedido);
        return { id, base };
    }
    const contraAcerto = (id, acertou, extra = {}) => ({ tipo: 'acerto', nome: 'Heroi', ts: 2000, contraDe: id, defesaPedidoId: 'pc', alvosArea: [{ nome: 'Vilao', acertou }], ...extra });
    const feedComContra = (id, base, ...mais) => [base, msgEscolha('contra_atacar', 'Heroi', id), ...mais];

    it('contra pendente (so a escolha): guarda a escolha e NAO publica; chamadas repetidas idem', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        const feed = feedComContra(id, base);
        resolverPendentes(feed); resolverPendentes(feed);
        expect(acertos()).toHaveLength(0);
        expect(lerPendentes()[0].escolhas.Heroi.escolha).toBe('contra_atacar');
        expect(temDefesaPendente('Vilao')).toBe(true);
    });
    it('contra acertou: UM Acerto cancelado, sem publicar o golpe, e sem gatilhos', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto(id, true)));
        expect(acertos()).toHaveLength(1);
        const a = acertos()[0];
        expect(a).toMatchObject({ nome: 'Vilao', defesaPedidoId: id, golpeCancelado: 'Heroi', areaEf: 0 });
        expect(a.alvosArea).toEqual([{ nome: 'Heroi', acertou: false, cancelado: true, alvoId: 'pj:Heroi' }]);
        expect(a.acertoAutomatico).toBeUndefined();
        expect(enviados().some(e => /contra-ataque de Heroi acertou primeiro: o golpe de Vilao foi cancelado/.test(e.texto || ''))).toBe(true);
        expect(dispararResultadoDoAcerto).not.toHaveBeenCalled();
        expect(lerPendentes()).toEqual([]);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('contra acertou: chamadas repetidas (e Feed ja com o Acerto cancelado) nao duplicam', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        const feed = feedComContra(id, base, contraAcerto(id, true));
        resolverPendentes(feed); resolverPendentes(feed); resolverPendentes(feed);
        expect(acertos()).toHaveLength(1);
        expect(enviados().filter(e => /acertou primeiro/.test(e.texto || ''))).toHaveLength(1);
        resolverPendentes([...feed, acertos()[0]]);
        expect(acertos()).toHaveLength(1);
    });
    it('o Acerto cancelado nao leva defesa nem tipo de defesa', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto(id, true)));
        const a = acertos()[0];
        expect(a.alvosArea[0].defesa).toBeUndefined();
        expect(a.alvosArea[0].tipoDefesa).toBeUndefined();
    });
    it('contra acertou num golpe em area inteiro: cancela para todos os alvos e zera areaEf', () => {
        const { id, base } = golpe({ areaEf: 3, alvos: [{ nome: 'Heroi', alvoId: 'pj:Heroi' }, { nome: 'Aliado', alvoId: 'pj:Aliado' }] });
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto(id, true)));
        expect(acertos()).toHaveLength(1);
        const a = acertos()[0];
        expect(a.areaEf).toBe(0);
        expect(a.alvosArea.map(x => x.nome).sort()).toEqual(['Aliado', 'Heroi']);
        expect(a.alvosArea.every(x => x.acertou === false && x.cancelado === true)).toBe(true);
    });
    it('area: so um dos alvos contra-atacou e acertou; o outro nem escolheu: ainda cancela tudo', () => {
        const { id, base } = golpe({ areaEf: 3, alvos: [{ nome: 'Aliado', alvoId: 'pj:Aliado' }, { nome: 'Heroi', alvoId: 'pj:Heroi' }] });
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto(id, true)));
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea).toHaveLength(2);
    });
    it('a Zona do golpe em area sai do Mapa e as outras ficam', () => {
        const zonas = [{ id: 'z1', nome: 'Explosao' }, { id: 'z2', nome: 'Outra' }];
        const { id, base } = golpe({ areaEf: 3, zonas, zonaId: 'z1' });
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto(id, true)));
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const salvo = salvarCenarioCompleto.mock.calls[0][0];
        expect(salvo.zonas).toEqual([{ id: 'z2', nome: 'Outra' }]);
        expect(salvo.ativa).toBe('default');
        expect(salvo.lista).toBeDefined();
    });
    it('zona gerada que ja nao existe, ou golpe sem zona gerada: nao mexe no cenario', () => {
        const a = golpe({ areaEf: 3, zonas: [{ id: 'z9' }], zonaId: 'z1' });
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(a.id, a.base, contraAcerto(a.id, true)));
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        localStorage.clear(); vi.clearAllMocks();
        const b = golpe({ zonas: [{ id: 'z1' }] });
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(b.id, b.base, contraAcerto(b.id, true)));
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(acertos()).toHaveLength(1);
    });
    it('contra errou: espera a defesa; com ela, publica o golpe normal (sem golpeCancelado)', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        const f1 = feedComContra(id, base, contraAcerto(id, false));
        resolverPendentes(f1); resolverPendentes(f1);
        expect(acertos()).toHaveLength(0);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        const f2 = [...f1, msgEscolha('evasiva', 'Heroi', id)];
        resolverPendentes(f2); resolverPendentes(f2);
        expect(acertos()).toHaveLength(1);
        const a = acertos()[0];
        expect(a.golpeCancelado).toBeUndefined();
        expect(a.defesaPedidoId).toBe(id);
        expect(a.alvosArea[0]).toMatchObject({ nome: 'Heroi', alvoId: 'pj:Heroi', tipoDefesa: 'evasiva', acertou: true });
        expect(a.alvosArea[0].cancelado).toBeUndefined();
        expect(lerPendentes()).toEqual([]);
    });
    it('contra errou e Bloqueio como defesa', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes([...feedComContra(id, base, contraAcerto(id, false)), msgEscolha('resistencia', 'Heroi', id)]);
        expect(acertos()[0].alvosArea[0].tipoDefesa).toBe('resistencia');
    });
    it('defesa escolhida logo depois do contra (sem esperar o resultado) vale e publica normal', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes([...feedComContra(id, base), msgEscolha('evasiva', 'Heroi', id)]);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].golpeCancelado).toBeUndefined();
    });
    it('contra que acertou outro alvo (o atacante redirecionou para Aliado): conta como errou e espera a defesa', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto(id, true, { alvosArea: [{ nome: 'Aliado', acertou: true }] })));
        expect(acertos()).toHaveLength(0);
    });
    it('Acerto de contra com contraDe de outro golpe nao cancela este', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes(feedComContra(id, base, contraAcerto('outro-id', true)));
        expect(acertos()).toHaveLength(0);
    });
    it('quem escolheu Esquiva direto nao e cancelado por um Acerto com contraDe forjado', () => {
        const { id, base } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes([base, msgEscolha('evasiva', 'Heroi', id), contraAcerto(id, true)]);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].golpeCancelado).toBeUndefined();
    });
    it('repost do pedido (Feed cheio sem o pedido) leva contra com quem escolheu contra-atacar', () => {
        const { id } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes([...feedCheio().slice(1), msgEscolha('contra_atacar', 'Heroi', id)]);
        const repost = enviados().find(e => e.defesaPedido);
        expect(repost).toBeDefined();
        expect(repost.defesaPedido).toMatchObject({ id, alvos: ['Heroi'], contra: ['Heroi'] });
    });
    it('repost sem ninguem ter escolhido contra: formato antigo (so id e alvos)', () => {
        const { id } = golpe();
        enviarParaFeed.mockClear();
        resolverPendentes(feedCheio());
        const repost = enviados().find(e => e.defesaPedido);
        expect(repost.defesaPedido).toEqual({ id, alvos: ['Heroi'] });
    });
    it('o pedido original no Feed (sem contra) tem so id e alvos, como antes', () => {
        const { id, base } = golpe();
        expect(base.defesaPedido).toEqual({ id, alvos: ['Heroi'] });
        expect(base.texto).toMatch(/Vilao atacou Heroi: aguardando a escolha de defesa/);
    });
});

// ---------------------------------------------------------------- ponta a ponta no mesmo aparelho (Mestre com dois NPCs)
describe('fluxo completo no mesmo aparelho (Mestre com dois NPCs)', () => {
    const goblin = () => comContra(em(5, 5), { isNPC: true, acoes: { reacao: { atual: 1 } } });
    function cena() {
        useStore.setState({
            mesaId: 'm', meuNome: 'Mestre', fichaDono: 'Mestre', isMestre: true, cenario: cenario(), alvoSelecionado: null, minhaFicha: ficha(), feedCombate: [],
            personagens: { Goblin: goblin(), Vilao: ficha({ isNPC: true, ...em(5, 6) }) },
        });
    }
    const sincronizar = () => { useStore.setState({ feedCombate: enviados() }); resolverPendentes(enviados()); };

    function ate_contra({ contraAcertou }) {
        cena();
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Vilao', acertoTotal: 987654, naturalD20: 10 }, itens: [{ nome: 'Goblin', alvoId: 'pj:Goblin' }], fichaAtacante: ficha(), poderAtacante: null });
        const p1 = lerPendentes()[0].id;
        sincronizar();
        expect(contraAtacarDefesa(p1, 'Goblin', { nome: 'Mestre' })).toBe(true);
        sincronizar();
        expect(acertos()).toHaveLength(0);
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 2, nome: 'Goblin', acertoTotal: contraAcertou ? 987654 : -999, naturalD20: 10 }, itens: [{ nome: 'Vilao', alvoId: 'pj:Vilao' }], fichaAtacante: goblin(), poderAtacante: null });
        sincronizar();
        const pendentes = lerPendentes();
        expect(pendentes).toHaveLength(2);
        const p2 = pendentes.find(p => p.id !== p1).id;
        expect(pendentes.find(p => p.id === p2).feedBase.contraDe).toBe(p1);
        enviarParaFeed({ tipo: 'sistema', nome: 'Mestre', ts: 3, defesaEscolha: { id: p2, alvo: 'Vilao', escolha: 'evasiva', porMestre: true } });
        sincronizar(); sincronizar();
        return { p1, p2 };
    }

    it('contra acerta: o golpe do Vilao sai cancelado, uma vez, e nada fica pendente', () => {
        const { p1, p2 } = ate_contra({ contraAcertou: true });
        sincronizar(); sincronizar();
        const todos = acertos();
        const contra = todos.find(a => a.defesaPedidoId === p2);
        const cancelado = todos.filter(a => a.defesaPedidoId === p1);
        expect(contra).toMatchObject({ nome: 'Goblin', contraDe: p1 });
        expect(contra.alvosArea[0]).toMatchObject({ nome: 'Vilao', acertou: true });
        expect(cancelado).toHaveLength(1);
        expect(cancelado[0]).toMatchObject({ nome: 'Vilao', golpeCancelado: 'Goblin', areaEf: 0 });
        expect(cancelado[0].alvosArea[0]).toMatchObject({ nome: 'Goblin', acertou: false, cancelado: true });
        expect(todos).toHaveLength(2);
        expect(lerPendentes()).toEqual([]);
    });
    it('contra erra: o golpe do Vilao espera a defesa do Goblin e depois sai normal', () => {
        const { p1, p2 } = ate_contra({ contraAcertou: false });
        sincronizar();
        const contra = acertos().find(a => a.defesaPedidoId === p2);
        expect(contra.alvosArea[0].acertou).toBe(false);
        expect(acertos().filter(a => a.defesaPedidoId === p1)).toHaveLength(0);
        expect(lerPendentes().map(p => p.id)).toEqual([p1]);
        enviarParaFeed({ tipo: 'sistema', nome: 'Mestre', ts: 4, defesaEscolha: { id: p1, alvo: 'Goblin', escolha: 'resistencia', porMestre: true } });
        sincronizar(); sincronizar();
        const golpe = acertos().filter(a => a.defesaPedidoId === p1);
        expect(golpe).toHaveLength(1);
        expect(golpe[0].golpeCancelado).toBeUndefined();
        expect(golpe[0].alvosArea[0]).toMatchObject({ nome: 'Goblin', tipoDefesa: 'resistencia', acertou: true });
        expect(lerPendentes()).toEqual([]);
    });
    it('o pedido do contra-ataque (contraDe) nao oferece contra-ataque de volta', () => {
        const { p2 } = ate_contra({ contraAcertou: false });
        useStore.setState({ personagens: { ...useStore.getState().personagens, Vilao: comContra(em(5, 6), { isNPC: true }) } });
        const pedido = { id: p2, atacante: 'Goblin', alvos: ['Vilao'], escolhas: {}, contraDe: 'x' };
        expect(opcaoDeContraAtaque(pedido, 'Vilao')).toBeNull();
    });
});
