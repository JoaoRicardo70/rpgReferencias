import { describe, it, expect } from 'vitest';
import { lerModoAusente, gravarModoAusente, vezQueMeToca, defesasQueMeTocam, mensagemAusente, CHAVE_MODO_AUSENTE } from './modoAusente';

const memoria = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; };
const npc = { isNPC: true };

describe('🚶 modoAusente', () => {
    it('lê e grava só neste aparelho, sem quebrar sem localStorage', () => {
        const a = memoria();
        expect(lerModoAusente(a)).toBe(false);
        gravarModoAusente(true, a);
        expect(a.m[CHAVE_MODO_AUSENTE]).toBe('1');
        expect(lerModoAusente(a)).toBe(true);
        gravarModoAusente(false, a);
        expect(lerModoAusente(a)).toBe(false);
        expect(lerModoAusente(null)).toBe(false);
        expect(() => gravarModoAusente(true, null)).not.toThrow();
        expect(lerModoAusente({ getItem: () => { throw new Error('x'); } })).toBe(false);
    });
    it('a vez é minha pelo meu nome (sem caixa) ou pelo personagem que estou movendo', () => {
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Natsu' }, meuNome: 'natsu' })).toBe('Natsu');
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Lobo' }, meuNome: 'natsu', nomeMovimento: 'Lobo' })).toBe('Lobo');
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Joao' }, meuNome: 'natsu' })).toBeNull();
        expect(vezQueMeToca({ jogadorDaVez: null, meuNome: 'natsu' })).toBeNull();
        expect(vezQueMeToca({})).toBeNull();
    });
    it('o Mestre também é avisado na vez de qualquer NPC; jogador não', () => {
        const personagens = { Goblin: npc };
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Goblin' }, meuNome: 'mestre', isMestre: true, personagens })).toBe('Goblin');
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Goblin', ficha: npc }, meuNome: 'mestre', isMestre: true })).toBe('Goblin');
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Goblin' }, meuNome: 'natsu', isMestre: false, personagens })).toBeNull();
        expect(vezQueMeToca({ jogadorDaVez: { nome: 'Joao' }, meuNome: 'mestre', isMestre: true, personagens: { Joao: {} } })).toBeNull();
    });
    it('defesas pendentes: as minhas e, para o Mestre, as dos NPCs; já escolhidas ficam de fora', () => {
        const pedidos = [
            { id: 'p1', atacante: 'Goblin', alvos: ['Natsu', 'Joao'], escolhas: {} },
            { id: 'p2', atacante: 'Joao', alvos: ['Goblin'], escolhas: {} },
            { id: 'p3', atacante: 'Goblin', alvos: ['Natsu'], escolhas: { Natsu: 'esquiva' } },
            null, { id: 'x' },
        ];
        expect(defesasQueMeTocam(pedidos, { meuNome: 'natsu', personagens: { Goblin: npc } })).toEqual([{ id: 'p1|Natsu', atacante: 'Goblin', alvo: 'Natsu' }]);
        expect(defesasQueMeTocam(pedidos, { meuNome: 'mestre', isMestre: true, personagens: { Goblin: npc } })).toEqual([{ id: 'p2|Goblin', atacante: 'Joao', alvo: 'Goblin' }]);
        expect(defesasQueMeTocam(null, { meuNome: 'natsu' })).toEqual([]);
    });
    it('mensagens na voz de quem avisa (Sexta ou BB), para mim ou para um NPC', () => {
        const vez = mensagemAusente('vez', { meuNome: 'Natsu', nome: 'Natsu' });
        expect(vez.titulo).toBe('⚔️ Sua vez, Natsu!');
        expect(vez.corpo).toContain('Eu seguro as pontas');
        expect(mensagemAusente('vez', { meuNome: 'mestre', nome: 'Goblin' }).titulo).toBe('⚔️ Vez de Goblin');
        expect(mensagemAusente('vez', { meuNome: 'Natsu', nome: 'Natsu', persona: 'bb' }).corpo).toContain('~');
        expect(mensagemAusente('lembrete', { meuNome: 'Natsu', nome: 'Natsu' }).titulo).toBe('⏳ Ainda é a sua vez');
        expect(mensagemAusente('defesa', { atacante: 'Goblin', alvo: 'Natsu', meuNome: 'natsu' }).titulo).toBe('🛡️ Goblin te atacou!');
        expect(mensagemAusente('defesa', { atacante: 'Joao', alvo: 'Goblin', meuNome: 'mestre' }).titulo).toBe('🛡️ Joao atacou Goblin!');
    });
});
