import React from 'react';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
const cegMock = { nome: (n) => n, escondidos: [] };
vi.mock('./MapaFormContext', () => ({
    useMapaForm: () => ctxMock.valor,
    urlSeguraParaCss: (u) => (u && String(u).startsWith('http') ? `url("${u}")` : null),
}));
vi.mock('../shared/useCegueira', () => ({
    useNomeNaTela: () => cegMock.nome,
    useNomesEscondidos: () => cegMock.escondidos,
}));
const vidaFalsaMock = { pct: null };
vi.mock('../shared/useVidaFalsa', () => ({ default: () => vidaFalsaMock.pct }));
vi.mock('../feed/FeedCombate', () => ({ default: () => <div data-testid="feed-combate" /> }));

import useStore from '../../stores/useStore';
import { vitaisDoCartao, porcentagem, nivelDeLuta, defesasDoCartao } from '../../core/hud3D';
import { formatarPoderCosmico } from '../../core/utils';
import { IniciativaDoTopo3D, FeedDoJogador3D, CartaoPersonagem3D, PainelMovimento3D } from './MapaHud3D';

const P = { x: 0, y: 0, z: 0 };
const fichaBase = () => JSON.parse(JSON.stringify(useStore.getState().minhaFicha));
const jogadoresBase = () => ({
    Ana: { iniciativa: 10, posicoes: { c1: P } },
    Bia: { iniciativa: 20, posicoes: { c1: P } },
    Caio: { iniciativa: 15, posicoes: { c1: P } },
});
const base = (extra = {}) => ({
    isMestre: false, meuNome: 'Ana', nomeMovimento: 'Ana', cenaRenderId: 'c1', cenaAtual: { escala: 1.5 }, cenario: {},
    jogadores: jogadoresBase(), combateAtivo: true, rodadaAtual: 3, ordemIniciativa: [{ nome: 'Bia' }, { nome: 'Caio' }, { nome: 'Ana' }],
    turnoAtualIndex: 0, jogadorDaVez: { nome: 'Bia' }, avancarTurno: vi.fn(), getAvatarInfo: () => ({}), cegueira: null,
    ...extra,
});

beforeEach(() => { vi.clearAllMocks(); vidaFalsaMock.pct = null; ctxMock.valor = base(); cegMock.nome = (n) => n; cegMock.escondidos = []; });
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('IniciativaDoTopo3D', () => {
    it('sem contexto ou fora de combate: nada', () => {
        ctxMock.valor = null;
        const { container, rerender } = render(<IniciativaDoTopo3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = base({ combateAtivo: false, ordemIniciativa: [] });
        rerender(<IniciativaDoTopo3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = base({ combateAtivo: undefined, ordemIniciativa: [] });
        rerender(<IniciativaDoTopo3D />);
        expect(container.innerHTML).toBe('');
    });
    it('combate ativo mostra RODADA N (padrao 1)', () => {
        const { rerender } = render(<IniciativaDoTopo3D />);
        expect(screen.getByText('RODADA 3')).toBeTruthy();
        ctxMock.valor = base({ rodadaAtual: 0 });
        rerender(<IniciativaDoTopo3D />);
        expect(screen.getByText('RODADA 1')).toBeTruthy();
    });
    it('ordem montada sem combate ativo mostra PREPARACAO', () => {
        ctxMock.valor = base({ combateAtivo: false });
        render(<IniciativaDoTopo3D />);
        expect(screen.getByText('PREPARAÇÃO')).toBeTruthy();
    });
    it('retratos em ordem de iniciativa e aria-current so na vez', () => {
        render(<IniciativaDoTopo3D />);
        const itens = screen.getAllByRole('listitem');
        expect(itens.map(i => i.querySelector('.mapa-3d-retrato-nome').textContent)).toEqual(['Bia', 'Caio', 'Ana']);
        expect(itens[0].getAttribute('aria-current')).toBe('step');
        expect(itens[0].className).toContain('vez');
        expect(itens[1].hasAttribute('aria-current')).toBe(false);
        expect(itens[2].hasAttribute('aria-current')).toBe(false);
    });
    it('title: iniciativa so para o proprio (e Mestre); a vez ganha na vez; sem iniciativa so para si', () => {
        ctxMock.valor = base({ jogadores: { ...jogadoresBase(), Zero: { iniciativa: 0, posicoes: { c1: P } } } });
        render(<IniciativaDoTopo3D />);
        expect(screen.getByTitle('Ana · iniciativa 10')).toBeTruthy();
        expect(screen.getByTitle('Bia · na vez')).toBeTruthy();
        expect(screen.getByTitle('Caio')).toBeTruthy();
        expect(screen.getByTitle('Zero').className).toContain('sem-iniciativa');
    });
    it('title: Mestre ve a iniciativa de todos e quem nao rolou', () => {
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: '', jogadores: { ...jogadoresBase(), Zero: { iniciativa: 0, posicoes: { c1: P } } } });
        render(<IniciativaDoTopo3D />);
        expect(screen.getByTitle('Bia · na vez · iniciativa 20')).toBeTruthy();
        expect(screen.getByTitle('Caio · iniciativa 15')).toBeTruthy();
        expect(screen.getByTitle('Zero · sem iniciativa')).toBeTruthy();
    });
    it('title: o NPC em que o Mestre atua (nomeMovimento) mostra a iniciativa', () => {
        ctxMock.valor = base({ meuNome: 'M', nomeMovimento: 'Caio' });
        render(<IniciativaDoTopo3D />);
        expect(screen.getByTitle('Caio · iniciativa 15')).toBeTruthy();
        expect(screen.getByTitle('Bia · na vez')).toBeTruthy();
    });
    it('title: oculto aparece para o Mestre', () => {
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: '', cenario: { tokensOcultos: ['Caio'] } });
        render(<IniciativaDoTopo3D />);
        expect(screen.getByTitle('Caio · iniciativa 15 · oculto dos jogadores').className).toContain('oculto');
    });
    it('jogadores fora da cena nao aparecem', () => {
        ctxMock.valor = base({ jogadores: { ...jogadoresBase(), Fora: { iniciativa: 50, posicoes: { c2: P } } } });
        render(<IniciativaDoTopo3D />);
        expect(screen.queryByText('Fora')).toBeNull();
    });
    it('escondido por ilusao: nome vem de nomeNaTela, inicial ? e sem avatar', () => {
        cegMock.escondidos = ['Caio'];
        cegMock.nome = (n) => (n === 'Caio' ? 'alguém' : n);
        ctxMock.valor = base({ getAvatarInfo: () => ({ img: 'http://x/y.png' }) });
        render(<IniciativaDoTopo3D />);
        expect(screen.queryByText('Caio')).toBeNull();
        expect(screen.queryByText('Vulto')).toBeNull();
        const nomeEl = screen.getByText('alguém');
        const rosto = nomeEl.parentElement.querySelector('.mapa-3d-retrato-rosto');
        expect(rosto.textContent).toBe('?');
        expect(rosto.style.backgroundImage).toBe('');
        const outro = screen.getByText('Bia').parentElement.querySelector('.mapa-3d-retrato-rosto');
        expect(outro.style.backgroundImage).toContain('http://x/y.png');
    });
    it('nomeNaTela e aplicado aos nomes (e a inicial acompanha)', () => {
        cegMock.nome = (n) => (n === 'Ana' ? n : 'vulto');
        render(<IniciativaDoTopo3D />);
        expect(screen.getAllByText('vulto')).toHaveLength(2);
        expect(screen.getByText('Ana')).toBeTruthy();
    });
    it('rosto usa a imagem do avatar quando ha; senao a inicial', () => {
        ctxMock.valor = base({ getAvatarInfo: (f) => (f === ctxMock.valor.jogadores.Bia ? { img: 'http://x/y.png' } : {}) });
        render(<IniciativaDoTopo3D />);
        const rostos = document.querySelectorAll('.mapa-3d-retrato-rosto');
        expect(rostos[0].style.backgroundImage).toContain('http://x/y.png');
        expect(rostos[0].textContent).toBe('');
        expect(rostos[1].textContent).toBe('C');
    });
    it('token oculto: jogador nao ve', () => {
        ctxMock.valor = base({ cenario: { tokensOcultos: ['Caio'] } });
        render(<IniciativaDoTopo3D />);
        expect(screen.queryByText('Caio')).toBeNull();
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });
    it('token oculto: Mestre ve com a marca oculto', () => {
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: '', cenario: { tokensOcultos: ['Caio'] } });
        render(<IniciativaDoTopo3D />);
        const li = screen.getByTitle(/Caio .*oculto dos jogadores/);
        expect(li.className).toContain('oculto');
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
    });
    it('cego sem distinguir (cegueira < 2) so ve a si mesmo', () => {
        ctxMock.valor = base({ cegueira: 1 });
        render(<IniciativaDoTopo3D />);
        expect(screen.getAllByRole('listitem')).toHaveLength(1);
        expect(screen.getByText('Ana')).toBeTruthy();
    });
    it('cegueira 2 distingue todos', () => {
        ctxMock.valor = base({ cegueira: 2 });
        render(<IniciativaDoTopo3D />);
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
    });

    describe('botao de turno', () => {
        it('jogador fora da sua vez: sem botao', () => {
            render(<IniciativaDoTopo3D />);
            expect(screen.queryByRole('button')).toBeNull();
        });
        it('jogador na sua vez: Encerrar turno chama avancarTurno', () => {
            ctxMock.valor = base({ jogadorDaVez: { nome: 'Ana' }, turnoAtualIndex: 2 });
            render(<IniciativaDoTopo3D />);
            const b = screen.getByRole('button', { name: 'Encerrar turno' });
            expect(b.className).not.toContain('mestre');
            fireEvent.click(b);
            expect(ctxMock.valor.avancarTurno).toHaveBeenCalledTimes(1);
        });
        it('combate ativo com ordem vazia: sem botao, nem para o Mestre', () => {
            ctxMock.valor = base({ ordemIniciativa: [], jogadorDaVez: { nome: 'Ana' } });
            render(<IniciativaDoTopo3D />);
            expect(screen.queryByRole('button')).toBeNull();
            cleanup();
            ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: '', ordemIniciativa: [] });
            render(<IniciativaDoTopo3D />);
            expect(screen.queryByRole('button')).toBeNull();
        });
        it('sem jogadorDaVez: sem botao para o jogador', () => {
            ctxMock.valor = base({ jogadorDaVez: null });
            render(<IniciativaDoTopo3D />);
            expect(screen.queryByRole('button')).toBeNull();
        });
        it('Mestre ve Avancar turno mesmo fora da vez', () => {
            ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: '' });
            render(<IniciativaDoTopo3D />);
            const b = screen.getByRole('button', { name: 'Avançar turno' });
            expect(b.className).toContain('mestre');
            fireEvent.click(b);
            expect(ctxMock.valor.avancarTurno).toHaveBeenCalledTimes(1);
        });
        it('Mestre atuando como o NPC da vez ve Encerrar turno', () => {
            ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: 'Bia', jogadorDaVez: { nome: 'Bia' } });
            render(<IniciativaDoTopo3D />);
            expect(screen.getByRole('button', { name: 'Encerrar turno' })).toBeTruthy();
            expect(screen.queryByRole('button', { name: 'Avançar turno' })).toBeNull();
        });
        it('Mestre sem nomeMovimento usa meuNome para decidir a vez', () => {
            ctxMock.valor = base({ isMestre: true, meuNome: 'Bia', nomeMovimento: '', jogadorDaVez: { nome: 'Bia' } });
            render(<IniciativaDoTopo3D />);
            expect(screen.getByRole('button', { name: 'Encerrar turno' })).toBeTruthy();
        });
        it('combateAtivo === false (preparacao): ninguem passa turno, nem o Mestre', () => {
            ctxMock.valor = base({ isMestre: true, combateAtivo: false, meuNome: 'M', nomeMovimento: '' });
            render(<IniciativaDoTopo3D />);
            expect(screen.queryByRole('button')).toBeNull();
            cleanup();
            ctxMock.valor = base({ combateAtivo: false, jogadorDaVez: { nome: 'Ana' } });
            render(<IniciativaDoTopo3D />);
            expect(screen.queryByRole('button')).toBeNull();
        });
    });
});

describe('FeedDoJogador3D', () => {
    it('Mestre ou sem contexto: nada', () => {
        ctxMock.valor = base({ isMestre: true });
        const { container, rerender } = render(<FeedDoJogador3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = null;
        rerender(<FeedDoJogador3D />);
        expect(container.innerHTML).toBe('');
    });
    it('jogador ve so a esfera, fechada', () => {
        render(<FeedDoJogador3D />);
        const orb = screen.getByRole('button', { name: 'Feed de combate' });
        expect(orb.className).toContain('esfera-feed');
        expect(orb.closest('nav.mapa-3d-esferas').getAttribute('aria-label')).toBe('Painéis');
        expect(orb.getAttribute('aria-expanded')).toBe('false');
        expect(orb.hasAttribute('aria-controls')).toBe(false);
        expect(screen.queryByTestId('feed-combate')).toBeNull();
    });
    it('a esfera abre e fecha o painel com o FeedCombate', () => {
        render(<FeedDoJogador3D />);
        const orb = screen.getByRole('button', { name: 'Feed de combate' });
        fireEvent.click(orb);
        expect(screen.getByTestId('feed-combate')).toBeTruthy();
        expect(orb.getAttribute('aria-expanded')).toBe('true');
        expect(orb.getAttribute('aria-controls')).toBe('mapa-3d-feed-jogador');
        expect(document.getElementById('mapa-3d-feed-jogador')).toBeTruthy();
        expect(screen.getByText('Feed de combate', { selector: 'strong' })).toBeTruthy();
        expect(document.getElementById('mapa-3d-feed-jogador').className).not.toContain('mapa-3d-feed-painel');
        fireEvent.click(orb);
        expect(screen.queryByTestId('feed-combate')).toBeNull();
        expect(orb.getAttribute('aria-expanded')).toBe('false');
    });
    it('o botao Fechar fecha e devolve o foco a esfera', () => {
        render(<FeedDoJogador3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Feed de combate' }));
        fireEvent.click(screen.getByRole('button', { name: 'Fechar o feed' }));
        expect(screen.queryByTestId('feed-combate')).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Feed de combate' }));
    });
    describe('Esc', () => {
        const esc = () => { const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); act(() => { document.body.dispatchEvent(ev); }); return ev; };
        const aberto = () => { render(<FeedDoJogador3D />); fireEvent.click(screen.getByRole('button', { name: 'Feed de combate' })); };
        it('fecha, chama preventDefault e foca a esfera', () => {
            aberto();
            const ev = esc();
            expect(ev.defaultPrevented).toBe(true);
            expect(screen.queryByTestId('feed-combate')).toBeNull();
            expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Feed de combate' }));
        });
        it('fechado: Esc nao e consumido', () => {
            render(<FeedDoJogador3D />);
            expect(esc().defaultPrevented).toBe(false);
        });
        it('outras teclas nao fecham', () => {
            aberto();
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }));
            expect(screen.getByTestId('feed-combate')).toBeTruthy();
        });
        it('ja tratado por outro (defaultPrevented): ignora', () => {
            aberto();
            const outro = (e) => e.preventDefault();
            document.addEventListener('keydown', outro, true);
            esc();
            document.removeEventListener('keydown', outro, true);
            expect(screen.getByTestId('feed-combate')).toBeTruthy();
        });
        it.each([
            ['dialogo modal', '<div role="dialog" aria-modal="true"></div>'],
            ['livro de entidade', '<div class="livro-entidade-fundo"></div>'],
            ['gaveta', '<div class="sexta-gaveta"></div>'],
            ['modal da sexta', '<div class="sexta-modal-fundo"></div>'],
            ['opcoes da hotbar', '<div class="mapa-3d-hotbar-opcoes"></div>'],
        ])('ignora o Esc com %s aberto', (_n, html) => {
            aberto();
            const caixa = document.createElement('div'); caixa.innerHTML = html; document.body.appendChild(caixa);
            const ev = esc();
            expect(ev.defaultPrevented).toBe(false);
            expect(screen.getByTestId('feed-combate')).toBeTruthy();
            caixa.remove();
            esc();
            expect(screen.queryByTestId('feed-combate')).toBeNull();
        });
        it.each(['input', 'textarea', 'select'])('Esc vindo de %s nao fecha o feed', (tag) => {
            aberto();
            const el = document.createElement(tag); document.body.appendChild(el);
            const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            act(() => { el.dispatchEvent(ev); });
            expect(ev.defaultPrevented).toBe(false);
            expect(screen.getByTestId('feed-combate')).toBeTruthy();
            el.remove();
        });
        it('Esc vindo de contentEditable nao fecha o feed', () => {
            aberto();
            const el = document.createElement('div'); el.contentEditable = 'true';
            Object.defineProperty(el, 'isContentEditable', { value: true });
            document.body.appendChild(el);
            act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
            expect(screen.getByTestId('feed-combate')).toBeTruthy();
            el.remove();
        });
        it('gaveta hidden nao bloqueia', () => {
            aberto();
            const g = document.createElement('div'); g.className = 'sexta-gaveta'; g.hidden = true; document.body.appendChild(g);
            esc();
            expect(screen.queryByTestId('feed-combate')).toBeNull();
        });
        it('remove o listener ao desmontar', () => {
            aberto();
            cleanup();
            expect(esc().defaultPrevented).toBe(false);
        });
    });
});

describe('CartaoPersonagem3D', () => {
    const comFicha = (extraFicha = {}, extraCtx = {}) => {
        const ficha = { ...fichaBase(), iniciativa: 0, posicoes: { c1: { x: 0, y: 0, z: 0 } }, ...extraFicha };
        ctxMock.valor = base({ jogadores: { Ana: ficha }, minhaFicha: ficha, ...extraCtx });
        return ficha;
    };
    it('sem contexto: nada', () => {
        ctxMock.valor = null;
        const { container } = render(<CartaoPersonagem3D />);
        expect(container.innerHTML).toBe('');
    });
    it('sem token na cena: nada', () => {
        comFicha({ posicoes: { outra: P } });
        const { container } = render(<CartaoPersonagem3D />);
        expect(container.innerHTML).toBe('');
    });
    it('sem ficha ou sem nome: nada', () => {
        ctxMock.valor = base({ jogadores: {}, minhaFicha: null });
        const { container, rerender } = render(<CartaoPersonagem3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = base({ meuNome: '', nomeMovimento: '' });
        rerender(<CartaoPersonagem3D />);
        expect(container.innerHTML).toBe('');
    });
    it('usa minhaFicha quando eu mesmo nao estou em jogadores', () => {
        const ficha = { ...fichaBase(), posicoes: { c1: P } };
        ctxMock.valor = base({ jogadores: {}, minhaFicha: ficha });
        render(<CartaoPersonagem3D />);
        expect(screen.getByLabelText('Personagem Ana')).toBeTruthy();
    });
    it('meu personagem: nome, sem Atuando como, barra de Vida com aria', () => {
        comFicha();
        render(<CartaoPersonagem3D />);
        const sec = screen.getByLabelText('Personagem Ana');
        expect(sec.className).not.toContain('npc');
        expect(within(sec).getByText('Ana', { selector: 'strong' })).toBeTruthy();
        expect(screen.queryByText('Atuando como')).toBeNull();
        const vida = screen.getByRole('meter', { name: 'Vida' });
        expect(vida.getAttribute('aria-valuemin')).toBe('0');
        expect(Number(vida.getAttribute('aria-valuemax'))).toBeGreaterThan(0);
        expect(Number(vida.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(0);
        expect(vida.querySelector('.mapa-3d-cartao-barra-cheia').style.width).toMatch(/%$/);
    });
    it('todas as energias aparecem (vida + 6), cada uma como meter, na grade de energias', () => {
        comFicha();
        render(<CartaoPersonagem3D />);
        expect(screen.getAllByRole('meter')).toHaveLength(7);
        const grade = document.querySelector('.mapa-3d-cartao-energias');
        expect(within(grade).getAllByRole('meter').map(m => m.getAttribute('aria-label'))).toEqual(['Mana', 'Aura', 'Chakra', 'Corpo', 'PV', 'PM']);
        expect(within(grade).queryByRole('meter', { name: 'Vida' })).toBeNull();
    });
    it('cor escolhida vira --cor-vital; sem cor, sem style', () => {
        comFicha({ cores: { vida: '#3399ff', mana: 'red' } });
        render(<CartaoPersonagem3D />);
        const vida = screen.getByRole('meter', { name: 'Vida' }).closest('.mapa-3d-cartao-vital');
        expect(vida.style.getPropertyValue('--cor-vital')).toBe('#3399ff');
        const mana = screen.getByRole('meter', { name: 'Mana' }).closest('.mapa-3d-cartao-vital');
        expect(mana.style.getPropertyValue('--cor-vital')).toBe('');
    });
    it('linha de formas so com formas ativas', () => {
        comFicha();
        const { unmount } = render(<CartaoPersonagem3D />);
        expect(document.querySelector('.mapa-3d-cartao-forma')).toBeNull();
        unmount();
        comFicha({ poderes: [{ nome: 'Super', ativa: true, categoria: 'forma' }, { nome: 'Ultra', ativa: true, categoria: 'forma' }, { nome: 'Desl', ativa: false, categoria: 'forma' }, { nome: 'Raio', ativa: true, categoria: 'poder' }] });
        render(<CartaoPersonagem3D />);
        expect(document.querySelector('.mapa-3d-cartao-forma').textContent).toBe('🎭 Super · Ultra');
    });
    it('Nivel de luta formatado e EVA/RES', () => {
        const ficha = comFicha();
        render(<CartaoPersonagem3D />);
        const poder = nivelDeLuta(ficha, useStore.getState().divisorPoderMesa);
        const ca = defesasDoCartao(ficha);
        expect(poder).not.toBeNull();
        expect(document.querySelector('.mapa-3d-cartao-poder').textContent).toBe(`⚡ Nível de luta ${formatarPoderCosmico(poder)}`);
        expect(document.querySelector('.mapa-3d-cartao-ca').textContent).toBe(`🛡️ EVA ${ca.eva} · RES ${ca.res}`);
    });
    it('meter: valuetext com fmt, valuenow dentro de 0..valuemax', () => {
        comFicha({}, { fmt: (n) => `<${Math.round(n)}>` });
        render(<CartaoPersonagem3D />);
        const m = screen.getByRole('meter', { name: 'Vida' });
        const max = Number(m.getAttribute('aria-valuemax')), now = Number(m.getAttribute('aria-valuenow'));
        expect(Number.isInteger(max)).toBe(true);
        expect(now).toBeGreaterThanOrEqual(0);
        expect(now).toBeLessThanOrEqual(max);
        expect(m.getAttribute('aria-valuetext')).toMatch(/^<-?\d+> de <\d+>$/);
    });
    it('meter: atual acima do maximo e abaixo de zero ficam presos em 0..max', () => {
        const ficha = comFicha();
        const { vida } = vitaisDoCartao(ficha);
        const { unmount } = render(<CartaoPersonagem3D />);
        const max = Number(screen.getByRole('meter', { name: 'Vida' }).getAttribute('aria-valuemax'));
        expect(max).toBe(Math.max(0, Math.round(vida.max)));
        unmount();
        comFicha({ vida: { ...ficha.vida, atual: ficha.vida.atual * 1000 + 1e9 } });
        const r2 = render(<CartaoPersonagem3D />);
        const m2 = screen.getByRole('meter', { name: 'Vida' });
        expect(m2.getAttribute('aria-valuenow')).toBe(m2.getAttribute('aria-valuemax'));
        expect(m2.querySelector('.mapa-3d-cartao-barra-cheia').style.width).toBe('100%');
        r2.unmount();
        comFicha({ vida: { ...ficha.vida, atual: -50 } });
        render(<CartaoPersonagem3D />);
        const m3 = screen.getByRole('meter', { name: 'Vida' });
        expect(m3.getAttribute('aria-valuenow')).toBe('0');
        expect(m3.querySelector('.mapa-3d-cartao-barra-cheia').style.width).toBe('0%');
    });
    it('usa ctx.fmt para formatar os numeros', () => {
        comFicha({}, { fmt: () => 'FMT' });
        render(<CartaoPersonagem3D />);
        const vida = screen.getByRole('meter', { name: 'Vida' }).closest('.mapa-3d-cartao-vital');
        expect(vida.textContent).toBe('Vida FMT / FMT');
    });
    it('Atuando como quando nomeMovimento e outro (NPC do Mestre)', () => {
        const npc = { ...fichaBase(), posicoes: { c1: P } };
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: 'Orc', jogadores: { Orc: npc } });
        render(<CartaoPersonagem3D />);
        const sec = screen.getByLabelText('Atuando como Orc');
        expect(sec.className).toContain('npc');
        expect(within(sec).getByText('Atuando como')).toBeTruthy();
        expect(within(sec).getByText('Orc', { selector: 'strong' })).toBeTruthy();
    });
    it('forma do getAvatarInfo nao aparece mais (vem dos poderes ativos)', () => {
        comFicha({}, { getAvatarInfo: () => ({ forma: 'Super Saiyajin' }) });
        render(<CartaoPersonagem3D />);
        expect(screen.queryByText('Super Saiyajin')).toBeNull();
    });
    it('cartao so existe para nomeMovimento/meuNome: outro jogador nao vaza dados', () => {
        const outro = { ...fichaBase(), posicoes: { c1: P }, poderes: [{ nome: 'Secreta', ativa: true, categoria: 'forma' }] };
        const minha = { ...fichaBase(), posicoes: { c1: P } };
        ctxMock.valor = base({ jogadores: { Ana: minha, Bia: outro }, minhaFicha: minha });
        render(<CartaoPersonagem3D />);
        expect(screen.getByLabelText('Personagem Ana')).toBeTruthy();
        expect(screen.queryByLabelText('Personagem Bia')).toBeNull();
        expect(screen.queryByText(/Secreta/)).toBeNull();
        expect(document.querySelector('.mapa-3d-cartao-forma')).toBeNull();
    });
    it('vida falsa: so no MEU personagem; o NPC do Mestre mostra a vida real', () => {
        const ficha = comFicha();
        const real = vitaisDoCartao(ficha).vida;
        vidaFalsaMock.pct = 10;
        const { unmount } = render(<CartaoPersonagem3D />);
        const m = screen.getByRole('meter', { name: 'Vida' });
        expect(Number(m.getAttribute('aria-valuenow'))).toBeLessThan(Math.round(real.max));
        expect(m.querySelector('.mapa-3d-cartao-barra-cheia').style.width).toBe('10%');
        unmount();
        const npc = { ...fichaBase(), posicoes: { c1: P } };
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: 'Orc', jogadores: { Orc: npc } });
        render(<CartaoPersonagem3D />);
        const mn = screen.getByRole('meter', { name: 'Vida' });
        const realNpc = vitaisDoCartao(npc).vida;
        expect(mn.querySelector('.mapa-3d-cartao-barra-cheia').style.width).toBe(`${porcentagem(realNpc.atual, realNpc.max)}%`);
    });
    it('sem vida falsa (null): vida real', () => {
        const ficha = comFicha();
        const real = vitaisDoCartao(ficha).vida;
        render(<CartaoPersonagem3D />);
        expect(screen.getByRole('meter', { name: 'Vida' }).querySelector('.mapa-3d-cartao-barra-cheia').style.width).toBe(`${porcentagem(real.atual, real.max)}%`);
    });
    it('rosto: imagem ou inicial', () => {
        comFicha();
        const { unmount } = render(<CartaoPersonagem3D />);
        expect(document.querySelector('.mapa-3d-cartao-rosto .retrato-moldura-letra').textContent).toBe('A');
        expect(document.querySelector('.mapa-3d-cartao-rosto img.retrato-moldura-foto')).toBeNull();
        unmount();
        comFicha({}, { getAvatarInfo: () => ({ img: 'http://x/a.png' }) });
        render(<CartaoPersonagem3D />);
        const r = document.querySelector('.mapa-3d-cartao-rosto');
        expect(r.querySelector('img.retrato-moldura-foto').getAttribute('src')).toBe('http://x/a.png');
        expect(r.querySelector('.retrato-moldura-letra')).toBeNull();
    });
    it('etiquetas: Voando e estados com stacks', () => {
        comFicha({ posicoes: { c1: { x: 0, y: 0, z: 6 } }, condicoes: [{ id: 'queimado', stacks: 2 }] });
        render(<CartaoPersonagem3D />);
        const lis = Array.from(document.querySelectorAll('.mapa-3d-cartao-etiquetas li'));
        expect(lis.map(l => l.textContent)).toEqual(['Voando 6 m', 'Queimado ×2']);
        expect(lis[0].className).toBe('etiqueta-voando');
        expect(lis[1].className).toBe('etiqueta-estado');
    });
    it('sem etiquetas: sem lista', () => {
        comFicha();
        render(<CartaoPersonagem3D />);
        expect(document.querySelector('.mapa-3d-cartao-etiquetas')).toBeNull();
    });
    it('Oculto: aparece para o meu personagem e para o Mestre; nao para jogador olhando NPC', () => {
        comFicha({}, { cenario: { tokensOcultos: ['Ana'] } });
        const { unmount } = render(<CartaoPersonagem3D />);
        expect(screen.getByText('Oculto')).toBeTruthy();
        unmount();
        const npc = { ...fichaBase(), posicoes: { c1: P } };
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: 'Orc', jogadores: { Orc: npc }, cenario: { tokensOcultos: ['Orc'] } });
        const r2 = render(<CartaoPersonagem3D />);
        expect(screen.getByText('Oculto')).toBeTruthy();
        r2.unmount();
        ctxMock.valor = base({ isMestre: false, meuNome: 'M', nomeMovimento: 'Orc', jogadores: { Orc: npc }, cenario: { tokensOcultos: ['Orc'] } });
        render(<CartaoPersonagem3D />);
        expect(screen.queryByText('Oculto')).toBeNull();
    });
    it('Na zona: usa a escala da cena', () => {
        comFicha({}, { cenario: { zonas: [{ id: 1, nome: 'Lava', cenaId: 'c1', x: 0, y: 0, z: 0, raio: 1 }] } });
        render(<CartaoPersonagem3D />);
        expect(screen.getByText('Na zona: Lava')).toBeTruthy();
    });
    it('getAvatarInfo ausente nao quebra', () => {
        comFicha({}, { getAvatarInfo: undefined });
        render(<CartaoPersonagem3D />);
        expect(screen.getByLabelText('Personagem Ana')).toBeTruthy();
    });
});

describe('PainelMovimento3D', () => {
    const comFicha = (extraFicha = {}, extraCtx = {}) => {
        const ficha = { posicoes: { c1: { x: 0, y: 0, z: 0 } }, ...extraFicha };
        ctxMock.valor = base({ jogadores: { Ana: ficha }, ...extraCtx });
    };
    it('sem contexto ou sem token na cena: nada', () => {
        ctxMock.valor = null;
        const { container, rerender } = render(<PainelMovimento3D />);
        expect(container.innerHTML).toBe('');
        comFicha({ posicoes: { outra: P } });
        rerender(<PainelMovimento3D />);
        expect(container.innerHTML).toBe('');
    });
    it('fora de combate', () => {
        comFicha();
        render(<PainelMovimento3D />);
        const sec = screen.getByLabelText('Movimento');
        expect(within(sec).getByText('MOVIMENTO')).toBeTruthy();
        expect(within(sec).getByText('Fora de combate')).toBeTruthy();
        expect(within(sec).getByText(/WASD anda/)).toBeTruthy();
    });
    it('em combate: quadrados no turno', () => {
        comFicha({ iniciativa: 12 });
        render(<PainelMovimento3D />);
        expect(screen.queryByText('Fora de combate')).toBeNull();
        expect(screen.getByText(/quadrado\(s\) neste turno/)).toBeTruthy();
        expect(screen.getByText(/quadrado\(s\) neste turno/).querySelector('b').textContent).toMatch(/^\d+$/);
    });
    it('velocidade 0 mostra o aviso e esconde o resto', () => {
        comFicha({ iniciativa: 12, condicoes: [{ id: 'imobilizado', stacks: 1 }] });
        render(<PainelMovimento3D />);
        expect(screen.getByText('Velocidade 0: não dá para andar')).toBeTruthy();
        expect(screen.queryByText('Fora de combate')).toBeNull();
        expect(screen.queryByText(/neste turno/)).toBeNull();
        expect(document.querySelector('.mapa-3d-movimento-extra')).toBeNull();
    });
    it('multiplicador (Lento) aparece na linha extra', () => {
        comFicha({ condicoes: [{ id: 'lento', stacks: 1 }] });
        render(<PainelMovimento3D />);
        expect(document.querySelector('.mapa-3d-movimento-extra').textContent).toMatch(/deslocamento ×0[.,]?\d*/);
    });
    it('sem bonus nem multiplicador: sem linha extra', () => {
        comFicha();
        render(<PainelMovimento3D />);
        expect(document.querySelector('.mapa-3d-movimento-extra')).toBeNull();
    });
    it('altitude vem da posicao', () => {
        comFicha({ posicoes: { c1: { x: 0, y: 0, z: 9 } } });
        render(<PainelMovimento3D />);
        expect(screen.getByText((_, el) => el.tagName === 'SPAN' && el.textContent === 'Altitude 9 m')).toBeTruthy();
    });
    it('Mestre atuando como NPC mostra o movimento do NPC', () => {
        ctxMock.valor = base({ isMestre: true, meuNome: 'M', nomeMovimento: 'Orc', jogadores: { Orc: { posicoes: { c1: { x: 0, y: 0, z: 3 } } } } });
        render(<PainelMovimento3D />);
        expect(screen.getByText((_, el) => el.tagName === 'SPAN' && el.textContent === 'Altitude 3 m')).toBeTruthy();
    });
});
