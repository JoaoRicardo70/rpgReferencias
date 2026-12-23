import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { abrirPedidoDeDefesa, resolverPendentes, lerPendentes, opcaoDeRedirecionar, redirecionarDefesa, pedidosVisiveis, temDefesaPendente } from './escolhaDefesa';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const em = (x, y, cenaId = 'default') => ({ posicao: { x, y, cenaId } });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const desorientar = (alcance = 1) => ({ id: 'dz', nome: 'Desorientar', efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: 'redirecionar', valor: alcance }] });
const comRedirecionar = (pos, alcance = 1, over = {}) => ficha({ poderes: [desorientar(alcance)], ...pos, ...over });
const comEvasao = (v, over = {}) => ficha({ passivas: [{ nome: 'Ev', efeitos: [{ atributo: 'evasao', propriedade: 'base', valor: v }] }], ...over });
const cenario = (over = {}) => ({ ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [], ...over });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const acertos = () => enviados().filter(e => e.tipo === 'acerto');

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

// ---------------------------------------------------------------- Evasao
describe('Evasao ao publicar o Acerto', () => {
    function publicar({ defensor, areaEf, escolha = 'evasiva', acertoTotal = 987654, fichaAtacante = ficha() }) {
        useStore.setState({ mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', isMestre: false, minhaFicha: fichaAtacante, personagens: { Heroi: defensor }, cenario: cenario() });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Vilao', acertoTotal, naturalD20: 15, ...(areaEf !== undefined ? { areaEf } : {}) }, itens: [{ nome: 'Heroi', alvoId: 'pj:Heroi' }], fichaAtacante, poderAtacante: null });
        const id = lerPendentes()[0].id;
        resolverPendentes([{ defesaEscolha: { id, alvo: 'Heroi', escolha } }]);
        return acertos()[0];
    }
    it('golpe em area, Esquiva, atingido: item leva a % da ficha', () => {
        const a = publicar({ defensor: comEvasao(50), areaEf: 3 });
        expect(a.alvosArea[0]).toMatchObject({ nome: 'Heroi', acertou: true, evasao: 50 });
    });
    it('golpe em area com Bloqueio: sem evasao', () => {
        const a = publicar({ defensor: comEvasao(50), areaEf: 3, escolha: 'resistencia' });
        expect(a.alvosArea[0].acertou).toBe(true);
        expect(a.alvosArea[0].evasao).toBeUndefined();
    });
    it('golpe de alvo unico (sem areaEf ou areaEf 0): sem evasao', () => {
        expect(publicar({ defensor: comEvasao(50) }).alvosArea[0].evasao).toBeUndefined();
        vi.clearAllMocks(); localStorage.clear();
        expect(publicar({ defensor: comEvasao(50), areaEf: 0 }).alvosArea[0].evasao).toBeUndefined();
    });
    it('area, Esquiva, mas o golpe errou: nao leva evasao', () => {
        const a = publicar({ defensor: comEvasao(50), areaEf: 3, acertoTotal: -999 });
        expect(a.alvosArea[0].acertou).toBe(false);
        expect(a.alvosArea[0].evasao).toBeUndefined();
    });
    it('area sem efeito de Evasao: sem campo', () => {
        expect(publicar({ defensor: ficha(), areaEf: 3 }).alvosArea[0].evasao).toBeUndefined();
    });
    it('area, imobilizado: sem evasao', () => {
        const a = publicar({ defensor: comEvasao(50, { condicoes: [{ id: 'imobilizado', stacks: 1 }] }), areaEf: 3 });
        expect(a.alvosArea[0].evasao).toBeUndefined();
    });
    it('area, varios efeitos: vale o maior', () => {
        const defensor = ficha({ passivas: [30, 70, 40].map((v, i) => ({ nome: `E${i}`, efeitos: [{ atributo: 'evasao', propriedade: 'base', valor: v }] })) });
        expect(publicar({ defensor, areaEf: 2 }).alvosArea[0].evasao).toBe(70);
    });
    it('area, acerto automatico contra a Esquiva (Indesviavel): sem evasao', () => {
        const mira = ficha({ passivas: [{ nome: 'Mira', efeitos: [{ atributo: 'acerto_automatico', propriedade: 'base', valor: 1, quando: 'alvo_defende_com:evasiva' }] }] });
        const a = publicar({ defensor: comEvasao(50), areaEf: 3, fichaAtacante: mira, acertoTotal: -999 });
        expect(a.alvosArea[0]).toMatchObject({ acertou: true, automatico: true });
        expect(a.alvosArea[0].evasao).toBeUndefined();
    });
    it('o pedido no Feed marca area so quando areaEf > 0 e nunca expoe valores da rolagem', () => {
        useStore.setState({ mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', minhaFicha: ficha(), personagens: { Heroi: ficha() }, cenario: cenario() });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Vilao', acertoTotal: 987654, areaEf: 2 }, itens: [{ nome: 'Heroi' }], fichaAtacante: ficha(), poderAtacante: null });
        expect(enviados()[0].defesaPedido).toEqual({ id: lerPendentes()[0].id, alvos: ['Heroi'], area: true });
        localStorage.clear(); vi.clearAllMocks();
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 2, nome: 'Vilao', acertoTotal: 987654 }, itens: [{ nome: 'Heroi' }], fichaAtacante: ficha(), poderAtacante: null });
        expect(Object.keys(enviados()[0].defesaPedido).sort()).toEqual(['alvos', 'id']);
    });
});

// ---------------------------------------------------------------- Opcao de redirecionar
describe('opcaoDeRedirecionar', () => {
    // Heroi (5,5) tem a Reacao; Aliado ao lado (6,5); Vilao (atacante, NPC) tambem ao lado (5,6).
    function cena(over = {}) {
        useStore.setState({
            mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), feedCombate: [], alvoSelecionado: null,
            minhaFicha: comRedirecionar(em(5, 5)),
            personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)), Longe: ficha(em(9, 9)), Caido: ficha({ vida: { atual: 0 }, ...em(4, 5) }), Fora: ficha(em(5, 4, 'outra')) },
            ...over,
        });
    }
    const pedido = (over = {}) => ({ id: 'p1', atacante: 'Vilao', ts: 1, alvos: ['Heroi'], escolhas: {}, ...over });
    beforeEach(() => cena());

    it('aparece com o alcance e os candidatos ao lado (sem atacante, caidos, longe e outra cena)', () => {
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toEqual({ nome: 'Desorientar', alcance: 1, candidatos: ['Aliado'] });
    });
    it('alcance maior inclui quem esta mais longe, ainda sem o atacante', () => {
        cena({ minhaFicha: comRedirecionar(em(5, 5), 4) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi').candidatos).toEqual(['Aliado', 'Longe']);
    });
    it('golpe em area: sem opcao', () => {
        expect(opcaoDeRedirecionar(pedido({ area: true }), 'Heroi')).toBeNull();
    });
    it('golpe que ja foi redirecionado (semRedirecionar): sem opcao, nao encadeia', () => {
        expect(opcaoDeRedirecionar(pedido({ semRedirecionar: true }), 'Heroi')).toBeNull();
    });
    it('sem Reacao sobrando: sem opcao', () => {
        cena({ minhaFicha: comRedirecionar(em(5, 5), 1, { acoes: { reacao: { atual: 0 } } }) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
    });
    it('sem o poder: sem opcao', () => {
        cena({ minhaFicha: ficha(em(5, 5)) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
    });
    it('imobilizado: sem opcao', () => {
        cena({ minhaFicha: comRedirecionar(em(5, 5), 1, { condicoes: [{ id: 'imobilizado', stacks: 1 }] }) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
    });
    it('ninguem ao lado: sem opcao', () => {
        cena({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Longe: ficha(em(9, 9)) } });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
    });
    it('so o atacante ao lado: sem opcao', () => {
        cena({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }) } });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
    });
    it('pedido nulo ou alvo sem ficha: sem opcao e sem estourar', () => {
        expect(opcaoDeRedirecionar(null, 'Heroi')).toBeNull();
        expect(opcaoDeRedirecionar(pedido(), 'Ninguem')).toBeNull();
    });
    it('token oculto fica fora, mesmo para o Mestre', () => {
        cena({ cenario: cenario({ tokensOcultos: ['Aliado'] }) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
        cena({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', minhaFicha: ficha(), cenario: cenario({ tokensOcultos: ['Aliado'] }), personagens: { Heroi: comRedirecionar(em(5, 5)), Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) } });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
    });
    it('visivel() que recusa o nome tira o candidato da lista', () => {
        expect(opcaoDeRedirecionar(pedido(), 'Heroi', { visivel: (n) => n !== 'Aliado' })).toBeNull();
        expect(opcaoDeRedirecionar(pedido(), 'Heroi', { visivel: () => true }).candidatos).toEqual(['Aliado']);
    });
    it('regra de PvP: atacante jogador so alcanca jogador em combate (os dois com iniciativa)', () => {
        const jogadores = (iniAtacante, iniAliado) => ({ Vilao: ficha({ ...em(5, 6), iniciativa: iniAtacante }), Aliado: ficha({ ...em(6, 5), iniciativa: iniAliado }) });
        cena({ personagens: jogadores(10, 0) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
        cena({ personagens: jogadores(0, 10) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi')).toBeNull();
        cena({ personagens: jogadores(10, 10) });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi').candidatos).toEqual(['Aliado']);
    });
    it('atacante jogador pode redirecionar contra NPC mesmo fora de combate', () => {
        cena({ personagens: { Vilao: ficha(em(5, 6)), Goblin: ficha({ isNPC: true, ...em(6, 5) }) } });
        expect(opcaoDeRedirecionar(pedido(), 'Heroi').candidatos).toEqual(['Goblin']);
    });
    it('Mestre controlando um NPC com a Reacao tambem ve a opcao', () => {
        cena({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', minhaFicha: ficha(), personagens: { Goblin: comRedirecionar({ ...em(5, 5) }, 1, { isNPC: true }), Heroi: ficha(em(4, 5)), Vilao: ficha({ isNPC: true, ...em(5, 6) }) } });
        expect(opcaoDeRedirecionar(pedido({ alvos: ['Goblin'] }), 'Goblin').candidatos).toEqual(['Heroi']);
    });
});

// ---------------------------------------------------------------- Lado de quem se defende
describe('redirecionarDefesa (aparelho de quem foi atacado)', () => {
    const msgPedido = (over = {}) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Heroi'], ...over } });
    function cena({ feed = [msgPedido()], ...over } = {}) {
        useStore.setState({
            mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), feedCombate: feed,
            minhaFicha: comRedirecionar(em(5, 5), 1, { acoes: { reacao: { atual: 1 } } }),
            personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(6, 5)) },
            ...over,
        });
    }
    const reacaoAtual = () => useStore.getState().minhaFicha.acoes.reacao.atual;
    beforeEach(() => cena());

    it('sucesso: gasta 1 Reacao, salva e publica a escolha com o destino', () => {
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(true);
        expect(reacaoAtual()).toBe(0);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0]).toMatchObject({ tipo: 'sistema', defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha: 'redirecionar', para: 'Aliado', porMestre: false } });
        expect(enviados()[0].texto).toMatch(/Heroi usou a Reação para jogar o golpe em Aliado/);
        expect(JSON.stringify(enviados()[0])).not.toMatch(/987654/);
    });
    it('segunda chamada com a Reacao ja gasta recusa sem gastar de novo', () => {
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(true);
        enviarParaFeed.mockClear();
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(reacaoAtual()).toBe(0);
    });
    it('recusa sem gastar: pedido cancelado', () => {
        cena({ feed: [msgPedido(), { tipo: 'sistema', defesaCancelada: { id: 'p1' } }] });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: pedido ja fechado pelo Acerto final', () => {
        cena({ feed: [msgPedido(), { tipo: 'acerto', nome: 'Vilao', defesaPedidoId: 'p1' }] });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('recusa sem gastar: a defesa ja foi escolhida (por mim em outra aba ou pelo Mestre)', () => {
        cena({ feed: [msgPedido(), { tipo: 'sistema', defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha: 'evasiva', porMestre: true } }] });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: pedido inexistente ou alvo que nao esta no pedido', () => {
        expect(redirecionarDefesa('nao-existe', 'Heroi', 'Aliado')).toBe(false);
        expect(redirecionarDefesa('p1', 'Aliado', 'Heroi')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('recusa sem gastar: o novo alvo saiu de perto', () => {
        cena({ personagens: { Vilao: ficha({ isNPC: true, ...em(5, 6) }), Aliado: ficha(em(9, 9)) } });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('recusa sem gastar: destino que nunca foi candidato (atacante, inexistente, vazio)', () => {
        ['Vilao', 'Fantasma', '', undefined].forEach(para => expect(redirecionarDefesa('p1', 'Heroi', para)).toBe(false));
        expect(reacaoAtual()).toBe(1);
    });
    it('recusa sem gastar: area ou ja redirecionado', () => {
        cena({ feed: [msgPedido({ area: true })] });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        cena({ feed: [msgPedido({ semRedirecionar: true })] });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('recusa sem gastar: sem Reacao sobrando', () => {
        cena({ minhaFicha: comRedirecionar(em(5, 5), 1, { acoes: { reacao: { atual: 0 } } }) });
        expect(redirecionarDefesa('p1', 'Heroi', 'Aliado')).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('nome do destino com outra caixa nao e aceito (precisa ser o nome exato da lista)', () => {
        expect(redirecionarDefesa('p1', 'Heroi', 'aliado')).toBe(false);
        expect(reacaoAtual()).toBe(1);
    });
    it('pedidosVisiveis traz semRedirecionar do Feed', () => {
        cena({ feed: [msgPedido({ semRedirecionar: true })] });
        expect(pedidosVisiveis(useStore.getState().feedCombate)[0]).toMatchObject({ id: 'p1', semRedirecionar: true });
    });

    describe('Mestre no lugar de um NPC (gravacao remota)', () => {
        const feed = [{ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Goblin'] } }];
        function mestre() {
            const goblin = comRedirecionar(em(5, 5), 1, { isNPC: true, acoes: { reacao: { atual: 1 } } });
            useStore.setState({ mesaId: 'm', meuNome: 'Mestre', fichaDono: 'Mestre', isMestre: true, cenario: cenario(), feedCombate: feed, minhaFicha: ficha(), personagens: { Goblin: goblin, Heroi: ficha(em(4, 5)), Vilao: ficha({ isNPC: true, ...em(5, 6) }) } });
            return goblin;
        }
        it('grava so a Reacao do NPC no servidor, sem tocar a ficha local nem a do Mestre', () => {
            const goblin = mestre();
            expect(redirecionarDefesa('p1', 'Goblin', 'Heroi', { nome: 'Mestre' })).toBe(true);
            expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
            const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
            expect(nome).toBe('Goblin');
            expect(Object.keys(campos)).toEqual(['acoes/reacao']);
            expect(campos['acoes/reacao'].atual).toBe(0);
            expect(salvarFichaSilencioso).not.toHaveBeenCalled();
            expect(goblin.acoes.reacao.atual).toBe(1);
            expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Goblin', escolha: 'redirecionar', para: 'Heroi' } });
        });
        it('recusa sem gravar nada quando o destino saiu de perto', () => {
            mestre();
            useStore.setState({ personagens: { ...useStore.getState().personagens, Heroi: ficha(em(9, 9)) } });
            expect(redirecionarDefesa('p1', 'Goblin', 'Heroi', { nome: 'Mestre' })).toBe(false);
            expect(salvarCamposPersonagem).not.toHaveBeenCalled();
            expect(enviarParaFeed).not.toHaveBeenCalled();
        });
    });
});

// ---------------------------------------------------------------- Lado do atacante
describe('aparelho do atacante: troca o alvo e publica', () => {
    function atacante({ personagens, alvoSelecionado = 'pj:Heroi', cen = cenario() } = {}) {
        const minha = ficha({ isNPC: true, ...em(5, 6) });
        useStore.setState({
            mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', isMestre: false, cenario: cen, alvoSelecionado, minhaFicha: minha, feedCombate: [],
            personagens: personagens || { Heroi: comRedirecionar(em(5, 5)), Aliado: ficha(em(6, 5)), Outro: ficha(em(4, 5)) },
        });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1000, nome: 'Vilao', acertoTotal: 987654, naturalD20: 12 }, itens: [{ nome: 'Heroi', alvoId: 'pj:Heroi' }], fichaAtacante: minha, poderAtacante: null });
        const id = lerPendentes()[0].id;
        const feed = [enviados()[0]];
        useStore.setState({ feedCombate: feed });
        return { id, feed };
    }
    const escolhaRedirecionar = (id, para = 'Aliado', alvo = 'Heroi') => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id, alvo, escolha: 'redirecionar', para, porMestre: false } });
    const escolhaDefesa = (id, alvo, escolha = 'evasiva') => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id, alvo, escolha, porMestre: false } });

    it('troca o alvo do golpe guardado, pede a defesa ao novo e nao publica o Acerto ainda', () => {
        const { id, feed } = atacante();
        enviarParaFeed.mockClear();
        resolverPendentes([...feed, escolhaRedirecionar(id)]);
        const [p] = lerPendentes();
        expect(p.alvos.map(a => a.nome)).toEqual(['Aliado']);
        expect(p.alvos[0]).toMatchObject({ escolher: true, extras: { alvoId: 'pj:Aliado' } });
        expect(p.semRedirecionar).toBe(true);
        expect(p.escolhas).toEqual({});
        expect(acertos()).toHaveLength(0);
        const pedido = enviados().find(e => e.defesaPedido);
        expect(pedido.defesaPedido).toEqual({ id, alvos: ['Aliado'], semRedirecionar: true });
        expect(pedido.texto).toMatch(/agora vai em Aliado/);
        expect(JSON.stringify(pedido)).not.toMatch(/987654/);
    });
    it('move a mira de quem atacou para o novo alvo', () => {
        const { id, feed } = atacante();
        resolverPendentes([...feed, escolhaRedirecionar(id)]);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Aliado');
    });
    it('nao mexe na mira quando ela estava em outro alvo', () => {
        const { id, feed } = atacante({ alvoSelecionado: 'pj:Outro' });
        resolverPendentes([...feed, escolhaRedirecionar(id)]);
        expect(useStore.getState().alvoSelecionado).toBe('pj:Outro');
    });
    it('o novo alvo escolhe e o Acerto sai uma vez com o novo nome e alvoId', () => {
        const { id, feed } = atacante();
        const f1 = [...feed, escolhaRedirecionar(id)];
        resolverPendentes(f1);
        const f2 = [...f1, escolhaDefesa(id, 'Aliado')];
        useStore.setState({ feedCombate: f2 });
        resolverPendentes(f2);
        resolverPendentes(f2);
        resolverPendentes(f1);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0]).toMatchObject({ defesaPedidoId: id, nome: 'Vilao' });
        expect(acertos()[0].alvosArea).toHaveLength(1);
        expect(acertos()[0].alvosArea[0]).toMatchObject({ nome: 'Aliado', alvoId: 'pj:Aliado', tipoDefesa: 'evasiva' });
        expect(temDefesaPendente('Vilao')).toBe(false);
    });
    it('reprocessar o mesmo Feed com o redirecionamento nao troca nem pede duas vezes', () => {
        const { id, feed } = atacante();
        const f1 = [...feed, escolhaRedirecionar(id)];
        resolverPendentes(f1);
        const pedidosAntes = enviados().filter(e => e.defesaPedido).length;
        resolverPendentes(f1);
        resolverPendentes(f1);
        expect(enviados().filter(e => e.defesaPedido).length).toBe(pedidosAntes);
        expect(lerPendentes()[0].alvos.map(a => a.nome)).toEqual(['Aliado']);
        expect(acertos()).toHaveLength(0);
    });
    it('nao encadeia: o novo alvo tentando redirecionar volta para a Esquiva dele', () => {
        const { id, feed } = atacante({ personagens: { Heroi: comRedirecionar(em(5, 5)), Aliado: comRedirecionar(em(6, 5)), Outro: ficha(em(7, 5)) } });
        const f1 = [...feed, escolhaRedirecionar(id)];
        resolverPendentes(f1);
        const f2 = [...f1, escolhaRedirecionar(id, 'Outro', 'Aliado')];
        useStore.setState({ feedCombate: f2 });
        resolverPendentes(f2);
        expect(enviados().some(e => /Não deu para jogar o golpe em Outro/.test(e.texto || ''))).toBe(true);
        resolverPendentes(f2);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea[0]).toMatchObject({ nome: 'Aliado', tipoDefesa: 'evasiva' });
    });
    it('destino que saiu de perto: vale a Esquiva de quem tentou e o aviso diz isso', () => {
        const { id, feed } = atacante({ personagens: { Heroi: comRedirecionar(em(5, 5)), Aliado: ficha(em(9, 9)) } });
        const f1 = [...feed, escolhaRedirecionar(id)];
        useStore.setState({ feedCombate: f1 });
        resolverPendentes(f1);
        expect(enviados().some(e => /Não deu para jogar o golpe em Aliado/.test(e.texto || '') && /Esquiva/.test(e.texto))).toBe(true);
        resolverPendentes(f1);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea[0]).toMatchObject({ nome: 'Heroi', tipoDefesa: 'evasiva', alvoId: 'pj:Heroi' });
    });
    it('destino caido: volta para a Esquiva de quem tentou', () => {
        const { id, feed } = atacante({ personagens: { Heroi: comRedirecionar(em(5, 5)), Aliado: ficha({ vida: { atual: 0 }, ...em(6, 5) }) } });
        const f1 = [...feed, escolhaRedirecionar(id)];
        useStore.setState({ feedCombate: f1 });
        resolverPendentes(f1);
        resolverPendentes(f1);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea[0].nome).toBe('Heroi');
    });
    // quemPodeReceber tambem filtra cenario.tokensOcultos ao trocar o alvo, nao so na lista oferecida.
    it('destino que virou token oculto depois da escolha nao vira alvo do golpe', () => {
        const { id, feed } = atacante({ cen: cenario({ tokensOcultos: ['Aliado'] }) });
        const f1 = [...feed, escolhaRedirecionar(id)];
        useStore.setState({ feedCombate: f1 });
        resolverPendentes(f1);
        const trocou = lerPendentes().some(p => p.alvos.some(a => a.nome === 'Aliado')) || acertos().some(a => a.alvosArea.some(x => x.nome === 'Aliado'));
        expect(trocou).toBe(false);
    });
    it('regra de PvP no aparelho do atacante: destino jogador fora de combate nao vira alvo', () => {
        const minha = ficha({ ...em(5, 6), iniciativa: 10 });
        useStore.setState({ mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', isMestre: false, cenario: cenario(), alvoSelecionado: 'pj:Heroi', minhaFicha: minha, feedCombate: [], personagens: { Heroi: comRedirecionar(em(5, 5), 1, { iniciativa: 10 }), Aliado: ficha({ ...em(6, 5), iniciativa: 0 }) } });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1000, nome: 'Vilao', acertoTotal: 987654 }, itens: [{ nome: 'Heroi', alvoId: 'pj:Heroi' }], fichaAtacante: minha, poderAtacante: null });
        const id = lerPendentes()[0].id;
        const f1 = [enviados()[0], escolhaRedirecionar(id)];
        useStore.setState({ feedCombate: f1 });
        resolverPendentes(f1);
        resolverPendentes(f1);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea[0].nome).toBe('Heroi');
    });
    it('golpe em area: a escolha de redirecionar e ignorada e vale a Esquiva', () => {
        const minha = ficha({ isNPC: true, ...em(5, 6) });
        useStore.setState({ mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', cenario: cenario(), minhaFicha: minha, feedCombate: [], personagens: { Heroi: comRedirecionar(em(5, 5)), Aliado: ficha(em(6, 5)) } });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1000, nome: 'Vilao', acertoTotal: 987654, areaEf: 3 }, itens: [{ nome: 'Heroi', alvoId: 'pj:Heroi' }], fichaAtacante: minha, poderAtacante: null });
        const id = lerPendentes()[0].id;
        const f1 = [enviados()[0], escolhaRedirecionar(id)];
        useStore.setState({ feedCombate: f1 });
        resolverPendentes(f1);
        resolverPendentes(f1);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0].alvosArea[0]).toMatchObject({ nome: 'Heroi', tipoDefesa: 'evasiva' });
    });
    it('espera as fichas carregarem antes de trocar o alvo', () => {
        const { id, feed } = atacante();
        const f1 = [...feed, escolhaRedirecionar(id)];
        const guardadas = useStore.getState().personagens;
        useStore.setState({ personagens: {} });
        resolverPendentes(f1);
        expect(lerPendentes()[0].alvos.map(a => a.nome)).toEqual(['Heroi']);
        useStore.setState({ personagens: guardadas });
        resolverPendentes(f1);
        expect(lerPendentes()[0].alvos.map(a => a.nome)).toEqual(['Aliado']);
    });
});

// ---------------------------------------------------------------- Fluxo antigo
describe('fluxo antigo de Esquiva e Bloqueio continua igual', () => {
    function simples(escolha) {
        useStore.setState({ mesaId: 'm', meuNome: 'Vilao', fichaDono: 'Vilao', isMestre: false, cenario: cenario(), minhaFicha: ficha(), feedCombate: [], personagens: { Heroi: comRedirecionar(em(5, 5)), Aliado: ficha(em(6, 5)) } });
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Vilao', acertoTotal: 987654, naturalD20: 12 }, itens: [{ nome: 'Heroi', alvoId: 'pj:Heroi' }], fichaAtacante: ficha(), poderAtacante: null });
        const id = lerPendentes()[0].id;
        resolverPendentes([{ defesaEscolha: { id, alvo: 'Heroi', escolha } }]);
        return id;
    }
    it.each(['evasiva', 'resistencia'])('%s publica uma vez, sem redirecionamento, com o alvo original', (escolha) => {
        const id = simples(escolha);
        expect(acertos()).toHaveLength(1);
        expect(acertos()[0]).toMatchObject({ defesaPedidoId: id });
        expect(acertos()[0].alvosArea[0]).toMatchObject({ nome: 'Heroi', alvoId: 'pj:Heroi', tipoDefesa: escolha });
        expect(acertos()[0].alvosArea[0].evasao).toBeUndefined();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviados().some(e => /🔀/.test(e.texto || ''))).toBe(false);
    });
});
