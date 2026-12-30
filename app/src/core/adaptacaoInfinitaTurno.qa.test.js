import { describe, it, expect, vi } from 'vitest';
import { bonusLiteralDaAdaptacao } from './adaptacaoInfinita.js';
import { passarTurnoDaAdaptacaoInfinita, causaDanoPorTurno, CAMINHO_ADAPTACAO_INFINITA } from './adaptacaoInfinitaTurno';
import { efeitosDaAdaptacaoInfinita, chaveDoGolpe } from './adaptacaoInfinita';
import { imuneAoEstado, somarEfeitosBase } from './efeitosCondicionais';
import { DANO_POR_TURNO } from './condicoes';

// QA - Adaptação Infinita no começo do turno (core/adaptacaoInfinitaTurno.js).

const regras = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const fichaCom = (ids = [], combate = {}, extra = {}) => ({ iniciativa: 5, vida: { base: 1000, atual: 1000 }, poderes: [], condicoes: [], combate: { adaptacaoRegras: regras(...ids), ...combate }, ...extra });

describe('passarTurnoDaAdaptacaoInfinita: nada a fazer', () => {
    it('ficha nula, sem regras ou só regras que não são de turno: vazio e não mexe', () => {
        expect(passarTurnoDaAdaptacaoInfinita(null)).toEqual({ textos: [], caminhos: [] });
        expect(passarTurnoDaAdaptacaoInfinita(undefined)).toEqual({ textos: [], caminhos: [] });
        const sem = fichaCom([]);
        expect(passarTurnoDaAdaptacaoInfinita(sem)).toEqual({ textos: [], caminhos: [] });
        expect(sem.combate.adaptacaoInfinita).toBeUndefined();
        const outras = fichaCom(['resistencia', 'queda', 'analise']);
        expect(passarTurnoDaAdaptacaoInfinita(outras)).toEqual({ textos: [], caminhos: [] });
        expect(outras.combate.adaptacaoInfinita).toBeUndefined();
    });
    it('nunca lança: ficha congelada (escrita falha) devolve vazio e loga', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        const f = Object.freeze({ combate: Object.freeze({ adaptacaoRegras: { acerto: true } }) });
        expect(() => passarTurnoDaAdaptacaoInfinita(f)).not.toThrow();
        const r = passarTurnoDaAdaptacaoInfinita(f);
        expect(r).toEqual({ textos: [], caminhos: [] });
        erro.mockRestore();
    });
});

describe('acerto', () => {
    it('cada turno soma 1 e grava o caminho', () => {
        const f = fichaCom(['acerto']);
        const r = passarTurnoDaAdaptacaoInfinita(f);
        expect(r.caminhos).toEqual([CAMINHO_ADAPTACAO_INFINITA]);
        expect(r.textos).toEqual([]);
        expect(f.combate.adaptacaoInfinita.turnos).toBe(1);
        passarTurnoDaAdaptacaoInfinita(f);
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.turnos).toBe(3);
        expect(bonusLiteralDaAdaptacao(f, 'acerto')).toBe(24);
    });
    it('turnos gravado inválido recomeça do 0', () => {
        const f = fichaCom(['acerto'], { adaptacaoInfinita: { turnos: 'lixo' } });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.turnos).toBe(1);
    });
    it('não toca em atingido/dot sem as regras', () => {
        const f = fichaCom(['acerto']);
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita).toEqual({ turnos: 1 });
    });
});

describe('ca (Resistência por turno atingido)', () => {
    it('sem golpe recebido: não sobe', () => {
        const f = fichaCom(['ca'], { adaptacaoTipos: { marco: 'k', total: 0 } });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita).toMatchObject({ vistos: 0 });
        expect(f.combate.adaptacaoInfinita.atingido || 0).toBe(0);
    });
    it('golpe desde o turno anterior: +1; turno seguinte sem golpe: não sobe; outro golpe: +1', () => {
        const f = fichaCom(['ca'], { adaptacaoTipos: { marco: 'k', total: 2 } });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita).toMatchObject({ atingido: 1, vistos: 2 });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.atingido).toBe(1);
        f.combate.adaptacaoTipos.total = 3;
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita).toMatchObject({ atingido: 2, vistos: 3 });
        expect(bonusLiteralDaAdaptacao(f, 'resistencia')).toBe(16);
    });
    it('vários golpes no mesmo intervalo valem um só turno atingido', () => {
        const f = fichaCom(['ca'], { adaptacaoTipos: { marco: 'k', total: 10 } });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.atingido).toBe(1);
    });
    it('sem adaptacaoTipos: total 0, não quebra', () => {
        const f = fichaCom(['ca']);
        expect(() => passarTurnoDaAdaptacaoInfinita(f)).not.toThrow();
        expect(f.combate.adaptacaoInfinita.vistos).toBe(0);
    });
    it('total que voltou para menos (zerado) não conta como golpe e acompanha o novo total', () => {
        const f = fichaCom(['ca'], { adaptacaoTipos: { marco: 'k', total: 1 }, adaptacaoInfinita: { vistos: 5, atingido: 1 } });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita).toMatchObject({ atingido: 1, vistos: 1 });
        f.combate.adaptacaoTipos.total = 2;
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.atingido).toBe(2);
    });
});

describe('continuo (dano por turno dura 2 turnos)', () => {
    it('causaDanoPorTurno: os de DANO_POR_TURNO sim, Lento não', () => {
        Object.keys(DANO_POR_TURNO).forEach(id => expect(causaDanoPorTurno(id), id).toBe(true));
        expect(causaDanoPorTurno('lento')).toBe(false);
        expect(causaDanoPorTurno('')).toBe(false);
        expect(causaDanoPorTurno(undefined)).toBe(false);
    });
    it('1º turno conta; 2º remove, deixa imune e avisa', () => {
        const f = fichaCom(['continuo'], {}, { condicoes: [{ id: 'queimado', stacks: 3 }, { id: 'lento', stacks: 1 }] });
        const r1 = passarTurnoDaAdaptacaoInfinita(f);
        expect(r1.caminhos).toEqual([CAMINHO_ADAPTACAO_INFINITA]);
        expect(r1.textos).toEqual([]);
        expect(f.combate.adaptacaoInfinita.dot).toEqual({ queimado: 1 });
        expect(f.condicoes.find(c => c.id === 'queimado').stacks).toBe(3);

        const r2 = passarTurnoDaAdaptacaoInfinita(f);
        expect(r2.caminhos).toEqual([CAMINHO_ADAPTACAO_INFINITA, 'condicoes']);
        expect(r2.textos).toHaveLength(1);
        expect(r2.textos[0]).toContain('Queimado');
        expect(r2.textos[0]).toContain('2 turnos');
        expect(f.condicoes.some(c => c.id === 'queimado')).toBe(false);
        expect(f.condicoes.some(c => c.id === 'lento')).toBe(true);
        expect(f.combate.adaptacaoInfinita.imuneDot).toEqual({ queimado: true });
        expect(f.combate.adaptacaoInfinita.dot).toEqual({});
        expect(imuneAoEstado(f, 'queimado')).toBe(true);
    });
    it('vários estados de dano: saem juntos e o texto lista todos', () => {
        const f = fichaCom(['continuo'], {}, { condicoes: [{ id: 'queimado', stacks: 1 }, { id: 'sangrando', stacks: 2 }, { id: 'envenenado', stacks: 1 }] });
        passarTurnoDaAdaptacaoInfinita(f);
        const r = passarTurnoDaAdaptacaoInfinita(f);
        expect(f.condicoes).toEqual([]);
        expect(Object.keys(f.combate.adaptacaoInfinita.imuneDot).sort()).toEqual(['envenenado', 'queimado', 'sangrando']);
        expect(r.textos).toHaveLength(1);
        ['Queimado', 'Sangrando', 'Envenenado'].forEach(n => expect(r.textos[0]).toContain(n));
    });
    it('estado que chegou depois conta do zero (cada um no seu ritmo)', () => {
        const f = fichaCom(['continuo'], {}, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        passarTurnoDaAdaptacaoInfinita(f);
        f.condicoes.push({ id: 'sangrando', stacks: 1 });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.condicoes.map(c => c.id)).toEqual(['sangrando']);
        expect(f.combate.adaptacaoInfinita.dot).toEqual({ sangrando: 1 });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.condicoes).toEqual([]);
    });
    it('estado curado antes do 2º turno: a contagem dele some', () => {
        const f = fichaCom(['continuo'], {}, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        passarTurnoDaAdaptacaoInfinita(f);
        f.condicoes = [];
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.dot).toEqual({});
        expect(f.combate.adaptacaoInfinita.imuneDot).toEqual({});
    });
    it('estado novo (estadosNovos) com dano também conta', () => {
        const novos = Object.keys(DANO_POR_TURNO).filter(id => !['queimado', 'sangrando', 'criogenia', 'envenenado', 'necrosado'].includes(id));
        if (novos.length === 0) return;
        const id = novos[0];
        const f = fichaCom(['continuo'], {}, { condicoes: [{ id, stacks: 1 }] });
        passarTurnoDaAdaptacaoInfinita(f);
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.condicoes.some(c => c.id === id)).toBe(false);
        expect(f.combate.adaptacaoInfinita.imuneDot[id]).toBe(true);
    });
    it('sem condições (ou condicoes inválido): não quebra', () => {
        const f = fichaCom(['continuo'], {}, { condicoes: undefined });
        expect(passarTurnoDaAdaptacaoInfinita(f).caminhos).toEqual([CAMINHO_ADAPTACAO_INFINITA]);
        const g = fichaCom(['continuo'], {}, { condicoes: 'lixo' });
        expect(() => passarTurnoDaAdaptacaoInfinita(g)).not.toThrow();
    });
    it('imunidades antigas ficam', () => {
        const f = fichaCom(['continuo'], { adaptacaoInfinita: { imuneDot: { sangrando: true } } }, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        passarTurnoDaAdaptacaoInfinita(f);
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita.imuneDot).toEqual({ sangrando: true, queimado: true });
        const efeitos = efeitosDaAdaptacaoInfinita(f).filter(e => e.atributo === 'imune_estado').map(e => e.escopo).sort();
        expect(efeitos).toEqual(['queimado', 'sangrando']);
    });
});

describe('regras juntas e imutabilidade', () => {
    it('acerto + ca + continuo no mesmo turno', () => {
        const f = fichaCom(['acerto', 'ca', 'continuo'], { adaptacaoTipos: { marco: 'k', total: 1 } }, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate.adaptacaoInfinita).toMatchObject({ turnos: 1, atingido: 1, vistos: 1, dot: { queimado: 1 }, imuneDot: {} });
    });
    it('não muta o objeto anterior de adaptacaoInfinita (cópia nova)', () => {
        const antes = { turnos: 2 };
        const f = fichaCom(['acerto'], { adaptacaoInfinita: antes });
        passarTurnoDaAdaptacaoInfinita(f);
        expect(antes).toEqual({ turnos: 2 });
        expect(f.combate.adaptacaoInfinita).not.toBe(antes);
    });
    it('ficha sem combate mas... sem regras não cria combate', () => {
        const f = { condicoes: [] };
        passarTurnoDaAdaptacaoInfinita(f);
        expect(f.combate).toBeUndefined();
    });
    it('chaveDoGolpe é estável (sanidade usada pela contagem do turno)', () => {
        expect(chaveDoGolpe('Fogo')).toBe(chaveDoGolpe('fogo'));
    });
});

describe('o bônus chega à CA (core/engine.js > calcularCA)', () => {
    it('com turnos atingido a CA de Resistência sobe; sem a regra não', async () => {
        const { calcularCA } = await import('./engine');
        const f = (combate) => ({ forca: 1000, poderes: [], inventario: [], passivas: [], combate });
        const sem = calcularCA(f({ adaptacaoRegras: { ca: true } }), 'resistencia');
        const um = calcularCA(f({ adaptacaoRegras: { ca: true }, adaptacaoInfinita: { atingido: 1 } }), 'resistencia');
        const dois = calcularCA(f({ adaptacaoRegras: { ca: true }, adaptacaoInfinita: { atingido: 2 } }), 'resistencia');
        const desligada = calcularCA(f({ adaptacaoRegras: {}, adaptacaoInfinita: { atingido: 2 } }), 'resistencia');
        expect(um).toBeGreaterThan(sem);
        expect(dois).toBeGreaterThan(um);
        expect(desligada).toBe(sem);
    });
});
