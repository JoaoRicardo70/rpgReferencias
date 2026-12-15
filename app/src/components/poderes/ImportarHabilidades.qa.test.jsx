import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn() }));

import HabilidadesDoPoder from './HabilidadesDoPoder';
import ImportadorPrevia from './ImportadorPrevia';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { MENSAGEM_SEM_CHAVE, MENSAGEM_COTA } from '../../core/transcricaoIA';
import { prepararImportacao } from '../../core/importadorIA';
import { itemDaHabilidade } from '../../core/migrarHabilidadesDoPoder';

const antiga = { id: 'h1', nome: 'Salto', descricao: 'antiga', tipo: 'livre' };
const PODER = { id: 7, nome: 'Coroa Boreal', descricao: 'texto do poder', categoria: 'poder', ativa: false };
// As Habilidades que ja nascem do Poder sao itens de uso direto na lista (migracao: core/migrarHabilidadesDoPoder.js).
const preparar = (habs = [antiga], { chave = 'k-teste' } = {}) => useStore.setState({
    minhaFicha: { poderes: [{ ...PODER }, { id: 8, nome: 'Outro' }, ...habs.map(h => itemDaHabilidade(h, PODER))], inventario: [], passivas: [], combate: {} },
    meuNome: 'Aria', personagens: {}, cenario: {}, isMestre: false, sextaFeiraConfig: chave ? { chaveGemini: chave } : {},
});
const eu = () => useStore.getState().minhaFicha;
const filhas = () => eu().poderes.filter(p => p.nasceDe && p.nasceDe.id === 7);
const botao = (nome) => screen.getByRole('button', { name: nome });
const clicar = (nome) => fireEvent.click(botao(nome));
const abrir = () => { const r = render(<HabilidadesDoPoder poderId={7} />); clicar(/Importar do texto/); return r; };
const texto = () => screen.getByLabelText('Texto das Habilidades');
const manual = (json) => { fireEvent.change(screen.getByLabelText('Resposta da IA'), { target: { value: json } }); clicar('3. Ver prévia'); };
const resposta = (...habilidades) => JSON.stringify({ habilidades });
const status = () => screen.getByRole('status').textContent;
const ler = async () => { await act(async () => { clicar('✨ Ler com a IA'); }); };
const pendente = () => { let resolver; chamarGemini.mockImplementation(() => new Promise((r) => { resolver = r; })); return (v) => act(async () => { resolver(v); }); };

beforeEach(() => { vi.clearAllMocks(); preparar(); });
afterEach(() => { cleanup(); useStore.setState({ sextaFeiraConfig: null }); });

describe('Importar do texto - IA', () => {
    it('envia o texto, mostra previa e grava sem tocar no resto', async () => {
        const antes = JSON.parse(JSON.stringify(eu()));
        chamarGemini.mockResolvedValue(resposta({ nome: 'Raio', usosMax: 2 }, { nome: 'salto' }));
        abrir();
        expect(texto().value).toBe('texto do poder');
        await ler();
        const args = chamarGemini.mock.calls[0][0];
        expect(args.chave).toBe('k-teste');
        expect(args.contents[0].parts[0].text).toContain('texto do poder');
        expect(args.sinal.aborted).toBe(false);
        expect(screen.getByText('já existe no Poder')).toBeTruthy();
        expect(screen.getAllByRole('checkbox').map(c => c.checked)).toEqual([true, false]);
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        clicar('Gravar 1 no Poder');
        const [p, outro] = eu().poderes;
        expect(filhas().map(h => h.nome)).toEqual(['Salto', 'Raio']);
        expect(filhas()[0]).toEqual(antes.poderes[2]);
        expect(filhas()[1]).toMatchObject({ uso: 'direto', categoria: 'habilidade', usosMax: 2, nasceDe: { tipo: 'poder', id: 7 }, requisitos: [{ tipo: 'ligado' }] });
        expect(p).toEqual(antes.poderes[0]);
        expect(p).not.toHaveProperty('habilidades');
        expect(outro).toEqual(antes.poderes[1]);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(screen.queryByText(/Confira antes de gravar/)).toBeNull();
    });
    it('sem chave: avisa e nao chama', async () => {
        preparar([antiga], { chave: '' });
        abrir();
        await ler();
        expect(status()).toBe(MENSAGEM_SEM_CHAVE);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('texto vazio: nao chama', async () => {
        abrir();
        fireEvent.change(texto(), { target: { value: '   ' } });
        await ler();
        expect(status()).toBe('Cole o texto primeiro.');
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('erro de cota: mensagem e botao volta', async () => {
        chamarGemini.mockRejectedValue(new Error('429 cota'));
        abrir();
        await ler();
        expect(status()).toBe(MENSAGEM_COTA);
        expect(botao('✨ Ler com a IA').disabled).toBe(false);
    });
    it('lista vazia: mensagem amigavel', async () => {
        chamarGemini.mockResolvedValue('{"habilidades": []}');
        abrir();
        await ler();
        expect(status()).toBe('A IA não achou habilidades nesse texto.');
    });
    it('enquanto le: botoes de leitura e previa manual desabilitados', async () => {
        const terminar = pendente();
        abrir();
        fireEvent.change(screen.getByLabelText('Resposta da IA'), { target: { value: resposta({ nome: 'Manual' }) } });
        clicar('✨ Ler com a IA');
        expect(botao('Lendo…').disabled).toBe(true);
        expect(botao('3. Ver prévia').disabled).toBe(true);
        await terminar(resposta({ nome: 'Raio' }));
        expect(screen.getByText('Raio')).toBeTruthy();
    });
    it.each([
        ['desmontar', (r) => r.unmount()],
        ['Fechar', () => clicar('Fechar')],
        ['clicar de novo em Importar', () => clicar(/Importar do texto/)],
    ])('%s aborta a leitura', async (_n, acao) => {
        const terminar = pendente();
        const r = abrir();
        clicar('✨ Ler com a IA');
        const { sinal } = chamarGemini.mock.calls[0][0];
        act(() => { acao(r); });
        expect(sinal.aborted).toBe(true);
        await terminar(resposta({ nome: 'Raio' }));
        expect(screen.queryByText('Raio')).toBeNull();
        expect(filhas()).toHaveLength(1);
    });
    it('voltar da previa mantem o texto; gravar deixa o painel aberto com o aviso', () => {
        abrir();
        fireEvent.change(texto(), { target: { value: 'meu rascunho' } });
        manual(resposta({ nome: 'Raio' }));
        expect(screen.getByText('Raio')).toBeTruthy();
        clicar('Voltar');
        expect(texto().value).toBe('meu rascunho');
        manual(resposta({ nome: 'Raio' }));
        clicar('Gravar 1 no Poder');
        expect(filhas()).toHaveLength(2);
        expect(screen.getByRole('status').textContent).toContain('Raio');
        expect(screen.queryByText(/Confira antes de gravar/)).toBeNull();
    });
});

describe('Importar do texto - manual, previa e limite', () => {
    it('copiar instrucao', async () => {
        const writeText = vi.fn().mockResolvedValue();
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        abrir();
        await act(async () => { clicar('1. Copiar instrução'); });
        expect(writeText.mock.calls[0][0]).toContain('texto do poder');
        writeText.mockRejectedValue(new Error('x'));
        await act(async () => { clicar('1. Copiar instrução'); });
        expect(status()).toMatch(/Não consegui copiar/);
    });
    it('JSON ruim e itens sem nome: erro e sem previa', () => {
        abrir();
        manual('isto nao e json');
        expect(status()).toMatch(/JSON/);
        manual('{"habilidades":[{"descricao":"x"}]}');
        expect(status()).toMatch(/nenhuma habilidade com nome/);
        expect(screen.queryByRole('checkbox')).toBeNull();
    });
    it('passa de 30: grava so o que cabe, na ordem, e avisa', () => {
        preparar(Array.from({ length: 28 }, (_, i) => ({ id: `v${i}`, nome: `Velha ${i}`, tipo: 'livre' })));
        abrir();
        manual(resposta({ nome: 'N1' }, { nome: 'N2' }, { nome: 'N3' }));
        expect(screen.getByText(/Cabem só mais 2/)).toBeTruthy();
        clicar('Gravar 2 no Poder');
        expect(filhas()).toHaveLength(30);
        expect(filhas().slice(-2).map(h => h.nome)).toEqual(['N1', 'N2']);
    });
    it('nada marcado desabilita Gravar; Voltar mantem a resposta', () => {
        abrir();
        manual(resposta({ nome: 'Raio' }));
        fireEvent.click(screen.getByRole('checkbox'));
        expect(botao('Gravar 0 no Poder').disabled).toBe(true);
        clicar('Voltar');
        expect(screen.getByLabelText('Resposta da IA').value).toContain('Raio');
    });
    it('a mesma habilidade importada duas vezes nao duplica', () => {
        abrir();
        manual(resposta({ nome: 'Raio' }));
        clicar('Gravar 1 no Poder');
        expect(filhas().map(h => h.nome)).toEqual(['Salto', 'Raio']);
        clicar(/Importar do texto/);
        if (!screen.queryByLabelText('Resposta da IA')) clicar(/Importar do texto/);
        manual(resposta({ nome: 'Raio' }));
        expect(screen.getAllByRole('checkbox').map(c => c.checked)).toEqual([false]);
    });
});

describe('ImportadorPrevia - Habilidades do Poder', () => {
    it('lista, mostra o nao aplicado e permite tirar uma', () => {
        const itens = prepararImportacao([{ nome: 'Coroa', subHabilidades: [{ nome: 'Raio', estados: ['sonolento'], efeitoMesa: 'empurra' }, { nome: 'Salto' }] }], 'poder', 1);
        const onAtualizar = vi.fn();
        render(<ImportadorPrevia itens={itens} onAtualizar={onAtualizar} onRemover={vi.fn()} onConfirmar={vi.fn()} onVoltar={vi.fn()} onAdicionarOutra={vi.fn()} />);
        expect(screen.getByText('⚡ Habilidades deste Poder:')).toBeTruthy();
        expect(screen.getByText(/Estado que o sistema não tem: sonolento/, { selector: 'p' })).toBeTruthy();
        expect(screen.getByText(/Mestre resolve: empurra/)).toBeTruthy();
        clicar('Tirar a Habilidade Raio');
        expect(onAtualizar.mock.calls[0][1].objeto.habilidades.map(h => h.nome)).toEqual(['Salto']);
    });
});
