import { describe, it, expect } from 'vitest';
import { normalizarEscopoAmplificar, escopoAtinge, amplificadoresDaFicha, fatoresDeAmplificacao, amplificarLista, amplificarResultado, LIMITE_AMPLIFICAR } from './amplificar';
import { resolverEfeitosEntidade } from './efeitos-resolver';
import { calcularEficaciaCura } from './engine';

const ef = (atributo, valor, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const amp = (valor, escopo, atributo = 'amplificar') => ef(atributo, valor, { escopo });
const poder = (id, nome, extra = {}) => ({ id, nome, ativa: true, efeitos: [], efeitosPassivos: [], ...extra });
const fenix = (extra = {}) => poder(2, 'Fênix Negra', { efeitos: [ef('forca', 10)], ...extra });
const apocalipse = (efeitos = [amp(3, 'nome:Fênix')], extra = {}) => poder(1, 'Fênix do Apocalipse', { categoria: 'forma', efeitos, ...extra });
const congelar = (o) => { Object.values(o).forEach(v => { if (v && typeof v === 'object') congelar(v); }); return Object.freeze(o); };

describe('normalizarEscopoAmplificar', () => {
    it('aceita pasta:, poder: e nome:, com tipo em qualquer caixa e espaços aparados', () => {
        expect(normalizarEscopoAmplificar('pasta:Fênix')).toBe('pasta:Fênix');
        expect(normalizarEscopoAmplificar('  PODER :  Fênix   Negra ')).toBe('poder:Fênix Negra');
        expect(normalizarEscopoAmplificar('Nome:Fênix')).toBe('nome:Fênix');
    });
    it('inválido devolve null', () => {
        [null, undefined, '', 'Fênix', ':x', 'pasta:', 'nome:   ', 'elemento:fogo', 5, {}].forEach(v => expect(normalizarEscopoAmplificar(v)).toBeNull());
    });
    it('corta o alvo em 80 caracteres', () => {
        expect(normalizarEscopoAmplificar(`nome:${'a'.repeat(200)}`)).toBe(`nome:${'a'.repeat(80)}`);
    });
});

describe('escopoAtinge', () => {
    it('ignora acento e maiúscula', () => {
        expect(escopoAtinge('poder:fenix negra', { nome: 'Fênix Negra' })).toBe(true);
        expect(escopoAtinge('nome:FÊNIX', { nome: 'fenix azul' })).toBe(true);
    });
    it('pasta inclui subpastas, mas não pastas com o mesmo começo', () => {
        expect(escopoAtinge('pasta:Fênix', { pasta: 'fenix' })).toBe(true);
        expect(escopoAtinge('pasta:Fênix', { pasta: 'Fênix / Negra' })).toBe(true);
        expect(escopoAtinge('pasta:Fênix', { pasta: 'Fênixes' })).toBe(false);
        expect(escopoAtinge('pasta:Fênix', { nome: 'Fênix' })).toBe(false);
    });
    it('poder é nome exato; nome é prefixo', () => {
        expect(escopoAtinge('poder:Fênix', { nome: 'Fênix Negra' })).toBe(false);
        expect(escopoAtinge('nome:Fênix', { nome: 'Fênix Negra' })).toBe(true);
        expect(escopoAtinge('nome:Negra', { nome: 'Fênix Negra' })).toBe(false);
    });
    it('sem poder ou escopo inválido = false', () => {
        expect(escopoAtinge('nome:x', null)).toBe(false);
        expect(escopoAtinge('x', { nome: 'x' })).toBe(false);
    });
});

describe('fatoresDeAmplificacao', () => {
    it('vale o maior de cada tipo, sem multiplicar entre si', () => {
        const alvo = fenix();
        const ficha = { poderes: [apocalipse([amp(3, 'nome:Fênix'), amp(4, 'poder:Fênix Negra'), amp(2, 'nome:Fênix', 'amplificar_status'), amp(6, 'nome:Fênix', 'amplificar_status')]), alvo] };
        expect(fatoresDeAmplificacao(ficha, alvo)).toEqual({ todos: 4, status: 6 });
    });
    it('nunca amplifica a si mesmo', () => {
        const a = apocalipse();
        expect(fatoresDeAmplificacao({ poderes: [a] }, a)).toEqual({ todos: 1, status: 1 });
    });
    it('só poderes da própria ficha', () => {
        expect(fatoresDeAmplificacao({ poderes: [apocalipse()] }, fenix())).toEqual({ todos: 1, status: 1 });
    });
    it('fonte anulada é ignorada', () => {
        const alvo = fenix();
        const ficha = { poderes: [apocalipse(), alvo], anulacoes: [{ id: 'a', ref: { campo: 'poderes', id: 1, nome: 'x' }, em: 1 }] };
        expect(fatoresDeAmplificacao(ficha, alvo).todos).toBe(1);
    });
    it('poder desligado: ativos ignorados, passivos contam', () => {
        const alvo = fenix();
        const desligado = apocalipse([amp(5, 'nome:Fênix')], { ativa: false, efeitosPassivos: [amp(2, 'nome:Fênix')] });
        expect(fatoresDeAmplificacao({ poderes: [desligado, alvo] }, alvo).todos).toBe(2);
    });
    it('valor <= 1, não numérico ou sem escopo não vale; teto aplicado', () => {
        const ruins = [amp(1, 'nome:F'), amp(0, 'nome:F'), amp(-3, 'nome:F'), amp('abc', 'nome:F'), amp(3, 'F'), ef('amplificar', 3)];
        expect(amplificadoresDaFicha({ poderes: [apocalipse(ruins)] })).toEqual([]);
        expect(amplificadoresDaFicha({ poderes: [apocalipse([amp(1e9, 'nome:F')])] })[0].valor).toBe(LIMITE_AMPLIFICAR);
    });
    it('ficha sem poderes não quebra', () => {
        [null, undefined, {}, { poderes: 'x' }].forEach(f => expect(amplificadoresDaFicha(f)).toEqual([]));
        expect(amplificadoresDaFicha({ poderes: [null] })).toEqual([]);
    });
});

describe('amplificarLista', () => {
    it('contagens e porcentagens ficam como estão (mesma lista)', () => {
        const lista = [ef('vantagem', 1), ef('vantagem_garantida', 1), ef('reducao_dano', 50), ef('margem_critico', 2), ef('golpe_repetido', 2), ef('evasao', 50),
            ef('mana', 25, { propriedade: 'reducaocusto' }), ef('mana', 5, { propriedade: 'regeneracao' }), ef('Vantagem', 1), amp(3, 'nome:x')];
        expect(amplificarLista(lista, { todos: 4, status: 4 })).toBe(lista);
    });
    it('poder_direto 0.5 x3 = 1.5 continua bônus', () => {
        const [e] = amplificarLista([ef('poder_direto', 0.5, { propriedade: 'mgeral' })], { todos: 3 });
        expect(e.valor).toBe(1.5);
        expect(e.bonus).toBe(true);
    });
    it('bônus existente é preservado', () => {
        const [e] = amplificarLista([ef('poder_direto', 2, { propriedade: 'mgeral', bonus: true })], { todos: 2 });
        expect(e).toMatchObject({ valor: 4, bonus: true });
    });
    it('poder_direto >= 1 não vira bônus', () => {
        const [e] = amplificarLista([ef('poder_direto', 40, { propriedade: 'mabs' })], { todos: 3 });
        expect(e.valor).toBe(120);
        expect(e.bonus).toBeUndefined();
    });
    it('textos não numéricos, vazio e nulo ficam; texto numérico com vírgula é amplificado', () => {
        const lista = [ef('acerto', '20d6'), ef('acerto', ''), ef('acerto', null), ef('acerto', '3x'), null];
        expect(amplificarLista(lista, { todos: 3 })).toBe(lista);
        expect(amplificarLista([ef('acerto', '2,5')], { todos: 2 })[0].valor).toBe(5);
    });
    it('não muta o original e valores negativos também crescem', () => {
        const lista = [ef('acerto', -2)];
        expect(amplificarLista(lista, { todos: 3 })[0].valor).toBe(-6);
        expect(lista[0].valor).toBe(-2);
    });
    it('amplificar_status só atinge Status, Vida, energias e Poder direto', () => {
        const saida = amplificarLista([ef('forca', 10), ef('vida', 10), ef('mana', 10), ef('poder_direto', 10), ef('dano', 40, { propriedade: 'mbase' }), ef('acerto', 10), ef('ca', 10), ef('movimento_km', 5)], { status: 4 });
        expect(saida.map(e => e.valor)).toEqual([40, 40, 40, 40, 160, 10, 10, 5]);
    });
    it('amplificar (todos) atinge acerto, CA e km', () => {
        expect(amplificarLista([ef('acerto', 10), ef('ca', 2), ef('movimento_km', 5)], { todos: 3 }).map(e => e.valor)).toEqual([30, 6, 15]);
    });
    it('sem fator ou entrada que não é lista devolve o mesmo', () => {
        const l = [ef('forca', 1)];
        expect(amplificarLista(l)).toBe(l);
        expect(amplificarLista(undefined, { todos: 3 })).toBeUndefined();
        expect(amplificarResultado(null, {}, {})).toBeNull();
    });
});

describe('integração com resolverEfeitosEntidade', () => {
    it('Apocalipse ligada triplica força base de outra Fênix (ativo e passivo)', () => {
        const alvo = fenix({ efeitosPassivos: [ef('forca', 7)] });
        const ficha = { poderes: [apocalipse(), alvo] };
        const r = resolverEfeitosEntidade(alvo, ficha);
        expect(r.efeitos[0].valor).toBe(30);
        expect(r.efeitosPassivos[0].valor).toBe(21);
        expect(alvo.efeitos[0].valor).toBe(10);
    });
    it('sem ficha (ou só contadores) não amplifica', () => {
        const alvo = fenix();
        expect(resolverEfeitosEntidade(alvo).efeitos[0].valor).toBe(10);
        expect(resolverEfeitosEntidade(alvo, []).efeitos[0].valor).toBe(10);
    });
    it('ficha comum reflete mudanças no lugar', () => {
        const alvo = fenix();
        const fonte = apocalipse();
        const ficha = { poderes: [fonte, alvo] };
        expect(resolverEfeitosEntidade(alvo, ficha).efeitos[0].valor).toBe(30);
        fonte.ativa = false;
        expect(resolverEfeitosEntidade(alvo, ficha).efeitos[0].valor).toBe(10);
        fonte.ativa = true;
        fonte.efeitos[0].valor = 5;
        expect(resolverEfeitosEntidade(alvo, ficha).efeitos[0].valor).toBe(50);
    });
    it('ficha congelada funciona e uma nova ficha congelada não herda o cache', () => {
        const ficha = congelar({ poderes: [apocalipse(), fenix()] });
        const primeira = amplificadoresDaFicha(ficha);
        expect(amplificadoresDaFicha(ficha)).toBe(primeira);
        expect(resolverEfeitosEntidade(ficha.poderes[1], ficha).efeitos[0].valor).toBe(30);
        const outra = congelar({ poderes: [apocalipse(undefined, { ativa: false }), fenix()] });
        expect(resolverEfeitosEntidade(outra.poderes[1], outra).efeitos[0].valor).toBe(10);
    });
    it('Cura (efetividade_cura) de outra Fênix também é amplificada', () => {
        const verde = poder(3, 'Fênix Verde', { efeitosPassivos: [ef('vida', 31, { propriedade: 'efetividade_cura' })] });
        const ficha = { poderes: [apocalipse(), verde] };
        expect(resolverEfeitosEntidade(verde, ficha).efeitosPassivos[0].valor).toBe(93);
        expect(calcularEficaciaCura(ficha)).toBe(94);
    });
});
