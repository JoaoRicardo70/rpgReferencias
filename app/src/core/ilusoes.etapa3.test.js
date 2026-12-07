import { describe, it, expect } from 'vitest';
import { criarEntradaFeedFalsa, aplicarFeedEnganado, listarFeedFalso, criarEfeitoMapa } from './ilusoes';

const poder = { id: 'p1', nome: 'Ilusão', ativa: true, genjutsu: { rank: 3, sentidos: [] } };
const mesa = (ativa = true) => ({ Kai: { poderes: [{ ...poder, ativa }] } });
const feed = () => [
    { tipo: 'dano', ts: 100, nome: 'Bia', alvoNome: 'Ana' },
    { tipo: 'sistema', ts: 200, nome: 'SISTEMA', texto: 'É a vez de Bia' },
    { tipo: 'dano', ts: 300, nome: 'Cai', alvoNome: 'Ana' },
    { tipo: 'dano', ts: 400, nome: 'Ana', alvoNome: 'Bia' }
];
const ilusao = ({ estado = 'oculta', ...extra } = {}) => ({ x1: { id: 'x1', usuario: 'Kai', poderId: 'p1', alvos: [{ nome: 'Ana', estado }], ...extra } });
const comFalsa = (texto, criadoEm) => { const f = criarEntradaFeedFalsa({ texto, agora: criadoEm }); return { [f.id]: f }; };
const opc = (extra = {}) => ({ ilusoes: ilusao(), meuNome: 'Ana', cenaId: 'c1', personagens: mesa(), isMestre: false, ...extra });

describe('Genjutsu etapa 3: feed do enganado', () => {
    it('valida a linha falsa', () => {
        expect(criarEntradaFeedFalsa({ texto: '  ' })).toBeNull();
        expect(criarEntradaFeedFalsa({ texto: 'x'.repeat(400) }).texto).toHaveLength(160);
    });
    it('sem ilusão, Mestre ou fora do alvo devolve o mesmo array', () => {
        const f = feed();
        expect(aplicarFeedEnganado(f, opc())).toBe(f);
        expect(aplicarFeedEnganado(f, opc({ ilusoes: ilusao({ feedFalso: comFalsa('oi', 150) }), isMestre: true }))).toBe(f);
        expect(aplicarFeedEnganado(f, opc({ ilusoes: ilusao({ feedFalso: comFalsa('oi', 150) }), meuNome: 'Bia' }))).toBe(f);
        expect(aplicarFeedEnganado(f, opc({ ilusoes: ilusao({ feedFalso: comFalsa('oi', 150) }), personagens: mesa(false) }))).toBe(f);
        expect(aplicarFeedEnganado(f, opc({ ilusoes: ilusao({ feedFalso: comFalsa('oi', 150), alvos: [{ nome: 'Ana', estado: 'quebrada' }] }) }))).toBe(f);
    });
    it('a linha falsa entra na ordem do horário, no estilo do sistema, e o feed original não muda', () => {
        const f = feed();
        const r = aplicarFeedEnganado(f, opc({ ilusoes: ilusao({ feedFalso: comFalsa('Bia acertou você!', 250) }) }));
        expect(r.map(d => d.ts)).toEqual([100, 200, 250, 300, 400]);
        expect(r[2]).toMatchObject({ tipo: 'sistema', texto: 'Bia acertou você!' });
        expect(f).toHaveLength(4);
    });
    it('esconder tira do feed as linhas do escondido (autor, alvo ou texto do sistema), só na cena do efeito', () => {
        const e = criarEfeitoMapa({ tipo: 'esconder', quem: 'Bia', cena: 'c1' });
        const il = ilusao({ mapa: { [e.id]: e } });
        const r = aplicarFeedEnganado(feed(), opc({ ilusoes: il }));
        expect(r.map(d => d.ts)).toEqual([300]);
        expect(aplicarFeedEnganado(feed(), opc({ ilusoes: il, cenaId: 'c2' }))).toHaveLength(4);
    });
    it('detectada ainda vê a mentira; lê feedFalso como lista', () => {
        const r = aplicarFeedEnganado(feed(), opc({ ilusoes: ilusao({ estado: 'detectada', feedFalso: comFalsa('x', 50) }) }));
        expect(r[0].texto).toBe('x');
        expect(listarFeedFalso({ feedFalso: [{ id: 'a', texto: 't' }, { id: 'b' }] })).toHaveLength(1);
    });
});

describe('Genjutsu etapa 3: filtro de escondidos', () => {
    it('casa o nome como palavra inteira e olha também a área', () => {
        const e = criarEfeitoMapa({ tipo: 'esconder', quem: 'Kai', cena: 'c1' });
        const il = ilusao({ mapa: { [e.id]: e } });
        const f = [
            { tipo: 'sistema', ts: 1, nome: 'SISTEMA', texto: 'É a vez de Kaito' },
            { tipo: 'sistema', ts: 2, nome: 'SISTEMA', texto: 'É a vez de Kai!' },
            { tipo: 'dano', ts: 3, nome: 'Bia', alvosArea: [{ nome: 'Kai' }, { nome: 'Ana' }] },
            { tipo: 'dano', ts: 4, nome: 'Bia', alvosArea: [{ nome: 'Ana' }] }
        ];
        const r = aplicarFeedEnganado(f, opc({ ilusoes: il }));
        expect(r.map(d => d.ts)).toEqual([1, 4]);
    });
});
