import { describe, it, expect } from 'vitest';
import { prepararItemImportado, montarPoderFinal } from './importadorIA';
import { LIMITE_HABILIDADES } from './habilidadesPoder';

const forca = [{ atributo: 'forca', propriedade: 'base', valor: 5 }];
const importar = (...subHabilidades) => prepararItemImportado({ nome: 'Coroa Boreal', categoria: 'poder', subHabilidades }, 'poder');
const tudo = (r) => JSON.stringify([r.objeto, r.avisos, r.naoAplicado]);

describe('sub-habilidades -> Habilidade e/ou Forma', () => {
    it('sem efeitos nem gatilhos vira so Habilidade', () => {
        const r = importar({ nome: 'Passo', descricao: 'anda no ar' });
        expect(r.objeto.formas).toBeUndefined();
        expect(r.objeto.habilidades).toMatchObject([{ nome: 'Passo', descricao: 'anda no ar' }]);
    });
    it('so efeitos vira so Forma', () => {
        const r = importar({ nome: 'Brilho', efeitos: forca });
        expect(r.objeto.habilidades).toBeUndefined();
        expect(r.objeto.formas.map(f => f.nome)).toEqual(['Brilho']);
    });
    it('efeitos com campos zerados continua so Forma', () => {
        const r = importar({
            nome: 'Brilho', efeitos: forca, usosMax: 0, recargaTurnos: 0, dados: '', efeitoMesa: '', genjutsu: null,
            custo: { modo: 'fixo', valor: 0, energia: 'mana' }, dano: { valor: 0 }, estados: [], buffs: [],
            cura: { dadosQtd: 0, dadosFaces: 8, fixo: 0, percVida: 0 }, escudo: { valor: 0, percVida: 0, tipo: 'escudo' },
        });
        expect(r.objeto.habilidades).toBeUndefined();
        expect(r.objeto.formas).toHaveLength(1);
    });
    it('efeitos + dados de uso vira Forma e Habilidade; os usos ficam so na Habilidade', () => {
        const r = importar({ nome: 'Lança', efeitos: forca, usosMax: 2, dano: { valor: '3d6' } });
        expect(r.objeto.formas.map(f => f.nome)).toEqual(['Lança']);
        expect(r.objeto.habilidades).toMatchObject([{ nome: 'Lança', usosMax: 2, dano: { valor: '3d6' } }]);
        expect(r.objeto.formas[0].usosMax).toBeUndefined();
    });
    it('efeitos + dano invalido: a perda aparece numa Habilidade', () => {
        const r = importar({ nome: 'Lança', efeitos: forca, dano: { valor: 'o dobro' } });
        expect(r.objeto.habilidades[0].descricao).toContain('o dobro');
        expect(r.avisos.join()).toContain('Lança:');
    });
    it('aplicaEstados vale como estados, normalizando acento', () => {
        const r = importar({ nome: 'Olhar', aplicaEstados: [{ id: 'Vulnerável', teste: { atributo: 'Força', cd: 12 } }] });
        expect(r.objeto.habilidades[0].estados).toEqual([{ id: 'vulneravel', stacks: 1, teste: { atributo: 'forca', cd: 12 } }]);
    });
    it('custo por turno sem efeitos fica anotado e avisado', () => {
        const r = importar({ nome: 'Manto', custoPorTurno: { modo: 'percMax', valor: 5, energia: 'aura' } });
        expect(r.objeto.habilidades[0].descricao).toContain('Custo por turno: 5% de aura');
        expect(r.avisos.join()).toContain('não é cobrado');
    });
    it('lixo na lista e ignorado sem quebrar', () => {
        const r = importar(null, 'x', 5, {}, { nome: '  ' });
        expect(r.objeto.habilidades).toBeUndefined();
        expect(r.objeto.formas).toBeUndefined();
        expect(prepararItemImportado({ nome: 'A', subHabilidades: 'x' }).objeto.habilidades).toBeUndefined();
    });
    it('habilidades alem de 30 viram nota; ids unicos e preservados ao gravar', () => {
        const r = importar(...Array.from({ length: LIMITE_HABILIDADES + 2 }, (_, i) => ({ nome: `Rito ${i}` })));
        expect(r.objeto.habilidades).toHaveLength(LIMITE_HABILIDADES);
        expect(new Set(r.objeto.habilidades.map(h => h.id)).size).toBe(LIMITE_HABILIDADES);
        expect(r.naoAplicado[0]).toContain('não couberam (limite de 30): Rito 30, Rito 31');
        const final = montarPoderFinal(r.objeto, 10);
        expect(final.habilidades).toEqual(r.objeto.habilidades);
        expect(final.notasIA).toContain('Rito 31');
    });
});

describe('sub-habilidades - nada some calado', () => {
    it('custo por turno com energia em maiuscula, sem efeitos', () => {
        expect(tudo(importar({ nome: 'Manto', custoPorTurno: { modo: 'fixo', valor: 57, energia: 'Mana' } }))).toContain('57');
    });
    it('custo por turno como texto', () => {
        expect(tudo(importar({ nome: 'Manto', custoPorTurno: '57 de mana por turno' }))).toContain('57');
    });
    it('Habilidade com efeitos que passa de 30: usos e dano continuam registrados', () => {
        const cheias = Array.from({ length: LIMITE_HABILIDADES }, (_, i) => ({ nome: `Rito ${i}` }));
        const r = importar(...cheias, { nome: 'Extra', efeitos: forca, usosMax: 7, dano: { valor: '13d13' } });
        const final = JSON.stringify(montarPoderFinal(r.objeto, 10));
        expect(final).toContain('13d13');
        expect(final).toMatch(/Usos: 7/);
    });
    it('muitas Habilidades excedentes: todas aparecem nas notas gravadas', () => {
        const r = importar(...Array.from({ length: LIMITE_HABILIDADES + 15 }, (_, i) => ({ nome: `Rito ${i}#`, descricao: 'z'.repeat(300) })));
        expect(montarPoderFinal(r.objeto, 10).notasIA).toContain('Rito 44#');
    });
});
