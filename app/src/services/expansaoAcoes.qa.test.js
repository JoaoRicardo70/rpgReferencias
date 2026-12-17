import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import {
    alterarExpansaoAtiva, golpearABarreira, tentarAtravessar, resolverTentativa, apagarTentativasDe,
    liberarNaExpansao, desfazerExpansao, criarTotem, removerTotem, pedirTentativa, apagarTentativa,
} from './expansaoAcoes';
import { enviarParaFeed, salvarFirebaseImediato, salvarFichaAlvoImediato, salvarCamposPersonagem } from './firebase-sync';
import { runTransaction, remove, set, push, ref } from 'firebase/database';

vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => ({ path })),
    runTransaction: vi.fn(),
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    push: vi.fn(() => Promise.resolve()),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
vi.mock('./firebase-sync', () => ({
    enviarParaFeed: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(() => Promise.resolve()),
}));

const barreira = () => ({ dentro: { max: 100, atual: 100 }, fora: { max: 50, atual: 50 }, invertida: false });
const poder = (extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada' }, expansaoAtiva: { cenaId: 'c1', x: 10, y: 10, z: 0, raio: 5, barreira: barreira(), liberados: [], atingidos: ['Chefe'] }, ...extra });
const fichaBase = (extra = {}) => ({ forca: { base: 10 }, constituicao: { base: 10 }, bio: {}, poderes: [], posicoes: {}, ...extra });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0]);
const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

// Simula o servidor: `remoto` e o valor atual do no. Devolve a transacao como o SDK.
function simularTransacao(remoto) {
    const estadoFinal = { valor: remoto };
    runTransaction.mockImplementation(async (r, updater) => {
        const novo = updater(remoto);
        if (novo === undefined) return { committed: false, snapshot: { val: () => remoto } };
        estadoFinal.valor = novo;
        return { committed: true, snapshot: { val: () => novo } };
    });
    return estadoFinal;
}

function preparar({ minha, personagens = {}, isMestre = false } = {}) {
    useStore.setState({
        meuNome: 'Heroi', minhaFicha: minha || fichaBase({ poderes: [poder()] }), personagens, isMestre,
        mesaId: 'mesa1', divisorPoderMesa: 1, cenario: { ativa: 'c1' },
    });
}

beforeEach(() => { vi.clearAllMocks(); });

describe('alterarExpansaoAtiva: caminho local', () => {
    it('minha ficha: muda, salva e devolve antes/depois', async () => {
        preparar();
        const r = await alterarExpansaoAtiva('Heroi', 'e1', (a) => { a.raio = 9; });
        expect(r.ok).toBe(true);
        expect(r.antes.raio).toBe(5);
        expect(r.depois.raio).toBe(9);
        expect(useStore.getState().minhaFicha.poderes[0].expansaoAtiva.raio).toBe(9);
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(1);
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('NPC como Mestre: usa o store e salva a ficha do alvo', async () => {
        preparar({ isMestre: true, personagens: { Chefe: fichaBase({ isNPC: true, poderes: [poder()] }) } });
        const r = await alterarExpansaoAtiva('Chefe', 'e1', (a) => { a.raio = 7; });
        expect(r.ok).toBe(true);
        expect(useStore.getState().personagens.Chefe.poderes[0].expansaoAtiva.raio).toBe(7);
        expect(salvarFichaAlvoImediato).toHaveBeenCalledWith('Chefe');
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('mutar devolvendo false desiste e nao salva', async () => {
        preparar();
        const r = await alterarExpansaoAtiva('Heroi', 'e1', () => false);
        expect(r.ok).toBe(false);
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
    });
    it('sem item ou sem expansaoAtiva: nao ok', async () => {
        preparar();
        expect((await alterarExpansaoAtiva('Heroi', 'zzz', () => true)).ok).toBe(false);
        preparar({ minha: fichaBase({ poderes: [poder({ expansaoAtiva: undefined })] }) });
        expect((await alterarExpansaoAtiva('Heroi', 'e1', () => true)).ok).toBe(false);
    });
    it('id numerico e comparado como texto', async () => {
        preparar({ minha: fichaBase({ poderes: [poder({ id: 12 })] }) });
        expect((await alterarExpansaoAtiva('Heroi', '12', () => true)).ok).toBe(true);
    });
    it('falha ao salvar nao derruba', async () => {
        preparar();
        salvarFirebaseImediato.mockReturnValueOnce(Promise.reject(new Error('x')));
        expect((await alterarExpansaoAtiva('Heroi', 'e1', () => true)).ok).toBe(true);
    });
    it('NPC e nao-Mestre cai no caminho remoto', async () => {
        preparar({ isMestre: false, personagens: { Chefe: fichaBase({ isNPC: true, poderes: [poder()] }) } });
        simularTransacao(poder());
        await alterarExpansaoAtiva('Chefe', 'e1', () => true);
        expect(runTransaction).toHaveBeenCalledTimes(1);
    });
});

describe('alterarExpansaoAtiva: caminho remoto', () => {
    const outroJogador = () => ({ Aliado: fichaBase({ poderes: [{ id: 'x', nome: 'N' }, poder()] }) });
    it('transacao no item certo, muda a copia e devolve ok', async () => {
        preparar({ personagens: outroJogador() });
        const srv = simularTransacao(poder());
        const r = await alterarExpansaoAtiva('Aliado', 'e1', (a) => { a.raio = 3; });
        expect(ref).toHaveBeenCalledWith(expect.anything(), 'mesas/mesa1/personagens/Aliado/poderes/1');
        expect(r.ok).toBe(true);
        expect(r.antes.raio).toBe(5);
        expect(r.depois.raio).toBe(3);
        expect(srv.valor.expansaoAtiva.raio).toBe(3);
    });
    it('aborta quando o id do item remoto e outro', async () => {
        preparar({ personagens: outroJogador() });
        const srv = simularTransacao(poder({ id: 'outro' }));
        const mutar = vi.fn();
        const r = await alterarExpansaoAtiva('Aliado', 'e1', mutar);
        expect(r.ok).toBe(false);
        expect(mutar).not.toHaveBeenCalled();
        expect(srv.valor.id).toBe('outro');
    });
    it('aborta se o item remoto nao tem expansaoAtiva', async () => {
        preparar({ personagens: outroJogador() });
        simularTransacao(poder({ expansaoAtiva: undefined }));
        expect((await alterarExpansaoAtiva('Aliado', 'e1', () => true)).ok).toBe(false);
    });
    it('item === null devolve null (cache vazio) sem chamar mutar', async () => {
        preparar({ personagens: outroJogador() });
        let updater;
        runTransaction.mockImplementation(async (r, fn) => { updater = fn; return { committed: false, snapshot: { val: () => null } }; });
        const mutar = vi.fn();
        const r = await alterarExpansaoAtiva('Aliado', 'e1', mutar);
        expect(updater(null)).toBeNull();
        expect(mutar).not.toHaveBeenCalled();
        expect(r.ok).toBe(false);
    });
    it('mutar false desiste da transacao', async () => {
        preparar({ personagens: outroJogador() });
        simularTransacao(poder());
        expect((await alterarExpansaoAtiva('Aliado', 'e1', () => false)).ok).toBe(false);
    });
    it('nao muda o objeto remoto original (trabalha numa copia)', async () => {
        preparar({ personagens: outroJogador() });
        const remoto = poder();
        simularTransacao(remoto);
        await alterarExpansaoAtiva('Aliado', 'e1', (a) => { a.raio = 99; });
        expect(remoto.expansaoAtiva.raio).toBe(5);
    });
    it('excecao na transacao: ok false', async () => {
        preparar({ personagens: outroJogador() });
        runTransaction.mockRejectedValue(new Error('rede'));
        expect(await alterarExpansaoAtiva('Aliado', 'e1', () => true)).toEqual({ ok: false, antes: null, depois: null });
    });
    it('ficha ou item desconhecido: sem transacao', async () => {
        preparar({ personagens: outroJogador() });
        expect((await alterarExpansaoAtiva('Ninguem', 'e1', () => true)).ok).toBe(false);
        expect((await alterarExpansaoAtiva('Aliado', 'nao-existe', () => true)).ok).toBe(false);
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('sem mesa: sem transacao', async () => {
        preparar({ personagens: outroJogador() });
        useStore.setState({ mesaId: null });
        expect((await alterarExpansaoAtiva('Aliado', 'e1', () => true)).ok).toBe(false);
        expect(runTransaction).not.toHaveBeenCalled();
    });
});

describe('golpearABarreira', () => {
    const exp = (extra = {}) => ({ dono: 'Heroi', poder: { id: 'e1', nome: 'Dominio' }, ...extra });
    it('tira do lado, texto publico sem numeros e textoMestre com numeros', async () => {
        preparar();
        expect(await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp(), lado: 'dentro', dano: 30 })).toBe(true);
        expect(useStore.getState().minhaFicha.poderes[0].expansaoAtiva.barreira.dentro.atual).toBe(70);
        const f = feeds()[0];
        expect(f.texto).toBe('💥 Vilao golpeou a barreira da Expansão Dominio.');
        expect(f.texto).not.toMatch(/\d/);
        expect(f.textoMestre).toBe('Lado de dentro: -30 → 70/100');
    });
    it('lado de fora no textoMestre', async () => {
        preparar();
        await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp(), lado: 'fora', dano: 10 });
        expect(feeds()[0].textoMestre).toBe('Lado de fora: -10 → 40/50');
    });
    it('rachou e quebrou entram no texto publico (ainda sem numeros)', async () => {
        preparar();
        await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp(), lado: 'dentro', dano: 60 });
        expect(feeds()[0].texto).toMatch(/rachando/);
        await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp(), lado: 'dentro', dano: 500 });
        expect(feeds()[1].texto).toMatch(/partiu/);
        expect(feeds()[1].texto).not.toMatch(/\d/);
        expect(feeds()[1].textoMestre).toBe('Lado de dentro: -500 → 0/100');
    });
    it('sem barreira (Aberta) ou lado inexistente: false e sem feed', async () => {
        preparar({ minha: fichaBase({ poderes: [poder({ expansaoAtiva: { cenaId: 'c1', x: 1, y: 1, raio: 3 } })] }) });
        expect(await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp(), lado: 'dentro', dano: 5 })).toBe(false);
        preparar();
        expect(await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp(), lado: 'meio', dano: 5 })).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('Expansao que nao e encontrada: false', async () => {
        preparar();
        expect(await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp({ poder: { id: 'zz', nome: 'N' } }), lado: 'dentro', dano: 5 })).toBe(false);
    });
    it('golpe em ficha de outro jogador usa transacao', async () => {
        preparar({ personagens: { Aliado: fichaBase({ poderes: [poder()] }) } });
        const srv = simularTransacao(poder());
        expect(await golpearABarreira({ nomeAtacante: 'Vilao', exp: exp({ dono: 'Aliado' }), lado: 'fora', dano: 20 })).toBe(true);
        expect(srv.valor.expansaoAtiva.barreira.fora.atual).toBe(30);
        expect(feeds()[0].textoMestre).toBe('Lado de fora: -20 → 30/50');
    });
});

describe('tentarAtravessar', () => {
    const posVilao = { x: 15, y: 10, z: 0, cenaId: 'c1' };
    function cena() {
        const heroi = fichaBase({ forca: { base: 30 }, poderes: [poder()] });
        const vilao = fichaBase({ isNPC: true, forca: { base: 20 }, posicoes: { c1: posVilao }, posicao: posVilao });
        return { heroi, vilao };
    }
    const exp = () => ({ dono: 'Heroi', poder: useStore.getState().minhaFicha.poderes[0], ativa: useStore.getState().minhaFicha.poderes[0].expansaoAtiva });

    it('sucesso: move o token do NPC (Mestre) para fora da borda e manda textoMestre', () => {
        const { heroi, vilao } = cena();
        preparar({ minha: heroi, personagens: { Vilao: vilao }, isMestre: true });
        // dado do mover 20 (20+20=40) contra 1 + 30 + 8 = 39 -> passa
        const r = tentarAtravessar({ nomeMover: 'Vilao', exp: exp(), sentido: 'sair', rng: seq(20, 1) });
        expect(r.sucesso).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem.mock.calls[0][0]).toBe('Vilao');
        expect(JSON.stringify(salvarCamposPersonagem.mock.calls[0][1])).toContain('16');
        const f = feeds()[0];
        expect(f.texto).toBe('🚪 Vilao tenta sair da Expansão Dominio.');
        expect(f.texto).not.toMatch(/\d/);
        expect(f.textoMestre).toMatch(/^Vilao: 40 \(d20 20 \+ 20\)/);
        expect(f.textoMestre).toMatch(/passou/);
    });
    it('falha: nao move o token', () => {
        const { heroi, vilao } = cena();
        preparar({ minha: heroi, personagens: { Vilao: vilao }, isMestre: true });
        const r = tentarAtravessar({ nomeMover: 'Vilao', exp: exp(), sentido: 'sair', rng: seq(1, 20) });
        expect(r.sucesso).toBe(false);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(feeds()[0].textoMestre).toMatch(/não passou/);
    });
    it('meu proprio personagem: move pelo store e salva imediato', () => {
        const heroi = fichaBase({ forca: { base: 10 }, poderes: [], posicoes: { c1: { x: 15, y: 10, z: 0 } } });
        const chefe = fichaBase({ isNPC: true, forca: { base: 10 }, poderes: [poder()] });
        preparar({ minha: heroi, personagens: { Chefe: chefe } });
        const e = { dono: 'Chefe', poder: chefe.poderes[0], ativa: chefe.poderes[0].expansaoAtiva };
        const r = tentarAtravessar({ nomeMover: 'Heroi', exp: e, sentido: 'sair', rng: seq(20, 1) });
        expect(r.sucesso).toBe(true);
        expect(useStore.getState().minhaFicha.posicoes.c1).toMatchObject({ x: 16, y: 10, cenaId: 'c1' });
        expect(useStore.getState().minhaFicha.posicao).toMatchObject({ x: 16, y: 10, cenaId: 'c1' });
        expect(salvarFirebaseImediato).toHaveBeenCalled();
    });
    it('entrar com sucesso: para na borda de dentro', () => {
        const { heroi, vilao } = cena();
        vilao.posicoes.c1 = { x: 20, y: 10, z: 0 };
        preparar({ minha: heroi, personagens: { Vilao: vilao }, isMestre: true });
        tentarAtravessar({ nomeMover: 'Vilao', exp: exp(), sentido: 'entrar', rng: seq(20, 1) });
        expect(JSON.stringify(salvarCamposPersonagem.mock.calls[0][1])).toContain('15');
        expect(feeds()[0].texto).toMatch(/entrar na/);
    });
    it('ajuda sucesso: passa sem rolar', () => {
        const { heroi, vilao } = cena();
        preparar({ minha: heroi, personagens: { Vilao: vilao }, isMestre: true });
        const r = tentarAtravessar({ nomeMover: 'Vilao', exp: exp(), sentido: 'sair', ajuda: 'sucesso', rng: () => { throw new Error('rolou'); } });
        expect(r.sucesso).toBe(true);
        expect(feeds()[0].textoMestre).toBe('Vilao: Sucesso dado pelo Mestre');
    });
    it('ficha inexistente: falha sem feed nem movimento', () => {
        const { heroi } = cena();
        preparar({ minha: heroi, isMestre: true });
        const r = tentarAtravessar({ nomeMover: 'Fantasma', exp: exp(), sentido: 'sair' });
        expect(r).toEqual({ sucesso: false });
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});

describe('resolverTentativa / apagarTentativasDe', () => {
    const pedido = { nome: 'Vilao', sentido: 'sair', dono: 'Heroi', poderId: 'e1', texto: 'forco a parede' };
    function setupTx(existe) {
        const log = { deletes: 0 };
        runTransaction.mockImplementation(async (r, fn) => {
            const novo = fn(existe ? { ...pedido } : null);
            if (novo === null && existe) log.deletes += 1;
            return { committed: true, snapshot: { val: () => null } };
        });
        return log;
    }
    function cenaTentativa() {
        const heroi = fichaBase({ forca: { base: 30 }, poderes: [poder()] });
        const vilao = fichaBase({ isNPC: true, forca: { base: 20 }, posicoes: { c1: { x: 15, y: 10, z: 0 } } });
        preparar({ minha: heroi, personagens: { Vilao: vilao }, isMestre: true });
        return { dono: 'Heroi', poder: heroi.poderes[0], ativa: heroi.poderes[0].expansaoAtiva };
    }
    it('resolve so se o pedido existia', async () => {
        const exp = cenaTentativa();
        setupTx(true);
        const r = await resolverTentativa({ id: 'p1', pedido, exp, ajuda: 'sucesso' });
        expect(r && r.sucesso).toBe(true);
        expect(runTransaction.mock.calls[0][0].path).toBe('mesas/mesa1/cenario/expansaoTentativas/p1');
    });
    it('pedido ja apagado por outro: nao resolve e nao manda feed', async () => {
        const exp = cenaTentativa();
        setupTx(false);
        expect(await resolverTentativa({ id: 'p1', pedido, exp, ajuda: 'sucesso' })).toBeNull();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('recusar: feed publico e retorna null', async () => {
        const exp = cenaTentativa();
        setupTx(true);
        expect(await resolverTentativa({ id: 'p1', pedido, exp, ajuda: 'recusar' })).toBeNull();
        expect(feeds()[0].texto).toBe('✍️ O Mestre não aceitou a tentativa de Vilao.');
    });
    it('Expansao ja acabada (exp nulo): so recusa e consome', async () => {
        cenaTentativa();
        setupTx(true);
        expect(await resolverTentativa({ id: 'p1', pedido, exp: null, ajuda: 'vantagem' })).toBeNull();
        expect(feeds()).toHaveLength(1);
    });
    it('transacao que falha: null, sem feed', async () => {
        const exp = cenaTentativa();
        runTransaction.mockRejectedValue(new Error('x'));
        expect(await resolverTentativa({ id: 'p1', pedido, exp, ajuda: 'sucesso' })).toBeNull();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('transacao nao commitada: null', async () => {
        const exp = cenaTentativa();
        runTransaction.mockResolvedValue({ committed: false, snapshot: { val: () => pedido } });
        expect(await resolverTentativa({ id: 'p1', pedido, exp, ajuda: 'sucesso' })).toBeNull();
    });
    it('sem id: nao resolve', async () => {
        const exp = cenaTentativa();
        expect(await resolverTentativa({ id: '', pedido, exp, ajuda: 'sucesso' })).toBeNull();
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('apagarTentativasDe remove so os pedidos daquela Expansao', () => {
        preparar();
        useStore.setState({ cenario: { ativa: 'c1', expansaoTentativas: {
            a: { dono: 'Heroi', poderId: 'e1' }, b: { dono: 'Heroi', poderId: 'e2' }, c: { dono: 'Chefe', poderId: 'e1' }, d: { dono: 'He.roi', poderId: 'e1' }, e: null,
        } } });
        apagarTentativasDe('Heroi', 'e1');
        const caminhos = remove.mock.calls.map(c => c[0].path).sort();
        expect(caminhos).toEqual(['mesas/mesa1/cenario/expansaoTentativas/a']);
    });
    it('apagarTentativasDe sem lista nao quebra', () => {
        preparar();
        expect(() => apagarTentativasDe('Heroi', 'e1')).not.toThrow();
        expect(remove).not.toHaveBeenCalled();
    });
});

describe('liberar, desfazer, Totem e pedidos', () => {
    it('liberar e prender de novo (sem duplicar)', async () => {
        preparar();
        const e = { dono: 'Heroi', poder: { id: 'e1' } };
        await liberarNaExpansao(e, 'Vilao');
        await liberarNaExpansao(e, 'Vilao');
        expect(useStore.getState().minhaFicha.poderes[0].expansaoAtiva.liberados).toEqual(['Vilao']);
        await liberarNaExpansao(e, 'Vilao', false);
        expect(useStore.getState().minhaFicha.poderes[0].expansaoAtiva.liberados).toEqual([]);
    });
    it('desfazer local desliga o item', async () => {
        preparar();
        expect(await desfazerExpansao({ dono: 'Heroi', poder: { id: 'e1' } })).toBe(true);
        expect(useStore.getState().minhaFicha.poderes[0].ativa).toBe(false);
    });
    it('desfazer de outro jogador usa transacao e confere o id', async () => {
        preparar({ personagens: { Aliado: fichaBase({ poderes: [poder()] }) } });
        const srv = simularTransacao(poder());
        expect(await desfazerExpansao({ dono: 'Aliado', poder: { id: 'e1' } })).toBe(true);
        expect(srv.valor.ativa).toBe(false);
        simularTransacao(poder({ id: 'outro' }));
        expect(await desfazerExpansao({ dono: 'Aliado', poder: { id: 'e1' } })).toBe(false);
    });
    it('desfazer de item desconhecido: false', async () => {
        preparar({ personagens: { Aliado: fichaBase({ poderes: [] }) } });
        expect(await desfazerExpansao({ dono: 'Aliado', poder: { id: 'e1' } })).toBe(false);
    });
    it('criarTotem / removerTotem sanitizam a chave e exigem mesa', async () => {
        preparar();
        expect(await criarTotem('Totem de X (Y)', { a: 1 })).toBe(true);
        expect(set.mock.calls[0][0].path).toBe('mesas/mesa1/personagens/Totem de X (Y)');
        expect(await removerTotem('To.tem')).toBe(true);
        expect(remove.mock.calls[0][0].path).not.toContain('.');
        expect(await criarTotem('', {})).toBe(false);
        useStore.setState({ mesaId: null });
        expect(await removerTotem('a')).toBe(false);
    });
    it('criarTotem: falha de rede = false', async () => {
        preparar();
        set.mockReturnValueOnce(Promise.reject(new Error('x')));
        expect(await criarTotem('T', {})).toBe(false);
    });
    it('pedirTentativa limita a 500 caracteres e recusa texto vazio', async () => {
        preparar();
        const e = { dono: 'Heroi', poder: { id: 'e1' } };
        expect(await pedirTentativa({ nomeMover: 'Vilao', exp: e, sentido: 'sair', texto: '   ' })).toBe(false);
        expect(push).not.toHaveBeenCalled();
        expect(await pedirTentativa({ nomeMover: 'Vilao', exp: e, sentido: 'sair', texto: 'x'.repeat(900) })).toBe(true);
        expect(push.mock.calls[0][1].texto).toHaveLength(500);
        expect(push.mock.calls[0][1]).toMatchObject({ nome: 'Vilao', dono: 'Heroi', poderId: 'e1', sentido: 'sair' });
    });
    it('apagarTentativa exige id', async () => {
        preparar();
        expect(await apagarTentativa('')).toBe(false);
        expect(await apagarTentativa('k')).toBe(true);
    });
});
