import { describe, it, expect } from 'vitest';
import { lerMomento, lerLinhasDaTranscricao, juntarLinhas, formatarDecorrido, formatarTranscricaoTxt, nomeArquivoTranscricao, textoParaResumo, capituloDaSessao, montarPromptTranscricao } from './transcricaoMesa';

const T0 = new Date(2026, 11, 23, 21, 30, 0).getTime();

describe('📝 transcricaoMesa', () => {
    it('lê o minuto da fala em vários formatos', () => {
        expect(lerMomento('01:05')).toBe(65000);
        expect(lerMomento('1:02:03')).toBe(3723000);
        expect(lerMomento(12.5)).toBe(12500);
        expect(lerMomento('xx')).toBe(0);
        expect(lerMomento(null)).toBe(0);
    });
    it('lê a resposta da IA (com ou sem cerca de código) e põe no horário certo', () => {
        const r = '```json\n[{"inicio":"00:10","texto":" Eu ataco  o goblin "},{"inicio":"01:00","texto":""}]\n```';
        expect(lerLinhasDaTranscricao(r, { inicioMs: T0, nome: 'Natsu' })).toEqual([{ t: T0 + 10000, nome: 'Natsu', texto: 'Eu ataco o goblin' }]);
        expect(lerLinhasDaTranscricao('[]', { inicioMs: T0 })).toEqual([]);
        expect(lerLinhasDaTranscricao('não entendi', { inicioMs: T0 })).toEqual([]);
        expect(lerLinhasDaTranscricao('[{"inicio": "00:01"', { inicioMs: T0 })).toEqual([]);
    });
    it('junta as falas de todos em ordem de horário', () => {
        const a = [{ t: 3, nome: 'Bia', texto: 'c' }, { t: 1, nome: 'Bia', texto: 'a' }];
        const b = [{ t: 2, nome: 'Ana', texto: 'b' }, { t: 3, nome: 'Ana', texto: 'd' }];
        expect(juntarLinhas(a, b).map(l => l.texto)).toEqual(['a', 'b', 'd', 'c']);
    });
    it('monta o .txt com tempo desde o início, participantes e o aviso do que ficou de fora', () => {
        const txt = formatarTranscricaoTxt({
            linhas: [{ t: T0 + 65000, nome: 'Mestre', texto: 'Vocês entram na caverna.' }, { t: T0 + 3723000, nome: 'Natsu', texto: 'Eu acendo a tocha.' }],
            inicioMs: T0, fimMs: T0 + 3723000 + 5000, mesa: 'TESTE', participantes: ['Mestre', 'Natsu'], pendentes: 2,
        });
        expect(txt).toContain('TRANSCRIÇÃO DA MESA TESTE — 23/12/2026');
        expect(txt).toContain('Duração: 01:02:08');
        expect(txt).toContain('Participantes: Mestre, Natsu');
        expect(txt).toContain('[00:01:05] Mestre: Vocês entram na caverna.');
        expect(txt).toContain('[01:02:03] Natsu: Eu acendo a tocha.');
        expect(txt).toContain('2 trecho(s) não puderam ser transcritos');
        expect(formatarTranscricaoTxt({ inicioMs: T0 })).toContain('(Nenhuma fala foi transcrita.)');
        expect(formatarDecorrido(-5)).toBe('00:00:00');
    });
    it('nome de arquivo só com caracteres seguros', () => {
        expect(nomeArquivoTranscricao('Sala #1 & Cia', T0)).toBe('Transcricao Sala 1  Cia 2026-12-23 2130.txt');
        expect(nomeArquivoTranscricao('', T0)).toBe('Transcricao 2026-12-23 2130.txt');
    });
    it('resumo: corta o meio de transcrições enormes e vira capítulo do Lore', () => {
        const grande = 'a'.repeat(100) + 'b'.repeat(100);
        const r = textoParaResumo(grande, 50);
        expect(r.startsWith('a'.repeat(25))).toBe(true);
        expect(r.endsWith('b'.repeat(25))).toBe(true);
        expect(r).toContain('cortado');
        expect(textoParaResumo('curto')).toBe('curto');
        const cap = capituloDaSessao({ inicioMs: T0, resumo: ' Eles venceram. ', agora: 1000 });
        expect(cap).toEqual({ id: 1000, titulo: 'Sessão de 23/12/2026', tierList: [], arcos: [{ id: 1001, titulo: 'Resumo da sessão', texto: 'Eles venceram.' }] });
        expect(montarPromptTranscricao('Natsu')).toContain('voz de Natsu');
    });
});
