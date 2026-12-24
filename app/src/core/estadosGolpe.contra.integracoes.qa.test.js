import { describe, it, expect } from 'vitest';
import { prepararHabilidadeImportada, CAMPOS_HABILIDADE_PROMPT } from './importadorHabilidades';
import { montarPromptImportacao } from './importadorIA';
import { prepararTecnicaImportada, montarPromptTecnicas, montarTecnicaFinal } from './importadorTecnicas';
import { normalizarProposta, descreverExtrasProposta, resumirProposta } from './sextaFeiraCriacao';
import { etiquetasDeEstados } from './fichaTecnica';
import { normalizarHabilidade } from './habilidadesPoder';
import { IDS_DE_TESTE } from './listaDeTestes';

const bruto = (estados) => ({ nome: 'Rajada', tipoAcao: 'acao', estados });

describe('importadorHabilidades preserva teste resistido', () => {
    it('contra de atributo e de perícia (com maiúscula/acento no id ignorados por minúsculas)', () => {
        const { habilidade, perdas } = prepararHabilidadeImportada(bruto([{ id: 'lento', stacks: 1, teste: { atributo: 'Forca', contra: 'Atletismo' } }]));
        expect(habilidade.estados[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        expect(perdas.filter(p => p.includes('Teste'))).toEqual([]);
    });
    it('perícia do alvo contra CD fixa é aceita sem perda', () => {
        const { habilidade, perdas } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'percepcao', cd: 14 } }]));
        expect(habilidade.estados[0].teste).toEqual({ atributo: 'percepcao', cd: 14 });
        expect(perdas.filter(p => p.includes('Teste'))).toEqual([]);
    });
    it('contra inválido sem cd: registra perda e o estado entra sem teste', () => {
        const { habilidade, perdas } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'forca', contra: 'inventado' } }]));
        expect(habilidade.estados[0].id).toBe('lento');
        expect(habilidade.estados[0].teste).toBeUndefined();
        expect(perdas.some(p => p.includes('Teste de resistência não reconhecido'))).toBe(true);
    });
    it('contra inválido mas com cd válido: vira CD fixa sem perda', () => {
        const { habilidade, perdas } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'forca', contra: 'inventado', cd: 15 } }]));
        expect(habilidade.estados[0].teste).toEqual({ atributo: 'forca', cd: 15 });
        expect(perdas.filter(p => p.includes('Teste'))).toEqual([]);
    });
    it('teste sem cd nem contra: perda registrada', () => {
        const { habilidade, perdas } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'forca' } }]));
        expect(habilidade.estados[0].teste).toBeUndefined();
        expect(perdas.some(p => p.includes('Teste de resistência'))).toBe(true);
    });
    it('contra ausente mantém o comportamento antigo (atributo com maiúscula + cd)', () => {
        const { habilidade } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'Destreza', cd: '12' } }]));
        expect(habilidade.estados[0].teste).toEqual({ atributo: 'destreza', cd: 12 });
    });
    it('o prompt ensina "contra" e lista atributos e perícias', () => {
        expect(CAMPOS_HABILIDADE_PROMPT).toContain('"contra"');
        IDS_DE_TESTE.forEach(id => expect(CAMPOS_HABILIDADE_PROMPT).toContain(id));
    });
});

describe('importadorIA e importadorTecnicas', () => {
    it('prompt de importação (poder e habilidade) menciona contra e testes', () => {
        const p = montarPromptImportacao('texto qualquer', 'habilidade');
        expect(p).toContain('contra');
        expect(p).toContain('atletismo');
    });
    it('prompt de técnicas menciona contra e testes', () => {
        const p = montarPromptTecnicas('texto');
        expect(p).toContain('"contra"');
        expect(p).toContain('percepcao');
    });
    it('técnica importada preserva contra e a CD fixa de perícia', () => {
        const { objeto, avisos } = prepararTecnicaImportada({ nome: 'Golpe', aplicaEstados: [
            { id: 'lento', teste: { atributo: 'forca', contra: 'atletismo' } },
            { id: 'sangrando', teste: { atributo: 'acrobacia', cd: 18 } },
        ] });
        expect(objeto.aplicaEstados[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        expect(objeto.aplicaEstados[1].teste).toEqual({ atributo: 'acrobacia', cd: 18 });
        expect(avisos.filter(a => a.includes('estado'))).toEqual([]);
        expect(montarTecnicaFinal(objeto, 't1').aplicaEstados[0].teste.contra).toBe('atletismo');
    });
    it('técnica: estado com id inválido gera aviso, contra inválido sem cd mantém o estado sem teste', () => {
        const { objeto, avisos } = prepararTecnicaImportada({ nome: 'Golpe', aplicaEstados: [{ id: 'nao_existe' }, { id: 'lento', teste: { atributo: 'forca', contra: 'zzz' } }] });
        expect(objeto.aplicaEstados).toEqual([{ id: 'lento', stacks: 1 }]);
        expect(avisos.some(a => a.includes('descartado'))).toBe(true);
    });
});

describe('sextaFeiraCriacao', () => {
    const poder = (estados) => normalizarProposta('poder', { nome: 'Poder X', descricao: 'd', categoria: 'habilidade', aplicaEstados: estados });
    it('poder preserva contra e descreve "contra ... de quem golpeia"', () => {
        const r = poder([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'atletismo' } }]);
        expect(r.objeto.aplicaEstados[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        const linhas = descreverExtrasProposta(r.objeto).join('\n');
        expect(linhas).toContain('teste de Força contra Atletismo de quem golpeia');
        expect(linhas).not.toContain('CD undefined');
    });
    it('descrição da CD fixa continua igual', () => {
        const r = poder([{ id: 'lento', stacks: 1, teste: { atributo: 'sabedoria', cd: 15 } }]);
        expect(descreverExtrasProposta(r.objeto).join('\n')).toContain('teste de Sabedoria CD 15');
    });
    it('perícia aparece pelo rótulo', () => {
        const r = poder([{ id: 'lento', stacks: 1, teste: { atributo: 'percepcao', cd: 15 } }]);
        expect(descreverExtrasProposta(r.objeto).join('\n')).toContain('teste de Percepção CD 15');
    });
    it('contra inválido sem cd: estado entra sem teste (sem aviso de descarte)', () => {
        const r = poder([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'xx' } }]);
        expect(r.objeto.aplicaEstados[0].teste).toBeUndefined();
        expect(descreverExtrasProposta(r.objeto).join('\n')).not.toContain('teste de');
    });
    it('descreverExtrasProposta com objeto nulo/sem estados', () => {
        expect(descreverExtrasProposta(null)).toEqual([]);
        expect(descreverExtrasProposta({})).toEqual([]);
    });
    it('resumirProposta de poder com contra não quebra', () => {
        const r = poder([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } }]);
        expect(() => resumirProposta('poder', r.objeto)).not.toThrow();
    });
    it('item e magia também preservam contra', () => {
        const estados = [{ id: 'lento', teste: { atributo: 'forca', contra: 'forca' } }];
        const m = normalizarProposta('magia', { nome: 'Magia X', descricao: 'd', elemento: 'Fogo', aplicaEstados: estados });
        if (m.objeto) expect(m.objeto.aplicaEstados[0].teste).toEqual({ atributo: 'forca', contra: 'forca' });
        const i = normalizarProposta('item', { nome: 'Item X', descricao: 'd', tipo: 'arma', aplicaEstados: estados });
        if (i.objeto) expect(i.objeto.aplicaEstados[0].teste).toEqual({ atributo: 'forca', contra: 'forca' });
        expect(Boolean(m.objeto || i.objeto)).toBe(true);
    });
});

describe('habilidadesPoder.normalizarHabilidade', () => {
    it('mantém contra e retira apenasCritico', () => {
        const h = normalizarHabilidade({ id: 'h1', nome: 'X', tipo: 'acao', estados: [{ id: 'lento', apenasCritico: true, teste: { atributo: 'forca', contra: 'atletismo' } }] });
        expect(h.estados[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        expect(h.estados[0].apenasCritico).toBeUndefined();
    });
});

describe('fichaTecnica.etiquetasDeEstados', () => {
    it('contra: "Atletismo contra Força" (rótulos), sem CD', () => {
        const [t] = etiquetasDeEstados([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'atletismo' } }]);
        expect(t).toContain('Atletismo contra Força');
        expect(t).not.toContain('CD');
    });
    it('CD fixa mantém o formato antigo', () => {
        const [t] = etiquetasDeEstados([{ id: 'lento', stacks: 2, duracao: '3', teste: { atributo: 'forca', cd: 15 }, apenasCritico: true }]);
        expect(t).toContain('x2');
        expect(t).toContain('3t');
        expect(t).toContain('CD 15 FOR');
        expect(t).toContain('só crítico');
    });
    it('contra de id desconhecido usa o próprio id; entradas inválidas são ignoradas', () => {
        const r = etiquetasDeEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'zz' } }, null, {}, 'x']);
        expect(r).toHaveLength(1);
        expect(r[0]).toContain('zz contra Força');
        expect(etiquetasDeEstados(null)).toEqual([]);
        expect(etiquetasDeEstados(undefined)).toEqual([]);
    });
    it('teste sem cd e sem contra não imprime CD', () => {
        const [t] = etiquetasDeEstados([{ id: 'lento', teste: { atributo: 'forca' } }]);
        expect(t).not.toContain('CD');
    });
});

describe('importadorHabilidades: casos de borda do contra', () => {
    it('id com camelCase em minúsculas (energiaesp) é reconhecido nos dois lados', () => {
        const { habilidade } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'ENERGIAESP', contra: 'energiaEsp' } }]));
        expect(habilidade.estados[0].teste).toEqual({ atributo: 'energiaEsp', contra: 'energiaEsp' });
    });
    it('nomes herdados do Object (constructor, toString, __proto__) não viram teste nem quebram', () => {
        ['constructor', 'toString', '__proto__', 'hasOwnProperty'].forEach((nome) => {
            const { habilidade } = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: 'forca', contra: nome } }]));
            expect(habilidade.estados[0].id).toBe('lento');
            expect(habilidade.estados[0].teste).toBeUndefined();
            const r2 = prepararHabilidadeImportada(bruto([{ id: 'lento', teste: { atributo: nome, cd: 10 } }]));
            expect(r2.habilidade.estados[0].teste).toBeUndefined();
        });
    });
    it('teste como string ou número é ignorado sem quebrar', () => {
        ['forca', 5, []].forEach((t) => {
            expect(() => prepararHabilidadeImportada(bruto([{ id: 'lento', teste: t }]))).not.toThrow();
        });
    });
});
