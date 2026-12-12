import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCaminhosDoCenario: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import useStore from '../stores/useStore';
import * as fb from './firebase-sync';
import { processarPedido, lerRegistro } from './arremesso';
import { pedirEmpurrao } from './empurrao';

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (x, y, extra = {}) => ({
    posicao: { x, y, z: 0, cenaId: 'default' }, vida: barra(5000000), mana: barra(1e6), aura: barra(1e6), chakra: barra(1e6), corpo: barra(1e6),
    forca: { base: 1000000 }, constituicao: { base: 1000000 }, divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...extra,
});
const st = () => useStore.getState();
const porCaminho = (obj, caminho, v) => {
    const partes = caminho.split('/');
    let no = obj;
    partes.slice(0, -1).forEach((k) => { if (!no[k]) no[k] = {}; no = no[k]; });
    if (v === null) delete no[partes.at(-1)]; else no[partes.at(-1)] = v;
};
const pedido = (extra = {}) => ({ id: 'e1', atacante: 'Alice', alvo: 'Bruno', casas: 3, cenaId: 'default', fonte: 'Palma', auto: true, pct: 30, vantagem: 2, criadoEm: Date.now(), ...extra });
function montar({ p = pedido(), bruno = ficha(3, 0), alice = ficha(1, 0), cenario = {}, obstaculos, meuNome = 'Mestre1', minhaFicha = ficha(20, 20) } = {}) {
    useStore.setState({
        meuNome, minhaFicha, mesaId: 'mesa-qa', isMestre: true, registroArremessos: [], personagens: { Alice: alice, Bruno: bruno },
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5, ...(obstaculos ? { obstaculos } : {}) } }, empurroes: { [p.id]: p }, ...cenario },
    });
    return p;
}
const atual = () => st().cenario.empurroes?.e1;
const bruno = () => st().personagens.Bruno;

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    fb.salvarCaminhosDoCenario.mockImplementation((a) => {
        const c = JSON.parse(JSON.stringify(st().cenario || {}));
        Object.entries(a).forEach(([k, v]) => porCaminho(c, k, v));
        useStore.setState({ cenario: c });
        return Promise.resolve(true);
    });
    fb.salvarCamposPersonagem.mockImplementation((nome, campos) => {
        const p = JSON.parse(JSON.stringify(st().personagens[nome]));
        Object.entries(campos).forEach(([k, v]) => porCaminho(p, k, v));
        useStore.setState({ personagens: { ...st().personagens, [nome]: p } });
        return Promise.resolve(true);
    });
});
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, registroArremessos: [] }); });

describe('processarPedido esperando a tentativa do jogador', () => {
    it('caso difícil: grava "aguardando", não voa nem registra; chamar de novo não muda nada', () => {
        const p = montar();
        expect(processarPedido(p)).toBeNull();
        expect(atual().tentativa).toEqual({ estado: 'aguardando' });
        expect(bruno().posicao.x).toBe(3);
        expect(lerRegistro()).toEqual([]);
        vi.clearAllMocks();
        expect(processarPedido(atual())).toBeNull();
        expect(fb.salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
    it('NPC, o próprio Mestre ou caso fácil: resolve direto', () => {
        processarPedido(montar({ bruno: ficha(3, 0, { isNPC: true }) }));
        expect(atual()).toBeUndefined();
        processarPedido(montar({ p: pedido({ alvo: 'Mestre1' }), minhaFicha: ficha(3, 0) }));
        expect(atual()).toBeUndefined();
        processarPedido(montar({ p: pedido({ vantagem: 0 }) }));
        expect(atual()).toBeUndefined();
    });
    it('"sempre oferecer" faz até o caso fácil esperar', () => {
        processarPedido(montar({ p: pedido({ vantagem: 0 }), cenario: { tentativaSempre: true } }));
        expect(atual().tentativa.estado).toBe('aguardando');
    });
    const descrito = () => montar({ p: pedido({ tentativa: { estado: 'descrita', texto: 'Cravo a espada no chão' } }) });
    it('recusar: segue as regras (falha automática) e registra o texto', () => {
        const r = processarPedido(descrito(), { decisao: 'recusar' });
        expect(r).toMatchObject({ resistiu: false, automatico: 'Poder muito superior' });
        expect(r).not.toHaveProperty('ajuda');
        expect(bruno().posicao.x).toBeGreaterThan(3);
        expect(atual()).toBeUndefined();
        expect(lerRegistro()[0]).toMatchObject({ tentativa: 'Cravo a espada no chão', decisao: 'recusar' });
    });
    it.each([['vantagem'], ['facil']])('%s: abre um teste', (decisao) => {
        const r = processarPedido(descrito(), { decisao });
        expect(r).toMatchObject({ automatico: null, ajuda: decisao });
        expect(r.alvo.dado).toBeGreaterThanOrEqual(1);
        expect(atual()).toBeUndefined();
        expect(lerRegistro()[0].decisao).toBe(decisao);
    });
    it('sucesso: não voa', () => {
        expect(processarPedido(descrito(), { decisao: 'sucesso' }).resistiu).toBe(true);
        expect(bruno().posicao.x).toBe(3);
        expect(atual()).toBeUndefined();
        expect(lerRegistro()[0]).toMatchObject({ resistiu: true, decisao: 'sucesso' });
    });
    it('a decisão e os dados do teste não vão ao servidor', () => {
        processarPedido(descrito(), { decisao: 'facil' });
        const tudo = JSON.stringify(Object.values(fb).map(f => f.mock.calls));
        expect(tudo).not.toMatch(/"dado"|"mod"|ajuda|decisao|Cravo/);
    });
});

describe('processarPedido: puxão', () => {
    it('traz o alvo para perto', () => {
        processarPedido(montar({ p: pedido({ casas: 30, vantagem: 0, tec: { puxa: true } }), bruno: ficha(9, 0, { isNPC: true, condicoes: [{ id: 'paralisado', stacks: 1 }] }) }));
        expect(bruno().posicao.x).toBe(2);
        expect(lerRegistro()[0].puxa).toBe(true);
    });
    it('já ao lado: o pedido some, sem registro', () => {
        expect(processarPedido(montar({ p: pedido({ tec: { puxa: true } }), bruno: ficha(2, 0) }))).toBeNull();
        expect(atual()).toBeUndefined();
        expect(lerRegistro()).toEqual([]);
    });
    it('atacante fora do Mapa: fica para o Mestre', () => {
        processarPedido(montar({ p: pedido({ tec: { puxa: true } }), alice: ficha(1, 0, { posicao: undefined }) }));
        expect(atual().manual).toBe(true);
    });
    it('puxão vertical em quem está no alto', () => {
        processarPedido(montar({ p: pedido({ tec: { puxa: true } }), bruno: ficha(2, 0, { isNPC: true, posicao: { x: 2, y: 0, z: 30, cenaId: 'default' } }) }));
        expect(bruno().posicao.z).toBe(26);
    });
});

describe('impacto automático', () => {
    const muro = { '5_0': { t: 'duro', h: 20, n: 'Muralha' } };
    const voar = (pct) => processarPedido(montar({ p: pedido({ casas: 30, pct, vantagem: 2 }), bruno: ficha(3, 0, { isNPC: true }), obstaculos: muro }));
    it.each([[0, 10], [30, 15], [100, 30]])('golpe de %s%%: impacto limitado a no máximo %s%%', (pct, teto) => {
        voar(pct);
        expect(lerRegistro()[0].dano.pct).toBeGreaterThan(0);
        expect(lerRegistro()[0].dano.pct).toBeLessThanOrEqual(teto);
    });
    it('o Feed avisa o impacto sem número; o número fica só em textoMestre', () => {
        voar(100);
        const msgs = fb.enviarParaFeed.mock.calls.map(c => c[0]);
        expect(msgs).toHaveLength(1);
        expect(msgs[0].texto).toBe('💥 Bruno sofreu o impacto!');
        expect(msgs[0].textoMestre).toMatch(/^Impacto: \d/);
    });
    it('com escudo: o que foi absorvido também é só do Mestre', () => {
        processarPedido(montar({ p: pedido({ casas: 30 }), bruno: ficha(3, 0, { isNPC: true, escudos: [{ id: 's', nome: 'Barreira', valor: 1e9, valorMax: 1e9, tipo: 'escudo' }] }), obstaculos: muro }));
        const msg = fb.enviarParaFeed.mock.calls[0][0];
        expect(msg.texto).not.toMatch(/\d|absorveu/);
        expect(msg.textoMestre).toContain('absorveu');
    });
});

describe('pedirEmpurrao com técnica', () => {
    const pedir = (extra) => pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 3, fonte: 'Gancho', ...extra });
    const gravado = () => Object.values(fb.salvarCaminhosDoCenario.mock.calls[0][0])[0];
    it('viaja normalizada em `tec`', () => {
        montar();
        pedir({ tecnica: { puxa: true, dif: '4', lixo: 'x' } });
        expect(gravado().tec).toEqual({ puxa: true, dif: 4 });
    });
    it('sem casas de técnica (golpe comum) ou técnica vazia: sem `tec`', () => {
        montar();
        pedir({ casas: 0, tecnica: { puxa: true }, dados: { Bruno: { pct: 40 } } });
        expect(gravado()).not.toHaveProperty('tec');
        vi.clearAllMocks();
        pedir({ tecnica: { puxa: false } });
        expect(gravado()).not.toHaveProperty('tec');
    });
    it('automático desligado: leva `tec` e o aviso diz "puxa"', () => {
        montar({ cenario: { arremessoManual: true } });
        pedir({ tecnica: { puxa: true } });
        expect(gravado().tec).toEqual({ puxa: true });
        expect(fb.enviarParaFeed.mock.calls[0][0].texto).toContain('Alice puxa Bruno');
    });
});
