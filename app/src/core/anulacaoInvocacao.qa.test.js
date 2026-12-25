import { describe, it, expect, vi } from 'vitest';
import { adicionarAnulacao, normalizarAnulacoes, itemAnulado, atributoAnulado, expirarAnulacoesNoTurno, descreverAnulacao, itensAnulaveis, MAX_ANULACOES } from './anulacao.js';
import { montarInvocacoes, ocultoPara, casasLivresAoRedor, invocacoesDe, rolarQuantidade, normalizarInvoca, descreverInvocacao } from './invocacao.js';
import { bloqueioPorImunidade, normalizarMarcas, imunidadeExceto } from './marcas.js';
import { getBuffs, getMultiplicadorTotal, getMultiplicadorTotalSemFormas, getPoderesDefesa } from './attributes.js';
import { fontesDeSuporte } from './suporte.js';
import { coletarGatilhos } from './gatilhos.js';
import { coletarEfeitos } from './efeitosCondicionais.js';
import { motivoNaoPodeUsarDireto, usarDireto, normalizarDireto } from './usoDireto.js';
import { reflexosDisponiveis } from './reflexo.js';
import { normalizarProposta } from './sextaFeiraCriacao.js';

const anulando = (ref, extra = {}) => ({ anulacoes: [{ id: 'a', fonte: 'Natsu', ...(ref ? { ref } : {}), ...extra }] });
const poder = (extra = {}) => ({ id: 1, nome: 'Rinnegan', ativa: true, ...extra });
const efeito = { atributo: 'forca', propriedade: 'base', valor: 50 };

describe('Anulação - bordas', () => {
    it('não muta a lista recebida e mantém só as MAX mais novas', () => {
        const atuais = Array.from({ length: MAX_ANULACOES }, (_, i) => ({ id: `v${i}`, atributo: 'forca' }));
        const copia = JSON.parse(JSON.stringify(atuais));
        const r = adicionarAnulacao(atuais, { atributo: 'destreza', agora: 5 });
        expect(atuais).toEqual(copia);
        expect(r.lista).toHaveLength(MAX_ANULACOES);
        expect(r.lista[0].id).toBe('v1');
        expect(r.lista.at(-1).atributo).toBe('destreza');
    });
    it('ref inválida (campo, id vazio) é recusada; secreta só vale se for exatamente true', () => {
        expect(adicionarAnulacao([], { ref: { campo: 'poderes', id: '  ' } }).erro).toBeTruthy();
        expect(adicionarAnulacao([], { ref: { campo: 'poderes' } }).erro).toBeTruthy();
        const r = adicionarAnulacao([], { ref: { campo: 'poderes', id: 1, secreta: 'sim' } });
        expect(r.nova.ref.secreta).toBeUndefined();
    });
    it('aceita a lista como objeto (formato do Firebase)', () => {
        const l = normalizarAnulacoes({ k1: { id: 'a', atributo: 'Força' } });
        expect(l).toEqual([{ id: 'a', fonte: '', atributo: 'forca', em: 0 }]);
    });
    it('expirar: ref secreta some com o nome mesmo junto de um atributo; lixo some sem texto', () => {
        const f = anulando({ campo: 'poderes', id: 1, nome: 'Tsukuyomi', secreta: true }, { atributo: 'forca' });
        const t = expirarAnulacoesNoTurno(f);
        expect(t).toContain('uma habilidade e Força');
        expect(t).not.toContain('Tsukuyomi');
        const lixo = { anulacoes: [{ id: 'x' }] };
        expect(expirarAnulacoesNoTurno(lixo)).toBe('');
        expect('anulacoes' in lixo).toBe(false);
        expect(expirarAnulacoesNoTurno(null)).toBe('');
    });
    it('descrição usa plural só com duas partes', () => {
        expect(descreverAnulacao({ atributo: 'forca', fonte: '' })).toBe('🚫 Força anulado(a)');
        expect(descreverAnulacao(null)).toBe('');
    });
    it('itensAnulaveis tolera ficha vazia e id ausente', () => {
        expect(itensAnulaveis(null)).toEqual([]);
        expect(itensAnulaveis({ poderes: [{ nome: 'sem id' }] })).toEqual([]);
    });
});

describe('Anulação - aplicação nas regras', () => {
    const comPoder = (extra) => ({ forca: { base: 10 }, poderes: [poder({ efeitos: [efeito], efeitosPassivos: [efeito] })], ...extra });

    it('getBuffs ignora ativos e passivos do Poder negado, só dele', () => {
        expect(getBuffs(comPoder(), 'forca').base).toBeGreaterThan(0);
        expect(getBuffs(comPoder(anulando({ campo: 'poderes', id: '1' })), 'forca').base).toBe(0);
        expect(getBuffs(comPoder(anulando({ campo: 'poderes', id: 2 })), 'forca').base).toBeGreaterThan(0);
        expect(getBuffs(comPoder(anulando({ campo: 'ataquesElementais', id: 1 })), 'forca').base).toBeGreaterThan(0);
    });
    it('atributo negado: neutro e multiplicador 1 (com e sem Formas), sem afetar outro atributo', () => {
        const f = { forca: { base: 10, mBase: 5 }, destreza: { base: 10, mBase: 5 }, ...anulando(null, { atributo: 'forca' }) };
        const b = getBuffs(f, 'FORCA');
        expect([b.base, b.mbase, b.mgeral, b.mformas, b.mabs]).toEqual([0, 1, 1, 1, 1]);
        expect(getMultiplicadorTotalSemFormas(f, 'forca')).toBe(1);
        expect(getMultiplicadorTotal(f, 'destreza')).toBeGreaterThan(1);
        expect(atributoAnulado(f, 'destreza')).toBe(false);
    });
    it('getPoderesDefesa ignora Poder negado', () => {
        const f = { poderes: [poder({ efeitos: [{ propriedade: 'evasiva', atributo: 'x', valor: 3 }] })] };
        expect(getPoderesDefesa(f, 'evasiva')).not.toEqual(getPoderesDefesa({ ...f, ...anulando({ campo: 'poderes', id: 1 }) }, 'evasiva'));
    });
    it('fontesDeSuporte pula Poder e Técnica negados', () => {
        const f = { poderes: [poder({ suporte: { x: 1 } })], ataquesElementais: [{ id: 2, nome: 'Tec', equipado: true, suporte: { x: 1 } }] };
        const nomes = (extra) => fontesDeSuporte({ ...f, ...extra }).map(x => x.nome);
        expect(nomes({})).toEqual(['Rinnegan', 'Tec']);
        expect(nomes(anulando({ campo: 'poderes', id: 1 }))).toEqual(['Tec']);
        expect(nomes(anulando({ campo: 'ataquesElementais', id: 2 }))).toEqual(['Rinnegan']);
    });
    it('gatilhos e efeitos condicionais do Poder negado não são coletados', () => {
        const p = poder({ efeitos: [efeito], gatilhos: [{ id: 'g', evento: { tipo: 'turnoInicio' }, acoes: [{ tipo: 'mensagem', texto: 'oi' }] }] });
        const f = { poderes: [p] };
        const neg = { ...f, ...anulando({ campo: 'poderes', id: 1 }) };
        expect(coletarGatilhos(f).length).toBeGreaterThan(0);
        expect(coletarGatilhos(neg)).toHaveLength(0);
        expect(JSON.stringify(coletarEfeitos(f))).toContain('forca');
        expect(JSON.stringify(coletarEfeitos(neg))).not.toContain('forca');
    });
    it('uso direto negado não usa nem gasta', () => {
        const p = poder({ uso: 'direto', usosMax: 1, usosPor: 'descanso' });
        const f = { poderes: [p], combate: {}, ...anulando({ campo: 'poderes', id: 1 }) };
        expect(motivoNaoPodeUsarDireto(f, p)).toContain('anulada por Natsu');
        const antes = JSON.stringify(f);
        expect(usarDireto(f, 1).ok).toBe(false);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('normalizarDireto guarda anula/invoca; passiva descarta', () => {
        const d = normalizarDireto({ anula: { atributo: true }, invoca: { quantidade: 2 } });
        expect(d.anula).toEqual({ atributo: true });
        expect(d.invoca.quantidade).toBe(2);
        expect(normalizarDireto({ passiva: true, anula: { atributo: true } }).anula).toBeUndefined();
    });

    it('o Reflexo de um Poder negado não reage', () => {
        const f = { poderes: [poder({ reflexo: { modo: 'contra', automatico: true } })] };
        expect(reflexosDisponiveis(f)).toHaveLength(1);
        expect(reflexosDisponiveis({ ...f, ...anulando({ campo: 'poderes', id: 1 }) })).toHaveLength(0);
    });
});

describe('Marcas - bordas', () => {
    it('aceita objeto e acento; desconhecidas somem', () => {
        expect(normalizarMarcas({ a: ' Sêlo ', b: 'SELAMENTO', c: 'x' })).toEqual(['selo']);
        expect(imunidadeExceto({ combate: { imuneExceto: 'x' } })).toBeNull();
    });
    it('imune a tudo bloqueia mesmo com Selo, com nome padrão', () => {
        expect(bloqueioPorImunidade({ combate: { imuneExceto: {} } }, ['selo'])).toContain('O alvo é imune');
    });
});

describe('Invocação - bordas', () => {
    const base = () => ({ bio: {}, vida: { atual: 1, max: 30 }, poderes: [] });
    const montar = (extra = {}) => montarInvocacoes({ fichaDono: base(), dono: 'Natsu', invoca: { quantidade: 2 }, quantidade: 2, ...extra });

    it('entradas ausentes devolvem lista vazia', () => {
        expect(montar({ fichaDono: null })).toEqual([]);
        expect(montar({ dono: '' })).toEqual([]);
        expect(montar({ invoca: null })).toEqual([]);
    });
    it('sem encher usa o max; sem posição não cria posicoes; imunidade nenhuma não marca', () => {
        const [c] = montar();
        expect(c.ficha.vida.atual).toBe(30);
        expect(c.ficha.posicoes).toBeUndefined();
        expect(c.ficha.combate).toEqual({ equipe: 'aliados' });
        expect(c.ficha.condicoes).toBeUndefined();
        expect(c.ficha.invocacao.fonte).toEqual({ id: '', nome: '' });
    });
    it('imunidade total gera marcas vazias', () => {
        expect(montar({ invoca: { imunidade: 'total' }, quantidade: 1 })[0].ficha.combate.imuneExceto.marcas).toEqual([]);
    });
    it('quantidade é limitada de 1 a 10 e nomes ocupados são pulados', () => {
        expect(montar({ quantidade: 99 })).toHaveLength(10);
        expect(montar({ quantidade: 0 })).toHaveLength(1);
        const nomes = montar({ nomesUsados: ['Sombra 2 de Natsu'] }).map(c => c.nome);
        expect(nomes).toEqual(['Sombra 1 de Natsu', 'Sombra 3 de Natsu']);
    });
    it('quantidade com bônus, número fracionário e mínimo', () => {
        expect(rolarQuantidade('2d4+1', () => 2)).toBe(5);
        expect(rolarQuantidade(0)).toBe(1);
        expect(normalizarInvoca({ quantidade: 2.9 }).quantidade).toBe(2);
        expect(normalizarInvoca({ quantidade: '0d6' }).quantidade).toBe(1);
    });
    it('casas livres: anéis em ordem, sem repetir o centro', () => {
        const c = casasLivresAoRedor({ x: 5, y: 5 }, null, 10);
        expect(c).toHaveLength(10);
        expect(c).not.toContainEqual({ x: 5, y: 5 });
        expect(c.slice(0, 8).every(p => Math.max(Math.abs(p.x - 5), Math.abs(p.y - 5)) === 1)).toBe(true);
    });
    it('ocultoPara com tokensOcultos em objeto e sem meuNome', () => {
        const ficha = { invocacao: { dono: '' } };
        expect(ocultoPara({ nome: 'S', ficha, tokensOcultos: { 0: 'S' } })).toBe(true);
        expect(ocultoPara({ nome: 'S', tokensOcultos: null })).toBe(false);
        expect(invocacoesDe(null, 'x')).toEqual([]);
    });
    it('descrição no singular e inválida', () => {
        expect(descreverInvocacao({ nome: 'Clone' }, 1)).toBe('👥 1 Clone no campo');
        expect(descreverInvocacao(null, 1)).toBe('');
    });
});

describe('Sexta-Feira - marcas', () => {
    it('item mantém marcas normalizadas', () => {
        const r = normalizarProposta('item', { nome: 'Kunai', tipo: 'arma', marcas: ['fuuinjutsu', 'Selos'] });
        expect(r.objeto.marcas).toEqual(['selo']);
    });
    it('sem marcas ou lista vazia: nem campo nem aviso', () => {
        for (const marcas of [undefined, []]) {
            const r = normalizarProposta('poder', { nome: 'X', marcas });
            expect(r.objeto.marcas).toBeUndefined();
            expect(r.avisos.join(' ')).not.toContain('Marca(s)');
        }
    });
    it('marca desconhecida em item avisa', () => {
        expect(normalizarProposta('item', { nome: 'K', tipo: 'arma', marcas: ['z'] }).avisos.join(' ')).toContain('"z"');
    });
});
