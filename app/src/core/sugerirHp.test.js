// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { chancesDeCritico, contarAtaques, simularDanoMedio, sugerirHp, ajustarVidaMaxima, vidaMaximaExibida, vidaAlcancavel, sugerirVida, combinarAtacantes, LIMITE_ROUNDS, LIMITE_ACOES } from './sugerirHp';
import { classificarCritico, FAIXAS_CRITICO_PADRAO } from './critico';
import { getVidaMaxBrutaNpc } from './gavetaNpc';
import { FATOR_EXIBICAO_VITAIS } from './vitals';

const stat = (base, extra = {}) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0, ...extra });
const ficha = (extra = {}) => ({
    vida: { ...stat(1000000), atual: 1000000 }, forca: stat(100000), mana: { ...stat(10000000), atual: 10000000 },
    poderes: [], inventario: [], passivas: [], ataquesElementais: [], combate: {}, dominios: {}, ataqueConfig: {}, ...extra,
});
// Dado de 1 face: a rolagem é sempre a mesma, o teste fica determinístico.
const arma = { id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, dadosQtd: 1000, dadosFaces: 1 };
const atacanteBase = (extra = {}) => ficha({ inventario: [arma], ...extra });
const npcBase = (extra = {}) => ficha({ isNPC: true, ...extra });
const simular = (extra = {}) => simularDanoMedio({ atacante: atacanteBase(), nomeNpc: 'Chefe', npc: npcBase(), divisorPoderMesa: 1, amostras: 3, ...extra });
const congelar = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(congelar); Object.freeze(o); } return o; };

// Oráculo: enumera todos os d20 e usa a MESMA classificação do combate (core/critico.js).
function enumerar(v, faixas) {
    const n = 1 + Math.abs(v);
    const acumulada = (d) => (v >= 0 ? (d / 20) ** n - ((d - 1) / 20) ** n : ((21 - d) / 20) ** n - ((20 - d) / 20) ** n);
    const r = { fatal: 0, normal: 0, nenhum: 0 };
    for (let d = 1; d <= 20; d++) r[classificarCritico(d, faixas) || 'nenhum'] += acumulada(d);
    return r;
}
const conferir = (v, faixas) => {
    const obtido = chancesDeCritico(v, faixas);
    const esperado = enumerar(v, faixas);
    ['fatal', 'normal', 'nenhum'].forEach(k => expect(obtido[k], `${k} v=${v}`).toBeCloseTo(esperado[k], 9));
};

describe('chancesDeCritico', () => {
    it('faixas padrão sem vantagem: 10% fatal, 15% crítico', () => {
        const c = chancesDeCritico(0, FAIXAS_CRITICO_PADRAO);
        expect(c.fatal).toBeCloseTo(0.1);
        expect(c.normal).toBeCloseTo(0.15);
        expect(c.nenhum).toBeCloseTo(0.75);
    });
    it('uma vantagem e uma desvantagem', () => {
        expect(chancesDeCritico(1, FAIXAS_CRITICO_PADRAO).fatal).toBeCloseTo(1 - 0.9 ** 2);
        expect(chancesDeCritico(-1, FAIXAS_CRITICO_PADRAO).fatal).toBeCloseTo(0.1 ** 2);
    });
    it.each([-20, -3, -1, 0, 1, 3, 20])('bate com a enumeração dos d20 (v=%i)', (v) => conferir(v, FAIXAS_CRITICO_PADRAO));
    it('limita a ±20 e trata entrada inválida como 0', () => {
        expect(chancesDeCritico(999, FAIXAS_CRITICO_PADRAO)).toEqual(chancesDeCritico(20, FAIXAS_CRITICO_PADRAO));
        expect(chancesDeCritico(-999, FAIXAS_CRITICO_PADRAO)).toEqual(chancesDeCritico(-20, FAIXAS_CRITICO_PADRAO));
        [NaN, undefined, 'abc'].forEach(v => expect(chancesDeCritico(v, FAIXAS_CRITICO_PADRAO)).toEqual(chancesDeCritico(0, FAIXAS_CRITICO_PADRAO)));
    });
    it('faixas sobrepostas: o Fatal tem prioridade', () => {
        const f = { normalMin: 14, normalMax: 20, fatalMin: 19, fatalMax: 20 };
        [-2, 0, 2].forEach(v => conferir(v, f));
    });
    it('Fatal cobrindo tudo zera o Crítico normal', () => {
        const c = chancesDeCritico(0, { normalMin: 16, normalMax: 18, fatalMin: 2, fatalMax: 20 });
        expect(c.normal).toBe(0);
        expect(c.fatal).toBeCloseTo(0.95);
    });
    it('Fatal terminando antes do 20: o 20 ainda pode ser Crítico normal, como no combate', () => {
        conferir(0, { normalMin: 16, normalMax: 20, fatalMin: 19, fatalMax: 19 });
    });
    it('Fatal configurado abaixo do Crítico normal: o normal continua valendo, como no combate', () => {
        conferir(0, { normalMin: 16, normalMax: 18, fatalMin: 10, fatalMax: 12 });
    });
});

describe('contarAtaques', () => {
    const base = { rounds: 4.5, acoesInicio: 3, acoesFim: 5 };
    it('4.5 rounds com Ações de 3 a 5 (3,4,4,5 e metade de 5)', () => { expect(contarAtaques(base)).toBe(18.5); });
    it('Ações Bônus dobram', () => { expect(contarAtaques({ ...base, atacaComBonus: true })).toBe(37); });
    it('contra-ataques limitados pelas vezes atacado', () => { expect(contarAtaques({ ...base, contraAtaca: true, vezesAtacadoPorRound: 2 })).toBe(18.5 + 9); });
    it('contra-ataques limitados pelas Ações', () => { expect(contarAtaques({ ...base, contraAtaca: true, vezesAtacadoPorRound: 40 })).toBe(37); });
    it('vezes atacado é ignorado sem contra-ataque', () => { expect(contarAtaques({ ...base, vezesAtacadoPorRound: 5 })).toBe(18.5); });
    it('um round usa as Ações do início; fração de round é proporcional', () => {
        expect(contarAtaques({ rounds: 1, acoesInicio: 2, acoesFim: 5 })).toBe(2);
        expect(contarAtaques({ rounds: 0.5, acoesInicio: 2, acoesFim: 5 })).toBe(1);
    });
    it('aceita texto e usa o início quando o fim está ausente', () => {
        expect(contarAtaques({ rounds: '3', acoesInicio: '2' })).toBe(6);
    });
    it('Ações decrescentes', () => { expect(contarAtaques({ rounds: 3, acoesInicio: 3, acoesFim: 1 })).toBe(6); });
    it('zero, negativo e inválido dão 0; limites de segurança', () => {
        [0, -1, 'x', Infinity].forEach(rounds => expect(contarAtaques({ rounds, acoesInicio: 2 })).toBe(0));
        expect(contarAtaques({ rounds: 1e9, acoesInicio: 1e9 })).toBe(LIMITE_ROUNDS * LIMITE_ACOES);
    });
});

describe('sugerirHp', () => {
    it('multiplica ataques x acerto x dano e arredonda', () => {
        expect(sugerirHp({ ataques: 18.5, taxaAcertoPct: 75, danoEsperado: 100 })).toBe(1388);
        expect(sugerirHp({ ataques: '10', taxaAcertoPct: '50', danoEsperado: 3 })).toBe(15);
    });
    it('limita a taxa e ignora valores negativos ou inválidos', () => {
        expect(sugerirHp({ ataques: 2, taxaAcertoPct: 500, danoEsperado: 10 })).toBe(20);
        expect(sugerirHp({ ataques: 2, taxaAcertoPct: -5, danoEsperado: 10 })).toBe(0);
        expect(sugerirHp({ ataques: 2, taxaAcertoPct: 50, danoEsperado: -10 })).toBe(0);
        expect(sugerirHp({ ataques: NaN, taxaAcertoPct: undefined, danoEsperado: 'x' })).toBe(0);
        expect(sugerirHp({ ataques: Number.MAX_VALUE, taxaAcertoPct: 100, danoEsperado: Number.MAX_VALUE })).toBe(0);
    });
});

describe('simularDanoMedio', () => {
    it('sem atacante ou NPC devolve erro', () => {
        expect(simular({ atacante: null }).erro).toMatch(/Escolha/);
        expect(simular({ npc: undefined }).erro).toMatch(/Escolha/);
    });
    it('ataque salvo inexistente ou incompleto devolve erro', () => {
        expect(simular({ salvoId: '99' }).erro).toMatch(/não encontrado/);
        expect(simular({ salvoId: '5', atacante: atacanteBase({ ataqueConfig: { ataquesSalvos: [{ id: 5 }] } }) }).erro).toMatch(/incompleto/);
    });
    it('sem fonte de dano repassa o erro da engine', () => {
        expect(simular({ atacante: ficha() }).erro).toMatch(/Nenhuma fonte de dano/);
    });
    it('Crítico vale 2x, Fatal 4x e o esperado combina as chances', () => {
        const r = simular();
        expect(r.erro).toBeUndefined();
        expect(r.semCritico).toBeGreaterThan(0);
        expect(Math.abs(r.critico - 2 * r.semCritico)).toBeLessThanOrEqual(2);
        expect(Math.abs(r.fatal - 4 * r.semCritico)).toBeLessThanOrEqual(4);
        expect(r.esperado).toBeCloseTo(0.75 * r.semCritico + 0.15 * r.critico + 0.1 * r.fatal, 6);
        expect(r.faltando).toBe(0);
    });
    it('vantagem aumenta o dano esperado e desvantagem diminui', () => {
        const zero = simular().esperado;
        expect(simular({ vantagens: 2 }).esperado).toBeGreaterThan(zero);
        expect(simular({ vantagens: -2 }).esperado).toBeLessThan(zero);
    });
    it('Reduções do NPC só contam quando pedido', () => {
        const npc = npcBase({ reducoesDano: [{ id: 'r', nome: 'Couraça', percentual: 50, elemento: 'todos', tipo: 'passiva' }] });
        const com = simular({ npc }).semCritico;
        const sem = simular({ npc, usarReducoes: false }).semCritico;
        expect(Math.abs(com - sem / 2)).toBeLessThanOrEqual(1);
    });
    it('Poder de Dano Verdadeiro ignora as Reduções, como no Dano de verdade', () => {
        const atacante = atacanteBase({ poderes: [{ id: 'v', nome: 'Corte Real', ativa: true, danoVerdadeiro: true }] });
        const npc = npcBase({ reducoesDano: [{ id: 'r', nome: 'Couraça', percentual: 100, elemento: 'todos', tipo: 'passiva' }] });
        const com = simular({ atacante, npc });
        const sem = simular({ atacante, npc, usarReducoes: false });
        expect(com.semCritico).toBe(sem.semCritico);
    });
    it('efeito critico_fatal_automatico da ficha torna todo golpe Fatal, como no Dano de verdade', () => {
        const atacante = atacanteBase({ passivas: [{ nome: 'Sempre Fatal', efeitos: [{ atributo: 'critico_fatal_automatico', propriedade: 'base', valor: 1 }] }] });
        const r = simular({ atacante });
        expect(r.esperado).toBeCloseTo(r.fatal, 6);
    });
    it('efeito critico_automatico tira a chance de golpe sem Crítico', () => {
        const atacante = atacanteBase({ passivas: [{ nome: 'Sempre', efeitos: [{ atributo: 'critico_automatico', propriedade: 'base', valor: 1 }] }] });
        const r = simular({ atacante });
        expect(r.chances.nenhum).toBe(0);
        expect(r.chances.normal).toBeCloseTo(0.9);
        expect(r.chances.fatal).toBeCloseTo(0.1);
    });
    it('avaliar reaplica as Reduções de outra versão do NPC sobre as mesmas rolagens', () => {
        const r = simular();
        const outro = r.avaliar(npcBase({ reducoesDano: [{ percentual: 100, elemento: 'todos', tipo: 'passiva' }] }));
        expect(r.esperado).toBeGreaterThan(0);
        expect(outro.esperado).toBe(0);
        expect(r.avaliar(npcBase()).esperado).toBeCloseTo(r.esperado, 6);
    });
    it('ataques salvos vindos do Firebase como objeto também são encontrados', () => {
        const atacante = atacanteBase({ ataqueConfig: { ataquesSalvos: { 0: { id: 7, nome: 'Combo', config: { poderesIds: [], magiasIds: [] } } } } });
        expect(simular({ atacante, salvoId: '7' }).erro).toBeUndefined();
    });
    it('usa as margens de crítico da ficha', () => {
        const r = simular({ atacante: atacanteBase({ ataqueConfig: { criticoNormalMin: 10, criticoNormalMax: 18 } }) });
        expect(r.faixas.normalMin).toBe(10);
        expect(r.chances.normal).toBeCloseTo(0.45);
    });
    it('NPC muito mais poderoso não leva dano', () => {
        const forte = stat(1e12);
        const r = simular({ npc: npcBase({ forca: forte, mana: forte, vida: { ...forte, atual: 1e12 } }) });
        expect(r.esperado).toBe(0);
    });
    it('ataque salvo informa o que ficou de fora', () => {
        const atacante = atacanteBase({ ataqueConfig: { ataquesSalvos: [{ id: 7, nome: 'Combo', config: { poderesIds: ['sumido'], magiasIds: [] } }] } });
        const r = simular({ atacante, salvoId: '7' });
        expect(r.erro).toBeUndefined();
        expect(r.faltando).toBe(1);
    });
    it('não altera nenhuma das fichas (nem gasta energia)', () => {
        const atacante = congelar(atacanteBase({
            poderes: [{ id: 'p', nome: 'Aura', ativa: true, custoPercentual: 10, dadosQtd: 2, dadosFaces: 1, energiaCombustao: 'mana', efeitos: [] }],
            ataquesElementais: [{ id: 'm', nome: 'Bola', equipado: true, elemento: 'Fogo', dadosExtraQtd: 2, dadosExtraFaces: 1, custoValor: 5 }],
        }));
        const npc = congelar(npcBase({ reducoesDano: [{ percentual: 10, elemento: 'todos', tipo: 'passiva' }], escudos: [] }));
        const antes = JSON.stringify([atacante, npc]);
        const r = simular({ atacante, npc });
        expect(r.erro).toBeUndefined();
        expect(JSON.stringify([atacante, npc])).toBe(antes);
    });
});

describe('ajustarVidaMaxima / vidaMaximaExibida', () => {
    const aplicar = (f, base) => ({ ...f, vida: { ...f.vida, base } });
    const conferirAjuste = (f, hp) => {
        const antes = JSON.stringify(f);
        const r = ajustarVidaMaxima(f, hp);
        expect(r.erro).toBeUndefined();
        const nova = aplicar(f, r.base);
        expect(Math.abs(vidaMaximaExibida(nova) - hp)).toBeLessThanOrEqual(hp * 0.01 + 1);
        expect(r.maxBruto).toBe(getVidaMaxBrutaNpc(nova));
        expect(JSON.stringify(f)).toBe(antes);
    };
    it('vidaMaximaExibida divide o máximo bruto pelo fator de exibição', () => {
        expect(vidaMaximaExibida(npcBase())).toBe(1000000 / FATOR_EXIBICAO_VITAIS);
        expect(vidaMaximaExibida(null)).toBe(0);
    });
    it.each([10, 5000, 33333, 300000])('ficha simples chega em %i', (hp) => conferirAjuste(npcBase(), hp));
    it.each([100, 30000, 700000])('ficha com multiplicadores chega em %i', (hp) => conferirAjuste(npcBase({ vida: { ...stat(5000000, { mBase: 3, mGeral: 2, mUnico: '1.5' }), atual: 1 } }), hp));
    it('ficha sem Vida base', () => { conferirAjuste(npcBase({ vida: undefined }), 5000); });
    it('alvo no limite do degrau de Prestígio (99.999.999 brutos serve para 100.000)', () => {
        const f = npcBase();
        expect(Math.abs(getVidaMaxBrutaNpc(aplicar(f, 99999999)) - 1e8)).toBeLessThan(1e6);
        conferirAjuste(f, 100000);
    });
    it('alvo dentro do salto de Prestígio é inalcançável e devolve erro', () => {
        expect(ajustarVidaMaxima(npcBase(), 150000).erro).toMatch(/Não consegui ajustar/);
    });
    it('efeito que já passa do alvo impede o ajuste', () => {
        const f = npcBase({ passivas: [{ nome: 'Titã', efeitos: [{ atributo: 'vida', propriedade: 'base', valor: 1e12 }] }] });
        const r = ajustarVidaMaxima(f, 100);
        expect(r.erro).toMatch(/Não consegui ajustar/);
        expect(r.base).toBeUndefined();
    });
    it.each([0, -5, 'abc', undefined, 0.2])('valor inválido (%s)', (hp) => expect(ajustarVidaMaxima(npcBase(), hp).erro).toBe('Valor de Vida inválido.'));
    it('sem ficha', () => { expect(ajustarVidaMaxima(null, 100).erro).toBe('Valor de Vida inválido.'); });
});

describe('vidaAlcancavel', () => {
    it('devolve o próprio valor quando a ficha consegue', () => {
        expect(Math.abs(vidaAlcancavel(npcBase(), 5000).hp - 5000)).toBeLessThanOrEqual(50);
    });
    it('num salto de Prestígio sobe até a primeira Vida possível', () => {
        const r = vidaAlcancavel(npcBase(), 150000);
        expect(r.erro).toBeUndefined();
        expect(r.hp).toBeGreaterThanOrEqual(150000);
        expect(r.hp).toBeLessThanOrEqual(206000);
        expect(r.maxBruto).toBe(getVidaMaxBrutaNpc(npcBase({ vida: stat(r.base) })));
    });
    it('ficha que não pode ser ajustada devolve erro', () => {
        const f = npcBase({ passivas: [{ nome: 'Titã', efeitos: [{ atributo: 'vida', propriedade: 'base', valor: 1e15 }] }] });
        expect(vidaAlcancavel(f, 100).erro).toMatch(/Não consegui ajustar/);
    });
});

describe('sugerirVida', () => {
    const entrada = (extra = {}) => ({ dano: simular(), npc: npcBase(), ataques: 18, taxaAcertoPct: 75, ...extra });
    it('a Vida sugerida aguenta a luta já com o Poder novo, e é consistente com a ficha', () => {
        const e = entrada();
        const antes = JSON.stringify(e.npc);
        const r = sugerirVida(e);
        expect(r.erro).toBeUndefined();
        expect(r.hp).toBeGreaterThanOrEqual(r.precisa);
        expect(r.precisa).toBe(sugerirHp({ ataques: 18, taxaAcertoPct: 75, danoEsperado: r.danoNovo.esperado }));
        const nova = npcBase({ vida: { ...stat(r.base), atual: r.maxBruto } });
        expect(r.maxBruto).toBe(getVidaMaxBrutaNpc(nova));
        expect(r.hp).toBe(Math.round(r.maxBruto / FATOR_EXIBICAO_VITAIS));
        expect(r.poderDepois).toBe(e.dano.avaliar(nova).poderNpc);
        expect(JSON.stringify(e.npc)).toBe(antes);
    });
    it('sem dano algum sugere 0', () => {
        const dano = { esperado: 0, avaliar: () => ({ esperado: 0 }) };
        expect(sugerirVida(entrada({ dano }))).toEqual({ hp: 0 });
    });
    it('taxa de acerto 0 sugere 0', () => { expect(sugerirVida(entrada({ taxaAcertoPct: 0 })).hp).toBe(0); });
    it('luta de 0 ataques sugere 0', () => { expect(sugerirVida(entrada({ ataques: 0 })).hp).toBe(0); });
    it('ficha não ajustável devolve erro e o valor sem ajuste', () => {
        const npc = npcBase({ passivas: [{ nome: 'Titã', efeitos: [{ atributo: 'vida', propriedade: 'base', valor: 1e15 }] }] });
        const dano = { esperado: 100, avaliar: () => ({ esperado: 100 }) };
        const r = sugerirVida({ dano, npc, ataques: 10, taxaAcertoPct: 100 });
        expect(r.erro).toMatch(/Não consegui ajustar/);
        expect(r.hpSemAjuste).toBe(1000);
    });
    it('dano que cresce mais que a Vida não tem valor estável', () => {
        // Quadrático: nenhuma Vida alcança (um dano só linear ainda pode ser alcançado quando o Multiplicador de Força dispara).
        const dano = { esperado: 100, avaliar: (f) => ({ esperado: f.vida.base * f.vida.base }) };
        const r = sugerirVida({ dano, npc: npcBase(), ataques: 10, taxaAcertoPct: 100 });
        expect(r.erro).toBeTruthy();
    });
});

describe('combinarAtacantes', () => {
    const fixo = (valor) => ({ esperado: valor, semCritico: valor, critico: valor * 2, fatal: valor * 4, poderNpc: 7, avaliar: () => ({ esperado: valor, semCritico: valor, critico: valor * 2, fatal: valor * 4, poderNpc: 7 }) });
    it('soma ataques x acerto x dano de cada um', () => {
        const t = combinarAtacantes([{ nome: 'Ana', dano: fixo(100), ataques: 10, taxaAcertoPct: 50 }, { nome: 'Bia', dano: fixo(200), ataques: 4, taxaAcertoPct: 100 }], {});
        expect(t.partes.map(x => x.total)).toEqual([500, 800]);
        expect(t.esperado).toBe(1300);
        expect(t.poderNpc).toBe(7);
        expect(t.avaliar({}).esperado).toBe(1300);
    });
    it('lista vazia não quebra', () => {
        expect(combinarAtacantes([], {}).esperado).toBe(0);
        expect(combinarAtacantes(null, {}).esperado).toBe(0);
    });
});
