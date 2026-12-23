import { describe, it, expect } from 'vitest';
import {
    filhasDoPoder, habilidadeDaFilha, casarHabilidadesDaEdicao, planejarFilhas, linhasDasFilhas,
    aplicarEdicaoNaLista, temMudancaNasFilhas,
} from './edicaoFilhas.js';
import { normalizarHabilidadesInternas, normalizarProposta } from './sextaFeiraCriacao.js';
import { separarHabilidadesDoPoder } from './migrarHabilidadesDoPoder.js';
import { aplicarMudancas } from './edicaoSexta.js';

const CUSTO = { modo: 'fixo', valor: 50, energia: 'chakra' };
function montarFicha() {
    const { objeto } = normalizarProposta('poder', {
        nome: 'Sharingan', categoria: 'ocular', descricao: 'olho',
        habilidades: [
            { nome: 'Genjutsu', tipo: 'acao', descricao: 'ilusão', dano: { valor: '2d10' }, custo: CUSTO, usosMax: 2, recargaTurnos: 3 },
            { nome: 'Ver Fraquezas', tipo: 'bonus', descricao: 'vê', efeitoMesa: 'mostra a vida' },
            { nome: 'Visão de Fluxo', tipo: 'passiva', descricao: 'fluxo' },
        ],
    });
    return { poderes: separarHabilidadesDoPoder({ ...objeto, id: 1 }) };
}
const poder = (f) => f.poderes[0];
const filha = (f, n) => f.poderes.find(p => p.nome === n);
const planejar = (f, brutas, remover = [], avisos = []) => {
    const pares = casarHabilidadesDaEdicao(f, poder(f), brutas, avisos).map(({ filhaId, bruto, enviados }) => ({ filhaId, enviados, hab: normalizarHabilidadesInternas([bruto], avisos)[0] }));
    return planejarFilhas(f, poder(f), pares, remover, avisos);
};

describe('filhasDoPoder', () => {
    it('devolve só os itens que nascem do poder', () => {
        const f = montarFicha();
        expect(filhasDoPoder(f, 1).map(x => x.nome)).toEqual(['Genjutsu', 'Ver Fraquezas', 'Visão de Fluxo']);
    });
    it('aceita lista como objeto, id string; vazio para entradas inválidas', () => {
        const f = montarFicha();
        expect(filhasDoPoder({ poderes: { ...f.poderes } }, '1')).toHaveLength(3);
        expect(filhasDoPoder(f, undefined)).toEqual([]);
        expect(filhasDoPoder(null, 1)).toEqual([]);
        expect(filhasDoPoder({ poderes: [{ id: 1, nasceDe: { tipo: 'poder', id: 1 } }] }, 1)).toEqual([]);
    });
});

describe('habilidadeDaFilha', () => {
    it('custoPorTurno como objeto único sobrevive como custo', () => {
        const f = montarFicha();
        const g = { ...filha(f, 'Genjutsu'), custoPorTurno: CUSTO };
        expect(habilidadeDaFilha(g, 1).custo).toEqual(CUSTO);
    });
    it('lista de um custo vira objeto; vários continuam lista', () => {
        const f = montarFicha();
        const g = filha(f, 'Genjutsu');
        expect(habilidadeDaFilha(g, 1).custo).toMatchObject({ valor: 50 });
        const dois = [CUSTO, { modo: 'fixo', valor: 5, energia: 'mana' }];
        expect(habilidadeDaFilha({ ...g, custoPorTurno: dois }, 1).custo).toEqual(dois);
    });
    it('passiva, semPoderLigado e item nulo', () => {
        const f = montarFicha();
        expect(habilidadeDaFilha(filha(f, 'Visão de Fluxo'), 1).tipo).toBe('passiva');
        expect(habilidadeDaFilha({ ...filha(f, 'Genjutsu'), requisitos: [] }, 1).semPoderLigado).toBe(true);
        expect(habilidadeDaFilha(filha(f, 'Genjutsu'), 1).semPoderLigado).toBeUndefined();
        expect(habilidadeDaFilha(null, 1)).toBeNull();
    });
});

describe('casarHabilidadesDaEdicao', () => {
    it('casa por nome (sem acento/caixa) e por nomeAtual', () => {
        const f = montarFicha();
        const r = casarHabilidadesDaEdicao(f, poder(f), [{ nome: 'genjutsu' }, { nomeAtual: 'visao de fluxo', nome: 'Fluxo' }]);
        expect(r[0].filhaId).toBe(filha(f, 'Genjutsu').id);
        expect(r[1].filhaId).toBe(filha(f, 'Visão de Fluxo').id);
        expect(r[1].bruto.nome).toBe('Fluxo');
        expect(r[1].bruto.nomeAtual).toBeUndefined();
        expect(r[1].enviados).toEqual(['nome']);
    });
    it('nomeAtual desconhecido gera aviso e entra como nova', () => {
        const f = montarFicha();
        const avisos = [];
        const r = casarHabilidadesDaEdicao(f, poder(f), [{ nomeAtual: 'Não existe', nome: 'Genjutsu' }], avisos);
        expect(r[0].filhaId).toBeNull();
        expect(avisos.join()).toMatch(/entra como nova/);
    });
    it('sem nome é ignorada; lista inválida vira vazio', () => {
        const f = montarFicha();
        expect(casarHabilidadesDaEdicao(f, poder(f), [{ descricao: 'x' }, null])).toEqual([]);
        expect(casarHabilidadesDaEdicao(f, poder(f), 'x')).toEqual([]);
    });
});

describe('planejarFilhas', () => {
    const variantes = {
        'custo em lista': (g) => g,
        'custo como objeto único': (g) => ({ ...g, custoPorTurno: CUSTO }),
        'requisitos [outro, pai]': (g) => ({ ...g, requisitos: [{ tipo: 'nivel', valor: 5 }, ...g.requisitos] }),
    };
    Object.entries(variantes).forEach(([rotulo, mudar]) => {
        it(`editar só a descrição muda só descricao (${rotulo})`, () => {
            const f = montarFicha();
            const i = f.poderes.findIndex(p => p.nome === 'Genjutsu');
            f.poderes[i] = mudar(f.poderes[i]);
            const plano = planejar(f, [{ nome: 'Genjutsu', descricao: 'nova' }]);
            expect(plano.atualizar[0].chaves).toEqual(['descricao']);
        });
    });
    it('sem mudança não entra no plano', () => {
        const f = montarFicha();
        expect(temMudancaNasFilhas(planejar(f, [{ nome: 'Genjutsu' }, { nome: 'Ver Fraquezas' }, { nome: 'Visão de Fluxo' }]))).toBe(false);
    });
    it('cria, com id único e requisito do pai', () => {
        const f = montarFicha();
        const plano = planejar(f, [{ nome: 'Susanoo', tipo: 'acao' }]);
        expect(plano.criar).toHaveLength(1);
        expect(plano.criar[0].nasceDe.id).toBe(1);
        expect(plano.criar[0].requisitos[0].ref.id).toBe(1);
        expect(f.poderes.map(p => p.id)).not.toContain(plano.criar[0].id);
    });
    it('filha que não é uso direto: só nome/descrição, com aviso', () => {
        const f = montarFicha();
        const i = f.poderes.findIndex(p => p.nome === 'Genjutsu');
        f.poderes[i] = { ...f.poderes[i], uso: undefined, categoria: 'forma' };
        const avisos = [];
        const plano = planejar(f, [{ nome: 'Genjutsu', descricao: 'n', dano: { valor: '9d9' }, usosMax: 7 }], [], avisos);
        expect(plano.atualizar[0].chaves).toEqual(['descricao']);
        expect(avisos.join()).toMatch(/não é de uso direto/);
    });
    it('filha não direta com só nome/descrição não avisa', () => {
        const f = montarFicha();
        f.poderes[1] = { ...f.poderes[1], uso: undefined };
        const avisos = [];
        planejar(f, [{ nome: 'Genjutsu', descricao: 'n' }], [], avisos);
        expect(avisos.join()).not.toMatch(/uso direto/);
    });
    it('remove por nome; desconhecida e repetida', () => {
        const f = montarFicha();
        const avisos = [];
        const plano = planejar(f, [], ['visao de fluxo', 'Visão de Fluxo', 'Nada'], avisos);
        expect(plano.remover.map(r => r.nome)).toEqual(['Visão de Fluxo']);
        expect(avisos.join()).toMatch(/Não achei a habilidade "Nada"/);
    });
    it('ajustar e tirar a mesma: fica, com aviso', () => {
        const f = montarFicha();
        const avisos = [];
        const plano = planejar(f, [{ nome: 'Genjutsu', descricao: 'n' }], ['Genjutsu'], avisos);
        expect(plano.remover).toEqual([]);
        expect(plano.atualizar).toHaveLength(1);
        expect(avisos.join()).toMatch(/ficou/);
    });
    it('sem poder: plano vazio', () => {
        expect(planejarFilhas({}, null, [{ hab: { nome: 'x' } }])).toEqual({ criar: [], atualizar: [], remover: [] });
    });
});

describe('linhasDasFilhas e aplicarEdicaoNaLista', () => {
    const tudo = (f) => planejar(f, [{ nome: 'Genjutsu', descricao: 'n' }, { nomeAtual: 'Ver Fraquezas', nome: 'Olho' }, { nome: 'Nova' }], ['Visão de Fluxo']);
    it('linhas do cartão', () => {
        const l = linhasDasFilhas(tudo(montarFicha()));
        expect(l[0]).toBe('🧩 Habilidade nova: + Nova');
        expect(l.join('\n')).toMatch(/~ Olho \(era "Ver Fraquezas"\) · nome/);
        expect(l.join('\n')).toMatch(/− Visão de Fluxo/);
        expect(linhasDasFilhas(null)).toEqual([]);
    });
    it('aplicar e desfazer devolve o conteúdo original', () => {
        const f = montarFicha();
        const original = JSON.parse(JSON.stringify(f.poderes));
        const filhas = tudo(f);
        const base = { id: 1, chaves: ['descricao'], filhas, aplicarItem: aplicarMudancas };
        const a = aplicarEdicaoNaLista(f.poderes, { ...base, valores: { descricao: 'pai novo' }, agora: 100 });
        expect(a.achou).toBe(true);
        expect(a.lista.map(p => p.nome).sort()).toEqual(['Genjutsu', 'Nova', 'Olho', 'Sharingan']);
        expect(a.lista.find(p => p.nome === 'Nova').concedidoEm).toBe(100);
        expect(a.lista.find(p => p.nome === 'Olho').editadoEm).toBe(100);
        const d = aplicarEdicaoNaLista(a.lista, { ...base, valores: { descricao: 'olho' }, desfazer: true, agora: 200 });
        const limpa = (l) => l.map(({ editadoEm, concedidoEm, ...p }) => p).sort((x, y) => String(x.id).localeCompare(String(y.id)));
        expect(limpa(d.lista)).toEqual(limpa(original));
        expect(f.poderes).toEqual(original);
    });
    it('aplicar duas vezes não duplica a criada', () => {
        const f = montarFicha();
        const base = { id: 1, chaves: [], valores: {}, filhas: tudo(f), aplicarItem: aplicarMudancas };
        const a = aplicarEdicaoNaLista(f.poderes, base);
        const b = aplicarEdicaoNaLista(a.lista, base);
        expect(b.lista.filter(p => p.nome === 'Nova')).toHaveLength(1);
    });
    it('item principal ausente: achou false e lista igual', () => {
        const f = montarFicha();
        const r = aplicarEdicaoNaLista(f.poderes, { id: 999, chaves: [], valores: {}, filhas: tudo(f), aplicarItem: aplicarMudancas });
        expect(r.achou).toBe(false);
        expect(r.lista).toEqual(f.poderes);
    });
});
