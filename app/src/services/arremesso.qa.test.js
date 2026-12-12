import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCaminhosDoCenario: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import useStore from '../stores/useStore';
import * as fb from './firebase-sync';
import { processarPedido, arremessarNaMesa, reverterArremesso, lerRegistro, gravarRegistro, LIMITE_REGISTRO } from './arremesso';

const VIDA = 5000000;
const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const em = (x, y, z = 0) => ({ x, y, z, cenaId: 'default' });
const ficha = (x, y, extra = {}) => ({
    posicao: em(x, y), vida: barra(VIDA), mana: barra(1e6), aura: barra(1e6), chakra: barra(1e6), corpo: barra(1e6),
    forca: { base: 1000000 }, destreza: { base: 1000000 }, inteligencia: { base: 1000000 }, sabedoria: { base: 1000000 }, energiaEsp: { base: 1000000 },
    carisma: { base: 1000000 }, stamina: { base: 1000000 }, constituicao: { base: 1000000 },
    divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...extra,
});
const muro = { '6_0': { t: 'duro', h: 20, n: 'Muralha' } };
const cerca = { '4_0': { t: 'leve', h: 6, n: 'Cerca' } };

// imita o eco do Firebase no store
const st = () => useStore.getState();
const mudarPersonagem = (nome, mudar) => {
    const p = JSON.parse(JSON.stringify(st().personagens[nome]));
    mudar(p);
    useStore.setState({ personagens: { ...st().personagens, [nome]: p } });
};
const porCaminho = (obj, caminho, v) => {
    const partes = caminho.split('/');
    let no = obj;
    partes.slice(0, -1).forEach((k) => { if (!no[k]) no[k] = {}; no = no[k]; });
    if (v === null) delete no[partes.at(-1)]; else no[partes.at(-1)] = v;
};
function ecoar() {
    fb.salvarCamposPersonagem.mockImplementation((nome, campos) => { mudarPersonagem(nome, p => Object.entries(campos).forEach(([c, v]) => porCaminho(p, c, v))); return Promise.resolve(true); });
    fb.aplicarDanoDireto.mockImplementation((nome, novo, o) => mudarPersonagem(nome, p => { p.vida.atual = Math.max(0, p.vida.atual + (o ? novo - o.base : 0)); if (!o) p.vida.atual = novo; }));
    fb.aplicarFadigaDireta.mockImplementation((nome, novo, o) => mudarPersonagem(nome, p => { if (!p.combate) p.combate = {}; p.combate.fadigaExtra = Math.max(0, (Number(p.combate.fadigaExtra) || 0) + (o ? novo - o.base : 0)); }));
    fb.salvarCenarioCompleto.mockImplementation((c) => { useStore.setState({ cenario: JSON.parse(JSON.stringify(c)) }); return Promise.resolve(true); });
    fb.salvarCaminhosDoCenario.mockImplementation((a) => {
        const c = JSON.parse(JSON.stringify(st().cenario || {}));
        Object.entries(a).forEach(([caminho, v]) => porCaminho(c, caminho, v));
        useStore.setState({ cenario: c });
        return Promise.resolve(true);
    });
}

const pedido = (extra = {}) => ({ id: 'e1', atacante: 'Alice', alvo: 'Bruno', casas: 6, cenaId: 'default', fonte: 'Golpe', auto: true, pct: 30, vantagem: 0, criadoEm: Date.now(), ...extra });
function montar({ obstaculos, p = pedido(), bruno = ficha(2, 0), alice = ficha(1, 0), cenario = {}, meuNome = 'Mestre1', minhaFicha = ficha(20, 20), personagens } = {}) {
    useStore.setState({
        meuNome, minhaFicha, mesaId: 'mesa-qa', isMestre: true, registroArremessos: [],
        personagens: personagens || { Alice: alice, Bruno: bruno },
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5, ...(obstaculos ? { obstaculos } : {}) } }, empurroes: { [p.id]: p }, ...cenario },
    });
    return p;
}
// Math.random que faz o d20 sair com os valores dados (o resto dos ids usa o último).
const rolar = (...dadosD20) => {
    const fila = [...dadosD20];
    vi.spyOn(Math, 'random').mockImplementation(() => (fila.length ? (fila.shift() - 1) / 20 + 0.001 : 0.5));
};
const bruno = () => st().personagens.Bruno;
const obst = () => st().cenario.lista.default.obstaculos || {};
const tudoEnviado = () => JSON.stringify(Object.values(fb).map(f => f.mock.calls));
const feed = () => fb.enviarParaFeed.mock.calls.map(c => c[0]);

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.alert = vi.fn();
    window.confirm = vi.fn(() => true);
    ecoar();
});
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, registroArremessos: [] }); });

describe('processarPedido - resistiu', () => {
    it('não move, registra o teste só localmente e remove o pedido', () => {
        const p = montar();
        rolar(1, 20);
        const teste = processarPedido(p);
        expect(teste.resistiu).toBe(true);
        expect(bruno().posicao).toEqual(em(2, 0));
        expect(st().cenario.empurroes?.e1).toBeUndefined();
        expect(fb.enviarParaFeed).not.toHaveBeenCalled();
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
        const [e] = lerRegistro();
        expect(e).toMatchObject({ nome: 'Bruno', atacante: 'Alice', auto: true, resistiu: true, motivo: 'golpe', casas: 6, pctGolpe: 30 });
        expect(e.teste.atacante.dado).toBe(1);
        expect(st().registroArremessos).toHaveLength(1);
    });
    it('valores do teste nunca saem pelo servidor nem pelo feed', () => {
        const p = montar();
        rolar(1, 20);
        processarPedido(p);
        expect(tudoEnviado()).not.toMatch(/teste|"dado"|"mod"|d20|resistiu|desvantagem/);
    });
});

describe('processarPedido - voou', () => {
    it('move, registra, sem aviso de voo no feed, anima para todos e remove o pedido', () => {
        const p = montar();
        rolar(20, 1);
        expect(processarPedido(p).resistiu).toBe(false);
        expect(bruno().posicao).toMatchObject({ x: 8, y: 0, z: 0 });
        expect(st().cenario.empurroes?.e1).toBeUndefined();
        expect(st().cenario.efeitoArremesso).toMatchObject({ cenaId: 'default', quebradas: [] });
        expect(st().cenario.efeitoArremesso.rota.length).toBeGreaterThan(0);
        expect(feed().filter(m => /voou/.test(m.texto))).toEqual([]);
        expect(lerRegistro()[0]).toMatchObject({ nome: 'Bruno', auto: true, resistiu: false, de: { x: 2, y: 0, z: 0 }, destino: { x: 8, y: 0, z: 0 }, dano: null, impacto: null });
    });
    it('bate na estrutura: dano de impacto, fadiga e registro', () => {
        const p = montar({ obstaculos: muro });
        rolar(20, 1);
        processarPedido(p);
        const e = lerRegistro()[0];
        expect(e.impacto).toBe('Muralha');
        expect(e.dano.perdida).toBeGreaterThan(0);
        expect(bruno().vida.atual).toBe(VIDA - e.dano.perdida);
        expect(bruno().combate.fadigaExtra || 0).toBe(e.dano.fadiga);
    });
    it('atravessa a cerca e deixa escombros', () => {
        const p = montar({ obstaculos: cerca });
        rolar(20, 1);
        processarPedido(p);
        expect(obst()['4_0'].t).toBe('escombros');
        expect(lerRegistro()[0].estruturas).toEqual(['Cerca']);
        expect(st().cenario.efeitoArremesso.quebradas).toEqual([[4, 0]]);
    });
    it('valores do teste nunca saem pelo servidor nem pelo feed', () => {
        const p = montar({ obstaculos: muro });
        rolar(20, 1);
        processarPedido(p);
        expect(tudoEnviado()).not.toMatch(/teste|"dado"|"mod"|d20|resistiu|desvantagem|pctGolpe|motivo/);
    });
    it('Paralisado voa sem teste', () => {
        const p = montar({ bruno: ficha(2, 0, { condicoes: [{ id: 'paralisado', stacks: 1 }] }) });
        expect(processarPedido(p).automatico).toBe('Paralisado');
        expect(bruno().posicao.x).toBe(8);
    });
    it('token escondido: sem rota na animação e dano privado', () => {
        const p = montar({ obstaculos: muro, cenario: { tokensOcultos: ['Bruno'] } });
        rolar(20, 1);
        processarPedido(p);
        expect(st().cenario.efeitoArremesso).toBeUndefined();
        expect(feed().every(m => m.privado === true)).toBe(true);
    });
    it('alvo sou eu: usa e atualiza a minha ficha', () => {
        const p = montar({ p: pedido({ alvo: 'Mestre1' }), minhaFicha: ficha(2, 0), obstaculos: muro, personagens: { Alice: ficha(1, 0) } });
        rolar(20, 1);
        processarPedido(p);
        expect(st().minhaFicha.posicao.x).toBe(5);
        expect(st().minhaFicha.vida.atual).toBeLessThan(VIDA);
    });
});

describe('processarPedido - sem direção, imune, fora do Mapa', () => {
    it.each([
        ['atacante na mesma casa', { alice: ficha(2, 0) }],
        ['atacante fora do Mapa', { alice: ficha(1, 0, { posicao: undefined }) }],
        ['atacante desconhecido', { p: pedido({ atacante: 'Golem' }) }],
    ])('%s: pedido vira manual e nada voa', (_, cfg) => {
        const p = montar(cfg);
        expect(processarPedido(p)).toBeNull();
        expect(st().cenario.empurroes.e1.manual).toBe(true);
        expect(bruno().posicao).toEqual(em(2, 0));
        expect(lerRegistro()).toEqual([]);
    });
    it('Imunidade total: pedido removido, nada acontece', () => {
        const p = montar({ bruno: ficha(2, 0, { combate: { imunidadeTotal: { turnosRestantes: 1 } } }) });
        expect(processarPedido(p)).toBeNull();
        expect(st().cenario.empurroes?.e1).toBeUndefined();
        expect(bruno().posicao).toEqual(em(2, 0));
        expect(lerRegistro()).toEqual([]);
    });
    it('alvo fora do Mapa: pedido removido', () => {
        const p = montar({ bruno: ficha(2, 0, { posicao: undefined }) });
        expect(processarPedido(p)).toBeNull();
        expect(st().cenario.empurroes?.e1).toBeUndefined();
    });
});

describe('arremessarNaMesa', () => {
    const voo = { destino: { x: 9, y: 0, z: 0 }, casas: [[9, 0]] };
    it('manual: avisa no feed e registra com auto=false', () => {
        montar();
        expect(arremessarNaMesa({ nome: 'Bruno', ficha: bruno(), resultado: voo, pct: 0, cenaId: 'default' })).toBe(true);
        expect(feed()[0].texto).toContain('Bruno voou pelos ares');
        expect(lerRegistro()[0]).toMatchObject({ auto: false, nome: 'Bruno', dano: null });
    });
    it('automático: registra sem aviso de voo', () => {
        montar();
        arremessarNaMesa({ nome: 'Bruno', ficha: bruno(), resultado: voo, pct: 0, cenaId: 'default', auto: true });
        expect(fb.enviarParaFeed).not.toHaveBeenCalled();
        expect(lerRegistro()[0].auto).toBe(true);
    });
    it.each([['sem nome', { nome: '' }], ['sem destino', { resultado: {} }], ['sem resultado', { resultado: null }], ['sem ficha', { ficha: null }]])('%s: false, sem efeitos', (_, falta) => {
        montar();
        expect(arremessarNaMesa({ nome: 'Bruno', ficha: bruno(), resultado: voo, pct: 0, cenaId: 'default', ...falta })).toBe(false);
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(lerRegistro()).toEqual([]);
    });
});

describe('registro', () => {
    it(`guarda só os últimos ${LIMITE_REGISTRO}, separado por mesa`, () => {
        montar();
        gravarRegistro(Array.from({ length: LIMITE_REGISTRO + 5 }, (_, i) => ({ id: `r${i}` })));
        expect(lerRegistro()).toHaveLength(LIMITE_REGISTRO);
        expect(lerRegistro()[0].id).toBe('r5');
        useStore.setState({ mesaId: 'outra' });
        expect(lerRegistro()).toEqual([]);
    });
    it.each(['{lixo', '{"a":1}', 'null'])('conteúdo corrompido (%s) vira lista vazia', (cru) => {
        montar();
        localStorage.setItem('rpgArremessos_mesa-qa', cru);
        expect(lerRegistro()).toEqual([]);
    });
});

describe('reverterArremesso', () => {
    const voar = (cfg) => { const p = montar(cfg); rolar(20, 1); processarPedido(p); vi.mocked(Math.random).mockRestore(); return lerRegistro()[0]; };
    it('devolve posição, Vida, Fadiga e marca desfeito', () => {
        const e = voar({ obstaculos: muro, bruno: ficha(2, 0, { combate: { fadigaExtra: 7 } }) });
        expect(reverterArremesso(e.id)).toBe(true);
        expect(bruno().posicao).toMatchObject({ x: 2, y: 0 });
        expect(bruno().vida.atual).toBe(VIDA);
        expect(bruno().combate.fadigaExtra).toBe(7);
        expect(lerRegistro()[0].desfeito).toBe(true);
        expect(feed().at(-1).texto).toContain('desfez o arremesso de Bruno');
        expect(reverterArremesso(e.id)).toBe(false);
        expect(bruno().vida.atual).toBe(VIDA);
    });
    it('não apaga dano que chegou depois', () => {
        const e = voar({ obstaculos: muro });
        mudarPersonagem('Bruno', p => { p.vida.atual -= 1000; });
        reverterArremesso(e.id);
        expect(bruno().vida.atual).toBe(VIDA - 1000);
    });
    it('reconstrói estrutura destruída (marca manual volta)', () => {
        const e = voar({ obstaculos: cerca });
        reverterArremesso(e.id);
        expect(obst()).toEqual(cerca);
    });
    it('preserva outras mudanças nos obstáculos feitas depois', () => {
        const e = voar({ obstaculos: cerca });
        const c = JSON.parse(JSON.stringify(st().cenario));
        c.lista.default.obstaculos['20_20'] = { t: 'duro', h: 3 };
        useStore.setState({ cenario: c });
        reverterArremesso(e.id);
        expect(obst()).toEqual({ ...cerca, '20_20': { t: 'duro', h: 3 } });
    });
    it('devolve escudos absorvidos pelo impacto', () => {
        const escudos = [{ id: 's', nome: 'Barreira', valor: 1e9, valorMax: 1e9, tipo: 'escudo' }];
        const e = voar({ obstaculos: muro, bruno: ficha(2, 0, { escudos }) });
        expect(e.dano.escudosAntes).toEqual(escudos);
        expect(bruno().escudos[0].valor).toBeLessThan(1e9);
        reverterArremesso(e.id);
        expect(bruno().escudos).toEqual(escudos);
    });
    it('escudo consumido por inteiro volta', () => {
        const escudos = [{ id: 's', nome: 'Barreira', valor: 1, valorMax: 1, tipo: 'escudo' }];
        const e = voar({ obstaculos: muro, bruno: ficha(2, 0, { escudos }) });
        expect(bruno().escudos).toBeUndefined();
        reverterArremesso(e.id);
        expect(bruno().escudos).toEqual(escudos);
        expect(bruno().vida.atual).toBe(VIDA);
    });
    it('escudos que mudaram depois não são sobrescritos e o Mestre é avisado', () => {
        const escudos = [{ id: 's', nome: 'Barreira', valor: 1e9, valorMax: 1e9, tipo: 'escudo' }];
        const e = voar({ obstaculos: muro, bruno: ficha(2, 0, { escudos }) });
        const novo = [{ id: 'n', nome: 'Outro', valor: 5, valorMax: 5, tipo: 'escudo' }];
        mudarPersonagem('Bruno', p => { p.escudos = novo; });
        const aviso = vi.fn();
        useStore.setState({ adicionarAviso: aviso });
        reverterArremesso(e.id);
        expect(bruno().escudos).toEqual(novo);
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Bruno'), 'alerta');
    });
    it('meu próprio personagem: posição, Vida, Fadiga e escudos', () => {
        const escudos = [{ id: 's', nome: 'Barreira', valor: 1, valorMax: 1, tipo: 'escudo' }];
        const e = voar({ p: pedido({ alvo: 'Mestre1' }), minhaFicha: ficha(2, 0, { escudos }), obstaculos: muro, personagens: { Alice: ficha(1, 0) } });
        expect(st().minhaFicha.vida.atual).toBeLessThan(VIDA);
        expect(reverterArremesso(e.id)).toBe(true);
        const m = st().minhaFicha;
        expect(m.posicao).toMatchObject({ x: 2, y: 0 });
        expect(m.vida.atual).toBe(VIDA);
        expect(m.combate.fadigaExtra || 0).toBe(0);
        expect(m.escudos).toEqual(escudos);
    });
    it('resistiu, id desconhecido ou personagem sumido: false', () => {
        const p = montar();
        rolar(1, 20);
        processarPedido(p);
        expect(reverterArremesso(lerRegistro()[0].id)).toBe(false);
        expect(reverterArremesso('nada')).toBe(false);
        gravarRegistro([{ id: 'x', nome: 'Carla', cenaId: 'default' }]);
        expect(reverterArremesso('x')).toBe(false);
    });
    it('token escondido: o aviso de desfeito é privado', () => {
        const e = voar({ cenario: { tokensOcultos: ['Bruno'] } });
        reverterArremesso(e.id);
        expect(feed().at(-1).privado).toBe(true);
    });
});

describe('efeitoArremesso: dados para o 3D (nome e destino)', () => {
    it('token visível: traz nome e destino [x, y, z]', () => {
        const p = montar();
        rolar(20, 1);
        processarPedido(p);
        const ef = st().cenario.efeitoArremesso;
        expect(ef.nome).toBe('Bruno');
        expect(ef.destino).toEqual([8, 0, 0]);
        expect(ef.destino).toEqual([bruno().posicao.x, bruno().posicao.y, bruno().posicao.z]);
    });
    it('destino acompanha a posição final quando bate numa estrutura', () => {
        const p = montar({ obstaculos: muro });
        rolar(20, 1);
        processarPedido(p);
        const ef = st().cenario.efeitoArremesso;
        expect(ef.destino).toEqual([5, 0, 0]);
        expect(ef.impacto).toEqual([6, 0]);
    });
    it('z ausente na posição vira 0 no destino', () => {
        const p = montar({ bruno: { ...ficha(2, 0), posicao: { x: 2, y: 0, cenaId: 'default' } } });
        rolar(20, 1);
        processarPedido(p);
        const ef = st().cenario.efeitoArremesso;
        expect(ef.destino).toHaveLength(3);
        expect(ef.destino[2]).toBe(0);
    });
    it('token escondido que quebra estrutura: efeito sem nome nem destino (não revela quem/para onde)', () => {
        const p = montar({ obstaculos: cerca, cenario: { tokensOcultos: ['Bruno'] } });
        rolar(20, 1);
        processarPedido(p);
        const ef = st().cenario.efeitoArremesso;
        expect(ef).toBeDefined();
        expect(ef.quebradas).toEqual([[4, 0]]);
        expect(ef).not.toHaveProperty('nome');
        expect(ef).not.toHaveProperty('destino');
        expect(ef.rota).toEqual([]);
        expect(ef.impacto).toBeNull();
        expect(JSON.stringify(ef)).not.toContain('Bruno');
    });
    it('cena que não é a publicada: também sem nome e destino', () => {
        const p = montar({ obstaculos: cerca, p: pedido({ cenaId: 'preparo' }), cenario: { lista: { default: { nome: 'Cena', escala: 1.5 }, preparo: { nome: 'Prep', escala: 1.5, obstaculos: cerca } } } });
        mudarPersonagem('Bruno', b => { b.posicao.cenaId = 'preparo'; });
        mudarPersonagem('Alice', b => { b.posicao.cenaId = 'preparo'; });
        rolar(20, 1);
        processarPedido(p);
        const ef = st().cenario.efeitoArremesso;
        if (ef) { expect(ef).not.toHaveProperty('nome'); expect(ef).not.toHaveProperty('destino'); }
    });
});
