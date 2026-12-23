import { describe, it, expect } from 'vitest';
import { arvoreDoGrimorio, caminhoAteOItem, itemDeFora, resumoDaFilha, ABAS_CARTAO } from './grimorioCartao.js';

const item = (id, mae) => ({ id, nome: `n${id}`, ...(mae !== undefined ? { nasceDe: { tipo: 'poder', id: mae } } : {}) });
const soltos = (l) => l.filter(p => !arvoreDoGrimorio(l).aninhados.has(String(p.id))).map(p => p.id);

describe('arvoreDoGrimorio', () => {
    it('aninha em vários níveis', () => {
        const l = [item(1), item(2, 1), item(3, 2), item(4, 1)];
        const { maes } = arvoreDoGrimorio(l);
        expect(maes.get('1').map(p => p.id)).toEqual([2, 4]);
        expect(maes.get('2').map(p => p.id)).toEqual([3]);
        expect(soltos(l)).toEqual([1]);
    });
    it('mãe ausente, ciclo A↔B e auto-mãe ficam soltos', () => {
        expect(soltos([item(1, 99)])).toEqual([1]);
        expect(soltos([item(1, 2), item(2, 1)])).toEqual([1, 2]);
        expect(soltos([item(1, 1)])).toEqual([1]);
    });
    it('descendente de um ciclo também fica solto', () => {
        expect(soltos([item(1, 2), item(2, 1), item(3, 1)])).toEqual([1, 2, 3]);
    });
    it('aceita objeto e vazio', () => {
        expect(arvoreDoGrimorio(null).aninhados.size).toBe(0);
        expect(arvoreDoGrimorio({ a: item(1), b: item(2, 1) }).aninhados.has('2')).toBe(true);
    });
});

describe('caminhoAteOItem / itemDeFora', () => {
    const l = [item(1), item(2, 1), item(3, 2)];
    it('3 níveis, de fora para dentro', () => {
        expect(caminhoAteOItem(l, 3).map(p => p.id)).toEqual([1, 2]);
        expect(itemDeFora(l, '3').id).toBe(1);
        expect(caminhoAteOItem(l, 1)).toEqual([]);
        expect(itemDeFora(l, 1).id).toBe(1);
        expect(itemDeFora(l, 42)).toBeNull();
    });
    it('ciclo não trava', () => {
        expect(caminhoAteOItem([item(1, 2), item(2, 1)], 1)).toEqual([]);
    });
});

describe('resumoDaFilha', () => {
    const base = { id: 9, nome: 'X', uso: 'direto', tipoAcao: 'acao' };
    it('direta passiva', () => {
        const r = resumoDaFilha({}, { ...base, tipoAcao: '', direto: { passiva: true } });
        expect(r).toBe('Passiva');
    });
    it('direta com efeitoMesa leva 📜', () => {
        const r = resumoDaFilha({}, { ...base, direto: { dano: { valor: '2d10' }, alvo: 'um', efeitoMesa: 'revela a vida' } });
        expect(r).toMatch(/Um alvo/);
        expect(r).toMatch(/2d10/);
        expect(r).toContain('📜 revela a vida');
    });
    it('não direta', () => {
        expect(resumoDaFilha({}, { id: 1, categoria: 'forma', dadosQtd: 2, dadosFaces: 8, ativa: true })).toBe('Forma · 💥 2d8 · ★ ligada');
        expect(resumoDaFilha({}, null)).toBe('');
    });
    it('abas do cartão', () => {
        expect(ABAS_CARTAO.map(a => a.id)).toEqual(['resumo', 'habilidades', 'combate', 'dominio', 'gerenciar']);
    });
});
