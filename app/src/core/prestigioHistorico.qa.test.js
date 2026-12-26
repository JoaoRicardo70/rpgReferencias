import { describe, it, expect } from 'vitest';
import {
    MOTIVOS_PRESTIGIO, LIMITE_DETALHE_PRESTIGIO, SEM_MOTIVO, rotuloMotivoPrestigio, motivoParaSalvar,
    montarRegistroPrestigio, lerHistoricoPrestigio, filtrarHistoricoPrestigio, somarHistoricoPrestigio,
} from './prestigioHistorico';

const base = { personagem: 'Heroi', antes: 2, depois: 7, por: 'mestre', ts: 1000, origem: 'lote' };

describe('montarRegistroPrestigio', () => {
    it('registro completo com delta real', () => {
        expect(montarRegistroPrestigio({ ...base, motivo: 'treino', detalhe: 'um mês' })).toEqual({
            personagem: 'Heroi', delta: 5, antes: 2, depois: 7, por: 'mestre', ts: 1000, origem: 'lote', motivo: 'treino', detalhe: 'um mês',
        });
    });
    it('tirar além do que há grava só o que saiu (3 - 10 = -3)', () => {
        expect(montarRegistroPrestigio({ ...base, antes: 3, depois: 0 }).delta).toBe(-3);
    });
    it('depois negativo tem piso 0', () => {
        expect(montarRegistroPrestigio({ ...base, antes: 3, depois: -7 })).toMatchObject({ delta: -3, depois: 0 });
    });
    it('sem mudança = null (inclusive 0 para 0 e fração que trunca igual)', () => {
        expect(montarRegistroPrestigio({ ...base, antes: 4, depois: 4 })).toBeNull();
        expect(montarRegistroPrestigio({ ...base, antes: 0, depois: 0 })).toBeNull();
        expect(montarRegistroPrestigio({ ...base, antes: 4, depois: 4.9 })).toBeNull();
    });
    it('sem personagem = null', () => {
        expect(montarRegistroPrestigio({ ...base, personagem: '   ' })).toBeNull();
        expect(montarRegistroPrestigio({ ...base, personagem: undefined })).toBeNull();
        expect(montarRegistroPrestigio()).toBeNull();
    });
    it('motivo inválido e detalhe em branco não criam chaves', () => {
        const r = montarRegistroPrestigio({ ...base, motivo: 'invalido', detalhe: '    ' });
        expect('motivo' in r).toBe(false);
        expect('detalhe' in r).toBe(false);
        expect(Object.values(r)).not.toContain(undefined);
    });
    it('detalhe: colapsa espaços e quebras, corta no limite, preserva Unicode', () => {
        expect(montarRegistroPrestigio({ ...base, detalhe: '  luta \n\t contra   o Vilão ⚔️ ' }).detalhe).toBe('luta contra o Vilão ⚔️');
        expect(montarRegistroPrestigio({ ...base, detalhe: 'x'.repeat(5000) }).detalhe).toHaveLength(LIMITE_DETALHE_PRESTIGIO);
    });
    it('padrões: por = Mestre, ts = agora, origem desconhecida = lote', () => {
        const antes = Date.now();
        const r = montarRegistroPrestigio({ personagem: 'Heroi', antes: 0, depois: 1, origem: 'xyz' });
        expect(r.por).toBe('Mestre');
        expect(r.origem).toBe('lote');
        expect(r.ts).toBeGreaterThanOrEqual(antes);
        expect(montarRegistroPrestigio({ ...base, origem: 'ficha' }).origem).toBe('ficha');
    });
});

describe('motivoParaSalvar e rótulo', () => {
    it('vazio vira null (apaga a chave no update)', () => {
        expect(motivoParaSalvar({ motivo: '', detalhe: '' })).toEqual({ motivo: null, detalhe: null });
        expect(motivoParaSalvar()).toEqual({ motivo: null, detalhe: null });
        expect(motivoParaSalvar({ motivo: 'combate', detalhe: 123 })).toEqual({ motivo: 'combate', detalhe: null });
    });
    it('todo motivo tem rótulo; id desconhecido dá vazio', () => {
        MOTIVOS_PRESTIGIO.forEach(m => expect(rotuloMotivoPrestigio(m.id)).toBe(m.rotulo));
        expect(rotuloMotivoPrestigio('x')).toBe('');
        expect(rotuloMotivoPrestigio(undefined)).toBe('');
    });
});

describe('lerHistoricoPrestigio', () => {
    it('lixo não quebra', () => {
        [null, undefined, 5, 'abc', {}, []].forEach(v => expect(lerHistoricoPrestigio(v)).toEqual([]));
        expect(lerHistoricoPrestigio({ a: null, b: 7, c: 'x', d: {}, e: { personagem: 'Heroi' }, f: { delta: 3 }, g: { personagem: 'Heroi', delta: 0 }, h: { personagem: 'Heroi', delta: 'abc' } })).toEqual([]);
    });
    it('campos ausentes recebem padrões', () => {
        expect(lerHistoricoPrestigio({ a: { personagem: 'Heroi', delta: 2 } })).toEqual([
            { id: 'a', personagem: 'Heroi', delta: 2, depois: 0, por: 'Mestre', ts: 0, origem: 'lote', motivo: '', detalhe: '' },
        ]);
    });
    it('motivo inválido e detalhe que não é texto são limpos', () => {
        const [r] = lerHistoricoPrestigio({ a: { personagem: 'Heroi', delta: 1, motivo: 'zzz', detalhe: { x: 1 } } });
        expect(r.motivo).toBe('');
        expect(r.detalhe).toBe('');
    });
    it('do mais novo ao mais antigo; mesmo ts desempata pelo id', () => {
        const x = (ts) => ({ personagem: 'Heroi', delta: 1, ts });
        const lista = lerHistoricoPrestigio({ '-a': x(10), '-b': x(30), '-c': x(20), '-d': x(30), '-e': x() });
        expect(lista.map(r => r.id)).toEqual(['-d', '-b', '-c', '-a', '-e']);
    });
});

describe('filtrar e somar', () => {
    const lista = [
        { personagem: 'Heroi', motivo: 'treino', delta: 5 },
        { personagem: 'Heroi', motivo: '', delta: -2 },
        { personagem: 'Vilao', motivo: 'combate', delta: 3 },
        { personagem: 'Vilao', motivo: '', delta: 1 },
    ];
    it('sem filtro devolve tudo', () => {
        expect(filtrarHistoricoPrestigio(lista)).toHaveLength(4);
        expect(filtrarHistoricoPrestigio(null)).toEqual([]);
    });
    it('por personagem, motivo, sem motivo e combinados', () => {
        expect(filtrarHistoricoPrestigio(lista, { personagem: 'Heroi' })).toHaveLength(2);
        expect(filtrarHistoricoPrestigio(lista, { motivo: 'combate' })).toEqual([lista[2]]);
        expect(filtrarHistoricoPrestigio(lista, { motivo: SEM_MOTIVO })).toEqual([lista[1], lista[3]]);
        expect(filtrarHistoricoPrestigio(lista, { personagem: 'Vilao', motivo: SEM_MOTIVO })).toEqual([lista[3]]);
        expect(filtrarHistoricoPrestigio(lista, { personagem: 'Goblin' })).toEqual([]);
    });
    it('soma recebidos e retirados separados', () => {
        expect(somarHistoricoPrestigio(lista)).toEqual({ recebidos: 9, retirados: 2 });
        expect(somarHistoricoPrestigio([])).toEqual({ recebidos: 0, retirados: 0 });
        expect(somarHistoricoPrestigio(undefined)).toEqual({ recebidos: 0, retirados: 0 });
    });
});
