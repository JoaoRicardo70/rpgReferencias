import { describe, it, expect } from 'vitest';
import { TEMAS_REGRAS, consultarRegrasDaMesa } from './regrasMesaSexta';
import { DECLARACOES_FERRAMENTAS, executarFerramenta } from './sextaFeiraFerramentas';
import { ROTULOS_FERRAMENTA, rotuloDaFerramenta } from './progressoSexta';
import { montarInstrucaoSistema, SYSTEM_PROMPT_SEXTA_FEIRA } from './sextaFeira';
import { DECLARACOES_CRIACAO, ENERGIAS_COMBUSTAO } from './sextaFeiraCriacao';

const ids = TEMAS_REGRAS.map(t => t.id);
const idsDe = (r) => (r.regras || []).map(x => x.id);

describe('TEMAS_REGRAS', () => {
    it('ids únicos e campos preenchidos', () => {
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).toEqual(expect.arrayContaining(['energia', 'adaptacao', 'pagina4', 'vantagens', 'logia', 'turnos', 'audio']));
        TEMAS_REGRAS.forEach((t) => {
            expect(t.titulo).toBeTruthy();
            expect(t.texto.length).toBeGreaterThan(50);
            expect(Array.isArray(t.palavras) && t.palavras.length).toBeTruthy();
        });
    });
    it('energia: elementais Flexíveis, Kekkei Genkai/Touta fixas', () => {
        const t = TEMAS_REGRAS.find(x => x.id === 'energia').texto;
        expect(t).toMatch(/FLEX[IÍ]VEL/);
        expect(t).toMatch(/Kekkei Genkai e Kekkei Touta s[aã]o FIXAS/);
        expect(t).toMatch(/Mana, Aura ou Chakra/);
    });
});

describe('consultarRegrasDaMesa', () => {
    it.each([undefined, null, '', '   '])('sem tema (%j) → índice com {id,titulo} e dica', (tema) => {
        const r = consultarRegrasDaMesa(tema);
        expect(r.temas).toHaveLength(TEMAS_REGRAS.length);
        r.temas.forEach(t => expect(Object.keys(t).sort()).toEqual(['id', 'titulo']));
        expect(r.dica).toMatch(/tema/);
        expect(r.regras).toBeUndefined();
        expect(r.aviso).toBeUndefined();
    });
    it.each(ids)('pelo id exato: %s', (id) => {
        const r = consultarRegrasDaMesa(id);
        expect(idsDe(r)).toContain(id);
        const achado = r.regras.find(x => x.id === id);
        expect(achado.texto).toBe(TEMAS_REGRAS.find(t => t.id === id).texto);
    });
    it('id em maiúsculas e com espaços', () => {
        expect(idsDe(consultarRegrasDaMesa('  LOGIA  '))).toContain('logia');
    });
    it('sem acento e com acento encontram o mesmo tema', () => {
        expect(idsDe(consultarRegrasDaMesa('adaptação'))).toContain('adaptacao');
        expect(idsDe(consultarRegrasDaMesa('adaptacao'))).toContain('adaptacao');
        expect(idsDe(consultarRegrasDaMesa('Flexível'))).toContain('energia');
        expect(idsDe(consultarRegrasDaMesa('FLEXIVEL'))).toContain('energia');
        expect(idsDe(consultarRegrasDaMesa('página'))).toContain('pagina4');
    });
    it('pelo título (parte dele)', () => {
        expect(idsDe(consultarRegrasDaMesa('Ordem de turno'))).toContain('turnos');
        expect(idsDe(consultarRegrasDaMesa('microfone e fone'))).toContain('audio');
        expect(idsDe(consultarRegrasDaMesa('Vantagens entre Elementos'))).toContain('vantagens');
    });
    it('por palavra-chave, também dentro de uma frase', () => {
        expect(idsDe(consultarRegrasDaMesa('kekkei'))).toContain('energia');
        expect(idsDe(consultarRegrasDaMesa('como funciona a iniciativa?'))).toContain('turnos');
        expect(idsDe(consultarRegrasDaMesa('imunidade'))).toContain('adaptacao');
        expect(idsDe(consultarRegrasDaMesa('headset'))).toContain('audio');
        expect(idsDe(consultarRegrasDaMesa('intangível'))).toContain('logia');
    });
    it('uma palavra pode trazer mais de um tema', () => {
        // "elemento" está nas palavras de vantagens; "ciclo" também; nada impede repetir.
        const r = consultarRegrasDaMesa('ciclo');
        expect(r.regras.length).toBeGreaterThanOrEqual(1);
        expect(idsDe(r)).toContain('vantagens');
    });
    it('regras trazem id, titulo e texto', () => {
        const r = consultarRegrasDaMesa('energia');
        r.regras.forEach(x => expect(Object.keys(x).sort()).toEqual(['id', 'texto', 'titulo']));
    });
    it('nada encontrado → índice + aviso citando o pedido original', () => {
        const r = consultarRegrasDaMesa('xyzw qwerty');
        expect(r.regras).toBeUndefined();
        expect(r.temas).toHaveLength(TEMAS_REGRAS.length);
        expect(r.aviso).toContain('"xyzw qwerty"');
        expect(r.aviso).toMatch(/buscar_lore/);
    });
    it('entrada não-string não quebra', () => {
        expect(() => consultarRegrasDaMesa(123)).not.toThrow();
        expect(() => consultarRegrasDaMesa({})).not.toThrow();
        expect(consultarRegrasDaMesa(123).temas).toHaveLength(TEMAS_REGRAS.length);
    });
    it('texto muito longo não quebra', () => {
        expect(() => consultarRegrasDaMesa('a'.repeat(10000))).not.toThrow();
    });
});

describe('ferramenta consultar_regras', () => {
    const decl = DECLARACOES_FERRAMENTAS.find(d => d.name === 'consultar_regras');
    it('declarada uma vez, com tema opcional e todos os ids na descrição', () => {
        expect(DECLARACOES_FERRAMENTAS.filter(d => d.name === 'consultar_regras')).toHaveLength(1);
        expect(decl.parameters.properties.tema.type).toBe('STRING');
        expect(decl.parameters.required || []).not.toContain('tema');
        ids.forEach(id => expect(decl.description).toContain(id));
    });
    it('executarFerramenta devolve o mesmo que consultarRegrasDaMesa', async () => {
        const estado = { meuNome: 'Ana', isMestre: false, minhaFicha: {}, personagens: {} };
        expect(await executarFerramenta('consultar_regras', { tema: 'logia' }, estado, {})).toEqual(consultarRegrasDaMesa('logia'));
        expect(await executarFerramenta('consultar_regras', {}, estado, {})).toEqual(consultarRegrasDaMesa(''));
        expect((await executarFerramenta('consultar_regras', { tema: 'nada-disso-zz' }, estado, {})).aviso).toBeTruthy();
    });
    it('não depende do Mestre (jogador consulta)', async () => {
        const r = await executarFerramenta('consultar_regras', { tema: 'turnos' }, { meuNome: 'Ana', isMestre: false, personagens: {} }, {});
        expect(idsDe(r)).toContain('turnos');
    });
    it('rótulo na barra de progresso', () => {
        expect(ROTULOS_FERRAMENTA.consultar_regras).toBe('📘 Consultando as regras da mesa');
        expect(rotuloDaFerramenta('consultar_regras')).toBe('📘 Consultando as regras da mesa');
    });
});

describe('prompt: linha REGRAS NOVAS', () => {
    it('está no prompt da Sexta-Feira e cita consultar_regras', () => {
        const linha = SYSTEM_PROMPT_SEXTA_FEIRA.split('\n').find(l => l.startsWith('- REGRAS NOVAS'));
        expect(linha).toBeTruthy();
        expect(linha).toMatch(/consultar_regras/);
        expect(linha).toMatch(/Kekkei Genkai\/Touta é fixa/);
    });
    it('sobrevive ao semFerramentas (só a linha das ferramentas é trocada)', () => {
        const com = montarInstrucaoSistema({ contextoFicha: 'ctx' });
        const sem = montarInstrucaoSistema({ contextoFicha: 'ctx', semFerramentas: true });
        expect(com).toContain('- REGRAS NOVAS');
        expect(sem).toContain('- REGRAS NOVAS');
        expect(sem).toContain('NÃO tem acesso aos dados da mesa');
    });
    it('vale também para a persona bb', () => {
        expect(montarInstrucaoSistema({ contextoFicha: 'c', persona: 'bb' })).toContain('- REGRAS NOVAS');
        expect(montarInstrucaoSistema({ contextoFicha: 'c', persona: 'bb', semFerramentas: true })).toContain('- REGRAS NOVAS');
    });
});

describe('propor_magia: energiaCombustao', () => {
    const prop = DECLARACOES_CRIACAO.find(d => d.name === 'propor_magia').parameters.properties.energiaCombustao;
    it('enum inclui flexivel e a descrição manda elementais = flexivel, Kekkei = chakra', () => {
        expect(prop.enum).toEqual(ENERGIAS_COMBUSTAO);
        expect(prop.enum).toContain('flexivel');
        expect(prop.description).toMatch(/sempre "flexivel"/);
        expect(prop.description).toMatch(/Kekkei Genkai\/Touta: fixa, "chakra"/);
    });
});
