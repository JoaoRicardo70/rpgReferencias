import { describe, it, expect } from 'vitest';
import { criarFusao, definirFusaoPerfeita, definirValorImperfeita, atualizarFusao, fusaoParaCopia, lerFusao } from './fusao.js';
import { multiplicadoresDaFusao, valorManualValido, lerManuais, efeitosDaFusao } from './fusaoConta.js';
import { getPoderDiretoMultiplier } from './poder.js';
import { ligarPoderNoRascunho } from './custoPorTurno.js';
import { prepararItemEnsinado } from './ensinar.js';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from './vitals.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const ef = (propriedade, valor, extra = {}) => ({ atributo: 'poder_direto', propriedade, valor: String(valor), ...extra });
const poder = (id, nome, efeitos, extra = {}) => ({ id, nome, categoria: 'forma', ativa: false, efeitos, efeitosPassivos: [], ...extra });
const vital = () => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: 100 });
const fichaCom = (poderes) => ({
    poderes, forca: { base: 1000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    vida: vital(), mana: vital(), aura: vital(), chakra: vital(), corpo: vital(), combate: {}, iniciativa: 0,
});
const fundir = (f, ids = [1, 2], nome = 'Mergulho Duplo', agora = 900) => criarFusao(f, { ids: ids.map(String), nome, agora });
const achar = (f, id = 900) => f.poderes.find(p => p.id === id);
const multCom = (f, ids = [900]) => {
    const c = clone(f);
    c.poderes.forEach(p => { p.ativa = ids.includes(p.id); });
    return getPoderDiretoMultiplier(c);
};
const montar = (a = [ef('mformas', 50)], b = [ef('mformas', 50)], extras = []) => {
    const f = fichaCom([poder(1, 'Espírito do Vento', a), poder(2, 'Espírito do Gelo', b), ...extras]);
    expect(fundir(f).ok).toBe(true);
    return f;
};
const chave = (f, i = 0) => multiplicadoresDaFusao(achar(f))[i].chave;
const por = (f, valor, i = 0, id = 900) => definirValorImperfeita(f, id, multiplicadoresDaFusao(achar(f, id))[i].chave, valor);

// O que o Realtime Database devolve: sem null nem coleções vazias, chaves em ordem alfabética.
const firebase = (v) => {
    if (v === null || v === undefined) return undefined;
    if (typeof v !== 'object') return v;
    if (Array.isArray(v)) {
        const a = v.map(firebase).filter(x => x !== undefined);
        return a.length ? a : undefined;
    }
    const o = {};
    Object.keys(v).sort().forEach((k) => { const x = firebase(v[k]); if (x !== undefined) o[k] = x; });
    return Object.keys(o).length ? o : undefined;
};

describe('valor manual na Imperfeita', () => {
    it('substitui a soma; a Perfeita continua 2500; voltar recupera o manual; origens e efeitos intactos', () => {
        const f = montar();
        const efeitos = clone(achar(f).efeitos);
        const origens = clone(f.poderes.slice(0, 2));
        expect(multiplicadoresDaFusao(achar(f))).toEqual([expect.objectContaining({ automatico: 100, manual: null })]);
        expect(por(f, 300)).toBe(true);
        expect(multCom(f)).toBe(300);
        expect(multiplicadoresDaFusao(achar(f))[0]).toMatchObject({ automatico: 100, manual: '300' });
        expect(definirFusaoPerfeita(f, 900, true)).toBe(true);
        expect(multCom(f)).toBe(2500);
        expect(achar(f).fusao.manuais).toHaveLength(1);
        expect(definirFusaoPerfeita(f, 900, false)).toBe(true);
        expect(multCom(f)).toBe(300);
        expect(achar(f).efeitos).toEqual(efeitos);
        expect(f.poderes.slice(0, 2)).toEqual(origens);
    });

    it.each([['vazio', ''], ['espaços', '   '], ['null', null], ['undefined', undefined]])('%s volta à soma e remove a chave manuais', (_n, v) => {
        const f = montar();
        por(f, 300);
        expect(por(f, v)).toBe(true);
        expect(achar(f).fusao).not.toHaveProperty('manuais');
        expect(multCom(f)).toBe(100);
        expect(por(f, v)).toBe(false);
    });

    it.each([0, '0', 0.5, '0,5', '0.999', -3, 'abc', '10x', Infinity, 'Infinity', NaN, '1,2,3', {}])('recusa %s sem mudar nada', (v) => {
        const f = montar();
        por(f, 300);
        const antes = clone(f);
        expect(valorManualValido(v)).toBeNull();
        expect(por(f, v)).toBe(false);
        expect(f).toEqual(antes);
    });

    it.each([['1', 1], ['2,5', 2.5], [' 300 ', 300], ['300,0', 300], [6500, 6500]])('aceita %s', (entrada, n) => {
        const f = montar();
        expect(por(f, entrada)).toBe(true);
        expect(achar(f).fusao.manuais[0].valor).toBe(String(n));
        expect(multCom(f)).toBe(n);
    });

    it('mesmo valor escrito de outro jeito não conta como mudança', () => {
        const f = montar();
        por(f, '300');
        expect(por(f, '300,0')).toBe(false);
        expect(por(f, 300)).toBe(false);
    });

    it('item comum, id inexistente e chave vazia devolvem false', () => {
        const f = montar();
        expect(definirValorImperfeita(f, 1, chave(f), 300)).toBe(false);
        expect(definirValorImperfeita(f, 555, chave(f), 300)).toBe(false);
        expect(definirValorImperfeita(f, 900, '', 300)).toBe(false);
    });

    it('dois multiplicadores diferentes têm valores próprios', () => {
        const par = () => [ef('mformas', 50), ef('mabs', 3)];
        const f = montar(par(), par());
        expect(multiplicadoresDaFusao(achar(f)).map(m => m.automatico)).toEqual([100, 6]);
        por(f, 300, 0);
        expect(multCom(f)).toBe(1800);
        por(f, 10, 1);
        expect(multCom(f)).toBe(3000);
        por(f, '', 0);
        expect(multCom(f)).toBe(1000);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(22500);
    });

    it('efeito à mão sem origem não é afetado (nem entra na lista)', () => {
        const f = montar();
        achar(f).efeitos.push(ef('mformas', 7, { nome: 'À mão' }), ef('mabs', 2));
        expect(multiplicadoresDaFusao(achar(f))).toHaveLength(1);
        por(f, 300);
        expect(multCom(f)).toBe(614);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(5014);
    });

    it('multiplicador que só uma origem tem não ganha campo', () => {
        const f = montar([ef('mformas', 50)], [ef('mabs', 3)]);
        expect(multiplicadoresDaFusao(achar(f))).toEqual([]);
    });

    it('Refazer mantém o manual e usa a soma nova como automática', () => {
        const f = montar();
        por(f, 300);
        f.poderes[0].efeitos[0].valor = '80';
        expect(atualizarFusao(f, 900)).toBe(true);
        expect(multiplicadoresDaFusao(achar(f))[0]).toMatchObject({ automatico: 130, manual: '300' });
        expect(multCom(f)).toBe(300);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(4000);
    });

    it('cópia (fusaoParaCopia e Ensinar) mantém o manual e vai Imperfeita', () => {
        const f = montar();
        por(f, 300);
        definirFusaoPerfeita(f, 900, true);
        const c = fusaoParaCopia(clone(achar(f)));
        expect(c.fusao.perfeita).toBe(false);
        expect(c.fusao.manuais).toEqual(achar(f).fusao.manuais);
        const ensinado = prepararItemEnsinado(achar(f));
        expect(multCom(fichaCom([{ ...ensinado, id: 900 }]))).toBe(300);
    });

    it.each([false, true])('Fusão de Fusão (perfeita=%s): a de dentro entra com a soma, sem o manual', (liberada) => {
        const f = montar([ef('mformas', 50)], [ef('mformas', 50)], [poder(3, 'Terceiro', [ef('mformas', 5)])]);
        por(f, 300);
        if (liberada) definirFusaoPerfeita(f, 900, true);
        expect(fundir(f, [900, 3], 'Maior', 950).ok).toBe(true);
        expect(achar(f, 950).efeitos.map(e => e.valor)).toEqual(['50', '50', '5']);
        expect(achar(f, 950).fusao).not.toHaveProperty('manuais');
        expect(multCom(f, [950])).toBe(105);
        definirFusaoPerfeita(f, 950, true);
        expect(multCom(f, [950])).toBe(500); // (50 + 50) x 5
    });

    it.each([['2.500', 2500], ['1.000.000', 1000000], ['1.000,5', 1000.5], ['2.5', 2.5], ['2,125', 2.125]])('"%s" é lido como %s', (texto, n) => {
        const f = montar();
        expect(por(f, texto)).toBe(true);
        expect(multCom(f)).toBe(n);
    });

    it('marco de Estágio com efeitos próprios: o manual vale só antes dele', () => {
        const f = montar();
        por(f, 300);
        const doMarco = [ef('mformas', 500, { origemFusao: 1 }), ef('mformas', 600, { origemFusao: 2 })];
        Object.assign(achar(f), { estagios: { habilitado: true, maximo: 5, crescimento: 0, marcos: [{ estagio: 3, efeitos: doMarco }] }, estagioAtual: 2 });
        expect(multCom(f)).toBe(300);
        achar(f).estagioAtual = 3;
        expect(multCom(f)).toBe(1100);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(300000);
    });

    it('Estágios: o manual cresce junto (450); a Perfeita cresce do 2500', () => {
        const f = montar();
        por(f, 300);
        Object.assign(achar(f), { estagios: { habilitado: true, maximo: 5, crescimento: 50 }, estagioAtual: 2 });
        expect(multCom(f)).toBe(450);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(3750);
    });
});

describe('Firebase e memória', () => {
    it('ida e volta: null e coleções vazias somem e o manual continua achando o efeito', () => {
        const sujo = { quando: null, alvo: '', extra: [], obj: {} };
        const f = montar([ef('mformas', 50, sujo)], [ef('mformas', 50)]);
        por(f, 300);
        const volta = firebase(f);
        expect(multiplicadoresDaFusao(achar(volta))[0].manual).toBe('300');
        expect(multCom(volta)).toBe(300);
    });

    it('manuais como objeto: lido, editado e apagado', () => {
        const f = montar();
        por(f, 300);
        const volta = firebase(f);
        achar(volta).fusao.manuais = { 0: achar(volta).fusao.manuais[0] };
        expect(multCom(volta)).toBe(300);
        expect(lerFusao(achar(volta)).manuais).toHaveLength(1);
        expect(por(volta, 400)).toBe(true);
        expect(Array.isArray(achar(volta).fusao.manuais)).toBe(true);
        expect(multCom(volta)).toBe(400);
    });

    it('lerManuais ignora lixo', () => {
        for (const m of [undefined, null, 'x', 5, [null, {}, { chave: 1, valor: '3' }, { chave: 'a', valor: '0' }]]) expect(lerManuais({ manuais: m })).toEqual([]);
        expect(lerManuais({ manuais: [{ chave: 'a', valor: '2,5', x: 1 }] })).toEqual([{ chave: 'a', valor: '2.5' }]);
    });

    it('listas congeladas guardam a conta e refazem quando manuais muda', () => {
        const f = montar();
        por(f, 300);
        const lista = Object.freeze(clone(achar(f).efeitos));
        const fus = (valor) => ({ fusao: { perfeita: false, manuais: Object.freeze([{ chave: chave(f), valor }]) } });
        const a = fus('300');
        const r = efeitosDaFusao(lista, a);
        expect(efeitosDaFusao(lista, a)).toBe(r);
        expect(r.map(e => e.valor)).toEqual(['300']);
        expect(efeitosDaFusao(lista, fus('400')).map(e => e.valor)).toEqual(['400']);
        expect(efeitosDaFusao(lista, a).map(e => e.valor)).toEqual(['300']);
        expect(efeitosDaFusao(lista, { fusao: { perfeita: true } }).map(e => e.valor)).toEqual(['2500']);
        expect(efeitosDaFusao(lista, { fusao: { perfeita: false } })).toBe(lista);
    });

    it('listas não congeladas não usam memória velha', () => {
        const f = montar();
        por(f, 300);
        const p = achar(f);
        expect(efeitosDaFusao(p.efeitos, p).map(e => e.valor)).toEqual(['300']);
        p.fusao.manuais[0].valor = '500';
        expect(efeitosDaFusao(p.efeitos, p).map(e => e.valor)).toEqual(['500']);
        p.fusao.manuais = [];
        expect(efeitosDaFusao(p.efeitos, p)).toBe(p.efeitos);
    });
});

describe('Vida e Energias com a Fusão ligada', () => {
    const montarVitais = () => {
        const efs = (v) => ['mana', 'vida'].map(atributo => ({ atributo, propriedade: 'mformas', valor: String(v) }));
        const f = montar(efs(2), efs(3));
        ligarPoderNoRascunho(f, 900);
        return f;
    };
    const todos = (f, v) => multiplicadoresDaFusao(achar(f)).forEach((_m, i) => por(f, v, i));

    it('mudar o manual não gasta o atual', () => {
        const f = montarVitais();
        f.mana.atual = 1000;
        f.vida.atual = 50;
        todos(f, 300);
        expect([f.mana.atual, f.vida.atual]).toEqual([1000, 50]);
        todos(f, '');
        expect([f.mana.atual, f.vida.atual]).toEqual([1000, 50]);
    });

    // Multiplicador de Poder (a Fusão é um) não multiplica mais a Vida/Energias: a proporção do corte é testada com um Pacto.
    it('baixar o teto corta o atual na mesma proporção do multiplicador', () => {
        const efs = ['mana', 'vida'].map(atributo => ({ atributo, propriedade: 'mformas', valor: '300' }));
        const f = { ...fichaCom([]), seresSelados: [{ id: 's', nome: 'Pacto', ativo: true, efeitos: efs, efeitosPassivos: [] }] };
        const mudar = (v) => {
            const antes = capturarMaximosAtuais(f);
            f.seresSelados[0].efeitos.forEach(e => { e.valor = String(v); });
            rescalarVitaisProporcional(f, antes);
        };
        f.mana.atual = 1e30;
        mudar(30);
        const em30 = f.mana.atual;
        f.mana.atual = 1e30;
        mudar(3);
        expect(em30).toBeLessThan(1e30);
        expect(em30 / f.mana.atual).toBeCloseTo(10, 3); // teto x30 / teto x3
    });

    it('o manual da Fusão não muda o teto da mana: o multiplicador de Poder não mexe nos vitais', () => {
        const f = montarVitais();
        todos(f, 300);
        f.mana.atual = 1e30;
        todos(f, 30);
        const em30 = f.mana.atual;
        f.mana.atual = 1e30;
        todos(f, 3);
        expect(em30).toBeLessThan(1e30);
        expect(f.mana.atual).toBe(em30);
    });
});

describe('Forma separada somando com a Fusão (getPoderDiretoMultiplier)', () => {
    it.each([[50, 2550], [100, 2600], [400, 2900], [4000, 6500]])('Forma x%i + Perfeita = x%i; com Imperfeita manual 300 = +300', (valor, total) => {
        const f = montar([ef('mformas', 50)], [ef('mformas', 50)], [poder(3, 'Armadura de Raio', [ef('mformas', valor)])]);
        por(f, 300);
        ligarPoderNoRascunho(f, 900);
        ligarPoderNoRascunho(f, 3);
        expect(achar(f).ativa && achar(f, 3).ativa).toBe(true);
        expect(getPoderDiretoMultiplier(f)).toBe(300 + valor);
        definirFusaoPerfeita(f, 900, true);
        expect(getPoderDiretoMultiplier(f)).toBe(total);
    });
});

// ⚡ Valor posto à mão antes da regra do Poder direto: a chave guardada usava o atributo do Status (ex.: todos_status).
describe('valor à mão salvo na chave antiga (multiplicador de Status)', () => {
    const st = (propriedade, valor) => ({ atributo: 'todos_status', propriedade, valor: String(valor) });
    const comManualAntigo = () => {
        const f = montar([st('mformas', 50)], [st('mformas', 50)]);
        const m = multiplicadoresDaFusao(achar(f))[0];
        expect(m.chaveAntiga).not.toBe(m.chave);
        achar(f).fusao = { ...achar(f).fusao, manuais: [{ chave: m.chaveAntiga, valor: '7' }] };
        return { f, m };
    };

    it('continua valendo: a tela mostra 7 e o Poder direto usa x7 (soma automática seria 100)', () => {
        const { f } = comManualAntigo();
        expect(multiplicadoresDaFusao(achar(f))[0].manual).toBe('7');
        expect(multCom(f)).toBe(7);
    });

    it('voltar para automático tira a chave antiga, e a soma volta a x100', () => {
        const { f, m } = comManualAntigo();
        expect(definirValorImperfeita(f, 900, m.chave, '', m.chaveAntiga)).toBe(true);
        expect(lerManuais(achar(f).fusao)).toEqual([]);
        expect(multCom(f)).toBe(100);
    });

    it('gravar um valor novo troca o antigo, e removê-lo depois não traz o antigo de volta', () => {
        const { f, m } = comManualAntigo();
        expect(definirValorImperfeita(f, 900, m.chave, 300, m.chaveAntiga)).toBe(true);
        expect(lerManuais(achar(f).fusao)).toEqual([{ chave: m.chave, valor: '300' }]);
        expect(definirValorImperfeita(f, 900, m.chave, '', m.chaveAntiga)).toBe(true);
        expect(multCom(f)).toBe(100);
    });
});
