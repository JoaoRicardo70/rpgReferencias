import { describe, it, expect } from 'vitest';
import {
    ATRIBUTOS_QUE_VIRAM_PODER, PROPRIEDADES_MULTIPLICADOR, viraPoderDireto, semMultiplicadoresDePoder,
    entradasDePoderDireto, fatorDePoderDireto, converterListaParaPoderDireto,
} from './multiplicadorComoPoder.js';
import { getPoderDiretoMultiplier } from './poder.js';
import { getBuffs } from './attributes.js';
import { preencherEA, EA_LV20 } from './relicarioEA.js';
import { armaTemTerceiroEstagio } from './acessoArmaEspiritual.js';
import { PACOTES_PODERES, poderesDoPacote } from './pacotesPoderes.js';
import natsuPoderes from './pacotes/natsuPoderes.json';

const ef = (atributo, propriedade, valor, extra = {}) => ({ atributo, propriedade, valor, ...extra });
const pd = (propriedade, valor, extra = {}) => ef('poder_direto', propriedade, valor, extra);
const poder = (efeitos, extra = {}) => ({ id: 'p', nome: 'P', ativa: true, efeitos, efeitosPassivos: [], ...extra });
const fichaDe = (efeitos, extra = {}) => ({ poderes: [poder(efeitos)], inventario: [], seresSelados: [], ...extra });

describe('viraPoderDireto', () => {
    it.each(ATRIBUTOS_QUE_VIRAM_PODER)('%s com cada propriedade de multiplicador vira', (a) => {
        PROPRIEDADES_MULTIPLICADOR.forEach(p => expect(viraPoderDireto(ef(a, p, 2))).toBe(true));
        expect(viraPoderDireto(ef(a, 'base', 2))).toBe(false);
    });
    it('ignora caixa e espaços (energiaEsp, " MGERAL ")', () => expect(viraPoderDireto(ef('energiaEsp', ' MGERAL ', 2))).toBe(true));
    it('mult_critico, acerto, poder_direto e lixo não viram', () => {
        [ef('mult_critico', 'base', 3), ef('acerto', 'mgeral', 3), pd('mgeral', 3), null, undefined, 'x', 5, {}]
            .forEach(e => expect(viraPoderDireto(e)).toBe(false));
    });
    it('semMultiplicadoresDePoder devolve a mesma lista quando não há nada a tirar, e não muta', () => {
        const limpa = [ef('forca', 'base', 1), pd('mgeral', 2)];
        expect(semMultiplicadoresDePoder(limpa)).toBe(limpa);
        const suja = [...limpa, ef('forca', 'mgeral', 3)];
        expect(semMultiplicadoresDePoder(suja)).toEqual(limpa);
        expect(suja).toHaveLength(3);
        expect(semMultiplicadoresDePoder(undefined)).toBeUndefined();
    });
});

describe('entradasDePoderDireto / fatorDePoderDireto', () => {
    it('vazio ou não lista = x1', () => {
        [[], undefined, null, 'x'].forEach(v => expect(fatorDePoderDireto(v)).toBe(1));
    });
    it('só o maior multiplicador de Status do mesmo tipo', () => {
        expect(fatorDePoderDireto([ef('forca', 'mgeral', 10), ef('destreza', 'mgeral', 30), ef('vida', 'mgeral', 20)])).toBe(30);
    });
    it('comparado com o Poder direto que já havia: x40 x Status x50 = x50; empate fica com o direto', () => {
        expect(fatorDePoderDireto([pd('mabs', 40), ef('todos_status', 'mabs', 50)])).toBe(50);
        expect(entradasDePoderDireto([pd('mabs', 50), ef('forca', 'mabs', 50)])).toEqual([expect.objectContaining({ convertido: false })]);
        expect(fatorDePoderDireto([pd('mabs', 30), pd('mabs', 30), ef('forca', 'mabs', 50)])).toBe(60);
    });
    it('tipos diferentes não se comparam: cada um tem o seu maior', () => {
        expect(entradasDePoderDireto([ef('forca', 'mgeral', 2), ef('vida', 'mabs', 3), ef('mana', 'mabs', 1.5)]).map(x => [x.propriedade, x.valor])).toEqual([['mgeral', 2], ['mabs', 3]]);
    });
    it('bônus abaixo de 1: 0,5 = x1,5 perde para x2 direto e ganha de x1,2 direto', () => {
        expect(fatorDePoderDireto([pd('mgeral', 2), ef('forca', 'mgeral', 0.5)])).toBe(2);
        expect(fatorDePoderDireto([pd('mgeral', 1.2), ef('forca', 'mgeral', 0.5)])).toBe(1.5);
        expect(fatorDePoderDireto([ef('forca', 'mgeral', 0.5), ef('destreza', 'mgeral', 0.2)])).toBe(1.5);
    });
    it('negativos: sozinho fica (-2 = x-1); com direto positivo some; entre dois convertidos fica o menos ruim', () => {
        expect(fatorDePoderDireto([ef('forca', 'mgeral', -2)])).toBe(-1);
        expect(fatorDePoderDireto([pd('mgeral', 3), ef('forca', 'mgeral', -2)])).toBe(3);
        expect(fatorDePoderDireto([ef('forca', 'mgeral', -0.5), ef('vida', 'mgeral', -2)])).toBe(0.5);
    });
    it('munico: compara o maior convertido com o produto dos diretos; zero e negativo são ignorados', () => {
        expect(fatorDePoderDireto([pd('munico', 2), pd('munico', 3), ef('forca', 'munico', 5)])).toBe(6);
        expect(fatorDePoderDireto([pd('munico', 2), ef('forca', 'munico', 5)])).toBe(5);
        expect(fatorDePoderDireto([ef('forca', 'munico', 0), ef('vida', 'munico', -3)])).toBe(1);
        expect(fatorDePoderDireto([ef('forca', 'munico', 0.5)])).toBe(0.5);
    });
    it('valor inválido é ignorado', () => expect(fatorDePoderDireto([ef('forca', 'mgeral', 'abc'), pd('mgeral', 4)])).toBe(4));
    it('origens de Fusão: o maior dentro de cada uma; entre elas soma (Único multiplica)', () => {
        const o = (n) => ({ origemFusao: n });
        expect(fatorDePoderDireto([pd('mgeral', 40, o(1)), ef('forca', 'mgeral', 50, o(1)), ef('vida', 'mgeral', 10, o(2))])).toBe(60);
        expect(fatorDePoderDireto([ef('forca', 'munico', 2, o(1)), ef('vida', 'munico', 1.5, o(1)), ef('forca', 'munico', 3, o(2))])).toBe(6);
    });
});

describe('converterListaParaPoderDireto', () => {
    it('sem multiplicador de Status devolve a mesma lista', () => {
        const l = [pd('mgeral', 2), ef('forca', 'base', 1)];
        expect(converterListaParaPoderDireto(l)).toBe(l);
        expect(converterListaParaPoderDireto(undefined)).toBeUndefined();
    });
    it('junta os nomes em "X, Y → Poder", fica o maior, mantém o resto e não muta', () => {
        const l = [ef('forca', 'mgeral', 10, { nome: 'X' }), ef('destreza', 'mgeral', 30, { nome: 'Y' }), ef('acerto', 'base', 5, { nome: 'Z' })];
        const copia = structuredClone(l);
        expect(converterListaParaPoderDireto(l)).toEqual([pd('mgeral', 30, { nome: 'X, Y → Poder' }), l[2]]);
        expect(l).toEqual(copia);
    });
    it('Poder direto que vence fica como o próprio efeito; o convertido some', () => {
        const direto = pd('mabs', 60, { nome: 'D' });
        const r = converterListaParaPoderDireto([direto, ef('forca', 'mabs', 50, { nome: 'F' })]);
        expect(r).toHaveLength(1);
        expect(r[0]).toBe(direto);
    });
    it('nome longo é cortado em 80 e sem nome fica sem sufixo', () => {
        expect(converterListaParaPoderDireto([ef('forca', 'mgeral', 2, { nome: 'a'.repeat(100) })])[0].nome).toHaveLength(80);
        expect(converterListaParaPoderDireto([ef('forca', 'mgeral', 2)])[0].nome).toBe('');
    });
    it('é idempotente e o Poder direto não muda', () => {
        const l = [pd('mgeral', 40), ef('forca', 'mgeral', 50), ef('vida', 'mabs', 3)];
        const uma = converterListaParaPoderDireto(l);
        expect(converterListaParaPoderDireto(uma)).toBe(uma);
        expect(getPoderDiretoMultiplier(fichaDe(uma))).toBe(getPoderDiretoMultiplier(fichaDe(l)));
    });
    it('Fusão: duas origens com o mesmo nome e valor continuam somando depois de converter', () => {
        const l = [ef('forca', 'mgeral', 10, { nome: 'A', origemFusao: 1 }), ef('forca', 'mgeral', 10, { nome: 'A', origemFusao: 2 })];
        expect(fatorDePoderDireto(l)).toBe(20);
        expect(fatorDePoderDireto(converterListaParaPoderDireto(l))).toBe(20);
    });
    it('"quando": converter não perde o multiplicador que vale sempre por causa de um condicional maior', () => {
        const l = [ef('forca', 'mgeral', 10), ef('vida', 'mgeral', 50, { quando: 'vida_abaixo:30' })];
        const antes = getPoderDiretoMultiplier(fichaDe(l));
        expect(antes).toBe(10);
        expect(getPoderDiretoMultiplier(fichaDe(converterListaParaPoderDireto(l)))).toBe(antes);
    });
});

describe('motor: Poder direto e getBuffs', () => {
    it('o multiplicador sai do getBuffs e o bônus fixo continua', () => {
        const f = fichaDe([ef('forca', 'mgeral', 10), ef('forca', 'base', 7)]);
        const semNada = getBuffs(fichaDe([]), 'forca');
        const b = getBuffs(f, 'forca');
        expect(b.mgeral).toBe(semNada.mgeral);
        expect(b.base).toBe(semNada.base + 7);
        expect(getPoderDiretoMultiplier(f)).toBe(10);
    });
    it('cada Poder escolhe o seu maior e os Poderes somam no mesmo tipo', () => {
        const f = { poderes: [poder([ef('forca', 'mgeral', 10), ef('vida', 'mgeral', 4)]), poder([ef('mana', 'mgeral', 5)], { id: 'q' })] };
        expect(getPoderDiretoMultiplier(f)).toBe(15);
    });
    it('passivo vale com o Poder desligado; ativo não', () => {
        const f = { poderes: [poder([ef('forca', 'mgeral', 100)], { ativa: false, efeitosPassivos: [ef('vida', 'mgeral', 3)] })] };
        expect(getPoderDiretoMultiplier(f)).toBe(3);
    });
    it('"quando" é filtrado antes de escolher o maior', () => {
        expect(getPoderDiretoMultiplier(fichaDe([ef('forca', 'mgeral', 10), ef('vida', 'mgeral', 50, { quando: 'vida_abaixo:30' })]))).toBe(10);
    });
    it('fontes identifica o alvo convertido', () => {
        const fontes = [];
        getPoderDiretoMultiplier(fichaDe([ef('todos_status', 'mabs', 5)]), fontes);
        expect(fontes).toEqual([{ nome: 'Poder: P (Status → Poder)', propriedade: 'mabs', valor: 5 }]);
    });
    it('Poder anulado não conta (nem Poder direto nem convertido); o outro continua', () => {
        const f = {
            poderes: [poder([ef('forca', 'mgeral', 10), pd('mabs', 3)]), poder([pd('munico', 2)], { id: 'q' })],
            anulacoes: [{ id: 'a', ref: { campo: 'poderes', id: 'p', nome: 'P' } }],
        };
        expect(getPoderDiretoMultiplier(f)).toBe(2);
        delete f.anulacoes;
        expect(getPoderDiretoMultiplier(f)).toBe(60);
    });
});

describe('Relíquia em uso no Poder direto (EA)', () => {
    const blocos = () => structuredClone(EA_LV20.efeitosEstados);
    const arma = (extra = {}) => ({ armaEspiritual: { nome: 'EA', acessoArma: true, efeitosEstados: blocos(), ...extra } });
    const nobre = (extra = {}) => ({ fantasmaNobre: { nome: 'EA', acesso: true, equipada: true, efeitosEstados: blocos(), ...extra } });

    it.each([['base', 10], ['verdadeira', 20]])('Arma Espiritual %s = x%i', (estadoAtivo, x) => {
        expect(getPoderDiretoMultiplier(arma({ estadoAtivo }))).toBe(x);
    });
    it('Fantasma Nobre no 3º estágio = x40; sem o selo do 3º estágio cai para x20', () => {
        expect(getPoderDiretoMultiplier(nobre({ estadoAtivo: 'fantasma', acessoFantasma: true }))).toBe(40);
        expect(getPoderDiretoMultiplier(nobre({ estadoAtivo: 'fantasma' }))).toBe(20);
    });
    it('desequipada ou sem acesso = x1', () => {
        expect(getPoderDiretoMultiplier(arma({ equipada: false }))).toBe(1);
        expect(getPoderDiretoMultiplier(arma({ acessoArma: false }))).toBe(1);
        expect(getPoderDiretoMultiplier(nobre({ equipada: false }))).toBe(1);
        expect(getPoderDiretoMultiplier(nobre({ acesso: false }))).toBe(1);
    });
    it('só a relíquia em uso conta, nunca as duas', () => {
        expect(getPoderDiretoMultiplier({ ...arma(), ...nobre({ estadoAtivo: 'verdadeira' }) })).toBe(20);
    });
    it('soma no grupo com o Poder direto de um Poder (mgeral 10 + 5)', () => {
        expect(getPoderDiretoMultiplier({ ...arma(), poderes: [poder([pd('mgeral', 5)])] })).toBe(15);
    });
    it('preencherEA numa relíquia vazia dá x10 na Base sem repetir o mesmo objeto do pacote', () => {
        const f = { armaEspiritual: { nome: 'EA', acessoArma: true } };
        preencherEA(f.armaEspiritual);
        expect(getPoderDiretoMultiplier(f)).toBe(10);
        f.armaEspiritual.efeitosEstados.base.efeitos[0].valor = 99;
        expect(EA_LV20.efeitosEstados.base.efeitos[0].valor).toBe(10);
    });
    it('preencherEA na Arma Espiritual não passa a tratá-la como guardando o 3º estágio', () => {
        const r = { nome: 'EA', acessoArma: true };
        expect(armaTemTerceiroEstagio(r)).toBe(false);
        preencherEA(r);
        expect(armaTemTerceiroEstagio(r)).toBe(false);
    });
});

describe('pacote natsuPoderes convertido', () => {
    const efeitosDe = (o, saida = []) => {
        if (Array.isArray(o)) o.forEach(x => efeitosDe(x, saida));
        else if (o && typeof o === 'object') {
            if (typeof o.atributo === 'string' && typeof o.propriedade === 'string') saida.push(o);
            Object.values(o).forEach(v => efeitosDe(v, saida));
        }
        return saida;
    };
    const conferir = (dados) => {
        const todos = efeitosDe(dados);
        expect(todos.length).toBeGreaterThan(0);
        expect(todos.filter(viraPoderDireto)).toEqual([]);
        expect(todos.filter(e => /^m/.test(e.propriedade.toLowerCase()) && e.atributo !== 'poder_direto' && PROPRIEDADES_MULTIPLICADOR.includes(e.propriedade.toLowerCase()))).toEqual([]);
    };
    it('o JSON não tem multiplicador fora de poder_direto', () => conferir(natsuPoderes));
    it('os poderes já importados também não', () => PACOTES_PODERES.forEach(p => conferir(poderesDoPacote(p))));
    it('a importação não perde nenhum multiplicador de Poder direto', () => {
        const mults = (l) => efeitosDe(l).filter(e => e.atributo === 'poder_direto').map(e => `${e.propriedade}:${Number(e.valor)}`).sort();
        const importados = PACOTES_PODERES.flatMap(p => poderesDoPacote(p));
        expect(mults(importados)).toEqual(mults(natsuPoderes.poderes));
    });
});
