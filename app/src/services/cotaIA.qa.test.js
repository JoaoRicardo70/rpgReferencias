import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cotaVoltaEm, marcarSemCota, liberarCota, conferirCota, registrarPedidoIA, usoDeHoje } from './cotaIA';
import { chamarGemini, esquecerSubstitutosDeModelo, definirEsperaPadraoInstavel } from './sextaFeiraIA';
import { transcreverFala } from './ditadoGemini';
import { criarTranscritorDaMesa } from './transcricaoMesa';

const resp = (status, dados) => ({ ok: status < 400, status, json: async () => dados, text: async () => JSON.stringify(dados) });
const texto = (t = 'oi') => resp(200, { candidates: [{ content: { parts: [{ text: t }] } }] });
const ferramenta = () => resp(200, { candidates: [{ content: { parts: [{ functionCall: { name: 'ver', args: {} } }] } }] });
const porDia = () => resp(429, { error: { message: 'q', details: [{ violations: [{ quotaId: 'RequestsPerDay' }] }] } });
const porMinuto = (s = '38s') => resp(429, { error: { message: 'q', details: [{ retryDelay: s }] } });
const fora = () => resp(503, { error: { message: 'overloaded' } });
const lista = (ids) => resp(200, { models: ids.map(n => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) });

// porModelo: { id: () => resposta }
const rede = (ids, porModelo) => vi.fn(async (u) => {
    if (String(u).includes('pageSize')) return lista(ids);
    const id = ids.find(m => String(u).includes(`/${m}:`));
    return porModelo[id]();
});
const geracoes = (f) => f.mock.calls.filter(c => !String(c[0]).includes('pageSize')).length;
const A = 'gemini-a-flash';
const B = 'gemini-b-flash';
const pedir = (fetchImpl, extra = {}) => chamarGemini({ chave: 'K1', modelo: A, contents: [], fetchImpl, esperaInstavelMs: 0, ...extra });
const ferramentas = { declaracoes: [{ name: 'ver' }], executar: async () => ({ ok: 1 }) };
const recarregar = () => esquecerSubstitutosDeModelo(); // o que está só na memória some; o localStorage fica

beforeEach(() => { localStorage.clear(); esquecerSubstitutosDeModelo(); definirEsperaPadraoInstavel(0); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('pausa por minuto e por dia', () => {
    const agora = Date.parse('2027-01-01T12:00:00Z');
    beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(agora); });

    it.each([['38s', 38000], ['2s', 20000], ['3600s', 300000]])('por minuto (%s) pausa %i ms e solta sozinha', async (s, ms) => {
        await expect(pedir(rede([A], { [A]: () => porMinuto(s) }))).rejects.toMatchObject({ status: 429, cotaVoltaEm: agora + ms });
        expect(cotaVoltaEm('K1')).toBe(agora + ms);
        vi.setSystemTime(agora + ms - 1);
        expect(() => conferirCota('K1')).toThrow(/nem tento/);
        vi.setSystemTime(agora + ms);
        expect(() => conferirCota('K1')).not.toThrow();
    });
    it('por dia: até a meia-noite do Pacífico (08:00 UTC em janeiro)', async () => {
        await expect(pedir(rede([A], { [A]: porDia }))).rejects.toMatchObject({ status: 429 });
        expect(new Date(cotaVoltaEm('K1')).toISOString()).toBe('2027-01-02T08:00:00.000Z');
    });
    it('recarregar a página mantém a pausa', async () => {
        await expect(pedir(rede([A], { [A]: porDia }))).rejects.toBeTruthy();
        recarregar();
        vi.resetModules();
        const novo = await import('./cotaIA');
        expect(novo.cotaVoltaEm('K1')).toBe(Date.parse('2027-01-02T08:00:00Z'));
    });
    it('trocar de chave libera; voltar para a antiga continua pausada', async () => {
        await expect(pedir(rede([A], { [A]: porDia }))).rejects.toBeTruthy();
        expect(cotaVoltaEm('K2')).toBe(0);
        liberarCota('K2'); // sucesso com outra chave não apaga a pausa da primeira
        expect(cotaVoltaEm('K1')).toBeGreaterThan(agora);
    });
    it('modelo que volta a responder apaga a pausa', async () => {
        marcarSemCota('K1', agora + 60000);
        await expect(pedir(rede([A], { [A]: () => texto('voltei') }))).resolves.toBe('voltei');
        expect(cotaVoltaEm('K1')).toBe(0);
        expect(localStorage.getItem('rpgSextaCota')).toBeNull();
    });
    it('marcarSemCota ignora passado, chave vazia e valor inválido', () => {
        [['K1', agora], ['K1', agora - 1], ['K1', NaN], ['K1', 'x'], ['', agora + 1000], [undefined, agora + 1000]].forEach(a => marcarSemCota(...a));
        expect(localStorage.getItem('rpgSextaCota')).toBeNull();
    });
});

describe('chave com um modelo só', () => {
    it('429 direto marca a pausa com um pedido só', async () => {
        const f = rede([A], { [A]: porDia });
        await expect(pedir(f)).rejects.toMatchObject({ status: 429 });
        expect(geracoes(f)).toBe(1);
        expect(cotaVoltaEm('K1')).toBeGreaterThan(0);
    });
    it('429 no meio das ferramentas não promete "sigo por outro modelo" quando não há outro', async () => {
        const fila = [ferramenta(), porDia()];
        const erro = await pedir(rede([A], { [A]: () => fila.shift() }), { ferramentas }).catch(e => e);
        expect(erro.status).toBe(429);
        expect(erro.message).not.toMatch(/outro modelo/);
    });
});

describe('vários modelos: a pausa só vale quando não sobrou nenhum', () => {
    it('o limite de 3 modelos por pergunta não é "acabou tudo": o 4º ainda tem cota', async () => {
        const ids = [A, B, 'gemini-c-flash', 'gemini-d-flash', 'gemini-e-flash'];
        let chamadas = 0;
        const f = rede(ids, Object.fromEntries(ids.map(id => [id, () => (++chamadas <= 3 ? porDia() : texto('quarto'))])));
        await expect(pedir(f, { maxModelos: 3 })).rejects.toMatchObject({ status: 429 });
        expect(geracoes(f)).toBe(3);
        expect(cotaVoltaEm('K1')).toBe(0);
    });
    it('um modelo sem cota e o outro só sobrecarregado (503) não pausa até amanhã', async () => {
        // O modelo do chat está sem cota do dia; o outro só está sobrecarregado (a cota dele continua).
        const f = rede([A, B], { [A]: porDia, [B]: fora });
        await expect(pedir(f, { maxTentativasInstavel: 0 })).rejects.toBeTruthy();
        expect(cotaVoltaEm('K1')).toBe(0);
    });
    it('429 no meio das ferramentas: marca só quando os outros da lista também esgotaram', async () => {
        const doB = [ferramenta(), porDia()];
        const f = rede([A, B], { [A]: porDia, [B]: () => doB.shift() });
        const erro = await pedir(f, { ferramentas }).catch(e => e);
        expect(erro.message).toMatch(/cota/);
        expect(cotaVoltaEm('K1')).toBeGreaterThan(0); // A e B esgotados: aí sim
        localStorage.clear(); recarregar();
        const fila2 = [ferramenta(), porDia()];
        await pedir(rede([A, B, 'gemini-c-flash'], { [A]: porDia, [B]: () => fila2.shift(), 'gemini-c-flash': () => texto() }), { ferramentas }).catch(() => {});
        expect(cotaVoltaEm('K1')).toBe(0);
    });
});

describe('contador', () => {
    it('cada rodada de ferramentas é um pedido; listar modelos não conta', async () => {
        const fila = [ferramenta(), ferramenta(), texto('fim')];
        const f = rede([A], { [A]: () => fila.shift() });
        await expect(pedir(f, { ferramentas })).resolves.toBe('fim');
        expect(geracoes(f)).toBe(3);
        expect(usoDeHoje()).toEqual({ total: 3, itens: [{ rotulo: '💬 Conversa', n: 3 }] });
    });
    it('nova tentativa por instabilidade também conta', async () => {
        const fila = [fora(), texto()];
        const f = rede([A], { [A]: () => fila.shift() });
        await pedir(f);
        expect(usoDeHoje().total).toBe(geracoes(f));
        expect(usoDeHoje().total).toBe(2);
    });
    it('pedido bloqueado pela pausa não conta', async () => {
        marcarSemCota('K1', Date.now() + 60000);
        await expect(transcreverFala({ chave: 'K1', modelo: A, amostras: new Float32Array(16000), fetchImpl: vi.fn() })).rejects.toMatchObject({ status: 429 });
        expect(usoDeHoje().total).toBe(0);
    });
    it('microfone conta como microfone; áudio curto não pede nem conta', async () => {
        const f = rede([A], { [A]: () => texto('ataco') });
        await expect(transcreverFala({ chave: 'K1', modelo: A, amostras: new Float32Array(100), fetchImpl: f })).resolves.toBe('');
        await expect(transcreverFala({ chave: 'K1', modelo: A, amostras: new Float32Array(16000), fetchImpl: f })).resolves.toBe('ataco');
        expect(geracoes(f)).toBe(1);
        expect(usoDeHoje()).toEqual({ total: 1, itens: [{ rotulo: '🎤 Microfone', n: 1 }] });
    });
    it('transcrição da mesa conta como transcrição', async () => {
        class Rec {
            static isTypeSupported() { return true; }
            constructor() { this.state = 'inactive'; }
            start() { this.state = 'recording'; }
            stop() { this.state = 'inactive'; this.ondataavailable({ data: new Blob(['a']) }); this.onstop(); }
        }
        vi.stubGlobal('MediaRecorder', Rec);
        vi.stubGlobal('MediaStream', class { getAudioTracks() { return []; } });
        const f = rede([A, 'gemini-a-flash-lite'], { 'gemini-a-flash-lite': () => texto('[]'), [A]: () => texto('[]') });
        const t = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'K1', modelo: A }), pausaLimiteMs: 0, esperaErroMs: 0, chamar: (o) => chamarGemini({ ...o, fetchImpl: f }) });
        t.sincronizar([{ chave: 'a', nome: 'A', stream: { getAudioTracks: () => [{ kind: 'audio' }] } }]);
        await t.finalizar();
        expect(usoDeHoje()).toEqual({ total: 1, itens: [{ rotulo: '📝 Transcrição da mesa', n: 1 }] });
    });
    it('a ordem dos tipos é fixa', () => {
        ['voz', 'transcricao', 'microfone', 'conversa', undefined].forEach(t => registrarPedidoIA(t));
        expect(usoDeHoje().itens.map(i => [i.rotulo, i.n])).toEqual([['💬 Conversa', 2], ['🎤 Microfone', 1], ['📝 Transcrição da mesa', 1], ['🔊 Voz', 1]]);
    });
});

describe('virada do dia', () => {
    const antes = new Date(2027, 0, 1, 23, 59, 59, 999).getTime();
    const depois = new Date(2027, 0, 2, 0, 0, 0, 0).getTime();
    it('à meia-noite local zera e recomeça sem somar o dia anterior', () => {
        registrarPedidoIA('conversa', antes);
        registrarPedidoIA('voz', antes);
        expect(usoDeHoje(antes).total).toBe(2);
        expect(usoDeHoje(depois)).toEqual({ total: 0, itens: [] });
        registrarPedidoIA('microfone', depois);
        expect(usoDeHoje(depois)).toEqual({ total: 1, itens: [{ rotulo: '🎤 Microfone', n: 1 }] });
    });
    it('a pausa atravessa a virada do dia local', () => {
        marcarSemCota('K1', depois + 60000, antes);
        expect(cotaVoltaEm('K1', depois)).toBe(depois + 60000);
    });
    it.each(['{lixo', '"texto"', '5', 'null', '{"dia":"2027-1-1"}', '{"dia":"2027-1-1","pedidos":"x"}'])('registro estragado %s', (v) => {
        localStorage.setItem('rpgSextaUsoIA', v);
        const meio = new Date(2027, 0, 1, 12).getTime();
        expect(usoDeHoje(meio).total).toBe(0);
        registrarPedidoIA('conversa', meio);
        expect(usoDeHoje(meio).total).toBe(1);
    });
});

describe('localStorage indisponível', () => {
    beforeEach(() => {
        const quebra = () => { throw new Error('SecurityError'); };
        vi.stubGlobal('localStorage', { getItem: quebra, setItem: quebra, removeItem: quebra, clear: () => {} });
    });
    it('nada quebra: sem pausa, contador zerado', () => {
        expect(() => { marcarSemCota('K1', Date.now() + 60000); liberarCota('K1'); registrarPedidoIA('voz'); conferirCota('K1'); }).not.toThrow();
        expect(cotaVoltaEm('K1')).toBe(0);
        expect(usoDeHoje()).toEqual({ total: 0, itens: [] });
    });
    it('a IA continua respondendo e o erro de cota continua sendo o de cota', async () => {
        await expect(pedir(rede([A], { [A]: () => texto('ok') }))).resolves.toBe('ok');
        await expect(pedir(rede([A], { [A]: porDia }))).rejects.toMatchObject({ status: 429, message: expect.stringMatching(/cota/) });
    });
});
