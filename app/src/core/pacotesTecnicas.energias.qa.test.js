import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { PACOTES_TECNICAS, tecnicasDoPacote } from './pacotesTecnicas.js';
import { custoPadraoDaTecnica } from './custoPadrao.js';
import { prepararTecnicaImportada } from './importadorTecnicas.js';
import { ESTADOS } from './condicoes.js';
import { IDS_DE_TESTE } from './listaDeTestes.js';

const pacotes = Object.fromEntries(PACOTES_TECNICAS.map(p => [p.id, tecnicasDoPacote(p)]));
const todas = Object.values(pacotes).flat();
const achar = (nome) => todas.find(t => t.nome === nome);
const NOVOS = ['natsu-corpo', 'natsu-mana', 'natsu-chakra', 'natsu-aura'];

// ABAS_GRIMORIO_STATIC não é exportado: os nomes saem das listas `itens: [...]` do próprio fonte.
const fonte = readFileSync(resolve(__dirname, '../components/arsenal/ElementosFormContext.jsx'), 'utf8');
const bloco = fonte.slice(fonte.indexOf('const ABAS_GRIMORIO_STATIC'), fonte.indexOf('export const BONUS_OPTIONS'));
const capitulos = new Set([...bloco.matchAll(/itens: \[([^\]]*)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1])));

describe('pacotes: ids, contagem e nomes', () => {
    it('ids na ordem', () => {
        expect(PACOTES_TECNICAS.map(p => p.id)).toEqual(['natsu-elementos', ...NOVOS]);
    });
    it.each([['natsu-corpo', 23], ['natsu-mana', 77], ['natsu-chakra', 31], ['natsu-aura', 41]])('%s tem %i válidas (nenhuma descartada)', (id, n) => {
        expect(pacotes[id]).toHaveLength(n);
        expect(PACOTES_TECNICAS.find(p => p.id === id).bruto).toHaveLength(n);
    });
    it('todo pacote entrega todas as técnicas do bruto', () => {
        PACOTES_TECNICAS.forEach(p => expect(pacotes[p.id].length).toBe(p.bruto.length));
    });
    it('sem nomes repetidos entre todos os pacotes (chave do modelo: 60 caracteres, sem caixa)', () => {
        const nomes = todas.map(t => t.nome.trim().slice(0, 60).trim().toLowerCase());
        expect(nomes.filter((n, i) => nomes.indexOf(n) !== i)).toEqual([]);
    });
});

describe('pacotes: referências válidas', () => {
    it('todo elemento (bruto e final) existe nos capítulos do Grimório', () => {
        expect(capitulos.size).toBeGreaterThan(90);
        const usados = [...todas.map(t => t.elemento), ...PACOTES_TECNICAS.flatMap(p => p.bruto.map(t => t.elemento))];
        expect([...new Set(usados.filter(e => !capitulos.has(e)))]).toEqual([]);
    });
    it('aplicaEstados usa só ids de ESTADOS; nenhum se perde na importação', () => {
        const ids = new Set(ESTADOS.map(e => e.id));
        PACOTES_TECNICAS.forEach(p => p.bruto.forEach((b) => {
            const lista = b.aplicaEstados || [];
            lista.forEach(e => expect(ids.has(e.id), `${b.nome}: ${e.id}`).toBe(true));
            const final = pacotes[p.id].find(t => t.nome === b.nome);
            expect((final.aplicaEstados || []).map(e => e.id), b.nome).toEqual(lista.map(e => e.id));
        }));
    });
    it('teste.atributo e teste.contra estão em IDS_DE_TESTE; nenhum teste se perde', () => {
        PACOTES_TECNICAS.forEach(p => p.bruto.forEach((b) => (b.aplicaEstados || []).forEach((e) => {
            if (!e.teste) return;
            expect(IDS_DE_TESTE, `${b.nome}: atributo`).toContain(e.teste.atributo);
            if (e.teste.contra !== undefined) expect(IDS_DE_TESTE, `${b.nome}: contra`).toContain(e.teste.contra);
            const final = pacotes[p.id].find(t => t.nome === b.nome).aplicaEstados.find(x => x.id === e.id);
            expect(final.teste, b.nome).toMatchObject(e.teste);
        })));
    });
});

describe('custoManualPacote', () => {
    it.each([
        ['Kaio-Ken 5%', 5], ['Kaio-Ken 20%', 20], ['Kaio-Ken 50%', 50], ['Kaio-Ken 70%', 70],
        ['Clones das Sombras', 3], ['Aura Flamejante', 2],
        ['Materialização: básicos', 6], ['Materialização: raros', 12], ['Materialização: avançados', 18],
        ['Respiração do Fogo', 20], ['Respiração do Raio', 20], ['Respiração da Escuridão', 25], ['Respiração da Lua', 30],
        ['Respiração do Inferno', 40], ['Respiração da Luz', 40], ['Respiração da Destruição', 50], ['Respiração do Cosmos', 60],
    ])('%s custa %i%% (manual)', (nome, custo) => {
        expect(achar(nome)).toMatchObject({ custoValor: custo, custoManual: true });
    });
    it('o campo do pacote não vai para a técnica final', () => {
        todas.forEach(t => expect(t).not.toHaveProperty('custoManualPacote'));
    });
    it.each([undefined, 0, -1, 101, 'abc'])('valor inválido (%s) é ignorado', (v) => {
        const [t] = tecnicasDoPacote({ bruto: [{ nome: 'X', elemento: 'Kaio-Ken', custoPercentual: 7, custoManualPacote: v }] });
        expect(t.custoValor).toBe(7);
        expect(t.custoManual).toBeFalsy();
    });
    it('100 é aceito', () => {
        const [t] = tecnicasDoPacote({ bruto: [{ nome: 'X', elemento: 'Kaio-Ken', custoManualPacote: 100 }] });
        expect(t).toMatchObject({ custoValor: 100, custoManual: true });
    });
});

describe('Portões Internos', () => {
    const custos = [10, 18, 26, 34, 42, 50, 50, 50, 50, 50];
    it.each(custos.map((c, i) => [i + 1, c]))('%iº Portão custa %i%% (pelo nome e pelo elemento)', (n, c) => {
        expect(custoPadraoDaTecnica({ nome: `${n}º Portão`, elemento: 'Portões Internos' }).custo).toBe(c);
        expect(custoPadraoDaTecnica({ elemento: `${n}º Portão` }).custo).toBe(c);
    });
    it('6º Portão: Visão = 50', () => {
        expect(custoPadraoDaTecnica({ nome: '6º Portão: Visão', elemento: 'Portões Internos' }).custo).toBe(50);
    });
    it('o pacote do corpo sai com os dez custos', () => {
        const portoes = pacotes['natsu-corpo'].filter(t => t.elemento === 'Portões Internos');
        expect(portoes.map(t => t.custoValor)).toEqual(custos);
    });
    it('sem número (ou fora de 1..10) cai na régua dos dados', () => {
        ['Portão', '0º Portão', '11º Portão'].forEach(nome =>
            expect(custoPadraoDaTecnica({ nome, elemento: 'Portões Internos' })).toMatchObject({ custo: 10, base: 'dados' }));
    });
    it('prepararTecnicaImportada passa o nome', () => {
        const r = prepararTecnicaImportada({ nome: '3º Portão: Vida', elemento: 'Portões Internos' }, { elementos: ['Portões Internos'] });
        expect(r.objeto.custoValor).toBe(26);
    });
});

describe('técnicas específicas', () => {
    it('Dark Kamehameha: dado por energia, máximo 80 e custo do padrão de Ki', () => {
        const t = achar('Dark Kamehameha');
        expect(t.dadoPorCusto).toEqual({ qtd: 5, faces: 10, cada: 5 }); // formato interno de '5d10' a cada 5%
        expect(t.custoValorMax).toBe(80);
        expect(t.custoValor).toBe(custoPadraoDaTecnica(t).custo);
        expect(t.custoValor).toBe(6); // Ki 1–80, 50 de dano na régua de 750
        expect(t.custoManual).toBeFalsy();
    });
    it('Estilo Poeira executa abaixo de 60%', () => {
        const t = achar('Desmembramento do Mundo Primitivo');
        expect(t.elemento).toBe('Elemento Poeira');
        expect(t.aoAcertar).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: 'executarAlvo', valor: 60 })]));
    });
    it('Envenenamento Celular (curta distância): dilacerante por 8, teste contra stamina', () => {
        const e = achar('Envenenamento Celular (curta distância)').aplicaEstados.find(x => x.id === 'dilacerante');
        expect(e.duracao).toBe(8);
        expect(e.teste).toMatchObject({ contra: 'stamina' });
    });
});

describe('Kekkei', () => {
    const kekkei = () => pacotes['natsu-chakra'].map(t => ({ t, f: custoPadraoDaTecnica(t)?.faixa.id })).filter(x => /^kekkei/.test(x.f || ''));
    it('dano por golpe dentro do teto (Genkai 400, Touta 800)', () => {
        const lista = kekkei();
        expect(lista.length).toBe(30);
        lista.forEach(({ t, f }) => {
            expect((t.dadosExtraQtd || 0) * (t.dadosExtraFaces || 0), t.nome).toBeLessThanOrEqual(f === 'kekkei_genkai' ? 400 : 800);
        });
    });
    it('nenhuma técnica de suporte teve o dano ajustado', () => {
        const suporte = PACOTES_TECNICAS.find(p => p.id === 'natsu-chakra').bruto.filter(b => b.tipoMecanica === 'suporte');
        expect(suporte.length).toBeGreaterThan(0);
        suporte.forEach((b) => {
            expect((b.danoQtd || 0) * (b.danoFaces || 0), b.nome).toBe(0);
            expect(b.notasIA || '', b.nome).not.toMatch(/Dano ajustado/);
        });
    });
});
