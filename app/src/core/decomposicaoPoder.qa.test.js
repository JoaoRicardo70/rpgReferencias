import { describe, it, expect } from 'vitest';
import { decomporPoder, fmtMult, rotuloFonte } from './decomposicaoPoder.js';
import { calcularPoderAtual, getGlobalMultipliers } from './poder.js';

const atributos = () => ({
    vida: { base: 3e12, mBase: 1 }, mana: { base: 2e12, mBase: 1 }, aura: { base: 2e12 }, chakra: { base: 2e12 }, corpo: { base: 2e12 },
    forca: { base: 5e6 }, destreza: { base: 5e6 }, inteligencia: { base: 5e6 }, sabedoria: { base: 5e6 },
    energiaEsp: { base: 5e6 }, carisma: { base: 5e6 }, stamina: { base: 5e6 }, constituicao: { base: 5e6 },
});
const ef = (propriedade, valor) => ({ atributo: 'poder_direto', propriedade, valor });
const completa = () => ({
    ...atributos(),
    ascensaoBase: 3,
    dano: { mBase: 2, mGeral: 3, mFormas: 2, mAbsoluto: 1.5, mUnico: '2,3', mPotencial: 1.2 },
    inventario: [
        { nome: 'Excalibur', equipado: true, bonusTipo: 'mult_dano', bonusValor: 4 },
        { nome: 'Anel', equipado: true, efeitosPassivos: [ef('mabs', 1)] },
        { nome: 'Guardada', equipado: false, bonusTipo: 'mult_dano', bonusValor: 999 },
    ],
    passivas: [{ nome: 'Vontade', ativo: true, desc: 'MGERAL: 2' }],
    poderes: [{ nome: 'Ki', ativa: true, efeitos: [ef('mgeral', 4), ef('munico', 3)] }],
    seresSelados: [{ nome: 'Kurama', ativo: true, efeitos: [ef('mbase', 2)] }, { nome: 'Dormindo', ativo: false, efeitos: [ef('mbase', 99)] }],
    ganhosPermanentes: { poderCalculado: 0.5, fatorPoder: 2 },
    ganhosCombate: { poderCalculado: 0.25, fatorPoder: 1.5 },
    supressaoPoder: 80,
});

function confere(ficha, div) {
    const d = decomporPoder(ficha, div);
    const c = calcularPoderAtual(ficha, div);
    expect(d.poderGlobal).toBe(c.poderGlobal);
    expect(d.poderExato).toBe(c.poderExato);
    expect(d.produtoConfere).toBe(true);
    return d;
}
const etapa = (d, id) => d.etapas.find(e => e.id === id);
const nomes = (d, id) => (etapa(d, id).fontes || []).map(f => f.nome);
// Refaz o número a partir SÓ do que a tela mostra (valor + modo de cada etapa).
const refazer = (d) => d.etapas.reduce((acc, e) => {
    if (e.modo === 'base') return e.valor;
    if (e.modo === 'div') return acc / e.valor;
    if (e.modo === 'pct') return acc * e.valor / 100;
    if (e.modo === 'menos') return acc * (1 - e.valor / 100);
    return acc * e.valor;
}, 0);

describe('decomporPoder — consistência com o Scouter', () => {
    it('ficha ausente devolve estrutura vazia', () => {
        for (const f of [null, undefined]) expect(decomporPoder(f, 3)).toEqual({ etapas: [], poderGlobal: 0, poderExato: 0, produtoConfere: true });
    });

    const casos = {
        'vazia': {},
        'só atributos': atributos(),
        'completa': completa(),
        'supressão 0 (limite 1)': { ...atributos(), supressaoPoder: 0 },
        'valores inválidos': { ...atributos(), dano: { mBase: 'x', mUnico: 'a,,-2,0', mFormas: -1 }, supressaoPoder: 'z', ganhosPermanentes: { poderCalculado: NaN, fatorPoder: -3 } },
        'adaptação': { ...completa(), combate: { adaptacaoFator: 1.31 } },
        'fadiga': { ...completa(), combate: { fadigaExtra: 35 } },
        'divisor individual': { ...completa(), divisorPoder: 7 },
    };
    for (const [nome, ficha] of Object.entries(casos)) {
        for (const div of [undefined, 0, 3, 1e6]) {
            it(`${nome}, divisor da mesa ${div}`, () => {
                const d = confere(ficha, div);
                const alvo = d.poderExato;
                // Poder multiplicado 0 cai no ramo "asc*10" do core, que as etapas não mostram (só a ficha sem atributos).
                if (etapa(d, 'bruto').valor === 0) { expect(d.poderGlobal).toBe(0); return; }
                expect(Math.abs(refazer(d) - alvo)).toBeLessThanOrEqual(Math.max(1e-9, Math.abs(alvo) * 1e-6));
            });
        }
    }

    it('o caso "só atributos" produz um número positivo (o teste não é trivial)', () => {
        expect(confere(atributos(), 1).poderGlobal).toBeGreaterThan(0);
    });

    it('Singularidade com redução automática: divisor interpolado e produto confere', () => {
        const mk = (acesso) => ({ ...completa(), hierarquia: { singularidade: '0', singularidadeAcesso: acesso, singularidadeReducao: { ligada: true, acessoRef: 10, divisorRef: 1000 } } });
        const ref = confere(mk(10), 3);
        expect(etapa(ref, 'divisor').valor).toBe(1000);
        const meio = confere(mk(75), 3);
        expect(etapa(meio, 'divisor').valor).toBeLessThan(1000);
        expect(etapa(meio, 'divisor').valor).toBeGreaterThan(3);
        const cheio = confere(mk(100), 3);
        expect(etapa(cheio, 'divisor').valor).toBe(3);
        expect(etapa(cheio, 'divisor').explica).toMatch(/Singularidade/);
    });

    it('não muta a ficha', () => {
        const f = completa();
        const antes = JSON.stringify(f);
        decomporPoder(f, 3);
        expect(JSON.stringify(f)).toBe(antes);
    });

    it('expõe as etapas na ordem esperada', () => {
        expect(decomporPoder(completa(), 3).etapas.map(e => e.id)).toEqual(['bruto', 'ascensao', 'mbase', 'mgeral', 'mformas', 'mabs', 'mpotencial', 'ganhos', 'munico', 'direto', 'adaptacao', 'supressao', 'fadiga', 'divisor', 'escala']);
    });
});

describe('decomporPoder — fontes com nomes legíveis', () => {
    const d = decomporPoder(completa(), 3);
    it('mbase / mgeral / mabs', () => {
        expect(nomes(d, 'mbase')).toContain('Manual (esta página)');
        expect(nomes(d, 'mgeral')).toEqual(expect.arrayContaining(['Manual (esta página)', 'Ganhos permanentes', 'Ganhos deste combate', 'VONTADE']));
        expect(nomes(d, 'mformas')).toContain('Manual (esta página)');
        expect(nomes(d, 'mabs')).toContain('Manual (esta página)');
    });
    it('buffs de passiva com efeitos aparecem como Buffs (...)', () => {
        const x = decomporPoder({ passivas: [{ nome: 'P', efeitos: [{ atributo: 'dano', propriedade: 'mgeral', valor: 2 }, { atributo: 'dano', propriedade: 'munico', valor: 5 }] }] }, 1);
        expect(nomes(x, 'mgeral')).toContain('Buffs (Classe, Itens, Pactos, Passivas)');
        expect(nomes(x, 'munico')).toContain('Buffs (Classe, Itens, Pactos, Passivas)');
        expect(etapa(x, 'mgeral').valor).toBe(3);
        expect(etapa(x, 'munico').valor).toBe(5);
    });
    it('munico lista manual e item equipado, nunca o guardado', () => {
        expect(nomes(d, 'munico')).toEqual(expect.arrayContaining(['Manual (esta página)', 'Item: Excalibur']));
        expect(nomes(d, 'munico').join()).not.toMatch(/Guardada/);
        expect(etapa(d, 'munico').valor).toBeCloseTo(2 * 3 * 4);
    });
    it('direto lista Poder, Pacto e Item', () => {
        expect(nomes(d, 'direto')).toEqual(expect.arrayContaining(['Poder: Ki (Mult Geral)', 'Poder: Ki (Mult Único)', 'Pacto: Kurama (Mult Base)', 'Item: Anel (Mult Absoluto)']));
        expect(nomes(d, 'direto').join()).not.toMatch(/Dormindo/);
        expect(etapa(d, 'direto').valor).toBe(2 * 4 * 1 * 3); // mbase 2, mgeral 4, mabs 1, munico 3
    });
    it('1 + Σ fontes = total em cada grupo aditivo', () => {
        for (const id of ['mbase', 'mgeral', 'mformas', 'mabs']) {
            const e = etapa(d, id);
            expect(1 + e.fontes.reduce((a, f) => a + f.valor, 0)).toBeCloseTo(e.valor);
        }
        expect(etapa(d, 'mpotencial').valor).toBe(getGlobalMultipliers(completa()).finalP);
    });
    it('rotuloFonte', () => {
        expect(rotuloFonte('Eixo_mana')).toBe('Formas da Mana');
        expect(rotuloFonte('QUALQUER')).toBe('QUALQUER');
        expect(rotuloFonte(undefined)).toBe('');
    });
});

describe('fmtMult', () => {
    it('faixas', () => {
        expect(fmtMult(1.5)).toBe('1,5');
        expect(fmtMult(34731510)).toContain('mi');
        expect(fmtMult(3e9)).toContain('bi');
        expect(fmtMult(3e12)).toContain('tri');
        expect(fmtMult(1.2e18)).toContain('10^18');
        expect(fmtMult(1.2e18)).toBe('1,2×10^18');
        expect(fmtMult(0)).toBe('0');
    });
    it('não numéricos viram travessão', () => {
        for (const v of [NaN, Infinity, 'abc', undefined]) expect(fmtMult(v)).toBe('—');
    });
});
