import { describe, it, expect } from 'vitest';
import { personaAtiva, normalizarPersona, lerPersonaEscolhida, gravarPersonaEscolhida, vozesDaPersona, dadosDaPersona, CHAVE_PERSONA_LOCAL } from './personasIA.js';
import { montarInstrucaoSistema, SYSTEM_PROMPT_SEXTA_FEIRA, SYSTEM_PROMPT_BB } from './sextaFeira.js';
import { climaDaConversa } from './personalidadeSexta.js';

const memoria = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

describe('🎭 personas da IA', () => {
    it('só o Mestre fala com a BB; jogador (e Mestre em Modo Jogador) fica com a Sexta-Feira', () => {
        expect(personaAtiva({ isMestre: true, escolhida: 'bb' })).toBe('bb');
        expect(personaAtiva({ isMestre: false, escolhida: 'bb' })).toBe('sexta');
        expect(personaAtiva({ isMestre: true, escolhida: 'outra' })).toBe('sexta');
        expect(normalizarPersona(undefined)).toBe('sexta');
    });

    it('guarda e lê a escolha no navegador', () => {
        const a = memoria();
        expect(lerPersonaEscolhida(a)).toBe('sexta');
        expect(gravarPersonaEscolhida('bb', a)).toBe('bb');
        expect(a.getItem(CHAVE_PERSONA_LOCAL)).toBe('bb');
        expect(lerPersonaEscolhida(a)).toBe('bb');
        expect(lerPersonaEscolhida({ getItem: () => { throw new Error('x'); } })).toBe('sexta');
    });

    it('a BB tem voz própria, diferente da escolhida para a Sexta-Feira', () => {
        expect(vozesDaPersona('sexta', { vozAzure: 'pt-BR-FranciscaNeural', vozNeural: 'Kore' })).toEqual({ azure: 'pt-BR-FranciscaNeural', neural: 'Kore' });
        expect(vozesDaPersona('bb', { vozAzure: 'pt-BR-FranciscaNeural', vozNeural: 'Kore' })).toEqual({ azure: 'pt-BR-BrendaNeural', neural: 'Zephyr' });
        expect(vozesDaPersona('bb', { vozAzure: 'pt-BR-BrendaNeural', vozNeural: 'Zephyr' })).toEqual({ azure: 'pt-BR-ThalitaMultilingualNeural', neural: 'Aoede' });
        expect(dadosDaPersona('bb').rotulo).toBe('BB');
    });

    it('o prompt troca só a personalidade', () => {
        const sexta = montarInstrucaoSistema({ contextoFicha: 'Nome: X' });
        const bb = montarInstrucaoSistema({ contextoFicha: 'Nome: X', persona: 'bb' });
        expect(sexta.startsWith(SYSTEM_PROMPT_SEXTA_FEIRA)).toBe(true);
        expect(bb.startsWith(SYSTEM_PROMPT_BB)).toBe(true);
        expect(bb).toContain('Senpai');
        expect(bb).toContain('Mestra Sexta'); // a Sexta-Feira é a Mestra da BB, que aprendeu tudo com ela
        expect(bb).not.toContain('rival');
        expect(bb).not.toContain('Protocolo Chara');
        expect(bb).not.toContain('como a Sexta-Feira dos filmes');
        // Método e diretrizes técnicas são os mesmos.
        const metodo = SYSTEM_PROMPT_SEXTA_FEIRA.slice(SYSTEM_PROMPT_SEXTA_FEIRA.indexOf('MÉTODO DE RACIOCÍNIO'), SYSTEM_PROMPT_SEXTA_FEIRA.indexOf('DIRETRIZES TÉCNICAS'));
        expect(SYSTEM_PROMPT_BB).toContain(metodo);
        // Sem "Dados da mesa": a BB também não promete ferramentas.
        expect(montarInstrucaoSistema({ contextoFicha: '', persona: 'bb', semFerramentas: true })).toContain('NÃO tem acesso aos dados da mesa');
        expect(montarInstrucaoSistema({ contextoFicha: '', persona: 'desconhecida' }).startsWith(SYSTEM_PROMPT_SEXTA_FEIRA)).toBe(true);
    });

    it('o clima da BB não usa os tons da Sexta-Feira (nem o Protocolo Chara)', () => {
        const natsu = climaDaConversa({ meuNome: 'Natsu Ackermann', isMestre: true, persona: 'bb' }).texto;
        expect(natsu).toContain('kouhai travessa');
        expect(natsu).not.toContain('Protocolo Chara');
        expect(climaDaConversa({ meuNome: 'Joao', isMestre: true, persona: 'bb', vidaPct: 5 }).texto).toContain('estrategista');
        expect(climaDaConversa({ meuNome: 'Natsu Ackermann', isMestre: true }).texto).toContain('Protocolo Chara');
    });
});
