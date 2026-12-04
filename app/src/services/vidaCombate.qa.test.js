import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));
// Espiao que repassa para o real: permite ver o ctx entregue ao ponto unico de dano.
vi.mock('./danoVida', async (orig) => {
    const real = await orig();
    return { ...real, aplicarDanoNaVidaDaFicha: vi.fn(real.aplicarDanoNaVidaDaFicha) };
});

import { salvarCamposPersonagem, aplicarDanoDireto } from './firebase-sync';
import { aplicarDanoEmPersonagem, gravarDanoEmPersonagem, gravarVidaDoAlvo } from './danoAlvo';
import { aplicarDanoNaVidaDaFicha, perguntarGatilhosDeDano } from './danoVida';
import { aplicarDanoDeflexao } from './deflexao';
import { planejarUsoSuporte, usarSuporte } from './suporte';
import { fatorDaFicha } from './vidaCombate';
import { aplicarDanoNaVida } from '../core/danoVida';
import { aplicarAcoesNoRascunho } from '../core/gatilhosAplicar';
import { aplicarDanoEmSiMesmo } from '../core/aoDesligar';
import { fatorVidaCombate, paraBarra, paraPontos, configVidaCombate, configDoPersonagem, detalharVidaCombate } from '../core/vidaCombate';
import { detalharRegeneracao } from '../core/regeneracaoFontes';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import useStore from '../stores/useStore';

const F = 1000;
const vital = (base, atual) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => {
    const f = { vida: vital(1e8, 0), mana: vital(1000, 1e9), aura: vital(1000, 1e9), chakra: vital(1000, 1e9), corpo: vital(1000, 1e9), forca: vital(100), destreza: vital(100), poderes: [], inventario: [], passivas: [], ataquesElementais: [], bio: {}, combate: {}, ...extra };
    if (!extra.vida) f.vida.atual = getVidaMaxBrutaNpc(f);
    return f;
};
const MAX = getVidaMaxBrutaNpc(ficha());
const EXIB = MAX / F;
const NA = 10; // fator escolhido para os testes
const mesa = (extra = {}) => ({ ativa: 'c1', vidaCombate: { ativa: true, golpeReferencia: EXIB / (NA * 20), golpes: 20, vidaMediana: EXIB, ...extra } });
const comGatilho = (gatilho, extra = {}) => ficha({ poderes: [{ id: 'p1', nome: 'Poder', ativa: true, gatilhos: [gatilho] }], ...extra });
const INOCUO = { id: 'm', nome: 'Aviso', evento: { tipo: 'atingido' }, acoes: [{ tipo: 'mensagem', texto: 'ai' }] };
const DEVOLVE = { id: 'd', nome: 'Espinhos', evento: { tipo: 'atingido' }, acoes: [{ tipo: 'danoNoAtacante', modo: 'percDanoRecebido', valor: 50 }] };
const vidaGravada = () => aplicarDanoDireto.mock.calls.at(-1)[1];
const ligar = (extra = {}, personagens = {}) => useStore.setState({ cenario: mesa(extra), personagens });

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ personagens: {}, cenario: { ativa: 'c1' }, meuNome: 'Eu' });
});

describe('pre-condicao da mesa de teste', () => {
    it('fator = 10 para jogador, 1 para NPC e 1 com a regra desligada', () => {
        expect(fatorVidaCombate(ficha(), mesa())).toBeCloseTo(NA, 8);
        expect(fatorVidaCombate(ficha({ isNPC: true }), mesa())).toBe(1);
        expect(fatorVidaCombate(ficha(), mesa({ ativa: false }))).toBe(1);
    });
});

describe('core: entradas invalidas', () => {
    it('configuracao lixo cai nos padroes; ajuste e preso em 0,1..20', () => {
        expect(configVidaCombate({ vidaCombate: { ativa: 'sim', golpes: -1, golpeReferencia: 'x', vidaMediana: NaN, quando: 'x' } }))
            .toEqual({ ativa: false, quando: 'sempre', golpeReferencia: 4000, golpes: 20, vidaMediana: 0 });
        expect(configDoPersonagem({ vidaCombate: { ajuste: 1000, modo: 'zzz' } })).toEqual({ ajuste: 20, modo: 'auto' });
        expect(configDoPersonagem({ vidaCombate: { ajuste: 0.0001 } }).ajuste).toBe(0.1);
        expect(configDoPersonagem({ vidaCombate: { ajuste: -3 } }).ajuste).toBe(1);
    });
    it('paraBarra/paraPontos com negativo, NaN e fator invalido', () => {
        [paraBarra, paraPontos].forEach((fn) => {
            expect(fn(-5, 10)).toBe(0);
            expect(fn(NaN, 10)).toBe(0);
            expect(fn(7, 0)).toBe(7);
            expect(fn(7, NaN)).toBe(7);
            expect(fn(7, undefined)).toBe(7);
        });
        expect(paraPontos(1, 1000)).toBe(1);
    });
    it('ficha sem vida nao quebra e fator fica 1; ficha nula idem', () => {
        expect(fatorVidaCombate({ bio: {} }, mesa())).toBe(1);
        expect(fatorVidaCombate(null, mesa())).toBe(1);
        expect(detalharVidaCombate({}, mesa()).fator).toBe(1);
        expect(fatorDaFicha(undefined)).toBe(1);
    });
    it("modo 'combate' sem combate ativo nao vale; NPC marcado por bio.mesa fica fora", () => {
        expect(fatorVidaCombate(ficha(), { ...mesa({ quando: 'combate' }), combates: { c1: { ativo: false } } })).toBe(1);
        expect(fatorVidaCombate(ficha({ bio: { mesa: 'npc' } }), mesa())).toBe(1);
    });
});

describe('danoAlvo: aplicarDanoEmPersonagem', () => {
    it('desligada: identico ao antigo (usa valorRaw como veio)', () => {
        const r = aplicarDanoEmPersonagem('Ana', ficha(), 100, 100 * F + 123, {});
        expect(vidaGravada()).toBe(MAX - (100 * F + 123));
        expect(r).toMatchObject({ sobra: 100, naBarra: 100, anulado: false });
    });
    it('ligada: barra recebe pontos x fator', () => {
        ligar();
        const r = aplicarDanoEmPersonagem('Ana', ficha(), 100, 100 * F, {});
        expect(vidaGravada()).toBe(MAX - 1000 * F);
        expect(r).toMatchObject({ sobra: 100, naBarra: 1000 });
    });
    it('escudo absorve em pontos (nao em barra) e so a sobra e multiplicada', () => {
        ligar();
        const a = ficha({ escudos: [{ id: 'a', nome: 'Domo', valor: 30, tipo: 'escudo' }] });
        const r = aplicarDanoEmPersonagem('Ana', a, 100, 100 * F, {});
        expect(r.texto).toContain('absorveu 30');
        expect(r).toMatchObject({ sobra: 70, naBarra: 700 });
        expect(vidaGravada()).toBe(MAX - 700 * F);
    });
    it('escudo que absorve tudo: vida intacta', () => {
        ligar();
        const r = aplicarDanoEmPersonagem('Ana', ficha({ escudos: [{ id: 'a', nome: 'Domo', valor: 500, tipo: 'escudo' }] }), 100, 100 * F, {});
        expect(r).toMatchObject({ sobra: 0, naBarra: 0 });
        expect(vidaGravada()).toBe(MAX);
    });
    it('Imunidade total: nada muda', () => {
        ligar();
        const r = aplicarDanoEmPersonagem('Ana', ficha({ combate: { imunidadeTotal: { turnosRestantes: 1 } } }), 100, 100 * F, {});
        expect(r).toMatchObject({ sobra: 0, naBarra: 0 });
        expect(vidaGravada()).toBe(MAX);
    });
    it('dano 0 e negativo nao tiram Vida; dano enorme para em 0', () => {
        ligar();
        aplicarDanoEmPersonagem('Ana', ficha(), 0, 0, {});
        expect(vidaGravada()).toBe(MAX);
        aplicarDanoEmPersonagem('Ana', ficha(), -50, 0, {});
        expect(vidaGravada()).toBe(MAX);
        aplicarDanoEmPersonagem('Ana', ficha(), 1e12, 1e15, {});
        expect(vidaGravada()).toBe(0);
    });
    it('NPC no automatico sofre o dano cru', () => {
        ligar();
        aplicarDanoEmPersonagem('Boss', ficha({ isNPC: true }), 100, 100 * F, {});
        expect(vidaGravada()).toBe(MAX - 100 * F);
    });
    it('o fator sai da ficha mais fresca do store', () => {
        ligar({}, { Ana: ficha({ vidaCombate: { modo: 'nao' } }) });
        aplicarDanoEmPersonagem('Ana', ficha(), 100, 100 * F, {});
        expect(vidaGravada()).toBe(MAX - 100 * F);
    });
    it('com gatilhos: barra multiplicada uma vez so e o gatilho ve pontos como danoRecebido', () => {
        ligar({}, { Ana: comGatilho(INOCUO) });
        const r = aplicarDanoEmPersonagem('Ana', comGatilho(INOCUO), 100, 100 * F, { golpe: { nivel: 'normal' } });
        expect(vidaGravada()).toBe(MAX - 1000 * F);
        expect(aplicarDanoNaVidaDaFicha.mock.calls[0][1]).toBe(1000);
        expect(aplicarDanoNaVidaDaFicha.mock.calls[0][2]).toMatchObject({ fatorVida: 1, danoRecebido: 100 });
        expect(r.textos.join(' ')).toContain('ai');
    });
    it('Negar morte decide pela barra: golpe que so mata com o fator dispara', () => {
        const negar = { id: 'nm', nome: 'Negar morte', evento: { tipo: 'danoQueZeraria' }, acoes: [{ tipo: 'anularDano' }] };
        const a = comGatilho(negar, { vida: vital(1e8, 500 * F) });
        ligar({}, { Ana: a });
        const r = aplicarDanoEmPersonagem('Ana', a, 100, 100 * F, {});
        expect(r.anulado).toBe(true);
        expect(vidaGravada()).toBe(500 * F);
    });
});

describe('danoAlvo: gravarVidaDoAlvo / gravarDanoEmPersonagem com pontos', () => {
    it('com pontos: danoRecebido = pontos e a barra nao e multiplicada de novo', () => {
        ligar({}, { Ana: comGatilho(INOCUO) });
        gravarVidaDoAlvo('pj:Ana', { isPersonagem: true, personagemNome: 'Ana', nome: 'Ana', ficha: comGatilho(INOCUO) }, MAX - 1000 * F, { pontos: 100, golpe: { nivel: 'normal' } });
        expect(vidaGravada()).toBe(MAX - 1000 * F);
        expect(aplicarDanoNaVidaDaFicha.mock.calls[0][2].danoRecebido).toBe(100);
    });
    it('sem pontos: danoRecebido = dano da barra (comportamento antigo)', () => {
        useStore.setState({ personagens: { Ana: comGatilho(INOCUO) } });
        gravarDanoEmPersonagem('Ana', comGatilho(INOCUO), MAX - 100 * F);
        expect(aplicarDanoNaVidaDaFicha.mock.calls[0][2].danoRecebido).toBe(100);
    });
    it('alvo nulo ou entidade sem ficha nao grava', () => {
        expect(gravarVidaDoAlvo('x', null, 0, { pontos: 1 })).toEqual({ textos: [] });
        expect(gravarVidaDoAlvo('d', { isPersonagem: false }, -5, { pontos: 1 })).toEqual({ textos: [], vidaFinalBruta: 0 });
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('dano no atacante (percDanoRecebido) devolve fracao dos PONTOS; a barra de quem sofre usa o fator', () => {
        const f = comGatilho(DEVOLVE);
        const r = aplicarDanoNaVida(f, 100, { fatorVida: NA, golpe: { nivel: 'normal' }, atacante: { nome: 'Bia' } });
        expect(f.vida.atual).toBe(MAX - 1000 * F);
        expect(r.externos[0].dano).toBe(50);
        const r2 = aplicarDanoNaVida(comGatilho(DEVOLVE), 1000, { fatorVida: 1, danoRecebido: 100, golpe: { nivel: 'normal' }, atacante: { nome: 'Bia' } });
        expect(r2.externos[0].dano).toBe(50);
    });
});

describe('deflexao', () => {
    it('ligada: a barra do atacante usa o fator dele', () => {
        const atacante = ficha();
        useStore.setState({ personagens: { Bia: atacante } });
        const base = aplicarDanoDeflexao({ atacante: 'Bia', dano: 100, personagens: { Bia: atacante } });
        expect(base.ok).toBe(true);
        expect(base.final).toBeGreaterThan(0);
        const tiradoSem = MAX - vidaGravada();
        ligar({}, { Bia: atacante });
        const r = aplicarDanoDeflexao({ atacante: 'Bia', dano: 100, personagens: { Bia: atacante } });
        expect(r.final).toBe(base.final);
        expect(MAX - vidaGravada()).toBeCloseTo(tiradoSem * NA, -3);
    });
});

describe('danoVida (servico): fator vem do store', () => {
    it('aplica o fator da ficha; fatorVida explicito vence', () => {
        ligar();
        const a = ficha(); aplicarDanoNaVidaDaFicha(a, 100);
        expect(a.vida.atual).toBe(MAX - 1000 * F);
        const b = ficha(); aplicarDanoNaVidaDaFicha(b, 100, { fatorVida: 1 });
        expect(b.vida.atual).toBe(MAX - 100 * F);
    });
    it('regra desligada e NPC: dano cru', () => {
        const a = ficha(); aplicarDanoNaVidaDaFicha(a, 100);
        expect(a.vida.atual).toBe(MAX - 100 * F);
        ligar();
        const n = ficha({ isNPC: true }); aplicarDanoNaVidaDaFicha(n, 100);
        expect(n.vida.atual).toBe(MAX - 100 * F);
    });
    it('pergunta de gatilho considera o dano na barra', () => {
        const g = { id: 'o', nome: 'Folego', modo: 'opcional', perguntar: true, armado: true, evento: { tipo: 'danoQueZeraria' }, acoes: [{ tipo: 'anularDano' }] };
        const a = comGatilho(g, { vida: vital(1e8, 500 * F) });
        const confirmar = vi.fn(() => true);
        perguntarGatilhosDeDano(a, 100, {}, confirmar);
        expect(confirmar).not.toHaveBeenCalled();
        ligar();
        perguntarGatilhosDeDano(a, 100, {}, confirmar);
        expect(confirmar).toHaveBeenCalledTimes(1);
    });
});

describe('suporte: cura e escudo com fator', () => {
    const item = (suporte) => ({ id: 'i', nome: 'Luz', suporte: { alvos: 'si', acao: 'nenhuma', ...suporte } });
    const ferida = (extra = {}) => ficha({ vida: vital(1e8, 1000 * F), ...extra });
    const plano = (s, f) => planejarUsoSuporte({ item: item(s), meuNome: 'Ana', fichas: { Ana: f } }).receptores[0];

    it('cura fixa em pontos entra na barra multiplicada; total relatado em pontos', () => {
        ligar();
        const r = plano({ cura: { fixo: 5 } }, ferida());
        expect(r.cura.total).toBe(5);
        expect(r.vidaNova).toBe(1050 * F);
    });
    it('cura % da Vida continua a mesma fracao da barra', () => {
        const sem = plano({ cura: { percVida: 10 } }, ferida());
        ligar();
        const com = plano({ cura: { percVida: 10 } }, ferida());
        expect(com.vidaNova).toBe(sem.vidaNova);
        expect(com.cura.total).toBe(Math.floor(sem.cura.total / NA));
    });
    it('cura nao passa do teto e nunca baixa a Vida acima dele', () => {
        ligar();
        expect(plano({ cura: { fixo: 1e9 } }, ferida()).vidaNova).toBe(MAX);
        expect(plano({ cura: { fixo: 5 } }, ferida({ vida: vital(1e8, MAX + 7) })).vidaNova).toBe(MAX + 7);
    });
    it('escudo fixo fica em pontos; escudo % vira pontos que valem a mesma fracao da barra', () => {
        ligar();
        expect(plano({ escudo: { valor: 200 } }, ferida()).escudo.total).toBe(200);
        const pct = plano({ escudo: { percVida: 50 } }, ferida()).escudo.total;
        expect(pct).toBe(Math.floor(EXIB / NA * 0.5));
        expect(paraBarra(pct, NA)).toBe(Math.round(EXIB * 0.5));
    });
    it('regra desligada e NPC: igual ao antigo', () => {
        expect(plano({ cura: { fixo: 5 } }, ferida()).vidaNova).toBe(1005 * F);
        ligar();
        expect(plano({ cura: { fixo: 5 } }, ferida({ isNPC: true })).vidaNova).toBe(1005 * F);
    });
    it('usarSuporte grava no aliado a Vida ja com o fator', () => {
        ligar();
        const r = usarSuporte({ item: item({ cura: { fixo: 5 }, alvos: 'aliados' }), aliados: ['Bia'], ctx: { meuNome: 'Ana', minhaFicha: ferida(), personagens: { Bia: ferida() }, updateFicha: vi.fn((cb) => cb(ferida())), salvarFichaSilencioso: vi.fn() } });
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Bia', { 'vida/atual': 1050 * F });
        expect(r.texto).toContain('curou 5');
    });
});

describe('gatilho curar', () => {
    const curar = (f, acao, ctx = {}) => aplicarAcoesNoRascunho(f, [{ tipo: 'curar', gatilhoNome: 'G', chave: 'k', ...acao }], ctx);
    const ferida = () => ficha({ vida: vital(1e8, 1000 * F) });
    it('fixo escala pelo fator (ctx.cenario ou store); texto em pontos', () => {
        const a = ferida(); const r = curar(a, { modo: 'fixo', valor: 5 }, { cenario: mesa() });
        expect(a.vida.atual).toBe(1050 * F);
        expect(r.textos[0]).toContain('curou 5');
        ligar();
        const b = ferida(); curar(b, { modo: 'fixo', valor: 5 });
        expect(b.vida.atual).toBe(1050 * F);
    });
    it('percentual nao escala', () => {
        const sem = ferida(); curar(sem, { modo: 'percMax', valor: 10 });
        ligar();
        const com = ferida(); curar(com, { modo: 'percMax', valor: 10 });
        expect(com.vida.atual).toBe(sem.vida.atual);
        const atual = ferida(); curar(atual, { modo: 'percAtual', valor: 10 });
        expect(atual.vida.atual).toBe(1100 * F);
    });
    it('regra desligada: igual ao antigo', () => {
        const a = ferida(); curar(a, { modo: 'fixo', valor: 5 });
        expect(a.vida.atual).toBe(1005 * F);
    });
});

describe('dano causado em si mesmo (valor fixo de dano = pontos)', () => {
    it('gatilho danoEmSi percMax: mesma fracao da barra (nao escala)', () => {
        ligar();
        const a = ficha(); aplicarAcoesNoRascunho(a, [{ tipo: 'danoEmSi', modo: 'percMax', valor: 10, gatilhoNome: 'G', chave: 'k' }]);
        expect(MAX - a.vida.atual).toBe(Math.floor(EXIB * 0.1) * F);
    });
    it('gatilho danoEmSi FIXO 100 tira 100 x fator da barra', () => {
        ligar();
        const a = ficha(); aplicarAcoesNoRascunho(a, [{ tipo: 'danoEmSi', modo: 'fixo', valor: 100, gatilhoNome: 'G', chave: 'k' }]);
        expect(MAX - a.vida.atual).toBe(100 * NA * F);
    });
    it('efeito "ao desligar" (dados, valor fixo) tira pontos x fator da barra', () => {
        ligar();
        const a = ficha(); aplicarDanoEmSiMesmo(a, 100, { nome: 'Ana', fatorVida: NA });
        expect(MAX - a.vida.atual).toBe(100 * NA * F);
    });
});

describe('regeneracao detalhada', () => {
    const passivo = (cura) => ficha({ poderes: [{ id: 'p', nome: 'Fonte', ativa: true, suporte: { modo: 'passivo', cura } }] });
    it('cura passiva fixa aparece na escala da barra; % fica igual', () => {
        expect(detalharRegeneracao(passivo({ fixo: 5 })).vida.curaPassiva.total).toBe(5);
        expect(detalharRegeneracao(passivo({ fixo: 5 }), { fatorVida: NA }).vida.curaPassiva.total).toBe(50);
        const sem = detalharRegeneracao(passivo({ percVida: 10 })).vida.curaPassiva.total;
        expect(detalharRegeneracao(passivo({ percVida: 10 }), { fatorVida: NA }).vida.curaPassiva.total).toBe(sem);
    });
});
