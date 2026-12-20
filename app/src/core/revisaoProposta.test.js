import { describe, it, expect } from 'vitest';
import { SUBSTITUI_SCHEMA, comSubstitui, diferencasProposta, acharPropostaAberta, linhaDosCartoes, regrasSemMecanica, semARegra, pedidoParaEncaixar } from './revisaoProposta';

describe('comSubstitui', () => {
    it('acrescenta substitui nas ferramentas propor_* sem perder os outros parametros', () => {
        const d = { name: 'propor_habilidade', parameters: { type: 'OBJECT', properties: { nome: { type: 'STRING' } }, required: ['nome'] } };
        const r = comSubstitui(d);
        expect(r.parameters.properties.substitui).toBe(SUBSTITUI_SCHEMA);
        expect(r.parameters.properties.nome).toEqual({ type: 'STRING' });
        expect(r.parameters.required).toEqual(['nome']);
        expect(d.parameters.properties.substitui).toBeUndefined(); // nao muta
    });
    it('nao mexe em ferramentas que nao sao propor_*', () => {
        const d = { name: 'listar_personagens', parameters: { type: 'OBJECT', properties: {} } };
        expect(comSubstitui(d)).toBe(d);
    });
    it('propor_* sem parameters ganha um schema valido', () => {
        const r = comSubstitui({ name: 'propor_item' });
        expect(r.parameters.type).toBe('OBJECT');
        expect(r.parameters.properties.substitui).toBeDefined();
    });
    it('entradas invalidas passam direto', () => {
        expect(comSubstitui(null)).toBeNull();
        expect(comSubstitui(undefined)).toBeUndefined();
        expect(comSubstitui({})).toEqual({});
    });
});

describe('diferencasProposta', () => {
    it('dados sao juntados em uma linha', () => {
        expect(diferencasProposta({ dadosQtd: 4, dadosFaces: 8 }, { dadosQtd: 6, dadosFaces: 8 })).toEqual(['Dados: 4d8 → 6d8']);
        expect(diferencasProposta({ dadosQtd: 2, dadosFaces: 6 }, { dadosQtd: 2, dadosFaces: 10 })).toEqual(['Dados: 2d6 → 2d10']);
    });
    it('sem dados antes: mostra travessao', () => {
        expect(diferencasProposta({}, { dadosQtd: 1, dadosFaces: 4 })).toEqual(['Dados: — → 1d4']);
    });
    it('nada mudou: lista vazia; id/naoAplicado/notasIA sao ignorados', () => {
        expect(diferencasProposta({ nome: 'A' }, { nome: 'A' })).toEqual([]);
        expect(diferencasProposta({ id: 1, naoAplicado: [1], notasIA: 'a' }, { id: 2, naoAplicado: [2], notasIA: 'b' })).toEqual([]);
    });
    it('campos simples usam rotulo e seta', () => {
        expect(diferencasProposta({ nome: 'Golpe', custoPercentual: 10 }, { nome: 'Golpe Solar', custoPercentual: 20 }))
            .toEqual(['Nome: Golpe → Golpe Solar', 'Custo (%): 10 → 20']);
    });
    it('chave sem rotulo usa a propria chave; booleanos viram sim/nao; vazio vira travessao', () => {
        expect(diferencasProposta({ xyz: false }, { xyz: true })).toEqual(['xyz: não → sim']);
        expect(diferencasProposta({}, { nome: 'A' })).toEqual(['Nome: — → A']);
    });
    it('descricao vira "reescrita"', () => {
        expect(diferencasProposta({ descricao: 'a' }, { descricao: 'b' })).toEqual(['Descrição: reescrita']);
    });
    it('texto longo e truncado com reticencias', () => {
        const [l] = diferencasProposta({ nome: 'x' }, { nome: 'y'.repeat(100) });
        expect(l).toContain('…');
        expect(l.length).toBeLessThan(90);
    });
    it('arrays: + entrou, − saiu', () => {
        const l = diferencasProposta(
            { efeitos: [{ nome: 'A' }, { nome: 'B' }] },
            { efeitos: [{ nome: 'B' }, { nome: 'C' }] },
        );
        expect(l).toEqual(['Efeitos: + C', 'Efeitos: − A']);
    });
    it('array so com valor alterado no mesmo rotulo: "ajustados"', () => {
        const l = diferencasProposta({ efeitos: [{ nome: 'A', valor: 1 }] }, { efeitos: [{ nome: 'A', valor: 2 }] });
        expect(l).toEqual(['Efeitos: ajustados']);
    });
    it('rotulo de item com atributo e valor', () => {
        const l = diferencasProposta({ efeitos: [] }, { efeitos: [{ nome: 'Brilho', atributo: 'forca', valor: 3 }] });
        expect(l).toEqual(['Efeitos: + Brilho (forca) = 3']);
    });
    it('array ausente de um lado', () => {
        expect(diferencasProposta({}, { efeitos: [{ nome: 'A' }] })).toEqual(['Efeitos: + A']);
    });
    it('objeto aninhado vira "ajustado"', () => {
        expect(diferencasProposta({ multiplicadores: { a: 1 } }, { multiplicadores: { a: 2 } })).toEqual(['Multiplicadores: ajustado']);
    });
    it('entradas nulas nao quebram', () => {
        expect(diferencasProposta(null, undefined)).toEqual([]);
        expect(diferencasProposta(null, { nome: 'A' })).toEqual(['Nome: — → A']);
    });
});

describe('acharPropostaAberta', () => {
    const hist = [
        { role: 'ai', propostas: [{ id: 'p1', tipo: 'poder', estado: 'nova' }, { id: 'p2', tipo: 'item', estado: 'aplicada' }] },
        { role: 'user', texto: 'oi' },
        { role: 'ai', propostas: [{ id: 'p3', tipo: 'magia', estado: 'substituida' }] },
    ];
    it('acha a proposta nova do mesmo tipo', () => expect(acharPropostaAberta(hist, 'p1', 'poder').id).toBe('p1'));
    it('tipo diferente: null', () => expect(acharPropostaAberta(hist, 'p1', 'item')).toBeNull());
    it('estado diferente de nova: null', () => {
        expect(acharPropostaAberta(hist, 'p2', 'item')).toBeNull();
        expect(acharPropostaAberta(hist, 'p3', 'magia')).toBeNull();
    });
    it('id inexistente/vazio/historico invalido: null', () => {
        expect(acharPropostaAberta(hist, 'zzz', 'poder')).toBeNull();
        expect(acharPropostaAberta(hist, '', 'poder')).toBeNull();
        expect(acharPropostaAberta(null, 'p1', 'poder')).toBeNull();
        expect(acharPropostaAberta([null, {}], 'p1', 'poder')).toBeNull();
    });
});

describe('linhaDosCartoes', () => {
    it('uma linha com id, tipo, nome, versao e estado', () => {
        const s = linhaDosCartoes([
            { id: 'p1', tipo: 'poder', objeto: { nome: 'Golpe' }, versao: 2, estado: 'nova' },
            { id: 'p2', tipo: 'tierlist', objeto: {}, estado: 'aplicada' },
        ]);
        expect(s).toBe('[Cartões desta resposta: p1 = poder "Golpe" v2 (nova); p2 = tierlist "Tier List" v1 (aplicada)]');
    });
    it('vazio, invalido ou sem id: string vazia', () => {
        expect(linhaDosCartoes([])).toBe('');
        expect(linhaDosCartoes(null)).toBe('');
        expect(linhaDosCartoes([{ tipo: 'poder' }, null])).toBe('');
    });
    it('estado ausente vira nova', () => {
        expect(linhaDosCartoes([{ id: 'a', tipo: 'item', objeto: { nome: 'E' } }])).toContain('v1 (nova)');
    });
});

describe('regrasSemMecanica', () => {
    it('uma regra por linha, sem marcadores de lista', () => {
        const o = { notasIA: '- Só funciona de dia\n• Dobra no eclipse\n* Cansa\n– Trava\n1. Primeiro\n2) Segundo\n  Sem marcador  ' };
        expect(regrasSemMecanica(o)).toEqual(['Só funciona de dia', 'Dobra no eclipse', 'Cansa', 'Trava', 'Primeiro', 'Segundo', 'Sem marcador']);
    });
    it('ignora linhas vazias e remove duplicadas (CRLF também)', () => {
        expect(regrasSemMecanica({ notasIA: 'A\r\n\r\n- A\r\nB\n   \nA' })).toEqual(['A', 'B']);
    });
    it('limita a 20 regras', () => {
        const notas = Array.from({ length: 30 }, (_, i) => `regra ${i}`).join('\n');
        const r = regrasSemMecanica({ notasIA: notas });
        expect(r).toHaveLength(20);
        expect(r[19]).toBe('regra 19');
    });
    it('sem notasIA, objeto nulo ou notasIA não-texto: lista vazia', () => {
        expect(regrasSemMecanica({})).toEqual([]);
        expect(regrasSemMecanica(null)).toEqual([]);
        expect(regrasSemMecanica(undefined)).toEqual([]);
        expect(regrasSemMecanica({ notasIA: '' })).toEqual([]);
        expect(regrasSemMecanica({ notasIA: null })).toEqual([]);
    });
    it('número no meio do texto não é tratado como marcador', () => {
        expect(regrasSemMecanica({ notasIA: '3 golpes por turno' })).toEqual(['3 golpes por turno']);
        expect(regrasSemMecanica({ notasIA: '2.5x de dano' })).toEqual(['2.5x de dano']);
    });
});

describe('semARegra', () => {
    it('tira só a regra pedida e junta o resto por linha', () => {
        expect(semARegra({ notasIA: '- A\n- B\n- C' }, 'B')).toBe('A\nC');
    });
    it('regra inexistente: devolve as outras já normalizadas', () => {
        expect(semARegra({ notasIA: '- A\n- B' }, 'Z')).toBe('A\nB');
    });
    it('tirando a última: string vazia', () => {
        expect(semARegra({ notasIA: 'A' }, 'A')).toBe('');
    });
    it('objeto sem notas: string vazia', () => {
        expect(semARegra({}, 'A')).toBe('');
        expect(semARegra(null, 'A')).toBe('');
    });
    it('não muta o objeto', () => {
        const o = { notasIA: 'A\nB' };
        semARegra(o, 'A');
        expect(o.notasIA).toBe('A\nB');
    });
});

describe('pedidoParaEncaixar', () => {
    it('cita o cartão, o nome, o substitui e a regra', () => {
        const t = pedidoParaEncaixar({ id: 'prop_9', objeto: { nome: 'Golpe Solar' } }, 'Só de dia');
        expect(t).toContain('prop_9');
        expect(t).toContain('("Golpe Solar")');
        expect(t).toContain('substitui = prop_9');
        expect(t).toContain('"Só de dia"');
    });
    it('sem objeto/nome: nome vazio, sem quebrar', () => {
        expect(pedidoParaEncaixar({ id: 'p1' }, 'x')).toContain('("")');
        expect(pedidoParaEncaixar({ id: 'p1', objeto: {} }, 'x')).toContain('("")');
    });
});
